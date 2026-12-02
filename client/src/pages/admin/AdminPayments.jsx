import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { adminService } from '../../services/adminService.js';
import { useToast } from '../../context/ToastContext.jsx';
import useDebouncedValue from '../../hooks/useDebouncedValue.js';
import { Spinner } from '../../components/ui/Primitives.jsx';

const fmtDateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

export default function AdminPayments() {
  const toast = useToast();
  const [status, setStatus] = useState('all');
  const [interval, setInterval] = useState('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 220);

  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.listPayments({
        status,
        interval,
        q: debouncedSearch,
      });
      setPayments(res.payments || []);
      setSummary(res.summary || {});
    } catch (err) {
      toast.error(err.message || 'Could not load payment records.');
    } finally {
      setLoading(false);
    }
  }, [status, interval, debouncedSearch, toast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      {/* Payment Summary Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-card p-4">
          <p className="text-xs text-muted">Verified Gateway Revenue (INR)</p>
          <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">
            ₹{(summary.verifiedRevenueInr ?? 0).toLocaleString('en-IN')}
          </p>
          {(summary.simulatedDemoAmountInr ?? 0) > 0 ? (
            <p className="mt-1 text-[11px] text-warning">
              + ₹{Number(summary.simulatedDemoAmountInr).toLocaleString('en-IN')} in simulated demo transactions (no real charge)
            </p>
          ) : null}
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted">Verified / Captured</p>
          <p className="mt-1 text-2xl font-semibold text-brandCyan-ink tabular-nums">
            {summary.verifiedCount ?? 0}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted">Pending Orders</p>
          <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">
            {summary.pendingCount ?? 0}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted">Failed Attempts</p>
          <p className="mt-1 text-2xl font-semibold text-danger tabular-nums">
            {summary.failedCount ?? 0}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="surface-card p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto]">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by user email, receipt, order ID, or payment ID…"
              className="input pl-9"
            />
          </div>

          <select value={status} onChange={(e) => setStatus(e.target.value)} className="select-sm">
            <option value="all">All payment statuses</option>
            <option value="paid">Verified &amp; Captured</option>
            <option value="created">Created (Pending)</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="refunded">Refunded</option>
          </select>

          <select value={interval} onChange={(e) => setInterval(e.target.value)} className="select-sm">
            <option value="all">All plan intervals</option>
            <option value="intro">Intro (₹9 / 10d)</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
          </select>

          <button type="button" onClick={load} className="btn-secondary h-9 px-3 text-xs">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* Payment Ledger Table */}
      <div className="surface-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-[11.5px] text-muted">
          <ShieldCheck size={13} className="text-brandCyan-ink" aria-hidden="true" />
          Payment secrets, API keys, and HMAC webhook signatures are redacted server-side and never transmitted.
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner label="Loading payment ledger…" />
          </div>
        ) : payments.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted">No payment transactions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvasAlt text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Account</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Interval / Mode</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Transaction Reference</th>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-surfaceRaised/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{pay.user?.name || '—'}</p>
                      <p className="text-muted">{pay.user?.email || pay.userId}</p>
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums text-ink">
                      ₹{Number(pay.amount || 0).toLocaleString('en-IN')}{' '}
                      <span className="text-[10px] font-normal text-muted">{pay.currency}</span>
                    </td>
                    <td className="px-4 py-3 capitalize text-inkSoft">
                      <span>{pay.interval}</span> ·{' '}
                      {pay.isSimulated || pay.provider === 'dev' ? (
                        <span className="inline-flex items-center rounded-full border border-warningLine bg-warningSoft px-2 py-0.5 text-[10.5px] font-semibold normal-case text-warning">
                          Simulated Payment (Demo)
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-muted">{pay.provider}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          pay.status === 'verified' || pay.status === 'captured'
                            ? 'badge-published'
                            : pay.status === 'failed'
                            ? 'badge border-dangerLine bg-dangerSoft text-danger'
                            : 'badge-draft'
                        }
                      >
                        {pay.verified ? <CheckCircle2 size={10} aria-hidden="true" /> : null}
                        {pay.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-muted">
                      {pay.razorpayPaymentId || pay.razorpayOrderId || pay.receipt || pay.id}
                    </td>
                    <td className="px-4 py-3 text-muted">{fmtDateTime(pay.createdAt)}</td>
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
