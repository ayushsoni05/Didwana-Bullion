import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock3,
  Landmark,
  Lock,
  MessageCircle,
  Receipt,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { APP_INFO } from '../config/constants';
import { bookingsApi } from '../services/api';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { LuxurySelect } from './ui/LuxurySelect';
import { ShimmerButton } from './ui/ShimmerButton';

function fmtINR(num) {
  const n = Number(num);
  return Number.isFinite(n) && n > 0 ? `₹${Math.round(n).toLocaleString('en-IN')}` : '--';
}

function fmtCountdown(expiresIso, nowMs) {
  if (!expiresIso) return '';
  const diff = Math.floor((new Date(expiresIso).getTime() - nowMs) / 1000);
  if (diff <= 0) return 'Hold Expired';
  const mins = Math.floor(diff / 60);
  const secs = diff % 60;
  return `Hold: ${mins}m ${String(secs).padStart(2, '0')}s`;
}

const STATUS_STYLE = {
  PENDING: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  CONFIRMED: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  SETTLED: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  CANCELLED: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
};

export function TradeBookingModal({ open, onClose, rates, preset, siteConfig, onOpenBankDetails }) {
  const [view, setView] = useState('new'); // 'new' | 'history'
  const [side, setSide] = useState('BUY'); // 'BUY' (Ask) | 'SELL' (Bid)
  const [terminal, setTerminal] = useState(preset?.terminal || 'HB');
  const [metalKey, setMetalKey] = useState(preset?.metalKey || 'gold995');
  const [qtyInput, setQtyInput] = useState('10');
  const [qtyUnit, setQtyUnit] = useState('g'); // 'g' | 'tola' | 'kg'
  const [settlementMode, setSettlementMode] = useState('RTGS');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdSlip, setCreatedSlip] = useState(null);
  const [errMsg, setErrMsg] = useState('');
  const [bookings, setBookings] = useState([]);
  const [utrInputs, setUtrInputs] = useState({});
  const [busyId, setBusyId] = useState('');

  // 45s Quote Freeze Timer & Clock
  const quoteSecondsMax = Math.max(15, Number(siteConfig?.lockQuoteSeconds || 45));
  const [frozenQuote, setFrozenQuote] = useState({ ask: 0, bid: 0, capturedAt: 0 });
  const [nowMs, setNowMs] = useState(() => Date.now());

  const termList = useMemo(() => rates?.[terminal]?.list || [], [rates, terminal]);
  const selectedProd = useMemo(
    () =>
      termList.find((p) => p.key === metalKey) ||
      termList[0] || { key: 'gold995', name: 'Gold 995', unit: '10g', ask: 0, bid: 0 },
    [termList, metalKey]
  );

  const captureLiveQuote = (prodObj = selectedProd, fallbackAsk = 0) => {
    const curAsk = Number(prodObj?.ask || prodObj?.bid || fallbackAsk || 0);
    const curBid = Number(prodObj?.bid || prodObj?.ask || fallbackAsk || 0);
    setFrozenQuote({ ask: curAsk, bid: curBid, capturedAt: Date.now() });
    setNowMs(Date.now());
  };

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => {
      const nextTerm = preset?.terminal
        ? preset.terminal === 'COMPARE'
          ? 'HB'
          : preset.terminal
        : 'HB';
      const nextMetal = preset?.metalKey || 'gold995';
      setTerminal(nextTerm);
      setMetalKey(nextMetal);
      if (nextMetal.includes('rtgs')) setSettlementMode('RTGS');
      setCreatedSlip(null);
      setErrMsg('');
      const list = rates?.[nextTerm]?.list || [];
      const prod = list.find((p) => p.key === nextMetal) || list[0];
      captureLiveQuote(prod, preset?.customAsk);
      bookingsApi
        .list()
        .then((res) => setBookings(res.bookings || []))
        .catch(() => {});
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, preset]);

  useEffect(() => {
    if (!open) return undefined;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [open]);

  const quoteElapsedSec = frozenQuote.capturedAt
    ? Math.floor((nowMs - frozenQuote.capturedAt) / 1000)
    : quoteSecondsMax;
  const quoteRemainingSec = Math.max(0, quoteSecondsMax - quoteElapsedSec);
  const quoteExpired = quoteRemainingSec <= 0;

  const isKg = String(selectedProd?.unit || '').toLowerCase().includes('kg');
  const lockedRate = side === 'SELL' ? frozenQuote.bid || frozenQuote.ask : frozenQuote.ask;
  const rawQty = Math.max(0, Number(qtyInput) || 0);
  const qtyGrams =
    qtyUnit === 'kg' ? rawQty * 1000 : qtyUnit === 'tola' ? rawQty * 11.664 : rawQty;
  const perGram = lockedRate > 0 ? lockedRate / (isKg ? 1000 : 10) : 0;
  const totalInr = Math.round(perGram * qtyGrams);

  const minGrams = Math.max(0.1, Number(siteConfig?.minLockGrams || 5));
  const maxGrams = Math.max(minGrams, Number(siteConfig?.maxLockGrams || 5000));
  const marginPct = Math.max(0, Math.min(100, Number(siteConfig?.lockMarginPercent ?? 5)));
  const marginInr = Math.round(totalInr * (marginPct / 100));
  const balanceInr = Math.max(0, totalInr - marginInr);

  const termLabel = terminal === 'HB' ? 'Jodhpur' : terminal === 'MOSUN' ? 'Sujangarh' : 'IBJA';
  const whatsappNumber = String(
    siteConfig?.whatsappNumber || APP_INFO.whatsappPhone || '919351214851'
  ).replace(/\D/g, '');

  const buildWhatsAppLink = (slip) => {
    const msg =
      `*Didwana Bullion — Rate Lock Slip*\n` +
      `Ref: *${slip.booking_ref}* (${slip.side || 'BUY'})\n` +
      `Desk: ${slip.terminal === 'MOSUN' ? 'Sujangarh' : slip.terminal === 'IBJA' ? 'IBJA' : 'Jodhpur'}\n` +
      `Product: ${slip.metal_name}\n` +
      `Qty: ${Number(slip.qty_grams).toFixed(2)}g\n` +
      `Locked Rate: ${fmtINR(slip.locked_rate)}\n` +
      `Deal Total: *${fmtINR(slip.total_inr)}* (${slip.settlement_mode})\n` +
      `${slip.margin_inr ? `Token Margin (${slip.margin_percent || 5}%): ${fmtINR(slip.margin_inr)}\n` : ''}` +
      `${slip.utr_ref ? `Payment UTR: *${slip.utr_ref}*\n` : ''}` +
      `${slip.notes ? `Note: ${slip.notes}\n` : ''}` +
      `Please confirm this lock at New Monika Jewellers.`;
    return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(msg)}`;
  };

  const handleTerminalOrMetalChange = (nextTerm, nextMetal) => {
    setTerminal(nextTerm);
    setMetalKey(nextMetal);
    const list = rates?.[nextTerm]?.list || [];
    const prod = list.find((p) => p.key === nextMetal) || list[0];
    captureLiveQuote(prod);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (quoteExpired) {
      setErrMsg('Quote hold expired. Tap Refresh Live Quote first.');
      return;
    }
    if (!(lockedRate > 0) || qtyGrams < minGrams || qtyGrams > maxGrams) {
      setErrMsg(`Quantity must be between ${minGrams}g and ${maxGrams}g with active quote.`);
      return;
    }
    setSubmitting(true);
    setErrMsg('');
    try {
      const res = await bookingsApi.create(
        {
          terminal,
          metalKey: selectedProd.key,
          metalName: selectedProd.name,
          qtyGrams: Number(qtyGrams.toFixed(3)),
          lockedRate,
          totalInr,
          side,
          settlementMode,
          notes: notes.trim(),
        },
        siteConfig
      );
      if (res?.booking) {
        setCreatedSlip(res.booking);
        setBookings((prev) => [
          res.booking,
          ...prev.filter((b) => b.booking_ref !== res.booking.booking_ref),
        ]);
      }
    } catch (err) {
      setErrMsg(err.message || 'Unable to submit booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveUtr = async (slipId) => {
    const val = String(utrInputs[slipId] || '').trim();
    if (val.length < 6) {
      setErrMsg('Enter valid UTR / UPI reference (minimum 6 characters).');
      return;
    }
    setBusyId(slipId);
    setErrMsg('');
    try {
      const res = await bookingsApi.submitUtr(slipId, val);
      if (res?.booking) {
        setBookings((prev) => prev.map((b) => (b.id === slipId ? res.booking : b)));
        if (createdSlip?.id === slipId) setCreatedSlip(res.booking);
      }
    } catch (err) {
      setErrMsg(err.message || 'Unable to save UTR reference.');
    } finally {
      setBusyId('');
    }
  };

  const handleCancelSlip = async (slipId) => {
    setBusyId(slipId);
    setErrMsg('');
    try {
      const res = await bookingsApi.cancel(slipId);
      if (res?.booking) {
        setBookings((prev) => prev.map((b) => (b.id === slipId ? res.booking : b)));
        if (createdSlip?.id === slipId) setCreatedSlip(res.booking);
      }
    } catch (err) {
      setErrMsg(err.message || 'Could not cancel booking.');
    } finally {
      setBusyId('');
    }
  };

  const renderSlipSettlement = (slip) => {
    const holdLabel = fmtCountdown(slip.expires_at, nowMs);
    const active = slip.status === 'PENDING' || slip.status === 'CONFIRMED';
    return (
      <div className="space-y-2 border-t border-white/10 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
          {holdLabel && (
            <span className="inline-flex items-center gap-1 rounded bg-[#D4AF37]/15 px-2 py-0.5 font-mono-price font-bold text-[#E5C158]">
              <Clock3 className="h-3 w-3" />
              {holdLabel}
            </span>
          )}
          {slip.margin_inr > 0 && (
            <span className="text-zinc-300">
              Token Margin ({slip.margin_percent || marginPct}%):{' '}
              <strong className="font-mono-price text-[#E5C158]">{fmtINR(slip.margin_inr)}</strong>
            </span>
          )}
        </div>

        {slip.utr_ref && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono-price text-[11px] text-emerald-300">
            UTR Saved: <strong>{slip.utr_ref}</strong>
          </div>
        )}

        {active && (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={utrInputs[slip.id] ?? slip.utr_ref ?? ''}
              onChange={(e) => setUtrInputs({ ...utrInputs, [slip.id]: e.target.value })}
              placeholder="Enter 12-digit RTGS / UPI UTR"
              className="font-mono-price flex-1 rounded-lg border border-white/15 bg-[#15100B] px-2.5 py-1.5 text-[11px] text-white"
            />
            <button
              type="button"
              disabled={busyId === slip.id}
              onClick={() => handleSaveUtr(slip.id)}
              className="rounded-lg bg-[#D4AF37] px-2.5 py-1.5 text-[10px] font-extrabold text-[#0B0907]"
            >
              Save UTR
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {active && onOpenBankDetails && (
            <button
              type="button"
              onClick={onOpenBankDetails}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/40 bg-[#15100B] px-2.5 py-1.5 text-[10px] font-bold text-[#E5C158]"
            >
              <Landmark className="h-3 w-3" />
              Pay / UPI QR
            </button>
          )}
          <a
            href={buildWhatsAppLink(slip)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-[#148A14] px-2.5 py-1.5 text-[10px] font-bold text-white"
          >
            <MessageCircle className="h-3 w-3" />
            WhatsApp
          </a>
          {slip.status === 'PENDING' && (
            <button
              type="button"
              disabled={busyId === slip.id}
              onClick={() => handleCancelSlip(slip.id)}
              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-500/40 px-2 py-1.5 text-[10px] font-bold text-rose-400"
            >
              <XCircle className="h-3 w-3" />
              Cancel
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <BottomSheetModal open={open} onClose={onClose} title="Institutional Rate-Lock Desk" icon={Lock}>
      <div className="space-y-3.5 text-xs">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#3D2E1A] bg-[#0B0907] p-1 font-bold">
          <button
            type="button"
            onClick={() => setView('new')}
            className={`rounded-lg py-2 transition ${
              view === 'new' ? 'bg-gradient-to-r from-[#E5C158] to-[#C69749] text-[#0B0907]' : 'text-zinc-400'
            }`}
          >
            Lock New Rate
          </button>
          <button
            type="button"
            onClick={() => setView('history')}
            className={`rounded-lg py-2 transition ${
              view === 'history' ? 'bg-gradient-to-r from-[#E5C158] to-[#C69749] text-[#0B0907]' : 'text-zinc-400'
            }`}
          >
            My Slips ({bookings.length})
          </button>
        </div>

        {errMsg && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-rose-300">
            {errMsg}
          </div>
        )}

        {view === 'new' ? (
          createdSlip ? (
            <div className="space-y-3 rounded-2xl border border-emerald-500/40 bg-emerald-950/20 p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-bold text-emerald-400 text-sm">
                  <CheckCircle2 className="h-5 w-5" />
                  Rate Locked • {createdSlip.booking_ref}
                </span>
                <span className="rounded bg-[#D4AF37]/20 px-2 py-0.5 text-[10px] font-bold text-[#E5C158]">
                  {createdSlip.side || 'BUY'}
                </span>
              </div>
              <div className="space-y-1 text-zinc-200 border-t border-white/10 pt-2">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Contract</span>
                  <span className="font-bold">{createdSlip.metal_name} ({termLabel})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Quantity &amp; Rate</span>
                  <span className="font-mono-price font-bold">
                    {createdSlip.qty_grams}g @ {fmtINR(createdSlip.locked_rate)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Deal Value ({createdSlip.settlement_mode})</span>
                  <span className="font-mono-price text-sm font-extrabold text-[#E5C158]">
                    {fmtINR(createdSlip.total_inr)}
                  </span>
                </div>
              </div>
              {renderSlipSettlement(createdSlip)}
              <button
                type="button"
                onClick={() => {
                  setCreatedSlip(null);
                  captureLiveQuote();
                }}
                className="w-full rounded-xl border border-[#3D2E1A] bg-[#0B0907] py-2.5 font-bold text-[#E5C158]"
              >
                + Lock Another Trade
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              {/* 45s Quote Freeze Timer Bar */}
              <div className="rounded-xl border border-[#3D2E1A] bg-[#0B0907] p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span className={quoteExpired ? 'text-rose-400' : 'text-[#E5C158]'}>
                    {quoteExpired
                      ? 'Quote Freeze Expired — Refresh Rate'
                      : `Live Quote Frozen: ${quoteRemainingSec}s`}
                  </span>
                  <button
                    type="button"
                    onClick={() => captureLiveQuote()}
                    className="inline-flex items-center gap-1 rounded border border-[#D4AF37]/40 px-2 py-0.5 text-[10px] text-[#E5C158]"
                  >
                    <RefreshCw className="h-2.5 w-2.5" />
                    Refresh Quote
                  </button>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full transition-all duration-1000 ${
                      quoteExpired ? 'bg-rose-500' : 'bg-gradient-to-r from-[#D4AF37] to-[#148A14]'
                    }`}
                    style={{ width: `${Math.round((quoteRemainingSec / quoteSecondsMax) * 100)}%` }}
                  />
                </div>
              </div>

              {/* Buy / Sell Direction */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSide('BUY')}
                  className={`rounded-xl py-2 font-extrabold border transition ${
                    side === 'BUY'
                      ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                      : 'border-white/10 bg-[#0B0907] text-zinc-400'
                  }`}
                >
                  BUY @ ASK ({fmtINR(frozenQuote.ask)})
                </button>
                <button
                  type="button"
                  onClick={() => setSide('SELL')}
                  className={`rounded-xl py-2 font-extrabold border transition ${
                    side === 'SELL'
                      ? 'border-rose-500 bg-rose-500/20 text-rose-300'
                      : 'border-white/10 bg-[#0B0907] text-zinc-400'
                  }`}
                >
                  SELL @ BID ({fmtINR(frozenQuote.bid || frozenQuote.ask)})
                </button>
              </div>

              {/* Desk Switcher */}
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'HB', label: 'Jodhpur' },
                  { id: 'MOSUN', label: 'Sujangarh' },
                  { id: 'IBJA', label: 'IBJA' },
                ].map((tItem) => (
                  <button
                    key={tItem.id}
                    type="button"
                    onClick={() => handleTerminalOrMetalChange(tItem.id, metalKey)}
                    className={`rounded-xl py-2 font-bold transition ${
                      terminal === tItem.id
                        ? 'bg-gradient-to-r from-[#E6CB94] to-[#C9A452] text-[#0B0907]'
                        : 'border border-white/10 text-zinc-400'
                    }`}
                  >
                    {tItem.label}
                  </button>
                ))}
              </div>

              <LuxurySelect
                label="Bullion Contract"
                value={selectedProd?.key || metalKey}
                onChange={(val) => handleTerminalOrMetalChange(terminal, val)}
                options={termList.map((p) => ({
                  value: p.key,
                  label: p.name,
                  hint: `${fmtINR(p.ask || p.bid)} • ${p.unit}`,
                }))}
              />

              {/* Quantity + Unit (g / tola / kg) */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase text-zinc-400">
                  <span>Quantity ({qtyGrams.toFixed(2)}g)</span>
                  <span>Limit: {minGrams}g – {maxGrams}g</span>
                </div>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {[
                    { lbl: '10g', val: '10', u: 'g' },
                    { lbl: '1 Tola', val: '1', u: 'tola' },
                    { lbl: '50g', val: '50', u: 'g' },
                    { lbl: '100g', val: '100', u: 'g' },
                    { lbl: '1 KG', val: '1', u: 'kg' },
                  ].map((p) => (
                    <button
                      key={p.lbl}
                      type="button"
                      onClick={() => {
                        setQtyInput(p.val);
                        setQtyUnit(p.u);
                      }}
                      className={`rounded-lg border px-2.5 py-1 font-mono-price text-[10px] font-bold ${
                        qtyInput === p.val && qtyUnit === p.u
                          ? 'border-[#E5C158] bg-[#E5C158]/20 text-[#E5C158]'
                          : 'border-white/10 bg-[#0B0907] text-zinc-300'
                      }`}
                    >
                      {p.lbl}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min="0.1"
                    step="0.01"
                    value={qtyInput}
                    onChange={(e) => setQtyInput(e.target.value)}
                    className="font-mono-price col-span-2 rounded-xl border border-[#D4AF37]/30 bg-[#0B0907] px-3 py-2 text-sm font-bold text-white"
                  />
                  <select
                    value={qtyUnit}
                    onChange={(e) => setQtyUnit(e.target.value)}
                    className="rounded-xl border border-white/15 bg-[#0B0907] px-2 py-2 font-bold text-[#E5C158]"
                  >
                    <option value="g">Grams</option>
                    <option value="tola">Tola</option>
                    <option value="kg">KG</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {['RTGS', 'CASH', 'SHOWROOM'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSettlementMode(m)}
                    className={`rounded-xl py-2 font-bold ${
                      settlementMode === m
                        ? 'border border-[#D4AF37] bg-[#D4AF37]/20 text-[#E5C158]'
                        : 'border border-white/10 bg-[#0B0907] text-zinc-400'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional pickup / delivery remark"
                className="w-full rounded-xl border border-white/10 bg-[#0B0907] px-3 py-2 text-xs text-white placeholder-zinc-500"
              />

              {/* Total & Advance Margin Summary */}
              <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#0B0907] p-3.5 space-y-1">
                <div className="flex justify-between text-zinc-400">
                  <span>Frozen {side} Rate ({selectedProd?.unit})</span>
                  <span className="font-mono-price font-bold text-white">{fmtINR(lockedRate)}</span>
                </div>
                <div className="flex justify-between text-zinc-400">
                  <span>Total Deal Value ({qtyGrams.toFixed(2)}g)</span>
                  <span className="font-mono-price font-extrabold text-[#E5C158]">{fmtINR(totalInr)}</span>
                </div>
                <div className="flex justify-between border-t border-white/10 pt-1 text-[11px]">
                  <span className="text-emerald-400 font-semibold">Token Advance ({marginPct}%)</span>
                  <span className="font-mono-price font-bold text-emerald-400">{fmtINR(marginInr)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>Balance on Delivery / RTGS</span>
                  <span className="font-mono-price">{fmtINR(balanceInr)}</span>
                </div>
              </div>

              <ShimmerButton type="submit" disabled={submitting || quoteExpired} className="w-full">
                {quoteExpired
                  ? 'Quote Expired — Tap Refresh Quote'
                  : submitting
                  ? 'Locking Rate...'
                  : `Lock ${side} @ ${fmtINR(lockedRate)}`}
              </ShimmerButton>
            </form>
          )
        ) : (
          <div className="max-h-96 space-y-2.5 overflow-y-auto">
            {bookings.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#0B0907] p-6 text-center text-zinc-400">
                No rate-lock slips submitted yet.
              </div>
            ) : (
              bookings.map((b) => (
                <div
                  key={b.id || b.booking_ref}
                  className="rounded-2xl border border-[#3D2E1A] bg-[#0B0907] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-price font-bold text-[#E5C158]">
                      <Receipt className="mr-1 inline h-3.5 w-3.5" />
                      {b.booking_ref} • {b.side || 'BUY'}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                        STATUS_STYLE[b.status] || STATUS_STYLE.PENDING
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <div className="flex justify-between text-zinc-200 font-semibold">
                    <span>{b.metal_name} ({Number(b.qty_grams).toFixed(2)}g)</span>
                    <span className="font-mono-price">{fmtINR(b.total_inr)}</span>
                  </div>
                  <div className="text-[10px] text-zinc-500">
                    {new Date(b.created_at).toLocaleString('en-IN')} • {b.settlement_mode} @ {fmtINR(b.locked_rate)}
                  </div>
                  {b.admin_note && (
                    <div className="flex items-center gap-1 rounded-lg bg-[#15100B] px-2 py-1 text-[10px] text-amber-300">
                      <ShieldCheck className="h-3 w-3 shrink-0" />
                      {b.admin_note}
                    </div>
                  )}
                  {renderSlipSettlement(b)}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </BottomSheetModal>
  );
}
