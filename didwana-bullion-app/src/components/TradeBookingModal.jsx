import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock3, Lock, MessageCircle, Receipt, ShieldCheck } from 'lucide-react';
import { APP_INFO } from '../config/constants';
import { bookingsApi } from '../services/api';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { LuxurySelect } from './ui/LuxurySelect';
import { ShimmerButton } from './ui/ShimmerButton';

function fmtINR(num) {
  const n = Number(num);
  return Number.isFinite(n) && n > 0 ? `₹${Math.round(n).toLocaleString('en-IN')}` : '--';
}

const STATUS_STYLE = {
  PENDING: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  CONFIRMED: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  SETTLED: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  CANCELLED: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
};

export function TradeBookingModal({ open, onClose, rates, preset, siteConfig }) {
  const [view, setView] = useState('new'); // 'new' | 'history'
  const [terminal, setTerminal] = useState(preset?.terminal || 'HB');
  const [metalKey, setMetalKey] = useState(preset?.metalKey || 'gold995');
  const [qtyGrams, setQtyGrams] = useState('10');
  const [settlementMode, setSettlementMode] = useState('RTGS');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdSlip, setCreatedSlip] = useState(null);
  const [errMsg, setErrMsg] = useState('');
  const [bookings, setBookings] = useState([]);

  useEffect(() => {
    if (!open) return;
    if (preset?.terminal) setTerminal(preset.terminal === 'COMPARE' ? 'HB' : preset.terminal);
    if (preset?.metalKey) setMetalKey(preset.metalKey);
    if (preset?.metalKey?.includes('rtgs')) setSettlementMode('RTGS');
    setCreatedSlip(null);
    setErrMsg('');
    bookingsApi
      .list()
      .then((res) => setBookings(res.bookings || []))
      .catch(() => {});
  }, [open, preset]);

  const termList = rates?.[terminal]?.list || [];
  const selectedProd = useMemo(
    () => termList.find((p) => p.key === metalKey) || termList[0] || { key: 'gold995', name: 'Gold 995', unit: '10g', ask: 0 },
    [termList, metalKey]
  );

  const isKg = String(selectedProd?.unit || '').toLowerCase().includes('kg');
  const lockedRate = Number(selectedProd?.ask || selectedProd?.bid || preset?.customAsk || 0);
  const qtyNum = Math.max(0, Number(qtyGrams) || 0);
  const perGram = lockedRate > 0 ? lockedRate / (isKg ? 1000 : 10) : 0;
  const totalInr = Math.round(perGram * qtyNum);

  const termLabel = terminal === 'HB' ? 'Jodhpur' : terminal === 'MOSUN' ? 'Sujangarh' : 'IBJA';
  const whatsappNumber = String(
    siteConfig?.whatsappNumber || APP_INFO.whatsappPhone || '919351214851'
  ).replace(/\D/g, '');

  const buildWhatsAppLink = (slip) => {
    const msg =
      `*Didwana Bullion — Rate Lock Request*\n` +
      `Slip Ref: *${slip.booking_ref}*\n` +
      `Desk: ${slip.terminal === 'MOSUN' ? 'Sujangarh' : slip.terminal === 'IBJA' ? 'IBJA' : 'Jodhpur'}\n` +
      `Product: ${slip.metal_name}\n` +
      `Quantity: ${slip.qty_grams}g\n` +
      `Locked Rate: ${fmtINR(slip.locked_rate)}\n` +
      `Est. Value: *${fmtINR(slip.total_inr)}* (${slip.settlement_mode})\n` +
      `${slip.notes ? `Note: ${slip.notes}\n` : ''}` +
      `Please confirm this booking at New Monika Jewellers.`;
    return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(msg)}`;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!(qtyNum > 0) || !(lockedRate > 0)) {
      setErrMsg('Live rate unavailable or invalid quantity.');
      return;
    }
    setSubmitting(true);
    setErrMsg('');
    try {
      const res = await bookingsApi.create({
        terminal,
        metalKey: selectedProd.key,
        metalName: selectedProd.name,
        qtyGrams: qtyNum,
        lockedRate,
        totalInr,
        settlementMode,
        notes: notes.trim(),
      });
      if (res?.booking) {
        setCreatedSlip(res.booking);
        setBookings((prev) => [res.booking, ...prev.filter((b) => b.booking_ref !== res.booking.booking_ref)]);
      }
    } catch (err) {
      setErrMsg(err.message || 'Unable to submit booking.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetModal open={open} onClose={onClose} title="Deal & Rate-Lock Desk" icon={Lock}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#3D2E1A] bg-[#0B0907] p-1 text-xs font-bold">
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

        {view === 'new' ? (
          createdSlip ? (
            <div className="space-y-3 rounded-2xl border border-emerald-500/40 bg-emerald-950/20 p-4 text-xs">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                <CheckCircle2 className="h-5 w-5" />
                Rate Lock Submitted • {createdSlip.booking_ref}
              </div>
              <div className="space-y-1.5 text-zinc-200 border-t border-white/10 pt-2">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Product</span>
                  <span className="font-bold">{createdSlip.metal_name} ({termLabel})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Quantity</span>
                  <span className="font-mono-price font-bold">{createdSlip.qty_grams} g</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Quoted Rate</span>
                  <span className="font-mono-price font-bold">{fmtINR(createdSlip.locked_rate)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Total Value ({createdSlip.settlement_mode})</span>
                  <span className="font-mono-price text-sm font-extrabold text-[#E5C158]">
                    {fmtINR(createdSlip.total_inr)}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <a
                  href={buildWhatsAppLink(createdSlip)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-[#148A14] py-2.5 font-bold text-white"
                >
                  <MessageCircle className="h-4 w-4" />
                  WhatsApp Desk
                </a>
                <button
                  type="button"
                  onClick={() => setCreatedSlip(null)}
                  className="rounded-xl border border-[#3D2E1A] bg-[#0B0907] py-2.5 font-bold text-[#E5C158]"
                >
                  Book Another
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'HB', label: 'Jodhpur' },
                  { id: 'MOSUN', label: 'Sujangarh' },
                  { id: 'IBJA', label: 'IBJA' },
                ].map((tItem) => (
                  <button
                    key={tItem.id}
                    type="button"
                    onClick={() => setTerminal(tItem.id)}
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
                onChange={setMetalKey}
                options={termList.map((p) => ({
                  value: p.key,
                  label: p.name,
                  hint: `${fmtINR(p.ask || p.bid)} • ${p.unit}`,
                }))}
              />

              <div>
                <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  <span>Quantity (Grams)</span>
                  <span className="text-[#E5C158]">Presets</span>
                </div>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {(isKg ? ['100', '500', '1000', '5000'] : ['10', '25', '50', '100']).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQtyGrams(q)}
                      className={`rounded-lg border px-2.5 py-1 font-mono-price text-[11px] font-bold ${
                        qtyGrams === q
                          ? 'border-[#E5C158] bg-[#E5C158]/20 text-[#E5C158]'
                          : 'border-white/10 bg-[#0B0907] text-zinc-300'
                      }`}
                    >
                      {q === '1000' ? '1 KG' : q === '5000' ? '5 KG' : `${q}g`}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={qtyGrams}
                  onChange={(e) => setQtyGrams(e.target.value)}
                  className="font-mono-price w-full rounded-xl border border-[#D4AF37]/30 bg-[#0B0907] px-3.5 py-2.5 text-sm font-bold text-white focus:border-[#D4AF37] focus:outline-none"
                />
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
                placeholder="Optional delivery note (e.g. evening pickup)"
                className="w-full rounded-xl border border-white/10 bg-[#0B0907] px-3 py-2 text-xs text-white placeholder-zinc-500"
              />

              <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#0B0907] p-3.5 space-y-1">
                <div className="flex justify-between text-zinc-400">
                  <span>Live Locked Ask ({selectedProd?.unit})</span>
                  <span className="font-mono-price font-bold text-white">{fmtINR(lockedRate)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-white/10">
                  <span className="font-bold text-zinc-200">Estimated Deal Value</span>
                  <span className="font-mono-price text-base font-extrabold text-[#E5C158]">
                    {fmtINR(totalInr)}
                  </span>
                </div>
              </div>

              {errMsg && <div className="text-rose-400">{errMsg}</div>}

              <ShimmerButton type="submit" disabled={submitting} className="w-full">
                {submitting ? 'Submitting Deal...' : 'Lock Indicative Rate Now'}
              </ShimmerButton>
            </form>
          )
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto text-xs">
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
                      {b.booking_ref}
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
                    <span>{b.metal_name} ({b.qty_grams}g)</span>
                    <span className="font-mono-price">{fmtINR(b.total_inr)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-zinc-500">
                    <span className="flex items-center gap-1">
                      <Clock3 className="h-3 w-3" />
                      {new Date(b.created_at).toLocaleString('en-IN')} • {b.settlement_mode}
                    </span>
                    <a
                      href={buildWhatsAppLink(b)}
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-emerald-400"
                    >
                      WhatsApp →
                    </a>
                  </div>
                  {b.admin_note && (
                    <div className="flex items-center gap-1 rounded-lg bg-[#15100B] px-2 py-1 text-[10px] text-amber-300">
                      <ShieldCheck className="h-3 w-3 shrink-0" />
                      {b.admin_note}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </BottomSheetModal>
  );
}
