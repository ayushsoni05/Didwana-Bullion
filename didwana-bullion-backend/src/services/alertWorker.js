import crypto from 'node:crypto';
import { pool } from '../db/pool.js';

const UPSTREAM_LATEST_URL =
  process.env.UPSTREAM_PRICES_URL ||
  'https://glimmr-jewellry-e-commerce-platform-5.onrender.com/api/prices/latest';

function sanitizeMosunAsk(ask, prodDiff, refBase) {
  const a = Number(ask || 0);
  const d = Number(prodDiff || 0);
  const b = Number(refBase || 0);
  if (a > 0 && b > 0 && d > b * 0.55 && a > b * 1.55 && Math.abs(a - d - b) < b * 0.05) {
    return d;
  }
  if (a > 0 && b > 0 && a > b * 1.55) return a - b;
  return a;
}

export function extractTerminalQuoteMap(raw) {
  const data = raw?.payload || raw?.data || raw?.rates || raw || {};
  const hbProds = data.himanshuBullion?.products || [];
  const mosunProds = data.mosunBullion?.products || [];
  const mr = data.mosunBullion?.rates || {};
  const ibjaSum = data.ibjaBullion?.summary || data.ibja?.summary || {};
  const findProd = (list, fn) => list.find((p) => fn(`${p.name || ''} ${p.displayName || ''}`.toLowerCase()));

  const mcxGold = Number(mr.mcx_gold || data.mcx_gold || 0);
  const mcxSilver = Number(mr.mcx_silver || data.mcx_silver || 0);

  const pHbGold995 = findProd(hbProds, (n) => n.includes('995') && !n.includes('tds'));
  const pHbSilver = findProd(hbProds, (n) => n.includes('peti') || n.includes('999.9'));
  const pHbChorsa = findProd(hbProds, (n) => n.includes('chorsa') && !n.includes('tds'));

  const pSjRtgs = findProd(mosunProds, (n) => (n.includes('99.50') || n.includes('रेडी स्टॉक')) && n.includes('rtgs'));
  const pSjAgCash = findProd(mosunProds, (n) => n.includes('silver bank') && !n.includes('rtgs'));

  return {
    HB: {
      gold995: Number(pHbGold995?.ask || data.buyRates?.gold_995 || 0),
      gold916: Number(data.buyRates?.gold_22k_10g || 0),
      silverPeti: Number(pHbSilver?.ask || data.buyRates?.silver_1kg || 0),
      silverChorsa: Number(pHbChorsa?.ask || data.buyRates?.silver_chorsa_1kg || 0),
    },
    MOSUN: {
      gold995: Number(mr.gold_995_cash_ask || mr.gold_995_ask || 0),
      gold995_rtgs: sanitizeMosunAsk(mr.gold_995_rtgs_ask, pSjRtgs?.diff, mcxGold),
      gold916: Number(mr.gold_22k_10g_ask || 0),
      silverPeti: sanitizeMosunAsk(mr.silver_bank_cash_ask, pSjAgCash?.diff, mcxSilver),
      silverPeti_rtgs: Number(mr.silver_bank_rtgs_ask || 0),
    },
    IBJA: {
      gold24k: Number(ibjaSum.gold_999_10g_gst || ibjaSum.gold_999_10g || 0),
      gold995: Number(ibjaSum.gold_995_10g_gst || ibjaSum.gold_995_10g || 0),
      gold916: Number(ibjaSum.gold_916_10g_gst || ibjaSum.gold_916_10g || 0),
      silverPeti: Number(ibjaSum.silver_999_1kg_gst || ibjaSum.silver_999_1kg || 0),
    },
  };
}

export async function runAlertEvaluationCycle() {
  const alertsRes = await pool.query(
    'SELECT * FROM price_alerts WHERE is_active = TRUE AND triggered_at IS NULL LIMIT 200'
  );
  if (!alertsRes.rows.length) return { checked: 0, triggered: 0 };

  const res = await fetch(UPSTREAM_LATEST_URL, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) return { checked: alertsRes.rows.length, triggered: 0 };
  const raw = await res.json();
  const quotes = extractTerminalQuoteMap(raw);

  let triggered = 0;
  for (const al of alertsRes.rows) {
    const liveAsk = Number(quotes[al.terminal]?.[al.metal_key] || 0);
    const target = Number(al.target_ask || 0);
    if (!(liveAsk > 0) || !(target > 0)) continue;

    const hit = al.condition === 'BELOW' ? liveAsk <= target : liveAsk >= target;
    if (!hit) continue;

    triggered += 1;
    await pool.query(
      'UPDATE price_alerts SET triggered_at = NOW(), is_active = FALSE WHERE id = $1',
      [al.id]
    );

    const deskName = al.terminal === 'MOSUN' ? 'Sujangarh' : al.terminal === 'IBJA' ? 'IBJA' : 'Jodhpur';
    await pool.query(
      `INSERT INTO admin_notices (user_id, title, message, severity)
       VALUES ($1, $2, $3, 'GOLD')`,
      [
        al.user_id,
        `Target Alert: ${deskName} ${al.metal_key}`,
        `${al.metal_key} hit ₹${Math.round(liveAsk).toLocaleString('en-IN')} (${al.condition} ₹${Math.round(target).toLocaleString('en-IN')}).`,
      ]
    );

    const whRes = await pool.query(
      "SELECT id, target_url, secret_hmac FROM webhooks WHERE user_id = $1 AND is_active = TRUE AND event_filter = 'PRICE_ALERT'",
      [al.user_id]
    );
    for (const wh of whRes.rows) {
      try {
        const bodyStr = JSON.stringify({
          event: 'PRICE_ALERT',
          terminal: al.terminal,
          metalKey: al.metal_key,
          condition: al.condition,
          targetAsk: target,
          liveAsk,
          triggeredAt: new Date().toISOString(),
        });
        const sig = crypto.createHmac('sha256', wh.secret_hmac).update(bodyStr).digest('hex');
        const whResp = await fetch(wh.target_url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Didwana-Signature': sig,
          },
          body: bodyStr,
          signal: AbortSignal.timeout(8000),
        });
        await pool.query('UPDATE webhooks SET last_status = $1 WHERE id = $2', [whResp.status, wh.id]);
      } catch {
        await pool.query('UPDATE webhooks SET last_status = 599 WHERE id = $1', [wh.id]).catch(() => {});
      }
    }
  }

  return { checked: alertsRes.rows.length, triggered };
}

export function startAlertWorker(intervalMs = 60000) {
  const timer = setInterval(() => {
    runAlertEvaluationCycle().catch((err) => {
      console.error('Alert worker tick error:', err.message);
    });
  }, intervalMs);
  timer.unref?.();
  return timer;
}
