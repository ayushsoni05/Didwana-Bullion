import React, { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Plus, Trash2, TrendingDown, TrendingUp, Vault } from 'lucide-react';
import { holdingsApi } from '../services/api';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { LuxurySelect } from './ui/LuxurySelect';

function fmtINR(num, masked = false) {
  if (masked) return '₹ ••••••';
  const n = Number(num);
  return Number.isFinite(n) ? `₹${Math.round(n).toLocaleString('en-IN')}` : '--';
}

const METAL_TYPES = [
  { value: 'GOLD_995', label: 'Gold 24K (995/999)', unit: '10g' },
  { value: 'GOLD_916', label: 'Gold 22K (916 HUID)', unit: '10g' },
  { value: 'SILVER_999', label: 'Silver Fine (1 KG)', unit: '1KG' },
];

export function VaultModal({ open, onClose, rates, privacyMask = false, onTogglePrivacy }) {
  const [holdings, setHoldings] = useState([]);
  const [metalType, setMetalType] = useState('GOLD_995');
  const [label, setLabel] = useState('');
  const [qtyGrams, setQtyGrams] = useState('10');
  const [buyRate, setBuyRate] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    holdingsApi
      .list()
      .then((res) => setHoldings(res.holdings || []))
      .catch(() => {});
  }, [open]);

  const liveRatesMap = useMemo(() => {
    const g995 =
      rates?.HB?.items?.gold995?.ask ||
      rates?.MOSUN?.items?.gold995_rtgs?.ask ||
      rates?.IBJA?.items?.gold995?.ask ||
      0;
    const g916 =
      rates?.HB?.items?.gold916?.ask ||
      rates?.MOSUN?.items?.gold916?.ask ||
      (g995 ? g995 * 0.916 : 0);
    const s999 =
      rates?.HB?.items?.silverPeti?.ask ||
      rates?.MOSUN?.items?.silverPeti_rtgs?.ask ||
      rates?.IBJA?.items?.silverPeti?.ask ||
      0;
    return { GOLD_995: g995, GOLD_916: g916, SILVER_999: s999 };
  }, [rates]);

  const portfolio = useMemo(() => {
    const rows = holdings.map((h) => {
      const qty = Number(h.qty_grams || 0);
      const bRate = Number(h.buy_rate || 0);
      const divisor = h.metal_type === 'SILVER_999' ? 1000 : 10;
      const curRate = liveRatesMap[h.metal_type] || 0;
      const costVal = (bRate / divisor) * qty;
      const curVal = curRate ? (curRate / divisor) * qty : costVal;
      const pnl = curVal - costVal;
      return { ...h, costVal, curVal, pnl };
    });
    const totalCost = rows.reduce((sum, r) => sum + r.costVal, 0);
    const totalCurrent = rows.reduce((sum, r) => sum + r.curVal, 0);
    const netPnl = totalCurrent - totalCost;
    const pct = totalCost > 0 ? (netPnl / totalCost) * 100 : 0;
    return { rows, totalCost, totalCurrent, netPnl, pct };
  }, [holdings, liveRatesMap]);

  const handleAdd = async (e) => {
    e.preventDefault();
    const qty = Number(qtyGrams);
    const rate = Number(buyRate || liveRatesMap[metalType] || 0);
    if (!(qty > 0) || !(rate > 0)) return;
    setSaving(true);
    try {
      const res = await holdingsApi.create({
        metalType,
        label: label.trim() || METAL_TYPES.find((m) => m.value === metalType)?.label || metalType,
        qtyGrams: qty,
        buyRate: rate,
      });
      if (res?.holding) {
        setHoldings((prev) => [res.holding, ...prev]);
        setLabel('');
        setBuyRate('');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (id) => {
    await holdingsApi.remove(id).catch(() => {});
    setHoldings((prev) => prev.filter((h) => h.id !== id));
  };

  return (
    <BottomSheetModal open={open} onClose={onClose} title="My Bullion Vault (Khata)" icon={Vault}>
      <div className="space-y-4 text-xs">
        {/* Live Portfolio Card */}
        <div className="rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-br from-[#1C140B] to-[#0B0907] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#E5C158]">
              Live Vault Valuation
            </span>
            <button
              type="button"
              onClick={onTogglePrivacy}
              className="flex items-center gap-1 rounded-lg border border-white/10 px-2 py-0.5 text-[10px] text-zinc-300"
            >
              {privacyMask ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
              {privacyMask ? 'Hidden' : 'Hide ₹'}
            </button>
          </div>
          <div className="font-mono-price text-2xl font-extrabold text-white">
            {fmtINR(portfolio.totalCurrent, privacyMask)}
          </div>
          <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[11px]">
            <span className="text-zinc-400">
              Invested: {fmtINR(portfolio.totalCost, privacyMask)}
            </span>
            <span
              className={`inline-flex items-center gap-1 font-mono-price font-bold ${
                portfolio.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {portfolio.netPnl >= 0 ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              )}
              {privacyMask
                ? '••••'
                : `${portfolio.netPnl >= 0 ? '+' : ''}${fmtINR(portfolio.netPnl)} (${portfolio.pct.toFixed(1)}%)`}
            </span>
          </div>
        </div>

        {/* Add Stock Form */}
        <form
          onSubmit={handleAdd}
          className="rounded-2xl border border-white/10 bg-[#0B0907] p-3.5 space-y-2.5"
        >
          <LuxurySelect
            label="Metal Asset"
            value={metalType}
            onChange={setMetalType}
            options={METAL_TYPES.map((m) => ({
              value: m.value,
              label: m.label,
              hint: `Live ${fmtINR(liveRatesMap[m.value])}/${m.unit}`,
            }))}
          />
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Note / Coin / Bar name (e.g. 10g 995 Coin)"
            className="w-full rounded-xl border border-white/10 bg-[#15100B] px-3 py-2 text-xs text-white placeholder-zinc-500"
          />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[10px] text-zinc-400">Weight (Grams)</label>
              <input
                type="number"
                step="0.1"
                value={qtyGrams}
                onChange={(e) => setQtyGrams(e.target.value)}
                className="font-mono-price w-full rounded-xl border border-white/10 bg-[#15100B] px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[10px] text-zinc-400">
                Buy Rate ({metalType === 'SILVER_999' ? '1KG' : '10g'})
              </label>
              <input
                type="number"
                value={buyRate}
                onChange={(e) => setBuyRate(e.target.value)}
                placeholder={String(Math.round(liveRatesMap[metalType] || 0))}
                className="font-mono-price w-full rounded-xl border border-white/10 bg-[#15100B] px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#E5C158] to-[#C69749] py-2.5 text-xs font-extrabold text-[#0B0907]"
          >
            <Plus className="h-4 w-4" />
            Add to Vault Khata
          </button>
        </form>

        {/* Holdings List */}
        <div className="max-h-56 space-y-2 overflow-y-auto">
          {portfolio.rows.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0907] px-3 py-2.5"
            >
              <div className="min-w-0 pr-2">
                <div className="truncate font-bold text-[#E5C158]">{h.label}</div>
                <div className="text-[10px] text-zinc-400">
                  {h.qty_grams}g @ {fmtINR(h.buy_rate, privacyMask)}
                </div>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <div className="text-right">
                  <div className="font-mono-price font-bold text-white">
                    {fmtINR(h.curVal, privacyMask)}
                  </div>
                  <div
                    className={`font-mono-price text-[10px] font-bold ${
                      h.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {privacyMask ? '••••' : `${h.pnl >= 0 ? '+' : ''}${fmtINR(h.pnl)}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemove(h.id)}
                  className="text-zinc-500 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </BottomSheetModal>
  );
}
