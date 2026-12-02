import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CreditCard,
  Crown,
  FolderKanban,
  Globe,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { adminService } from '../../services/adminService.js';
import { Spinner } from '../../components/ui/Primitives.jsx';
import {
  InteractiveBarChart,
  InteractiveLineAreaChart,
  PlanDonutChart,
} from '../../components/admin/AnalyticsCharts.jsx';

const RANGE_OPTIONS = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: '12m', label: 'Last 12 months' },
];

const fmtDate = (iso) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
};

function TrendPill({ trend }) {
  if (!trend || (trend.current === 0 && trend.previous === 0)) {
    return <span className="text-[11px] text-faint">No change in period</span>;
  }
  const positive = trend.diff >= 0;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
        positive
          ? 'border border-successLine bg-successSoft text-success'
          : 'border border-warningLine bg-warningSoft text-warning'
      }`}
    >
      {positive ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
      {positive ? '+' : ''}
      {trend.diff} ({positive ? '+' : ''}
      {trend.percent}%)
    </span>
  );
}

export default function AdminDashboard() {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (selectedRange = range) => {
    setLoading(true);
    setError('');
    try {
      const res = await adminService.overview({ range: selectedRange });
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load administrative overview.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load(range);
  }, [range, load]);

  if (loading && !data) {
    return (
      <div className="flex min-h-[340px] items-center justify-center">
        <Spinner label="Loading platform telemetry…" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="surface-card p-6 text-center">
        <p className="text-sm font-medium text-danger">{error}</p>
        <button type="button" onClick={() => load(range)} className="btn-secondary btn-sm mt-3">
          Retry
        </button>
      </div>
    );
  }

  const m = data?.metrics || {};
  const trends = m.trends || {};
  const analytics = data?.analytics || {};
  const feeds = data?.recentFeeds || {};

  const kpiCards = [
    {
      label: 'Total Registered Users',
      value: (m.users?.total ?? 0).toLocaleString('en-IN'),
      sub: `${m.users?.free ?? 0} Free · ${m.users?.premium ?? 0} Premium`,
      trend: trends.users,
      icon: Users,
      to: '/admin/users',
    },
    {
      label: 'Active Users',
      value: (m.users?.active ?? 0).toLocaleString('en-IN'),
      sub: `Active in last 30 days · ${m.users?.suspended ?? 0} suspended`,
      trend: null,
      icon: UserCheck,
      to: '/admin/users',
    },
    {
      label: 'Total Portfolios',
      value: (m.portfolios?.total ?? 0).toLocaleString('en-IN'),
      sub: `${m.portfolios?.drafts ?? 0} drafts in workspace`,
      trend: trends.portfolios,
      icon: FolderKanban,
      to: '/admin/portfolios',
    },
    {
      label: 'Published Portfolios',
      value: (m.portfolios?.published ?? 0).toLocaleString('en-IN'),
      sub: `${
        m.portfolios?.total
          ? Math.round(((m.portfolios.published || 0) / m.portfolios.total) * 100)
          : 0
      }% publication rate`,
      trend: trends.published,
      icon: Globe,
      to: '/admin/portfolios',
    },
    {
      label: 'Total Revenue',
      value: `₹${(m.payments?.verifiedRevenueInr ?? 0).toLocaleString('en-IN')}`,
      sub: `₹${(m.payments?.revenueLast30DaysInr ?? 0).toLocaleString('en-IN')} in last 30 days`,
      trend: trends.revenue,
      icon: CreditCard,
      to: '/admin/payments',
    },
    {
      label: 'Active Premium Subscribers',
      value: (m.subscriptions?.active ?? 0).toLocaleString('en-IN'),
      sub: `${m.subscriptions?.cancelled ?? 0} cancelling · ${m.subscriptions?.expired ?? 0} expired`,
      trend: trends.subscriptions,
      icon: Crown,
      to: '/admin/subscriptions',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Time-Range Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-ink">
            Platform Analytics &amp; Overview
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Live database metrics across users, portfolios, subscriptions, and Razorpay revenue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-surface p-1"
            role="group"
            aria-label="Analytics date range"
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  range === opt.id
                    ? 'bg-accent text-accent-contrast shadow-sm'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => load(range)}
            disabled={loading}
            className="btn-secondary btn-sm inline-flex items-center gap-1.5"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* 6 KPI Metric Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpiCards.map(({ label, value, sub, trend, icon: Icon, to }) => (
          <Link
            key={label}
            to={to}
            className="group rounded-xl border border-line bg-surface p-5 transition-all hover:border-lineStrong hover:bg-surfaceRaised"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-muted">{label}</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-ink">{value}</p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-accent-line bg-accent-soft text-accent">
                <Icon size={18} aria-hidden="true" />
              </span>
            </div>
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <span className="text-[11.5px] text-muted">{sub}</span>
              {trend ? (
                <TrendPill trend={trend} />
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-accent opacity-80 group-hover:opacity-100">
                  Manage <ArrowRight size={11} />
                </span>
              )}
            </div>
          </Link>
        ))}
      </div>

      {/* Interactive Analytics Charts Row 1 */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">User Registration Growth</h3>
              <p className="text-xs text-muted">New registered accounts per period</p>
            </div>
            <Link to="/admin/users" className="text-xs font-medium text-accent hover:underline">
              All users →
            </Link>
          </div>
          <InteractiveLineAreaChart
            data={analytics.userGrowth || []}
            valueKey="count"
            labelKey="label"
            color="#9333EA"
            fillArea={false}
            emptyMessage="No new user registrations recorded in this range."
          />
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">Portfolio Creation Analytics</h3>
              <p className="text-xs text-muted">Created vs published portfolios</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#9333EA]" /> Created
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#10B981]" /> Published
              </span>
            </div>
          </div>
          <InteractiveBarChart
            data={analytics.portfolioCreation || []}
            primaryKey="created"
            primaryLabel="Created"
            primaryColor="#9333EA"
            secondaryKey="published"
            secondaryLabel="Published"
            secondaryColor="#10B981"
            emptyMessage="No portfolios created or published in this range."
          />
        </section>
      </div>

      {/* Interactive Analytics Charts Row 2 */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">Revenue Analytics</h3>
              <p className="text-xs text-muted">Verified Razorpay payments (INR)</p>
            </div>
            <Link to="/admin/payments" className="text-xs font-medium text-accent hover:underline">
              Ledger →
            </Link>
          </div>
          <InteractiveLineAreaChart
            data={analytics.revenueSeries || []}
            valueKey="revenue"
            labelKey="label"
            color="#A855F7"
            fillArea
            valuePrefix="₹"
            emptyMessage="No verified revenue transactions in this range."
          />
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">Free vs Premium Users</h3>
              <p className="text-xs text-muted">Live entitlement distribution</p>
            </div>
            <Link to="/admin/subscriptions" className="text-xs font-medium text-accent hover:underline">
              Plans →
            </Link>
          </div>
          <PlanDonutChart
            free={analytics.planDistribution?.free ?? m.users?.free ?? 0}
            premium={analytics.planDistribution?.premium ?? m.users?.premium ?? 0}
          />
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">Subscription Growth</h3>
              <p className="text-xs text-muted">Verified plan activations over time</p>
            </div>
            <Link to="/admin/subscriptions" className="text-xs font-medium text-accent hover:underline">
              Subscriptions →
            </Link>
          </div>
          <InteractiveBarChart
            data={analytics.subscriptionGrowth || []}
            primaryKey="newSubscriptions"
            primaryLabel="Subscriptions"
            primaryColor="#C084FC"
            emptyMessage="No paid subscription activations in this range."
          />
        </section>
      </div>

      {/* 5 Recent Activity Feeds */}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {/* 1. Recent User Registrations */}
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Users size={15} className="text-accent" /> Recent User Registrations
            </h3>
            <Link to="/admin/users" className="text-xs font-medium text-accent hover:underline">
              Manage
            </Link>
          </div>
          {(feeds.registrations || []).length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">No user registrations yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {feeds.registrations.slice(0, 5).map((u) => (
                <li key={u.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{u.name}</p>
                    <p className="truncate text-[11px] text-muted">{u.email}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="badge">{u.plan === 'premium' ? 'Premium' : 'Free'}</span>
                    <p className="mt-0.5 text-[10.5px] text-faint">{fmtDate(u.timestamp)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 2. Recent Portfolio Publications */}
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Globe size={15} className="text-success" /> Recent Portfolio Publications
            </h3>
            <Link to="/admin/portfolios" className="text-xs font-medium text-accent hover:underline">
              Manage
            </Link>
          </div>
          {(feeds.publications || []).length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">No published portfolios yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {feeds.publications.slice(0, 5).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{p.title}</p>
                    <p className="truncate text-[11px] text-muted">
                      {p.ownerName} · /p/{p.slug}
                    </p>
                  </div>
                  <span className="shrink-0 text-[10.5px] text-faint">{fmtDate(p.timestamp)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 3. Recent Payments */}
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <CreditCard size={15} className="text-accent" /> Recent Payments
            </h3>
            <Link to="/admin/payments" className="text-xs font-medium text-accent hover:underline">
              Manage
            </Link>
          </div>
          {(feeds.payments || []).length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">No payment records yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {feeds.payments.slice(0, 5).map((pay) => (
                <li key={pay.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">
                      ₹{pay.amount} · <span className="capitalize">{pay.interval}</span>
                    </p>
                    <p className="truncate text-[11px] text-muted">{pay.ownerEmail || pay.ownerName}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`badge ${
                        pay.status === 'verified' || pay.status === 'captured'
                          ? 'badge-success'
                          : pay.status === 'failed'
                            ? 'badge-danger'
                            : ''
                      }`}
                    >
                      {pay.status}
                    </span>
                    <p className="mt-0.5 text-[10.5px] text-faint">{fmtDate(pay.timestamp)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 4. Recent Subscriptions */}
        <section className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Crown size={15} className="text-accent" /> Recent Subscriptions
            </h3>
            <Link
              to="/admin/subscriptions"
              className="text-xs font-medium text-accent hover:underline"
            >
              Manage
            </Link>
          </div>
          {(feeds.subscriptions || []).length === 0 ? (
            <p className="py-6 text-center text-xs text-muted">No subscription records yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {feeds.subscriptions.slice(0, 5).map((sub) => (
                <li key={sub.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{sub.name}</p>
                    <p className="truncate text-[11px] text-muted">{sub.email}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="badge badge-accent capitalize">{sub.status}</span>
                    <p className="mt-0.5 text-[10.5px] text-faint">{fmtDate(sub.timestamp)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 5. Recent Admin Activities */}
        <section className="rounded-xl border border-line bg-surface p-5 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <ShieldCheck size={15} className="text-accent" /> Recent Admin Activities &amp; Audit Trail
            </h3>
            <Link to="/admin/settings" className="text-xs font-medium text-accent hover:underline">
              Full Audit Log
            </Link>
          </div>
          {(feeds.adminActions || data?.recentAuditLogs || []).length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted">
              <Activity size={14} className="text-faint" />
              <span>No administrative actions logged yet.</span>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {(feeds.adminActions || data?.recentAuditLogs || []).slice(0, 6).map((log) => (
                <li key={log.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-ink">
                      <span className="rounded bg-surfaceHigh px-1.5 py-0.5 font-mono text-[11px] text-accent">
                        {log.action}
                      </span>{' '}
                      <span className="text-inkSoft">{log.targetSummary || ''}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted">By {log.adminEmail}</p>
                  </div>
                  <span className="text-[10.5px] text-faint">
                    {fmtDate(log.timestamp || log.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
