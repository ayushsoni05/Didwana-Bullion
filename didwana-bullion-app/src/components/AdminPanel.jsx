import React, { useEffect, useState } from 'react';
import {
  Crown,
  Users,
  Newspaper,
  Sliders,
  ShieldAlert,
  LayoutDashboard,
  Search,
  MapPin,
  Download,
  RefreshCw,
  Plus,
  Trash2,
  Pin,
  Eye,
  EyeOff,
  Save,
  Megaphone,
  Bell,
  ChevronRight,
  Receipt,
  Phone,
  MessageCircle,
} from 'lucide-react';
import { adminApi } from '../services/api';
import { LuxurySelect } from './ui/LuxurySelect';
import { UserDossierModal } from './admin/UserDossierModal';

const ADMIN_TABS = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'bookings', label: 'Bookings', Icon: Receipt },
  { id: 'users', label: 'Users & GPS', Icon: Users },
  { id: 'news', label: 'News CMS', Icon: Newspaper },
  { id: 'site', label: 'Site Control', Icon: Sliders },
  { id: 'audit', label: 'Audit & Alerts', Icon: ShieldAlert },
];

export default function AdminPanel({ siteConfig, onSiteConfigSaved, onNewsChanged }) {
  const [section, setSection] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // Overview state
  const [overview, setOverview] = useState({ stats: {}, cities: [], recentAudit: [] });

  // Users state
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedUserId, setSelectedUserId] = useState(null);

  // News CMS state
  const [newsList, setNewsList] = useState([]);
  const [newsForm, setNewsForm] = useState({
    id: null,
    title: '',
    summary: '',
    content: '',
    category: 'GOLD_OUTLOOK',
    impact: 'NEUTRAL',
    priority: 'NORMAL',
    imageUrl: '',
    isPinned: false,
    isPublished: true,
  });
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');

  // Site Config state
  const [configDraft, setConfigDraft] = useState(siteConfig || {});

  // Audit & Alerts + Bookings state
  const [auditLogs, setAuditLogs] = useState([]);
  const [allAlerts, setAllAlerts] = useState([]);
  const [adminBookings, setAdminBookings] = useState([]);
  const [bookingNotes, setBookingNotes] = useState({});
  const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');
  const [bookingSearch, setBookingSearch] = useState('');
  const [evaluatingAlerts, setEvaluatingAlerts] = useState(false);
  const [nowRefMs, setNowRefMs] = useState(() => Date.now());

  useEffect(() => {
    if (!siteConfig) return undefined;
    const t = setTimeout(() => setConfigDraft(siteConfig), 0);
    return () => clearTimeout(t);
  }, [siteConfig]);

  const loadSectionData = async (target = section) => {
    setNowRefMs(Date.now());
    setLoading(true);
    setErrMsg('');
    try {
      if (target === 'overview') {
        const res = await adminApi.getOverview();
        setOverview(res);
      } else if (target === 'bookings') {
        const res = await adminApi.getBookings();
        setAdminBookings(res.bookings || []);
      } else if (target === 'users') {
        const res = await adminApi.getUsers({
          q: userSearch,
          role: roleFilter,
          status: statusFilter,
        });
        setUsers(res.users || []);
      } else if (target === 'news') {
        const res = await adminApi.listNews();
        setNewsList(res.news || []);
      } else if (target === 'site') {
        const res = await adminApi.getSiteConfig();
        if (res?.config) setConfigDraft(res.config);
      } else if (target === 'audit') {
        const [aRes, alRes] = await Promise.all([
          adminApi.getAuditLogs(),
          adminApi.getAllAlerts(),
        ]);
        setAuditLogs(aRes.logs || []);
        setAllAlerts(alRes.alerts || []);
      }
    } catch (e) {
      setErrMsg(e.message || 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      loadSectionData(section);
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

  const handleSearchUsers = (e) => {
    e?.preventDefault?.();
    loadSectionData('users');
  };

  const handleExportUsers = async () => {
    try {
      const res = await adminApi.exportUsers();
      const blob = new Blob([JSON.stringify(res, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `didwana-bullion-users-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg(`Exported ${res.count || 0} user profiles with location metadata.`);
    } catch (e) {
      setErrMsg(e.message || 'Export failed.');
    }
  };

  const handleSaveNews = async (e) => {
    e.preventDefault();
    if (!newsForm.title.trim() || !newsForm.content.trim()) {
      setErrMsg('Article title and content are required.');
      return;
    }
    setErrMsg('');
    setStatusMsg('');
    try {
      if (newsForm.id) {
        await adminApi.updateNews(newsForm.id, newsForm);
        setStatusMsg('Article updated live.');
      } else {
        await adminApi.createNews(newsForm);
        setStatusMsg('Bulletin published directly to News tab!');
      }
      setNewsForm({
        id: null,
        title: '',
        summary: '',
        content: '',
        category: 'GOLD_OUTLOOK',
        impact: 'NEUTRAL',
        priority: 'NORMAL',
        imageUrl: '',
        isPinned: false,
        isPublished: true,
      });
      await loadSectionData('news');
      onNewsChanged?.();
    } catch (e2) {
      setErrMsg(e2.message || 'Could not save news post.');
    }
  };

  const handleToggleNewsFlag = async (post, field, value) => {
    try {
      await adminApi.updateNews(post.id, { [field]: value });
      loadSectionData('news');
      onNewsChanged?.();
    } catch (e) {
      setErrMsg(e.message || 'Could not update article.');
    }
  };

  const handleDeleteNews = async (id) => {
    try {
      await adminApi.deleteNews(id);
      setNewsList((prev) => prev.filter((n) => n.id !== id));
      setStatusMsg('Article deleted.');
      onNewsChanged?.();
    } catch (e) {
      setErrMsg(e.message || 'Delete failed.');
    }
  };

  const handleBroadcastNotice = async (e) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) return;
    try {
      await adminApi.sendNotice({
        userId: null,
        title: broadcastTitle.trim(),
        message: broadcastMessage.trim(),
        severity: 'GOLD',
      });
      setBroadcastTitle('');
      setBroadcastMessage('');
      setStatusMsg('Broadcast pop-up alert sent to all connected users.');
    } catch (e2) {
      setErrMsg(e2.message || 'Broadcast failed.');
    }
  };

  const handleSaveSiteConfig = async (e) => {
    e.preventDefault();
    setErrMsg('');
    setStatusMsg('');
    try {
      const payload = {
        ...configDraft,
        hbGoldOffset: Number(configDraft.hbGoldOffset || 0),
        hbSilverOffset: Number(configDraft.hbSilverOffset || 0),
        mosunGoldOffset: Number(configDraft.mosunGoldOffset || 0),
        mosunSilverOffset: Number(configDraft.mosunSilverOffset || 0),
        ibjaGoldOffset: Number(configDraft.ibjaGoldOffset || 0),
        minLockGrams: Number(configDraft.minLockGrams || 5),
        maxLockGrams: Number(configDraft.maxLockGrams || 5000),
        lockMarginPercent: Number(configDraft.lockMarginPercent ?? 5),
        lockQuoteSeconds: Number(configDraft.lockQuoteSeconds || 45),
        lockWindowMinutes: Number(configDraft.lockWindowMinutes || 15),
      };
      const res = await adminApi.updateSiteConfig(payload);
      if (res?.config) {
        setConfigDraft(res.config);
        onSiteConfigSaved?.(res.config);
      }
      setStatusMsg('Website & App live settings saved and pushed!');
    } catch (e2) {
      setErrMsg(e2.message || 'Unable to save site settings.');
    }
  };

  const handleUpdateBooking = async (bookingId, status) => {
    try {
      const adminNote = String(bookingNotes[bookingId] || '').trim();
      const res = await adminApi.updateBooking(bookingId, { status, adminNote });
      if (res?.booking) {
        setAdminBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, ...res.booking } : b)));
        setStatusMsg(`Booking ${res.booking.booking_ref} updated to ${status} & customer notified.`);
      }
    } catch (e) {
      setErrMsg(e.message || 'Could not update booking.');
    }
  };

  const handleEvaluateAlerts = async () => {
    setEvaluatingAlerts(true);
    setErrMsg('');
    setStatusMsg('');
    try {
      const res = await adminApi.evaluateAlerts();
      setStatusMsg(
        `Alert sweep finished: checked ${res?.checked ?? 0} active rules, triggered ${res?.triggered ?? 0} alert(s).`
      );
      await loadSectionData('audit');
    } catch (e) {
      setErrMsg(e.message || 'Could not trigger alert evaluation.');
    } finally {
      setEvaluatingAlerts(false);
    }
  };

  const filteredBookings = adminBookings.filter((b) => {
    if (bookingStatusFilter !== 'ALL' && b.status !== bookingStatusFilter) {
      return false;
    }
    const q = bookingSearch.trim().toLowerCase();
    if (!q) return true;
    const haystack = [
      b.booking_ref,
      b.user_name,
      b.user_phone,
      b.metal_name,
      b.utr_ref,
      b.side,
      b.settlement_mode,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  const handleExportBookingsCsv = () => {
    try {
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const headers = [
        'Booking Ref',
        'Side',
        'Customer Name',
        'Phone',
        'Metal',
        'Qty (g)',
        'Locked Rate (INR)',
        'Total Value (INR)',
        'Margin (INR)',
        'Settlement Mode',
        'UTR Ref',
        'Status',
        'Admin Note',
        'Created At',
      ];
      const rows = filteredBookings.map((b) =>
        [
          b.booking_ref,
          b.side || 'BUY',
          b.user_name,
          b.user_phone,
          b.metal_name,
          b.qty_grams,
          b.locked_rate_inr,
          b.total_inr,
          b.margin_inr,
          b.settlement_mode,
          b.utr_ref,
          b.status,
          b.admin_note,
          b.created_at,
        ]
          .map(esc)
          .join(',')
      );
      const csv = [headers.map(esc).join(','), ...rows].join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `didwana-bullion-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg(`Exported ${filteredBookings.length} booking slip(s) to CSV.`);
    } catch (e) {
      setErrMsg(e.message || 'Could not export bookings CSV.');
    }
  };

  const st = overview.stats || {};

  return (
    <div className="space-y-4 pb-28">
      {/* Executive Admin Header */}
      <div className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/45 bg-gradient-to-br from-[#1F160D] via-[#15100B] to-[#0B0907] p-4 shadow-lg text-white">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E6CB94] to-transparent" />
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
              <Crown className="h-3.5 w-3.5" />
              Executive Command Center
            </div>
            <h2 className="font-serif-luxury mt-1 text-xl font-bold text-[#E6CB94]">
              Didwana Bullion Admin Portal
            </h2>
          </div>
          <button
            type="button"
            onClick={() => loadSectionData(section)}
            className="rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 p-2 text-[#E6CB94]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Sub-Module Switcher */}
        <div className="mt-3.5 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {ADMIN_TABS.map(({ id, label, Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-bold transition ${
                  active
                    ? 'bg-gradient-to-r from-[#E6CB94] to-[#C9A452] text-[#0B0907]'
                    : 'border border-white/10 bg-white/5 text-zinc-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
          ✓ {statusMsg}
        </div>
      )}
      {errMsg && (
        <div className="rounded-2xl border border-rose-500/35 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-600 dark:text-rose-300">
          {errMsg}
        </div>
      )}

      {/* 1. OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { label: 'Total Users', val: st.total_users ?? 0, tone: 'text-[#E6CB94]' },
              { label: 'Online Now (15m)', val: st.online_now ?? 0, tone: 'text-emerald-400' },
              { label: 'Active 24h', val: st.active_24h ?? 0, tone: 'text-sky-400' },
              { label: 'GPS Verified', val: st.gps_verified_users ?? 0, tone: 'text-[#D4AF37]' },
              { label: 'Active Sessions', val: st.active_sessions ?? 0, tone: 'text-zinc-200' },
              { label: 'Active Alerts', val: st.active_alerts ?? 0, tone: 'text-amber-400' },
              { label: 'Pending Bookings', val: st.pending_bookings ?? 0, tone: 'text-emerald-400' },
              { label: 'Published News', val: st.published_news ?? 0, tone: 'text-emerald-400' },
              { label: 'Blocked Users', val: st.blocked_users ?? 0, tone: 'text-rose-400' },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-3.5 shadow-sm"
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  {kpi.label}
                </div>
                <div className={`font-mono-price mt-1 text-xl font-bold ${kpi.tone}`}>
                  {kpi.val}
                </div>
              </div>
            ))}
          </div>

          {/* Trading Desk Exposure & Financial Volume */}
          <div className="rounded-3xl border border-[#D4AF37]/30 bg-gradient-to-br from-[#1C140C] to-[#120D08] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#E6CB94]">
                Trading Desk Exposure &amp; Volume
              </span>
              <span className="text-[10px] text-zinc-400">Live Desk Ledger</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                {
                  label: 'Open Exposure',
                  val: `${Number(st.exposure_grams || 0).toFixed(2)} g`,
                  tone: 'text-amber-300',
                },
                {
                  label: 'Settled Volume',
                  val: `₹${Math.round(Number(st.settled_volume_inr || 0)).toLocaleString('en-IN')}`,
                  tone: 'text-emerald-400',
                },
                {
                  label: 'Token Margin',
                  val: `₹${Math.round(Number(st.collected_margin_inr || 0)).toLocaleString('en-IN')}`,
                  tone: 'text-[#E6CB94]',
                },
                {
                  label: 'Deals Today',
                  val: st.bookings_today ?? 0,
                  tone: 'text-sky-400',
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-2xl border border-white/10 bg-[#0B0907]/85 p-3"
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    {card.label}
                  </div>
                  <div className={`font-mono-price mt-1 text-lg font-extrabold ${card.tone}`}>
                    {card.val}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Geographic Distribution */}
            <div className="rounded-3xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#9A7422] dark:text-[#E6CB94]">
                <MapPin className="h-4 w-4" />
                User City Distribution
              </div>
              {overview.cities?.length ? (
                <div className="space-y-2">
                  {overview.cities.map((c, idx) => (
                    <div
                      key={`${c.city}-${idx}`}
                      className="flex items-center justify-between rounded-xl bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                        {c.city}
                        {c.state ? `, ${c.state}` : ''}
                      </span>
                      <span className="font-mono-price font-bold text-[#D4AF37]">
                        {c.user_count} users
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500">No geographic telemetry recorded yet.</p>
              )}
            </div>

            {/* Recent Security Events */}
            <div className="rounded-3xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-4 space-y-2.5">
              <div className="text-xs font-bold text-[#9A7422] dark:text-[#E6CB94]">
                Recent Activity Feed
              </div>
              <div className="max-h-60 overflow-y-auto space-y-1.5">
                {(overview.recentAudit || []).map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-[11px]"
                  >
                    <div className="flex items-center justify-between font-bold text-zinc-800 dark:text-zinc-200">
                      <span>{a.event_type}</span>
                      <span className="font-mono-price text-[10px] text-zinc-400">
                        {new Date(a.created_at).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div className="truncate text-zinc-500">
                      {a.user_name || a.user_email || a.ip_address || 'System'} • {a.details}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. USERS & PRECISE GPS INSPECTOR */}
      {section === 'users' && (
        <div className="space-y-3">
          <form
            onSubmit={handleSearchUsers}
            className="rounded-3xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-4 space-y-3"
          >
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search name, phone, email, city, IP..."
                  className="w-full rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0B0907] py-2 pl-9 pr-3 text-xs text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-gradient-to-r from-[#E6CB94] to-[#C9A452] px-4 py-2 text-xs font-bold text-[#0B0907]"
              >
                Find
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-end">
              <LuxurySelect
                label="Role"
                value={roleFilter}
                onChange={(v) => {
                  setRoleFilter(v);
                }}
                options={[
                  { value: 'ALL', label: 'All Roles' },
                  { value: 'USER', label: 'Users' },
                  { value: 'ADMIN', label: 'Admins' },
                ]}
              />
              <LuxurySelect
                label="Status"
                value={statusFilter}
                onChange={(v) => {
                  setStatusFilter(v);
                }}
                options={[
                  { value: 'ALL', label: 'All Status' },
                  { value: 'ONLINE', label: 'Online (15m)' },
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'BLOCKED', label: 'Blocked' },
                ]}
              />
              <button
                type="button"
                onClick={handleExportUsers}
                className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 py-2.5 text-xs font-bold text-[#9A7422] dark:text-[#E6CB94]"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
            </div>
          </form>

          <div className="space-y-2.5">
            {users.map((u) => {
              const online =
                u.last_seen_at && nowRefMs - new Date(u.last_seen_at).getTime() < 15 * 60 * 1000;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setSelectedUserId(u.id)}
                  className="w-full rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-3.5 text-left transition hover:border-[#D4AF37]/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            u.is_blocked
                              ? 'bg-rose-500'
                              : online
                              ? 'animate-pulse bg-emerald-400'
                              : 'bg-zinc-500'
                          }`}
                        />
                        <span className="font-serif-luxury truncate text-sm font-bold text-zinc-900 dark:text-[#F4EFE6]">
                          {u.name}
                        </span>
                        {u.role === 'ADMIN' && (
                          <span className="rounded-full bg-[#D4AF37]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#D4AF37]">
                            ADMIN
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-zinc-500">
                        {u.phone} • {u.email}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[10px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 dark:bg-[#0B0907] px-2.5 py-1 text-zinc-600 dark:text-zinc-300">
                      <MapPin className="h-3 w-3 text-[#D4AF37]" />
                      {u.last_city
                        ? `${u.last_city}${u.last_state ? `, ${u.last_state}` : ''}`
                        : u.last_ip || 'No Location'}
                      {u.last_location_source ? ` (${u.last_location_source})` : ''}
                    </span>
                    {u.last_latitude && (
                      <span className="font-mono-price rounded-full bg-emerald-500/10 px-2 py-1 text-emerald-500">
                        {Number(u.last_latitude).toFixed(3)}, {Number(u.last_longitude).toFixed(3)}
                      </span>
                    )}
                    <span className="rounded-full bg-zinc-100 dark:bg-[#0B0907] px-2 py-1 text-zinc-400">
                      Sessions: {u.active_sessions_count || 0} • Alerts: {u.active_alerts_count || 0}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. NEWSROOM CMS */}
      {section === 'news' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveNews}
            className="rounded-3xl border border-[#D4AF37]/30 bg-white dark:bg-[#15100B] p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#9A7422] dark:text-[#E6CB94]">
                <Plus className="h-4 w-4" />
                {newsForm.id ? 'Edit News Bulletin' : 'Publish New Bulletin to News Tab'}
              </div>
              {newsForm.id && (
                <button
                  type="button"
                  onClick={() =>
                    setNewsForm({
                      id: null,
                      title: '',
                      summary: '',
                      content: '',
                      category: 'GOLD_OUTLOOK',
                      impact: 'NEUTRAL',
                      priority: 'NORMAL',
                      imageUrl: '',
                      isPinned: false,
                      isPublished: true,
                    })
                  }
                  className="text-[11px] font-bold text-zinc-400 underline"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <input
              type="text"
              value={newsForm.title}
              onChange={(e) => setNewsForm({ ...newsForm, title: e.target.value })}
              placeholder="Headline (e.g., Gold 24K Surges After Fed Minutes)"
              className="w-full rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2.5 text-xs text-zinc-900 dark:text-zinc-100"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <LuxurySelect
                label="Category"
                value={newsForm.category}
                onChange={(v) => setNewsForm({ ...newsForm, category: v })}
                options={[
                  { value: 'GOLD_OUTLOOK', label: 'Gold Outlook' },
                  { value: 'SILVER_TREND', label: 'Silver Trend' },
                  { value: 'RBI_MACRO', label: 'RBI / Macro' },
                  { value: 'MCX_COMEX', label: 'MCX / COMEX' },
                  { value: 'SHOWROOM_NOTICE', label: 'Showroom Notice' },
                ]}
              />
              <LuxurySelect
                label="Market Impact"
                value={newsForm.impact}
                onChange={(v) => setNewsForm({ ...newsForm, impact: v })}
                options={[
                  { value: 'BULLISH', label: 'Bullish (↑)' },
                  { value: 'BEARISH', label: 'Bearish (↓)' },
                  { value: 'NEUTRAL', label: 'Neutral (•)' },
                ]}
              />
              <LuxurySelect
                label="Priority"
                value={newsForm.priority}
                onChange={(v) => setNewsForm({ ...newsForm, priority: v })}
                options={[
                  { value: 'NORMAL', label: 'Standard' },
                  { value: 'FEATURED', label: 'Featured' },
                  { value: 'BREAKING', label: 'Breaking Flash' },
                ]}
              />
            </div>

            <input
              type="text"
              value={newsForm.summary}
              onChange={(e) => setNewsForm({ ...newsForm, summary: e.target.value })}
              placeholder="Short summary (optional — auto-trimmed if left blank)"
              className="w-full rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
            />

            <textarea
              rows={4}
              value={newsForm.content}
              onChange={(e) => setNewsForm({ ...newsForm, content: e.target.value })}
              placeholder="Full article dispatch, market analysis, or showroom advisory..."
              className="w-full rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
            />

            <input
              type="url"
              value={newsForm.imageUrl}
              onChange={(e) => setNewsForm({ ...newsForm, imageUrl: e.target.value })}
              placeholder="Optional Cover Image URL (https://...)"
              className="w-full rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
            />

            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-500">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={newsForm.isPinned}
                  onChange={(e) => setNewsForm({ ...newsForm, isPinned: e.target.checked })}
                  className="accent-[#D4AF37]"
                />
                Pin to top of News tab
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={newsForm.isPublished}
                  onChange={(e) => setNewsForm({ ...newsForm, isPublished: e.target.checked })}
                  className="accent-[#D4AF37]"
                />
                Publish immediately
              </label>
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E6CB94] to-[#C9A452] py-2.5 text-xs font-bold text-[#0B0907]"
            >
              <Save className="h-4 w-4" />
              {newsForm.id ? 'Update Article' : 'Publish to News Tab'}
            </button>
          </form>

          {/* Broadcast Global Notice */}
          <form
            onSubmit={handleBroadcastNotice}
            className="rounded-3xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-4 space-y-2.5"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#9A7422] dark:text-[#E6CB94]">
              <Megaphone className="h-4 w-4" />
              Broadcast Direct Pop-Up to All Users
            </div>
            <input
              type="text"
              value={broadcastTitle}
              onChange={(e) => setBroadcastTitle(e.target.value)}
              placeholder="Broadcast Title"
              className="w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              value={broadcastMessage}
              onChange={(e) => setBroadcastMessage(e.target.value)}
              placeholder="Message shown immediately inside every logged-in user's app..."
              className="w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 py-2 text-xs font-bold text-[#9A7422] dark:text-[#E6CB94]"
            >
              <Bell className="h-3.5 w-3.5" />
              Broadcast Pop-Up Notice
            </button>
          </form>

          {/* Manage Existing Posts */}
          <div className="space-y-2">
            {newsList.map((post) => (
              <div
                key={post.id}
                className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      {post.priority === 'BREAKING' ? '🔥 ' : ''}
                      {post.title}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {post.category} • {post.impact} • {post.views_count || 0} views
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleNewsFlag(post, 'isPinned', !post.is_pinned)}
                      aria-label="Toggle Pin"
                      className={`rounded-lg p-1.5 ${
                        post.is_pinned ? 'text-[#D4AF37]' : 'text-zinc-400'
                      }`}
                    >
                      <Pin className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleNewsFlag(post, 'isPublished', !post.is_published)}
                      aria-label="Toggle Publish"
                      className={`rounded-lg p-1.5 ${
                        post.is_published ? 'text-emerald-400' : 'text-zinc-500'
                      }`}
                    >
                      {post.is_published ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setNewsForm({
                          id: post.id,
                          title: post.title,
                          summary: post.summary,
                          content: post.content,
                          category: post.category,
                          impact: post.impact,
                          priority: post.priority,
                          imageUrl: post.image_url || '',
                          isPinned: Boolean(post.is_pinned),
                          isPublished: Boolean(post.is_published),
                        })
                      }
                      className="rounded-lg px-2 py-1 text-[10px] font-bold text-[#D4AF37]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteNews(post.id)}
                      aria-label="Delete post"
                      className="rounded-lg p-1.5 text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. FULL SITE & APP CONTROL */}
      {section === 'site' && (
        <form onSubmit={handleSaveSiteConfig} className="space-y-4">
          {/* Flash Ticker Banner */}
          <div className="rounded-3xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#9A7422] dark:text-[#E6CB94]">
              Flash Announcement Bar
            </h3>
            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={Boolean(configDraft.flashBannerEnabled)}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, flashBannerEnabled: e.target.checked })
                }
                className="accent-[#D4AF37]"
              />
              Show Live Announcement Banner on Home Screen
            </label>
            <input
              type="text"
              value={configDraft.flashBannerText || ''}
              onChange={(e) =>
                setConfigDraft({ ...configDraft, flashBannerText: e.target.value })
              }
              placeholder="e.g., Dhanteras Special: Zero Making on 24K Bars till 8 PM"
              className="w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
            />
          </div>

          {/* Live Rate Adjustments & Freeze */}
          <div className="rounded-3xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#9A7422] dark:text-[#E6CB94]">
              Live Rate Spreads &amp; Market Controls (₹)
            </h3>
            <label className="flex items-center gap-2 text-xs font-semibold text-amber-400">
              <input
                type="checkbox"
                checked={Boolean(configDraft.ratesFrozen)}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, ratesFrozen: e.target.checked })
                }
                className="accent-[#D4AF37]"
              />
              Freeze Live Rates Display (Hold Last Quote)
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
              {[
                { key: 'hbGoldOffset', label: 'Jodhpur Gold (±₹)' },
                { key: 'hbSilverOffset', label: 'Jodhpur Silver (±₹)' },
                { key: 'mosunGoldOffset', label: 'Sujangarh Gold (±₹)' },
                { key: 'mosunSilverOffset', label: 'Sujangarh Silver (±₹)' },
                { key: 'ibjaGoldOffset', label: 'IBJA Gold (±₹)' },
              ].map((f) => (
                <div key={f.key}>
                  <label className="mb-1 block text-zinc-400">{f.label}</label>
                  <input
                    type="number"
                    value={configDraft[f.key] ?? 0}
                    onChange={(e) => setConfigDraft({ ...configDraft, [f.key]: e.target.value })}
                    className="font-mono-price w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-2.5 py-2 text-xs"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Showroom Contacts & Feature Toggles */}
          <div className="rounded-3xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-4 space-y-3 text-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#9A7422] dark:text-[#E6CB94]">
              Showroom Desk, Feature Switches &amp; Maintenance
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Contact Phone</label>
                <input
                  type="text"
                  value={configDraft.contactPhone || ''}
                  onChange={(e) => setConfigDraft({ ...configDraft, contactPhone: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">WhatsApp Number</label>
                <input
                  type="text"
                  value={configDraft.whatsappNumber || ''}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, whatsappNumber: e.target.value })
                  }
                  className="w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Market Status Badge</label>
                <input
                  type="text"
                  value={configDraft.marketStatusText || ''}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, marketStatusText: e.target.value })
                  }
                  placeholder="LIVE BULLION DESK"
                  className="w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">Showroom Address</label>
                <input
                  type="text"
                  value={configDraft.showroomAddress || ''}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, showroomAddress: e.target.value })
                  }
                  placeholder="Station Road, Didwana, Rajasthan"
                  className="w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="border-t border-white/10 pt-3 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#E6CB94]">
                Android APK Release &amp; Force-Update Control
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">Latest App Version</label>
                  <input
                    type="text"
                    value={configDraft.latestApkVersion || ''}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, latestApkVersion: e.target.value })
                    }
                    placeholder="17.0.0"
                    className="font-mono-price w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-zinc-400">Minimum Supported Version</label>
                  <input
                    type="text"
                    value={configDraft.minApkVersion || ''}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, minApkVersion: e.target.value })
                    }
                    placeholder="1.0.0"
                    className="font-mono-price w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] text-zinc-400">APK / Release Download URL</label>
                  <input
                    type="text"
                    value={configDraft.latestApkUrl || ''}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, latestApkUrl: e.target.value })
                    }
                    placeholder="https://github.com/ayushsoni05/Didwana-Bullion/releases/latest"
                    className="w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
              {[
                { key: 'enableNews', label: 'Enable News Tab' },
                { key: 'enableCharts', label: 'Enable Charts Tab' },
                { key: 'enableCalculator', label: 'Enable Calculator' },
                { key: 'enableAlerts', label: 'Enable Price Alerts' },
                { key: 'enableBookings', label: 'Enable Rate-Lock Bookings' },
                { key: 'registrationsOpen', label: 'Allow New Signups' },
                { key: 'maintenanceMode', label: 'Maintenance Mode' },
              ].map((t) => (
                <label
                  key={t.key}
                  className="flex items-center gap-2 rounded-xl bg-zinc-50 dark:bg-[#0B0907] px-3 py-2"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(configDraft[t.key])}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, [t.key]: e.target.checked })
                    }
                    className="accent-[#D4AF37]"
                  />
                  <span>{t.label}</span>
                </label>
              ))}
            </div>

            {configDraft.maintenanceMode && (
              <input
                type="text"
                value={configDraft.maintenanceMessage || ''}
                onChange={(e) =>
                  setConfigDraft({ ...configDraft, maintenanceMessage: e.target.value })
                }
                placeholder="Maintenance notice displayed to non-admin users"
                className="w-full rounded-xl border border-rose-500/30 bg-[#0B0907] px-3 py-2 text-xs"
              />
            )}

            <div className="border-t border-white/10 pt-3 space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#E6CB94]">
                Showroom Settlement Bank &amp; UPI QR
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={configDraft.bankAccountName || ''}
                  onChange={(e) => setConfigDraft({ ...configDraft, bankAccountName: e.target.value })}
                  placeholder="Account / Firm Name"
                  className="w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={configDraft.bankBranch || ''}
                  onChange={(e) => setConfigDraft({ ...configDraft, bankBranch: e.target.value })}
                  placeholder="Branch (Station Road, Didwana)"
                  className="w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={configDraft.bankAccountNumber || ''}
                  onChange={(e) => setConfigDraft({ ...configDraft, bankAccountNumber: e.target.value })}
                  placeholder="Bank Account Number"
                  className="font-mono-price w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={configDraft.bankIfsc || ''}
                  onChange={(e) => setConfigDraft({ ...configDraft, bankIfsc: e.target.value.toUpperCase() })}
                  placeholder="IFSC Code (e.g. SBIN0001234)"
                  className="font-mono-price w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={configDraft.bankUpiId || ''}
                  onChange={(e) => setConfigDraft({ ...configDraft, bankUpiId: e.target.value })}
                  placeholder="UPI ID (auto-generates QR code)"
                  className="font-mono-price sm:col-span-2 w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="border-t border-white/10 pt-3 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#E6CB94]">
                Gold Rate-Lock Desk Rules
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                {[
                  { key: 'minLockGrams', label: 'Min Qty (g)' },
                  { key: 'maxLockGrams', label: 'Max Qty (g)' },
                  { key: 'lockMarginPercent', label: 'Token Margin (%)' },
                  { key: 'lockQuoteSeconds', label: 'Quote Freeze (sec)' },
                  { key: 'lockWindowMinutes', label: 'Hold Window (min)' },
                ].map((rule) => (
                  <div key={rule.key}>
                    <label className="mb-1 block text-zinc-400">{rule.label}</label>
                    <input
                      type="number"
                      value={configDraft[rule.key] ?? ''}
                      onChange={(e) => setConfigDraft({ ...configDraft, [rule.key]: e.target.value })}
                      className="font-mono-price w-full rounded-xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] px-2.5 py-2 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E6CB94] to-[#C9A452] py-3 text-xs font-bold text-[#0B0907]"
            >
              <Save className="h-4 w-4" />
              Save Live Website &amp; App Config
            </button>
          </div>
        </form>
      )}

      {/* 2. TRADE DESK BOOKINGS QUEUE */}
      {section === 'bookings' && (
        <div className="rounded-3xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-[#9A7422] dark:text-[#E6CB94]">
                Incoming Rate-Lock Deals ({filteredBookings.length}
                {bookingStatusFilter !== 'ALL' || bookingSearch.trim()
                  ? ` / ${adminBookings.length}`
                  : ''}
                )
              </h3>
              <span className="text-[10px] text-zinc-400">Live Customer Slips &amp; UTR Settlement</span>
            </div>
            <button
              type="button"
              onClick={handleExportBookingsCsv}
              disabled={filteredBookings.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-1.5 text-[11px] font-bold text-[#9A7422] dark:text-[#E6CB94] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-400" />
            <input
              type="text"
              value={bookingSearch}
              onChange={(e) => setBookingSearch(e.target.value)}
              placeholder="Search booking ref, customer name, phone, metal, or UTR..."
              className="w-full rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-[#0B0907] pl-8 pr-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'PENDING', 'CONFIRMED', 'SETTLED', 'CANCELLED'].map((stTab) => {
              const count =
                stTab === 'ALL'
                  ? adminBookings.length
                  : adminBookings.filter((item) => item.status === stTab).length;
              const active = bookingStatusFilter === stTab;
              return (
                <button
                  key={stTab}
                  type="button"
                  onClick={() => setBookingStatusFilter(stTab)}
                  className={`rounded-full px-3 py-1 text-[10px] font-bold transition ${
                    active
                      ? 'bg-[#D4AF37] text-[#0B0907]'
                      : 'border border-zinc-200 dark:border-white/10 bg-zinc-100 dark:bg-[#0B0907] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {stTab} ({count})
                </button>
              );
            })}
          </div>

          {filteredBookings.length === 0 ? (
            <p className="py-6 text-center text-zinc-400">
              {adminBookings.length === 0 ? 'No deal requests yet.' : 'No deals match the current filter.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredBookings.map((b) => {
                const expMs = b.expires_at ? new Date(b.expires_at).getTime() : null;
                const remMin = expMs ? Math.ceil((expMs - nowRefMs) / 60000) : null;
                const cleanDigits = String(b.user_phone || '').replace(/\D/g, '');
                const waDigits = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
                const waMsg = encodeURIComponent(
                  `Namaste ${b.user_name || ''}, regarding your Didwana Bullion rate-lock slip ${b.booking_ref} (${b.metal_name} ${b.qty_grams}g).`
                );
                return (
                <div
                  key={b.id}
                  className="rounded-2xl border border-white/10 bg-zinc-50 dark:bg-[#0B0907] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono-price font-bold text-[#E5C158]">{b.booking_ref}</span>
                      <span className="ml-1.5 rounded bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-white">
                        {b.side || 'BUY'}
                      </span>
                      <span className="ml-2 font-bold text-zinc-900 dark:text-white">
                        {b.user_name}
                      </span>
                      <span className="ml-1 text-zinc-400">({b.user_phone})</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {remMin !== null && (b.status === 'PENDING' || b.status === 'CONFIRMED') && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                            remMin <= 0
                              ? 'bg-rose-500/15 text-rose-400'
                              : remMin <= 10
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-white/10 text-zinc-300'
                          }`}
                        >
                          {remMin <= 0 ? 'Hold Expired' : `Hold ${remMin}m`}
                        </span>
                      )}
                      <span className="rounded-full bg-[#D4AF37]/15 px-2 py-0.5 text-[10px] font-bold text-[#E5C158]">
                        {b.status}
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-between text-zinc-300">
                    <span>
                      {b.metal_name} • {b.qty_grams}g • {b.settlement_mode}
                    </span>
                    <span className="font-mono-price font-extrabold text-white">
                      ₹{Math.round(Number(b.total_inr || 0)).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-400">
                    <span>
                      Margin ({b.margin_percent ?? 5}%):{' '}
                      <strong className="font-mono-price text-[#E5C158]">
                        ₹{Math.round(Number(b.margin_inr || 0)).toLocaleString('en-IN')}
                      </strong>
                    </span>
                    {b.utr_ref && (
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono-price font-bold text-emerald-300">
                        UTR: {b.utr_ref}
                      </span>
                    )}
                  </div>
                  {b.user_phone && (
                    <div className="flex flex-wrap gap-1.5">
                      <a
                        href={`tel:${b.user_phone}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-[10px] font-bold text-sky-400"
                      >
                        <Phone className="h-3 w-3" />
                        Call Buyer
                      </a>
                      {waDigits && (
                        <a
                          href={`https://wa.me/${waDigits}?text=${waMsg}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-400"
                        >
                          <MessageCircle className="h-3 w-3" />
                          WhatsApp Buyer
                        </a>
                      )}
                    </div>
                  )}
                  <input
                    type="text"
                    value={bookingNotes[b.id] ?? b.admin_note ?? ''}
                    onChange={(e) => setBookingNotes({ ...bookingNotes, [b.id]: e.target.value })}
                    placeholder="Admin confirmation note / delivery timing"
                    className="w-full rounded-lg border border-white/10 bg-[#15100B] px-2.5 py-1.5 text-[11px] text-white"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {['CONFIRMED', 'SETTLED', 'CANCELLED'].map((stKey) => (
                      <button
                        key={stKey}
                        type="button"
                        onClick={() => handleUpdateBooking(b.id, stKey)}
                        className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold ${
                          b.status === stKey
                            ? 'border-[#D4AF37] bg-[#D4AF37] text-[#0B0907]'
                            : 'border-white/10 text-zinc-300 hover:border-[#D4AF37]/50'
                        }`}
                      >
                        {stKey}
                      </button>
                    ))}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 5. GLOBAL AUDIT LOGS & ALERTS */}
      {section === 'audit' && (
        <div className="space-y-4">
          <div className="rounded-3xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#9A7422] dark:text-[#E6CB94]">
                Active User Price Alerts ({allAlerts.length})
              </h3>
              <button
                type="button"
                onClick={handleEvaluateAlerts}
                disabled={evaluatingAlerts}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-3 py-1.5 text-[10px] font-bold text-[#9A7422] dark:text-[#E6CB94] disabled:opacity-50"
              >
                <Bell className={`h-3 w-3 ${evaluatingAlerts ? 'animate-pulse' : ''}`} />
                {evaluatingAlerts ? 'Evaluating...' : 'Run Alert Check Now'}
              </button>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-1.5 text-[11px]">
              {allAlerts.map((al) => (
                <div
                  key={al.id}
                  className="flex items-center justify-between rounded-xl bg-zinc-50 dark:bg-[#0B0907] px-3 py-2"
                >
                  <div>
                    <span className="font-bold text-zinc-900 dark:text-zinc-100">
                      {al.user_name}
                    </span>{' '}
                    <span className="text-zinc-500">({al.user_phone})</span>
                    <div className="text-[10px] text-zinc-400">
                      {al.terminal} • {al.metal_key} {al.condition} ₹
                      {Math.round(al.target_ask).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                      al.is_active ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-600/20 text-zinc-400'
                    }`}
                  >
                    {al.is_active ? 'ACTIVE' : 'PAUSED'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-[#15100B] p-4 space-y-2.5">
            <h3 className="text-xs font-bold text-[#9A7422] dark:text-[#E6CB94]">
              Global Security Audit Log ({auditLogs.length})
            </h3>
            <div className="max-h-72 overflow-y-auto space-y-1.5 text-[11px]">
              {auditLogs.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 dark:bg-[#0B0907] px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-zinc-800 dark:text-zinc-200">
                      {l.event_type} — {l.user_name || l.user_email || 'Guest'}
                    </div>
                    <div className="truncate text-[10px] text-zinc-500">
                      {l.ip_address || '—'} • {l.details}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-price text-[10px] text-zinc-400">
                    {new Date(l.created_at).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Detailed User 360° + GPS Inspector Modal */}
      <UserDossierModal
        userId={selectedUserId}
        onClose={() => setSelectedUserId(null)}
        onUpdated={() => loadSectionData('users')}
      />
    </div>
  );
}
