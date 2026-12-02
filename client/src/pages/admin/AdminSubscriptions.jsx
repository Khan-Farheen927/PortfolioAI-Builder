import { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, RefreshCw, Search, XCircle } from 'lucide-react';
import { adminService } from '../../services/adminService.js';
import { useToast } from '../../context/ToastContext.jsx';
import useDebouncedValue from '../../hooks/useDebouncedValue.js';
import { Spinner } from '../../components/ui/Primitives.jsx';

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const TABS = [
  { id: 'all', label: 'All Accounts' },
  { id: 'premium', label: 'Premium' },
  { id: 'free', label: 'Free' },
  { id: 'active', label: 'Active' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'expired', label: 'Expired' },
];

export default function AdminSubscriptions() {
  const toast = useToast();
  const [filter, setFilter] = useState('all');
  const [interval, setInterval] = useState('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 220);

  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.listSubscriptions({
        filter,
        interval,
        q: debouncedSearch,
      });
      setRows(res.subscriptions || []);
      setSummary(res.summary || {});
    } catch (err) {
      toast.error(err.message || 'Could not load subscriptions.');
    } finally {
      setLoading(false);
    }
  }, [filter, interval, debouncedSearch, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (userId, action) => {
    setBusyId(userId);
    try {
      const res = await adminService.manageSubscription(userId, { action });
      toast.success(res.message || 'Subscription updated.');
      await load();
    } catch (err) {
      toast.error(err.message || 'Subscription update failed.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Free Accounts', val: summary.free ?? 0 },
          { label: 'Premium Accounts', val: summary.premium ?? 0 },
          { label: 'Active Subscriptions', val: summary.active ?? 0 },
          { label: 'Cancelled (Period End)', val: summary.cancelled ?? 0 },
          { label: 'Expired Subscriptions', val: summary.expired ?? 0 },
        ].map((item) => (
          <div key={item.label} className="surface-card p-3.5">
            <p className="text-[11.5px] text-muted">{item.label}</p>
            <p className="mt-1 text-xl font-semibold text-ink tabular-nums">{item.val}</p>
          </div>
        ))}
      </div>

      {/* Filter Tabs + Search */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`chip ${filter === t.id ? 'chip-active' : ''}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subscribers by name or email…"
              className="input pl-9"
            />
          </div>

          <select value={interval} onChange={(e) => setInterval(e.target.value)} className="select-sm">
            <option value="all">All billing intervals</option>
            <option value="intro">Introductory (10d)</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>

          <button type="button" onClick={load} className="btn-secondary h-9 px-3 text-xs">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* Subscriptions Table */}
      <div className="surface-card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner label="Loading subscription records…" />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted">No subscription records match this view.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvasAlt text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Member</th>
                  <th className="px-4 py-3 font-semibold">Plan &amp; Interval</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Renewal / Period End</th>
                  <th className="px-4 py-3 font-semibold">Source</th>
                  <th className="px-4 py-3 text-right font-semibold">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ user: u, entitlement: e }) => (
                  <tr key={u.id} className="hover:bg-surfaceRaised/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{u.name}</p>
                      <p className="text-muted">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={e.isPremium ? 'badge-premium' : 'badge-free'}>
                        {e.isPremium ? `Premium · ${e.subscriptionPlan}` : 'Free'}
                      </span>
                    </td>
                    <td className="px-4 py-3 capitalize text-inkSoft">
                      {e.subscriptionStatus || 'none'}
                      {e.autoRenew ? <span className="ml-1.5 badge-cyan">Auto-renew</span> : null}
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {e.nextBillingAt
                        ? `Renews ${fmtDate(e.nextBillingAt)}`
                        : e.premiumUntil
                        ? `Until ${fmtDate(e.premiumUntil)}`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-muted">{e.source || 'none'}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === u.id}
                          onClick={() => handleAction(u.id, 'extend_30d')}
                          className="btn-secondary btn-sm"
                        >
                          <CalendarPlus size={11} aria-hidden="true" />
                          +30d
                        </button>
                        {e.isPremium && !e.cancelAtPeriodEnd ? (
                          <button
                            type="button"
                            disabled={busyId === u.id}
                            onClick={() => handleAction(u.id, 'cancel_renewal')}
                            className="btn-ghost btn-sm"
                          >
                            Cancel Renewal
                          </button>
                        ) : null}
                        {e.isPremium ? (
                          <button
                            type="button"
                            disabled={busyId === u.id}
                            onClick={() => handleAction(u.id, 'expire_now')}
                            className="btn-danger btn-sm"
                          >
                            <XCircle size={11} aria-hidden="true" />
                            Expire
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
