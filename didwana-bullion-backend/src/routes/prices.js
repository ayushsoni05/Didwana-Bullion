import { Router } from 'express';

const router = Router();

const YAHOO_BASE = 'https://query1.finance.yahoo.com/v8/finance/chart';
const RANGE_CONFIG = {
  '1d': { yahooRange: '2d', interval: '15m', ttlMs: 5 * 60 * 1000 },
  '1w': { yahooRange: '10d', interval: '1h', ttlMs: 15 * 60 * 1000 },
  '1m': { yahooRange: '1mo', interval: '1d', ttlMs: 60 * 60 * 1000 },
  '1y': { yahooRange: '1y', interval: '1d', ttlMs: 60 * 60 * 1000 },
};

const cache = new Map();

async function fetchYahooSeries(symbol, yahooRange, interval) {
  const url = `${YAHOO_BASE}/${encodeURIComponent(symbol)}?range=${encodeURIComponent(yahooRange)}&interval=${encodeURIComponent(interval)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; DidwanaBullion/1.0)' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`Yahoo ${symbol} HTTP ${res.status}`);
  const json = await res.json();
  const result = json?.chart?.result?.[0];
  const timestamps = result?.timestamp || [];
  const closes = result?.indicators?.quote?.[0]?.close || [];
  return timestamps
    .map((ts, idx) => ({ ts: Number(ts) * 1000, close: Number(closes[idx]) }))
    .filter((pt) => Number.isFinite(pt.ts) && Number.isFinite(pt.close) && pt.close > 0);
}

function buildDailyFxLookup(fxPoints) {
  const byDay = new Map();
  let lastValid = 0;
  for (const pt of fxPoints) {
    const dayKey = new Date(pt.ts).toISOString().slice(0, 10);
    byDay.set(dayKey, pt.close);
    lastValid = pt.close;
  }
  return { byDay, fallbackFx: lastValid || 85 };
}

function lookupNearestFx(tsMs, fxPoints, fxLookup) {
  const dayKey = new Date(tsMs).toISOString().slice(0, 10);
  if (fxLookup.byDay.has(dayKey)) return fxLookup.byDay.get(dayKey);
  let best = fxLookup.fallbackFx;
  for (let i = fxPoints.length - 1; i >= 0; i -= 1) {
    if (fxPoints[i].ts <= tsMs) {
      best = fxPoints[i].close;
      break;
    }
  }
  return best;
}

router.get('/history', async (req, res) => {
  const range = String(req.query.range || '1d').toLowerCase();
  const cfg = RANGE_CONFIG[range] || RANGE_CONFIG['1d'];
  const normRange = RANGE_CONFIG[range] ? range : '1d';

  const cached = cache.get(normRange);
  if (cached && Date.now() - cached.savedAt < cfg.ttlMs) {
    return res.json(cached.payload);
  }

  try {
    const [goldPts, silverPts, fxPts] = await Promise.all([
      fetchYahooSeries('GC=F', cfg.yahooRange, cfg.interval),
      fetchYahooSeries('SI=F', cfg.yahooRange, cfg.interval),
      fetchYahooSeries('INR=X', cfg.yahooRange, cfg.interval === '15m' || cfg.interval === '1h' ? '1h' : '1d'),
    ]);

    const fxLookup = buildDailyFxLookup(fxPts);
    const silverByKey = new Map();
    for (const s of silverPts) {
      const k = normRange === '1m' || normRange === '1y'
        ? new Date(s.ts).toISOString().slice(0, 10)
        : Math.round(s.ts / (15 * 60 * 1000));
      silverByKey.set(k, s.close);
    }

    let lastSilver = silverPts[silverPts.length - 1]?.close || 40;
    let combined = goldPts.map((g) => {
      const k = normRange === '1m' || normRange === '1y'
        ? new Date(g.ts).toISOString().slice(0, 10)
        : Math.round(g.ts / (15 * 60 * 1000));
      const xagUsd = silverByKey.get(k) || lastSilver;
      lastSilver = xagUsd;
      const usdInr = lookupNearestFx(g.ts, fxPts, fxLookup);
      const rawGold10g = Math.round(((g.close * usdInr) / 31.1035) * 10);
      const rawSilver1kg = Math.round(((xagUsd * usdInr) / 31.1035) * 1000);
      return {
        t: new Date(g.ts).toISOString(),
        xauUsd: Number(g.close.toFixed(2)),
        xagUsd: Number(xagUsd.toFixed(2)),
        usdInr: Number(usdInr.toFixed(2)),
        rawGold10g,
        rawSilver1kg,
      };
    });

    if (normRange === '1d' && combined.length > 0) {
      const lastTs = new Date(combined[combined.length - 1].t).getTime();
      const cutoff = lastTs - 24 * 60 * 60 * 1000;
      const trimmed = combined.filter((p) => new Date(p.t).getTime() >= cutoff);
      combined = trimmed.length >= 8 ? trimmed : combined.slice(-24);
    } else if (normRange === '1w' && combined.length > 0) {
      const lastTs = new Date(combined[combined.length - 1].t).getTime();
      const cutoff = lastTs - 7 * 24 * 60 * 60 * 1000;
      const trimmed = combined.filter((p) => new Date(p.t).getTime() >= cutoff);
      if (trimmed.length >= 10) combined = trimmed;
    }

    const payload = {
      success: true,
      source: 'yahoo-finance',
      currency: 'inr',
      range: normRange,
      chart: combined,
    };

    cache.set(normRange, { savedAt: Date.now(), payload });
    return res.json(payload);
  } catch (err) {
    if (cached?.payload) {
      return res.json(cached.payload);
    }
    return res.status(502).json({ error: err.message || 'Unable to fetch historical bullion feed.' });
  }
});

export default router;
