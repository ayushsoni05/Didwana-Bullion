import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { calibrateHistorySeries, pricesApi } from '../services/api';
import { LuxurySelect } from './ui/LuxurySelect';

const RANGES = ['LIVE', '1D', '1W', '1M', '1Y'];
const METALS = [
  { value: 'gold995', label: 'Gold 995 Ready (10g)', hint: '3% GST Jodhpur • Cash Sujangarh' },
  { value: 'gold995_rtgs', label: 'Gold 995 RTGS (10g)', hint: 'Sujangarh 99.50 RTGS vs Ready' },
  { value: 'gold916', label: '22K 916 HUID (10g)', hint: 'BIS Hallmark Jewellery Standard' },
  { value: 'silverPeti', label: 'Silver Bank Peti (1KG)', hint: 'Fine Silver 999 Bar' },
];

function scaleChartPrice(val, isSilver, unit) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (unit === '10g') return Math.round(n);
  const perGram = isSilver ? n / 1000 : n / 10;
  if (unit === '1g') return Math.round(perGram);
  if (unit === 'tola') return Math.round(perGram * 11.664);
  return Math.round(n);
}

function formatShortTime(iso, range) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  if (range === 'LIVE' || range === '1D') {
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  }
  if (range === '1W') {
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
    });
  }
  if (range === '1Y') {
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit' });
  }
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

export default function ChartsTab({
  rates,
  liveBuffer = [],
  initialRange = 'LIVE',
  onRangeChange,
  unit = '10g',
}) {
  const [range, setRange] = useState(initialRange);
  const [metal, setMetal] = useState('gold995');
  const [history, setHistory] = useState([]);
  const [feedSource, setFeedSource] = useState('');
  const [loading, setLoading] = useState(false);
  const [hoverIdx, setHoverIdx] = useState(null);
  const svgRef = useRef(null);

  const loadHistory = useCallback(async (r, forceRefresh = false) => {
    if (r === 'LIVE') return;
    const cacheKey = `db_chart_cache_${r}`;
    if (!forceRefresh) {
      try {
        const cached = JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
        if (cached?.chart?.length && Date.now() - cached.savedAt < 180000) {
          setHistory(cached.chart);
          setFeedSource(cached.source || '');
          return;
        }
      } catch {
        // Ignore storage errors
      }
    }
    setLoading(true);
    try {
      const res = await pricesApi.getHistory(r);
      const list = Array.isArray(res?.chart)
        ? res.chart
        : Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res)
        ? res
        : [];
      setHistory(list);
      setFeedSource(res?.source || '');
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify({ chart: list, source: res?.source || '', savedAt: Date.now() }));
      } catch {
        // Ignore quota errors
      }
    } catch {
      setHistory([]);
      setFeedSource('');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (range === 'LIVE') return undefined;
    const id = setTimeout(() => {
      loadHistory(range, false);
    }, 0);
    return () => clearTimeout(id);
  }, [range, loadHistory]);

  const series = useMemo(() => {
    const isSilver = metal === 'silverPeti';
    if (range === 'LIVE') {
      const hbKey = metal === 'gold995_rtgs' ? 'gold995' : metal;
      const ibjaKey = metal === 'gold995_rtgs' ? 'gold995' : metal;
      const pts = liveBuffer.map((snap) => ({
        ts: snap.timestamp,
        label: formatShortTime(snap.timestamp, 'LIVE'),
        HB: scaleChartPrice(snap.HB?.items?.[hbKey]?.ask || snap.HB?.items?.[hbKey]?.bid || 0, isSilver, unit),
        MOSUN: scaleChartPrice(snap.MOSUN?.items?.[metal]?.ask || snap.MOSUN?.items?.[metal]?.bid || 0, isSilver, unit),
        IBJA: scaleChartPrice(snap.IBJA?.items?.[ibjaKey]?.ask || snap.IBJA?.items?.[ibjaKey]?.bid || 0, isSilver, unit),
      }));
      if (pts.length >= 2) return pts;
      if (rates) {
        const cur = {
          ts: rates.timestamp,
          label: formatShortTime(rates.timestamp, 'LIVE'),
          HB: scaleChartPrice(rates.HB?.items?.[hbKey]?.ask || rates.HB?.items?.[hbKey]?.bid || 0, isSilver, unit),
          MOSUN: scaleChartPrice(rates.MOSUN?.items?.[metal]?.ask || rates.MOSUN?.items?.[metal]?.bid || 0, isSilver, unit),
          IBJA: scaleChartPrice(rates.IBJA?.items?.[ibjaKey]?.ask || rates.IBJA?.items?.[ibjaKey]?.bid || 0, isSilver, unit),
        };
        return [cur, cur];
      }
      return [];
    }

    return calibrateHistorySeries(history, rates, metal).map((pt) => ({
      ts: pt.ts,
      label: formatShortTime(pt.ts, range),
      HB: scaleChartPrice(pt.HB, isSilver, unit),
      MOSUN: scaleChartPrice(pt.MOSUN, isSilver, unit),
      IBJA: scaleChartPrice(pt.IBJA, isSilver, unit),
    }));
  }, [range, liveBuffer, history, rates, metal, unit]);

  const stats = useMemo(() => {
    const vals = series.flatMap((s) => [s.HB, s.MOSUN, s.IBJA]).filter((n) => n > 0);
    if (!vals.length) {
      return { minVal: 0, maxVal: 100, rawMin: 0, rawMax: 0, avg: 0, diff: 0, pct: 0 };
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
    const pad = Math.max(15, (rawMax - rawMin) * 0.16);
    const firstVal = series[0]?.HB || series[0]?.MOSUN || 0;
    const lastVal = series[series.length - 1]?.HB || series[series.length - 1]?.MOSUN || 0;
    const diff = firstVal > 0 && lastVal > 0 ? lastVal - firstVal : 0;
    const pct = firstVal > 0 ? (diff / firstVal) * 100 : 0;
    return { minVal: rawMin - pad, maxVal: rawMax + pad, rawMin, rawMax, avg, diff, pct };
  }, [series]);

  const W = 320;
  const H = 180;

  const { hbPoints, mosunPoints, ibjaPoints } = useMemo(() => {
    const mapKey = (key) =>
      series.map((pt, idx) => {
        const x = (idx / Math.max(1, series.length - 1)) * W;
        const val = pt[key] || stats.minVal;
        const y = H - ((val - stats.minVal) / Math.max(1, stats.maxVal - stats.minVal)) * H;
        return { x, y };
      });
    return {
      hbPoints: mapKey('HB'),
      mosunPoints: mapKey('MOSUN'),
      ibjaPoints: mapKey('IBJA'),
    };
  }, [series, stats]);

  const toPolyline = (pts) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const toArea = (pts) => {
    if (!pts.length) return '';
    return `0,${H} ${toPolyline(pts)} ${W},${H}`;
  };

  const handlePointer = (clientX) => {
    if (!svgRef.current || !series.length) return;
    const rect = svgRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    setHoverIdx(Math.round(ratio * (series.length - 1)));
  };

  const activeIndex = hoverIdx !== null && series[hoverIdx] ? hoverIdx : series.length - 1;
  const activePoint = series[activeIndex] || {};
  const activeNode = hbPoints[activeIndex] || { x: W, y: H / 2 };
  const spreadDiff = (activePoint.HB || 0) - (activePoint.MOSUN || 0);

  const startLabel = series[0]?.label || '';
  const midLabel = series[Math.floor(series.length / 2)]?.label || '';
  const endLabel = series[series.length - 1]?.label || '';

  const spot = rates?.spot || {};
  const intlParityGold10g =
    spot.xauUsd && spot.usdInr ? Math.round(((spot.xauUsd * spot.usdInr) / 31.1035) * 10) : null;

  return (
    <div className="space-y-4 pb-28">
      {/* Editorial Price Header */}
      <div className="flex items-start justify-between px-1">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            Price Trends • Jodhpur ({unit}) {range !== 'LIVE' ? `• ${range}` : '• Live'}
          </div>
          <div className="mt-1 flex items-baseline gap-2.5">
            <span className="font-mono-price text-3xl font-extrabold text-zinc-900 dark:text-[#E6CB94]">
              ₹{Math.round(activePoint.HB || 0).toLocaleString('en-IN')}
            </span>
            {stats.diff !== 0 && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono-price text-[11px] font-bold ${
                  stats.diff >= 0
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                {stats.diff >= 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {stats.diff >= 0 ? '+' : ''}
                ₹{Math.round(Math.abs(stats.diff)).toLocaleString('en-IN')} ({stats.pct >= 0 ? '+' : ''}
                {stats.pct.toFixed(1)}%)
              </span>
            )}
          </div>
          <div className="font-mono-price mt-1 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
            <span>Sujangarh: ₹{Math.round(activePoint.MOSUN || 0).toLocaleString('en-IN')}</span>
            <span>•</span>
            <span>IBJA: ₹{Math.round(activePoint.IBJA || 0).toLocaleString('en-IN')}</span>
            <span>•</span>
            <span className="text-[#E5C158]">
              Spread: {spreadDiff >= 0 ? '+' : ''}₹{Math.round(spreadDiff).toLocaleString('en-IN')}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => loadHistory(range, true)}
          className="rounded-xl border border-zinc-200 dark:border-[#D4AF37]/30 bg-white dark:bg-[#15100B] p-2 text-zinc-500 dark:text-[#E6CB94]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Custom LuxurySelect Dropdown */}
      <LuxurySelect
        label="Select Bullion Contract"
        value={metal}
        onChange={(val) => {
          setMetal(val);
          setHoverIdx(null);
        }}
        options={METALS}
      />

      {/* Interactive Chart Card */}
      <div className="rounded-3xl border border-zinc-200 dark:border-[#D4AF37]/20 bg-white dark:bg-[#15100B] p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-[10px] font-bold">
            <span className="flex items-center gap-1 text-[#9A7422] dark:text-[#E6CB94]">
              <span className="h-2 w-2 rounded-full bg-[#D4AF37]" /> Jodhpur
            </span>
            <span className="flex items-center gap-1 text-sky-600 dark:text-sky-300">
              <span className="h-2 w-2 rounded-full bg-sky-400" /> Sujangarh
            </span>
            <span className="flex items-center gap-1 text-violet-500 dark:text-violet-300">
              <span className="h-2 w-2 rounded-full bg-violet-400" /> IBJA
            </span>
          </div>
          <div className="font-mono-price rounded-full bg-[#D4AF37] px-3 py-0.5 text-[10px] font-bold text-[#0B0907]">
            {activePoint.label || range} • JDR ₹{Math.round(activePoint.HB || 0).toLocaleString('en-IN')} / SJG ₹{Math.round(activePoint.MOSUN || 0).toLocaleString('en-IN')}
          </div>
        </div>

        <div
          className="relative w-full overflow-hidden touch-none"
          onPointerMove={(e) => handlePointer(e.clientX)}
          onPointerDown={(e) => handlePointer(e.clientX)}
          onPointerLeave={() => setHoverIdx(null)}
        >
          {/* Y-Axis Price Reference Grid Labels */}
          <div className="pointer-events-none absolute inset-y-1 right-1 z-10 flex flex-col justify-between text-right font-mono-price text-[9px] font-semibold text-zinc-400/80">
            <span>₹{stats.rawMax.toLocaleString('en-IN')}</span>
            <span>₹{stats.avg.toLocaleString('en-IN')}</span>
            <span>₹{stats.rawMin.toLocaleString('en-IN')}</span>
          </div>

          <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="h-48 w-full overflow-visible">
            <defs>
              <linearGradient id="richGoldArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {[0.15, 0.5, 0.85].map((ratio) => (
              <line
                key={ratio}
                x1="0"
                y1={H * ratio}
                x2={W}
                y2={H * ratio}
                stroke="#D4AF37"
                strokeOpacity="0.14"
                strokeDasharray="3 3"
              />
            ))}

            {hbPoints.length > 0 && (
              <polygon fill="url(#richGoldArea)" points={toArea(hbPoints)} />
            )}

            <polyline
              fill="none"
              stroke="#A78BFA"
              strokeWidth="1.2"
              strokeDasharray="4 3"
              strokeOpacity="0.7"
              strokeLinejoin="round"
              points={toPolyline(ibjaPoints)}
            />
            <polyline
              fill="none"
              stroke="#38BDF8"
              strokeWidth="1.5"
              strokeOpacity="0.8"
              strokeLinejoin="round"
              points={toPolyline(mosunPoints)}
            />
            <polyline
              fill="none"
              stroke="#D4AF37"
              strokeWidth="2.2"
              strokeLinejoin="round"
              points={toPolyline(hbPoints)}
            />

            {series.length > 0 && (
              <>
                <line
                  x1={activeNode.x}
                  y1="0"
                  x2={activeNode.x}
                  y2={H}
                  stroke="#E5C158"
                  strokeOpacity="0.35"
                  strokeDasharray="2 2"
                />
                <circle cx={activeNode.x} cy={activeNode.y} r="8" fill="#D4AF37" fillOpacity="0.28" />
                <circle cx={activeNode.x} cy={activeNode.y} r="3.5" fill="#FFFFFF" stroke="#D4AF37" strokeWidth="2" />
              </>
            )}
          </svg>
        </div>

        {series.length >= 2 && (
          <div className="mt-1.5 flex items-center justify-between font-mono-price text-[9px] text-zinc-400">
            <span>{startLabel}</span>
            <span>{midLabel} ({series.length} pts)</span>
            <span>{endLabel}</span>
          </div>
        )}

        <div className="relative mt-4 flex items-center justify-between">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-1/2 -translate-y-1/2 border-t border-dotted border-[#D4AF37]/40"
          />
          {RANGES.map((r) => {
            const active = range === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setRange(r);
                  setHoverIdx(null);
                  onRangeChange?.(r);
                }}
                className={`relative z-10 rounded-full px-3.5 py-1 text-[11px] font-bold transition ${
                  active
                    ? 'bg-gradient-to-r from-[#E6CB94] to-[#C9A452] text-[#0B0907] shadow'
                    : 'border border-[#D4AF37]/35 bg-white dark:bg-[#0B0907] text-zinc-600 dark:text-[#D4AF37]'
                }`}
              >
                {r}
              </button>
            );
          })}
        </div>
      </div>

      {/* Stats + International Parity */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-3 text-center">
          <div className="text-[10px] uppercase text-zinc-500">Low</div>
          <div className="font-mono-price mt-0.5 text-xs font-bold text-zinc-900 dark:text-zinc-100">
            ₹{stats.rawMin.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-3 text-center">
          <div className="text-[10px] uppercase text-zinc-500">Avg</div>
          <div className="font-mono-price mt-0.5 text-xs font-bold text-[#9A7422] dark:text-[#E6CB94]">
            ₹{stats.avg.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-3 text-center">
          <div className="text-[10px] uppercase text-zinc-500">High</div>
          <div className="font-mono-price mt-0.5 text-xs font-bold text-zinc-900 dark:text-zinc-100">
            ₹{stats.rawMax.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {intlParityGold10g && (
        <div className="rounded-2xl border border-zinc-200 dark:border-[#D4AF37]/20 bg-white dark:bg-[#15100B] p-4 flex items-center justify-between">
          <div>
            <div className="font-serif-luxury text-sm font-bold text-zinc-900 dark:text-[#E6CB94]">
              Intl Spot Parity (Ex-Duty 10g)
            </div>
            <div className="text-[11px] text-zinc-500">
              XAU (${spot.xauUsd}) × USD/INR (₹{spot.usdInr})
              {feedSource ? ` • ${feedSource}` : ''}
            </div>
          </div>
          <div className="font-mono-price text-base font-extrabold text-zinc-900 dark:text-zinc-100">
            ₹{intlParityGold10g.toLocaleString('en-IN')}
          </div>
        </div>
      )}
    </div>
  );
}
