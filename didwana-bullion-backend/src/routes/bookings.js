import crypto from 'node:crypto';
import { Router } from 'express';
import { DEFAULT_SITE_CONFIG, logAudit, pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function generateBookingRef() {
  const code = crypto.randomInt(100000, 999999);
  return `DB-${code}`;
}

async function getLockDeskConfig() {
  const cfgRes = await pool.query(
    "SELECT value FROM site_settings WHERE key = 'global_config' LIMIT 1"
  );
  return { ...DEFAULT_SITE_CONFIG, ...(cfgRes.rows[0]?.value || {}) };
}

// List authenticated user's rate-lock bookings
router.get('/', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM trade_bookings WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
      [req.user.sub]
    );
    return res.json({ bookings: result.rows });
  } catch {
    return res.status(500).json({ error: 'Unable to load bookings.' });
  }
});

// Create a validated rate-lock booking request with margin & hold expiry
router.post('/', requireAuth, async (req, res) => {
  try {
    const cfg = await getLockDeskConfig();
    if (cfg.enableBookings === false || cfg.maintenanceMode) {
      return res.status(403).json({ error: 'Trade lock desk is currently paused by showroom admin.' });
    }

    const {
      terminal,
      metalKey,
      metalName,
      qtyGrams,
      lockedRate,
      totalInr,
      side = 'BUY',
      settlementMode = 'RTGS',
      notes = '',
    } = req.body || {};

    const qty = Number(qtyGrams);
    const rate = Number(lockedRate);
    const total = Number(totalInr);
    if (!terminal || !metalKey || !metalName || !(qty > 0) || !(rate > 0) || !(total > 0)) {
      return res.status(400).json({ error: 'Valid product, quantity, and locked rate are required.' });
    }

    const minG = Math.max(0.1, Number(cfg.minLockGrams || 5));
    const maxG = Math.max(minG, Number(cfg.maxLockGrams || 5000));
    if (qty < minG || qty > maxG) {
      return res.status(400).json({ error: `Quantity must be between ${minG}g and ${maxG}g.` });
    }

    const normSide = String(side).toUpperCase() === 'SELL' ? 'SELL' : 'BUY';
    const mode = ['RTGS', 'CASH', 'SHOWROOM'].includes(String(settlementMode).toUpperCase())
      ? String(settlementMode).toUpperCase()
      : 'RTGS';
    const marginPct = Math.max(0, Math.min(100, Number(cfg.lockMarginPercent ?? 5)));
    const marginInr = Math.round(total * (marginPct / 100));
    const holdMinutes = Math.max(2, Math.min(180, Number(cfg.lockWindowMinutes || 15)));
    const expiresAt = new Date(Date.now() + holdMinutes * 60 * 1000).toISOString();
    const bookingRef = generateBookingRef();

    const result = await pool.query(
      `INSERT INTO trade_bookings
         (booking_ref, user_id, terminal, metal_key, metal_name, qty_grams, locked_rate, total_inr, side, margin_percent, margin_inr, expires_at, settlement_mode, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      [
        bookingRef,
        req.user.sub,
        String(terminal).slice(0, 20),
        String(metalKey).slice(0, 40),
        String(metalName).slice(0, 100),
        qty,
        rate,
        total,
        normSide,
        marginPct,
        marginInr,
        expiresAt,
        mode,
        String(notes || '').slice(0, 400),
      ]
    );

    await logAudit(
      req.user.sub,
      'TRADE_BOOKING_CREATED',
      req.ip,
      `${bookingRef} • ${normSide} ${metalName} ${qty}g @ ₹${rate}`
    );

    return res.status(201).json({ booking: result.rows[0] });
  } catch (err) {
    console.error('Create booking error:', err.message);
    return res.status(500).json({ error: 'Unable to submit booking request.' });
  }
});

// Attach RTGS / NEFT / UPI UTR payment reference to an active lock slip
router.patch('/:id/utr', requireAuth, async (req, res) => {
  try {
    const cleanUtr = String(req.body?.utrRef || '').trim().slice(0, 64);
    if (cleanUtr.length < 6) {
      return res.status(400).json({ error: 'Enter a valid UTR / transaction reference (6+ chars).' });
    }
    const result = await pool.query(
      `UPDATE trade_bookings
       SET utr_ref = $1, updated_at = NOW()
       WHERE id = $2 AND user_id = $3 AND status IN ('PENDING', 'CONFIRMED')
       RETURNING *`,
      [cleanUtr, req.params.id, req.user.sub]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: 'Active lock slip not found.' });
    }
    await logAudit(
      req.user.sub,
      'TRADE_BOOKING_UTR',
      req.ip,
      `${result.rows[0].booking_ref} UTR: ${cleanUtr}`
    );
    return res.json({ booking: result.rows[0] });
  } catch {
    return res.status(500).json({ error: 'Unable to save payment reference.' });
  }
});

// Allow customer to cancel a PENDING rate-lock slip before admin confirmation
router.patch('/:id/cancel', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE trade_bookings
       SET status = 'CANCELLED', updated_at = NOW()
       WHERE id = $1 AND user_id = $2 AND status = 'PENDING'
       RETURNING *`,
      [req.params.id, req.user.sub]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: 'Only PENDING lock slips can be cancelled.' });
    }
    await logAudit(
      req.user.sub,
      'TRADE_BOOKING_CANCELLED',
      req.ip,
      `Customer cancelled ${result.rows[0].booking_ref}`
    );
    return res.json({ booking: result.rows[0] });
  } catch {
    return res.status(500).json({ error: 'Unable to cancel booking.' });
  }
});

// Personal Bullion Holdings / Vault Ledger
router.get('/holdings', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM vault_holdings WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100',
      [req.user.sub]
    );
    return res.json({ holdings: result.rows });
  } catch {
    return res.status(500).json({ error: 'Unable to load vault holdings.' });
  }
});

router.post('/holdings', requireAuth, async (req, res) => {
  try {
    const { metalType, label, qtyGrams, buyRate, boughtAt } = req.body || {};
    const qty = Number(qtyGrams);
    const rate = Number(buyRate);
    if (!metalType || !label || !(qty > 0) || !(rate > 0)) {
      return res.status(400).json({ error: 'Valid metal type, label, quantity, and buy rate are required.' });
    }
    const result = await pool.query(
      `INSERT INTO vault_holdings (user_id, metal_type, label, qty_grams, buy_rate, bought_at)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6::date, CURRENT_DATE))
       RETURNING *`,
      [
        req.user.sub,
        String(metalType).slice(0, 24),
        String(label).slice(0, 120),
        qty,
        rate,
        boughtAt || null,
      ]
    );
    return res.status(201).json({ holding: result.rows[0] });
  } catch {
    return res.status(500).json({ error: 'Unable to save holding.' });
  }
});

router.delete('/holdings/:id', requireAuth, async (req, res) => {
  try {
    await pool.query('DELETE FROM vault_holdings WHERE id = $1 AND user_id = $2', [
      req.params.id,
      req.user.sub,
    ]);
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Unable to remove holding.' });
  }
});

export default router;
