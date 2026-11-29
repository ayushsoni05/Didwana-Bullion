import crypto from 'node:crypto';
import { Router } from 'express';
import { logAudit, pool } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function generateBookingRef() {
  const code = crypto.randomInt(100000, 999999);
  return `DB-${code}`;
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

// Create a live rate-lock booking request
router.post('/', requireAuth, async (req, res) => {
  try {
    const {
      terminal,
      metalKey,
      metalName,
      qtyGrams,
      lockedRate,
      totalInr,
      settlementMode = 'RTGS',
      notes = '',
    } = req.body || {};

    const qty = Number(qtyGrams);
    const rate = Number(lockedRate);
    const total = Number(totalInr);
    if (!terminal || !metalKey || !metalName || !(qty > 0) || !(rate > 0) || !(total > 0)) {
      return res.status(400).json({ error: 'Valid product, quantity, and locked rate are required.' });
    }

    const mode = ['RTGS', 'CASH', 'SHOWROOM'].includes(String(settlementMode).toUpperCase())
      ? String(settlementMode).toUpperCase()
      : 'RTGS';
    const bookingRef = generateBookingRef();

    const result = await pool.query(
      `INSERT INTO trade_bookings
         (booking_ref, user_id, terminal, metal_key, metal_name, qty_grams, locked_rate, total_inr, settlement_mode, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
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
        mode,
        String(notes || '').slice(0, 400),
      ]
    );

    await logAudit(
      req.user.sub,
      'TRADE_BOOKING_CREATED',
      req.ip,
      `${bookingRef} • ${metalName} ${qty}g @ ₹${rate}`
    );

    return res.status(201).json({ booking: result.rows[0] });
  } catch (err) {
    console.error('Create booking error:', err.message);
    return res.status(500).json({ error: 'Unable to submit booking request.' });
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
