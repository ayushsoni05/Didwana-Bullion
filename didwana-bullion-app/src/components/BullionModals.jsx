import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  Calculator,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Landmark,
  Lock,
  MessageCircle,
  Plus,
  QrCode,
  Sparkles,
  Trash2,
} from 'lucide-react';
import QRCode from 'qrcode';
import { LocalNotifications } from '@capacitor/local-notifications';
import { APP_INFO } from '../config/constants';
import { getMarketTimers } from '../config/i18n';
import { BottomSheetModal } from './ui/BottomSheetModal';
import { LuxurySelect } from './ui/LuxurySelect';
import { ShimmerButton } from './ui/ShimmerButton';

function formatINR(num) {
  if (!Number.isFinite(Number(num)) || Number(num) <= 0) return '—';
  return `₹${Math.round(Number(num)).toLocaleString('en-IN')}`;
}

export function CalculatorModal({ open, onClose, rates, preset, onBookDeal, siteConfig }) {
  const [calcMode, setCalcMode] = useState('BULLION'); // 'BULLION' | 'JEWELLERY'
  const [terminal, setTerminal] = useState(preset?.terminal || 'HB');
  const [metalKey, setMetalKey] = useState(preset?.metalKey || 'gold995');
  const [weight, setWeight] = useState('10');
  const [weightUnit, setWeightUnit] = useState('g'); // 'g' | 'tola' | 'kg'
  const [includeGst, setIncludeGst] = useState(true);

  // Jewellery & Tunch Estimator fields
  const [stoneLessGrams, setStoneLessGrams] = useState('0');
  const [tunchPct, setTunchPct] = useState('91.6');
  const [makingType, setMakingType] = useState('PER_GM'); // 'PER_GM' | 'PERCENT'
  const [makingVal, setMakingVal] = useState('550');
  const [wastagePct, setWastagePct] = useState('0');
  const [oldWeightGrams, setOldWeightGrams] = useState('0');
  const [oldTunchPct, setOldTunchPct] = useState('91.6');

  useEffect(() => {
    const t = setTimeout(() => {
      if (preset?.terminal) setTerminal(preset.terminal === 'COMPARE' ? 'HB' : preset.terminal);
      if (preset?.metalKey) setMetalKey(preset.metalKey);
    }, 0);
    return () => clearTimeout(t);
  }, [preset]);

  const termList = useMemo(() => rates?.[terminal]?.list || [], [rates, terminal]);
  const selectedProd = useMemo(
    () => termList.find((p) => p.key === metalKey) || termList[0] || { name: 'Gold 995', unit: '10g' },
    [termList, metalKey]
  );

  const liveAsk = selectedProd?.ask || selectedProd?.bid || preset?.customAsk || 0;
  const baseUnitGrams = String(selectedProd?.unit || '').toLowerCase().includes('kg') ? 1000 : 10;
  const rawWeight = Math.max(0, Number(weight) || 0);
  const weightInGrams =
    weightUnit === 'kg' ? rawWeight * 1000 : weightUnit === 'tola' ? rawWeight * 11.664 : rawWeight;
  const baseTotal = liveAsk > 0 ? (liveAsk / baseUnitGrams) * weightInGrams : 0;
  const gstAmount = includeGst ? baseTotal * 0.03 : 0;
  const grandTotal = baseTotal + gstAmount;

  // Jewellery & Tunch calculation based on pure 24K base rate per gram
  const pureGold10gAsk =
    rates?.[terminal]?.items?.gold995?.ask ||
    rates?.HB?.items?.gold995?.ask ||
    liveAsk ||
    0;
  const pureGold10gBid =
    rates?.[terminal]?.items?.gold995?.bid ||
    rates?.HB?.items?.gold995?.bid ||
    pureGold10gAsk * 0.99;

  const grossWt = Math.max(0, Number(weight) || 0);
  const stoneWt = Math.max(0, Math.min(grossWt, Number(stoneLessGrams) || 0));
  const netWt = Math.max(0, grossWt - stoneWt);
  const cleanTunch = Math.max(0, Math.min(100, Number(tunchPct) || 0));
  const wastageWt = netWt * (Math.max(0, Number(wastagePct) || 0) / 100);
  const fineGoldGrams = (netWt + wastageWt) * (cleanTunch / 100);
  const fineRatePerGm = pureGold10gAsk / 10;
  const metalCost = fineGoldGrams * fineRatePerGm;
  const makingCost =
    makingType === 'PER_GM'
      ? netWt * Math.max(0, Number(makingVal) || 0)
      : metalCost * (Math.max(0, Number(makingVal) || 0) / 100);
  const jewSubTotal = metalCost + makingCost;
  const jewGst = includeGst ? jewSubTotal * 0.03 : 0;
  const oldCredit =
    Math.max(0, Number(oldWeightGrams) || 0) *
    (Math.max(0, Math.min(100, Number(oldTunchPct) || 0)) / 100) *
    (pureGold10gBid / 10);
  const jewNetPayable = Math.max(0, jewSubTotal + jewGst - oldCredit);

  const whatsappNumber = String(
    siteConfig?.whatsappNumber || APP_INFO.whatsappPhone || '919351214851'
  ).replace(/\D/g, '');

  const jewellerySlipText =
    `*Didwana Bullion — Jewellery & Tunch Estimate*\n` +
    `Gross: ${grossWt.toFixed(2)}g | Net: ${netWt.toFixed(2)}g\n` +
    `Tunch: ${cleanTunch}% (Fine: ${fineGoldGrams.toFixed(3)}g)\n` +
    `Gold Value: ${formatINR(metalCost)}\n` +
    `Making: ${formatINR(makingCost)}\n` +
    `${includeGst ? `GST (3%): ${formatINR(jewGst)}\n` : ''}` +
    `${oldCredit > 0 ? `Old Gold Less: -${formatINR(oldCredit)}\n` : ''}` +
    `*Net Payable: ${formatINR(jewNetPayable)}*`;

  return (
    <BottomSheetModal open={open} onClose={onClose} title="Showroom & Tunch Calculator" icon={Calculator}>
      <div className="space-y-4">
        {/* Calculator Mode Toggle */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#3D2E1A] bg-[#0B0907] p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setCalcMode('BULLION')}
            className={`rounded-lg py-2 transition ${
              calcMode === 'BULLION'
                ? 'bg-gradient-to-r from-[#E5C158] to-[#C69749] text-[#0B0907]'
                : 'text-zinc-400'
            }`}
          >
            Bullion Costing
          </button>
          <button
            type="button"
            onClick={() => setCalcMode('JEWELLERY')}
            className={`rounded-lg py-2 transition ${
              calcMode === 'JEWELLERY'
                ? 'bg-gradient-to-r from-[#E5C158] to-[#C69749] text-[#0B0907]'
                : 'text-zinc-400'
            }`}
          >
            Jewellery &amp; Tunch
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'HB', label: 'Jodhpur' },
            { id: 'MOSUN', label: 'Sujangarh' },
            { id: 'IBJA', label: 'IBJA' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTerminal(t.id)}
              className={`rounded-xl py-2 text-xs font-bold transition ${
                terminal === t.id
                  ? 'bg-gradient-to-r from-[#E6CB94] to-[#C9A452] text-[#0B0907]'
                  : 'border border-zinc-200 dark:border-white/10 text-zinc-500'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {calcMode === 'BULLION' ? (
          <>
            <LuxurySelect
              label="Bullion Product"
              value={selectedProd?.key || metalKey}
              onChange={setMetalKey}
              options={termList.map((p) => ({
                value: p.key,
                label: p.name,
                hint: `${p.tag} • ${p.unit}`,
              }))}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">
                  Quantity
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  className="font-mono-price w-full rounded-xl border border-zinc-200 dark:border-[#D4AF37]/30 bg-zinc-50 dark:bg-[#0B0907] px-3.5 py-2.5 text-sm font-bold text-zinc-900 dark:text-zinc-100 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <LuxurySelect
                label="Weight Unit"
                value={weightUnit}
                onChange={setWeightUnit}
                options={[
                  { value: 'g', label: 'Grams (g)' },
                  { value: 'tola', label: 'Tola (11.664g)' },
                  { value: 'kg', label: 'Kilogram (KG)' },
                ]}
              />
            </div>

            <label className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-white/10 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-zinc-700 dark:text-zinc-300">Include 3% GST</span>
              <input
                type="checkbox"
                checked={includeGst}
                onChange={(e) => setIncludeGst(e.target.checked)}
                className="h-4 w-4 accent-[#D4AF37]"
              />
            </label>

            <div className="rounded-2xl border border-[#D4AF37]/30 bg-zinc-50 dark:bg-[#0B0907] p-4 space-y-1.5">
              <div className="flex justify-between text-xs text-zinc-500">
                <span>Live Ask ({selectedProd?.unit})</span>
                <span className="font-mono-price font-bold text-zinc-900 dark:text-zinc-100">
                  {formatINR(liveAsk)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-zinc-500">
                <span>Base ({weightInGrams.toFixed(2)}g)</span>
                <span className="font-mono-price font-bold text-zinc-900 dark:text-zinc-100">
                  {formatINR(baseTotal)}
                </span>
              </div>
              {includeGst && (
                <div className="flex justify-between text-xs text-zinc-500">
                  <span>GST (3%)</span>
                  <span className="font-mono-price font-bold text-zinc-900 dark:text-zinc-100">
                    {formatINR(gstAmount)}
                  </span>
                </div>
              )}
              <div className="mt-2 border-t border-zinc-200 dark:border-white/10 pt-2.5 flex items-baseline justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#9A7422] dark:text-[#D4AF37]">
                  Estimated Quote
                </span>
                <span className="font-mono-price text-2xl font-extrabold text-zinc-900 dark:text-[#E6CB94]">
                  {formatINR(grandTotal)}
                </span>
              </div>
            </div>

            {onBookDeal && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onBookDeal({
                    terminal,
                    metalKey: selectedProd?.key || metalKey,
                    customAsk: liveAsk,
                  });
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E5C158] to-[#C69749] py-3 text-xs font-extrabold uppercase tracking-wider text-[#0B0907]"
              >
                <Lock className="h-3.5 w-3.5" />
                Lock / Book This Rate →
              </button>
            )}
          </>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-zinc-400">
                  Gross Weight (g)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  className="font-mono-price w-full rounded-xl border border-[#D4AF37]/30 bg-[#0B0907] px-3 py-2 font-bold text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-zinc-400">
                  Stone Less (g)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={stoneLessGrams}
                  onChange={(e) => setStoneLessGrams(e.target.value)}
                  className="font-mono-price w-full rounded-xl border border-white/10 bg-[#0B0907] px-3 py-2 font-bold text-white"
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase text-zinc-400">
                <span>Purity / Tunch %</span>
                <span className="text-[#E5C158]">Fine: {fineGoldGrams.toFixed(3)}g</span>
              </div>
              <div className="mb-2 flex flex-wrap gap-1">
                {[
                  { label: '24K (99.5%)', v: '99.5' },
                  { label: '22K (916)', v: '91.6' },
                  { label: '20K (833)', v: '83.3' },
                  { label: '18K (750)', v: '75.0' },
                  { label: '14K (585)', v: '58.5' },
                ].map((presetOpt) => (
                  <button
                    key={presetOpt.v}
                    type="button"
                    onClick={() => setTunchPct(presetOpt.v)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
                      tunchPct === presetOpt.v
                        ? 'bg-[#E5C158] text-[#0B0907]'
                        : 'border border-white/10 bg-[#0B0907] text-zinc-300'
                    }`}
                  >
                    {presetOpt.label}
                  </button>
                ))}
              </div>
              <input
                type="number"
                step="0.1"
                value={tunchPct}
                onChange={(e) => setTunchPct(e.target.value)}
                className="font-mono-price w-full rounded-xl border border-white/10 bg-[#0B0907] px-3 py-2 font-bold text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase text-zinc-400">
                  <span>Making Charge</span>
                  <button
                    type="button"
                    onClick={() => setMakingType(makingType === 'PER_GM' ? 'PERCENT' : 'PER_GM')}
                    className="text-[#E5C158] underline"
                  >
                    {makingType === 'PER_GM' ? '₹ / gm' : '% of Gold'}
                  </button>
                </div>
                <input
                  type="number"
                  step="1"
                  value={makingVal}
                  onChange={(e) => setMakingVal(e.target.value)}
                  className="font-mono-price w-full rounded-xl border border-white/10 bg-[#0B0907] px-3 py-2 font-bold text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-zinc-400">
                  Wastage %
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={wastagePct}
                  onChange={(e) => setWastagePct(e.target.value)}
                  className="font-mono-price w-full rounded-xl border border-white/10 bg-[#0B0907] px-3 py-2 font-bold text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-zinc-400">
                  Old Gold Exchange (g)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={oldWeightGrams}
                  onChange={(e) => setOldWeightGrams(e.target.value)}
                  className="font-mono-price w-full rounded-xl border border-white/10 bg-[#0B0907] px-3 py-2 font-bold text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-bold uppercase text-zinc-400">
                  Old Gold Tunch %
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={oldTunchPct}
                  onChange={(e) => setOldTunchPct(e.target.value)}
                  className="font-mono-price w-full rounded-xl border border-white/10 bg-[#0B0907] px-3 py-2 font-bold text-white"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#0B0907] p-3.5 space-y-1">
              <div className="flex justify-between text-zinc-400">
                <span>Gold Value ({fineGoldGrams.toFixed(3)}g Fine)</span>
                <span className="font-mono-price text-white">{formatINR(metalCost)}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Making ({makingType === 'PER_GM' ? `₹${makingVal}/g` : `${makingVal}%`})</span>
                <span className="font-mono-price text-white">{formatINR(makingCost)}</span>
              </div>
              {includeGst && (
                <div className="flex justify-between text-zinc-400">
                  <span>GST (3%)</span>
                  <span className="font-mono-price text-white">{formatINR(jewGst)}</span>
                </div>
              )}
              {oldCredit > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Old Gold Exchange Credit</span>
                  <span className="font-mono-price">-{formatINR(oldCredit)}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-white/10 pt-2">
                <span className="font-bold uppercase text-[#D4AF37]">Net Jewellery Estimate</span>
                <span className="font-mono-price text-xl font-extrabold text-[#E6CB94]">
                  {formatINR(jewNetPayable)}
                </span>
              </div>
            </div>

            <a
              href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(jewellerySlipText)}`}
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#148A14] py-3 text-xs font-extrabold uppercase tracking-wider text-white"
            >
              <MessageCircle className="h-4 w-4" />
              Share Showroom Estimate Slip
            </a>
          </div>
        )}
      </div>
    </BottomSheetModal>
  );
}

export function PriceAlertsModal({
  open,
  onClose,
  alerts = [],
  onCreateAlert,
  onDeleteAlert,
  rates,
  preset,
}) {
  const [terminal, setTerminal] = useState(preset?.terminal || 'HB');
  const [metalKey, setMetalKey] = useState(preset?.metalKey || 'gold995');
  const [condition, setCondition] = useState('BELOW');
  const [targetAsk, setTargetAsk] = useState('');
  const [saving, setSaving] = useState(false);
  const [permState, setPermState] = useState('prompt');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      if (preset?.terminal) setTerminal(preset.terminal === 'COMPARE' ? 'HB' : preset.terminal);
      if (preset?.metalKey) setMetalKey(preset.metalKey);
      if (preset?.currentAsk) setTargetAsk(String(Math.round(preset.currentAsk)));
    }, 0);
    return () => clearTimeout(t);
  }, [preset]);

  useEffect(() => {
    if (!open) return;
    LocalNotifications.checkPermissions()
      .then((res) => setPermState(res.display || 'prompt'))
      .catch(() => setPermState('granted'));
  }, [open]);

  const termList = rates?.[terminal]?.list || [];
  const selectedProd = termList.find((p) => p.key === metalKey) || termList[0];
  const currentAsk = selectedProd?.ask || selectedProd?.bid || 0;

  const requestNotifPermission = async () => {
    try {
      const res = await LocalNotifications.requestPermissions();
      setPermState(res.display || 'prompt');
      return res.display === 'granted';
    } catch {
      return true;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!Number(targetAsk) || saving) {
      setErrorMsg('Enter a valid target Ask price.');
      return;
    }
    setSaving(true);
    try {
      if (permState !== 'granted') {
        await requestNotifPermission();
      }
      await onCreateAlert({
        terminal,
        metalKey: selectedProd?.key || metalKey,
        condition,
        targetAsk: Number(targetAsk),
      });
      setTargetAsk('');
    } catch (err) {
      setErrorMsg(err.message || 'Could not save alert.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheetModal open={open} onClose={onClose} title="Live Price Alerts" icon={Bell}>
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-2 text-xs">
          <span className="flex items-center gap-2 font-medium text-[#9A7422] dark:text-[#E6CB94]">
            <BellRing className="h-3.5 w-3.5 text-[#D4AF37]" />
            Notifications: {permState === 'granted' ? 'Enabled' : 'Permission Needed'}
          </span>
          {permState !== 'granted' && (
            <button
              type="button"
              onClick={requestNotifPermission}
              className="rounded-lg bg-[#D4AF37] px-2.5 py-1 text-[10px] font-bold text-[#0B0907]"
            >
              Allow
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {errorMsg && (
            <div className="rounded-xl bg-red-500/15 px-3 py-2 text-xs text-red-400">
              {errorMsg}
            </div>
          )}

          <LuxurySelect
            label="Mandi Terminal"
            value={terminal}
            onChange={setTerminal}
            options={[
              { value: 'HB', label: 'Jodhpur Rates' },
              { value: 'MOSUN', label: 'Sujangarh Rates' },
              { value: 'IBJA', label: 'IBJA Official' },
            ]}
          />

          <LuxurySelect
            label="Product"
            value={selectedProd?.key || metalKey}
            onChange={setMetalKey}
            options={termList.map((p) => ({
              value: p.key,
              label: p.name,
              hint: formatINR(p.ask || p.bid),
            }))}
          />

          <div className="grid grid-cols-2 gap-2.5">
            <LuxurySelect
              label="Trigger When"
              value={condition}
              onChange={setCondition}
              options={[
                { value: 'BELOW', label: 'Drops Below (≤)' },
                { value: 'ABOVE', label: 'Rises Above (≥)' },
              ]}
            />
            <div>
              <label className="mb-1 block text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">
                Target Ask (₹)
              </label>
              <input
                type="number"
                value={targetAsk}
                onChange={(e) => setTargetAsk(e.target.value)}
                placeholder={currentAsk ? String(Math.round(currentAsk)) : '129000'}
                className="font-mono-price w-full rounded-xl border border-zinc-200 dark:border-[#D4AF37]/30 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2.5 text-sm font-bold text-zinc-900 dark:text-zinc-100 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          </div>

          <ShimmerButton type="submit" disabled={saving} className="w-full">
            <Plus className="h-4 w-4" />
            {saving ? 'Saving Alert...' : 'Set Alert Target'}
          </ShimmerButton>
        </form>

        <div className="space-y-2 border-t border-zinc-200 dark:border-white/10 pt-3">
          <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">
            Active Alerts ({alerts.length})
          </div>
          {alerts.length === 0 ? (
            <p className="text-xs text-zinc-500">No active alerts yet.</p>
          ) : (
            alerts.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-bold text-[#9A7422] dark:text-[#E6CB94]">
                    {a.terminal === 'HB'
                      ? 'Jodhpur'
                      : a.terminal === 'MOSUN'
                      ? 'Sujangarh'
                      : 'IBJA'}{' '}
                    • {a.metal_key}
                  </span>
                  <div className="font-mono-price text-zinc-500">
                    {a.condition === 'BELOW' ? '≤' : '≥'} {formatINR(a.target_ask)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {a.triggered_at && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                  <button
                    type="button"
                    onClick={() => onDeleteAlert(a.id)}
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </BottomSheetModal>
  );
}

export function BankDetailsModal({ open, onClose, siteConfig }) {
  const [copiedKey, setCopiedKey] = useState('');
  const [upiQrUrl, setUpiQrUrl] = useState('');

  const contactPhone = siteConfig?.contactPhone || APP_INFO.contactPhone;
  const whatsappNumber = String(
    siteConfig?.whatsappNumber || APP_INFO.whatsappPhone || '919351214851'
  ).replace(/\D/g, '');
  const accountName = siteConfig?.bankAccountName || 'New Monika Jewellers';
  const branch = siteConfig?.bankBranch || 'Station Road, Didwana';
  const accountNo = siteConfig?.bankAccountNumber || '';
  const ifsc = siteConfig?.bankIfsc || '';
  const upiId = siteConfig?.bankUpiId || '';
  const timers = getMarketTimers();

  useEffect(() => {
    if (!open || !upiId) {
      const t = setTimeout(() => setUpiQrUrl(''), 0);
      return () => clearTimeout(t);
    }
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(accountName)}&cu=INR`;
    QRCode.toDataURL(upiUri, { width: 220, margin: 1, color: { dark: '#090909', light: '#F5F0E6' } })
      .then(setUpiQrUrl)
      .catch(() => setUpiQrUrl(''));
    return undefined;
  }, [open, upiId, accountName]);

  const copyText = async (key, val) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // Ignore clipboard failure on unsupported browsers
    }
  };

  return (
    <BottomSheetModal open={open} onClose={onClose} title="Bank Details & UPI Settlement" icon={Landmark}>
      <div className="space-y-3 text-xs">
        {/* Live RTGS & MCX Cutoff Timer Card */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-[#3D2E1A] bg-[#0B0907] p-2.5">
            <div className="flex items-center justify-between text-[9px] font-bold uppercase text-[#E5C158]">
              <span>RTGS Cutoff</span>
              <span className={timers.rtgsOpen ? 'text-emerald-400' : 'text-amber-400'}>
                {timers.rtgsOpen ? 'OPEN' : 'CLOSED'}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1 font-mono-price text-[11px] font-bold text-white">
              <Clock3 className="h-3 w-3 text-[#D4AF37]" />
              {timers.rtgsText}
            </div>
          </div>
          <div className="rounded-xl border border-[#3D2E1A] bg-[#0B0907] p-2.5">
            <div className="flex items-center justify-between text-[9px] font-bold uppercase text-[#E5C158]">
              <span>MCX Session</span>
              <span className={timers.mcxOpen ? 'text-emerald-400' : 'text-amber-400'}>
                {timers.mcxOpen ? 'LIVE' : 'CLOSED'}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1 font-mono-price text-[11px] font-bold text-white">
              <Sparkles className="h-3 w-3 text-[#D4AF37]" />
              {timers.mcxText}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#3D2E1A] bg-[#0B0907] p-4 space-y-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#E5C158]">
            New Monika Jewellers — Settlement Account
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
            <span className="text-zinc-400">Firm / Account Name</span>
            <span className="font-bold text-white text-right">{accountName}</span>
            <span className="text-zinc-400">Showroom Branch</span>
            <span className="font-semibold text-zinc-200 text-right">{branch}</span>
            <span className="text-zinc-400">RTGS / NEFT Desk</span>
            <span className="font-mono-price font-bold text-[#E5C158] text-right">{contactPhone}</span>
          </div>

          {(accountNo || ifsc || upiId) ? (
            <div className="mt-2 border-t border-[#3D2E1A] pt-2.5 space-y-2">
              {accountNo && (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] text-zinc-400">A/C Number</div>
                    <div className="font-mono-price font-bold text-white">{accountNo}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('ac', accountNo)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/40 px-2.5 py-1 text-[10px] font-bold text-[#E5C158]"
                  >
                    {copiedKey === 'ac' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === 'ac' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}

              {ifsc && (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] text-zinc-400">IFSC Code</div>
                    <div className="font-mono-price font-bold text-emerald-400">{ifsc}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('ifsc', ifsc)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/40 px-2.5 py-1 text-[10px] font-bold text-[#E5C158]"
                  >
                    {copiedKey === 'ifsc' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === 'ifsc' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}

              {upiId && (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] text-zinc-400">UPI ID</div>
                    <div className="font-mono-price font-bold text-[#E5C158]">{upiId}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText('upi', upiId)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/40 px-2.5 py-1 text-[10px] font-bold text-[#E5C158]"
                  >
                    {copiedKey === 'upi' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === 'upi' ? 'Copied' : 'Copy'}
                  </button>
                </div>
              )}

              {upiQrUrl && (
                <div className="mt-2 flex flex-col items-center rounded-xl border border-[#D4AF37]/30 bg-[#15100B] p-3">
                  <div className="mb-2 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#E5C158]">
                    <QrCode className="h-3.5 w-3.5" />
                    Scan to Pay via Any UPI App
                  </div>
                  <img src={upiQrUrl} alt="UPI QR Code" className="h-40 w-40 rounded-lg" />
                </div>
              )}
            </div>
          ) : (
            <p className="mt-2 border-t border-[#3D2E1A] pt-2 text-[11px] leading-relaxed text-zinc-400">
              For instant RTGS / NEFT / IMPS booking account credentials and advance margin receipts, tap WhatsApp Desk below or confirm directly on {contactPhone}.
            </p>
          )}
        </div>

        <a
          href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
            'Namaste Didwana Bullion Desk, please share current RTGS Bank Details for bullion booking.'
          )}`}
          target="_blank"
          rel="noreferrer"
          className="flex w-full items-center justify-center rounded-xl bg-[#148A14] py-3 text-xs font-extrabold uppercase tracking-wider text-white"
        >
          Request RTGS Details on WhatsApp
        </a>
      </div>
    </BottomSheetModal>
  );
}
