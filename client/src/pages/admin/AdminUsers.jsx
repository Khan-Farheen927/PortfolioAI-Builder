import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Crown,
  Eye,
  RefreshCw,
  Search,
  Shield,
  X,
} from 'lucide-react';
import { adminService } from '../../services/adminService.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import useDebouncedValue from '../../hooks/useDebouncedValue.js';
import { Spinner } from '../../components/ui/Primitives.jsx';

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

export default function AdminUsers() {
  const { user: currentAdmin } = useAuth();
  const toast = useToast();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const debouncedSearch = useDebouncedValue(search, 220);

  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);

  const [selectedId, setSelectedId] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [savingAction, setSavingAction] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.listUsers({
        q: debouncedSearch,
        role: roleFilter,
        plan: planFilter,
        status: statusFilter,
      });
      setUsers(res.users || []);
      setPagination(res.pagination || { total: 0, page: 1, pages: 1 });
    } catch (err) {
      toast.error(err.message || 'Could not load users.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, roleFilter, planFilter, statusFilter, toast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openInspector = async (id) => {
    setSelectedId(id);
    setDetail(null);
    setDetailLoading(true);
    try {
      const res = await adminService.getUserDetail(id);
      setDetail(res);
    } catch (err) {
      toast.error(err.message || 'Could not load user profile.');
      setSelectedId('');
    } finally {
      setDetailLoading(false);
    }
  };

  const applyUserAction = async (id, payload) => {
    setSavingAction(true);
    try {
      const res = await adminService.updateUser(id, payload);
      toast.success(res.message || 'Account updated.');
      await loadUsers();
      if (selectedId === id) {
        const refreshed = await adminService.getUserDetail(id);
        setDetail(refreshed);
      }
    } catch (err) {
      toast.error(err.message || 'Action could not be completed.');
    } finally {
      setSavingAction(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Search & Filters */}
      <div className="surface-card p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto_auto]">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search registered users by name or email…"
              className="input pl-9"
            />
          </div>

          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="select-sm" aria-label="Filter by role">
            <option value="all">All roles</option>
            <option value="USER">Role: USER</option>
            <option value="ADMIN">Role: ADMIN</option>
          </select>

          <select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)} className="select-sm" aria-label="Filter by plan">
            <option value="all">All plans</option>
            <option value="free">Free plan</option>
            <option value="premium">Premium plan</option>
          </select>

          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="select-sm" aria-label="Filter by account status">
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>

          <button type="button" onClick={loadUsers} className="btn-secondary h-9 px-3 text-xs">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* Users Table */}
      <div className="surface-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3 text-xs text-muted">
          <span>
            Showing <strong className="text-ink">{users.length}</strong> of{' '}
            <strong className="text-ink">{pagination.total}</strong> registered accounts
          </span>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner label="Loading users…" />
          </div>
        ) : users.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted">No users match your filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvasAlt text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Membership</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Portfolios</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 text-right font-semibold">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((u) => {
                  const isSelf = u.id === currentAdmin?.id;
                  return (
                    <tr key={u.id} className="hover:bg-surfaceRaised/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">
                          {u.name} {isSelf ? <span className="text-[10px] text-brandCyan-ink">(You)</span> : null}
                        </p>
                        <p className="text-muted">{u.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={u.role === 'ADMIN' ? 'badge-cyan' : 'badge-free'}>
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={u.entitlement?.isPremium ? 'badge-premium' : 'badge-free'}>
                          {u.entitlement?.isPremium ? `Premium (${u.entitlement.subscriptionPlan})` : 'Free'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {u.accountStatus === 'suspended' ? (
                          <span className="badge border-dangerLine bg-dangerSoft text-danger">Suspended</span>
                        ) : (
                          <span className="badge-published">Active</span>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-inkSoft">
                        {u.counts?.portfolios ?? 0} ({u.counts?.publishedPortfolios ?? 0} live)
                      </td>
                      <td className="px-4 py-3 text-muted">{fmtDate(u.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openInspector(u.id)}
                          className="btn-secondary btn-sm"
                        >
                          <Eye size={12} aria-hidden="true" />
                          Inspect
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* User Profile & Permissions Inspector Modal */}
      {selectedId ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
          role="dialog"
          aria-modal="true"
          aria-label="User account details"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-float scroll-slim">
            <div className="flex items-start justify-between gap-3 border-b border-line pb-4">
              <div>
                <span className="eyebrow-accent">User Profile Inspector</span>
                <h2 className="mt-1.5 text-lg font-semibold text-ink">
                  {detail?.user?.name || 'Loading account…'}
                </h2>
                <p className="text-xs text-muted">{detail?.user?.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId('')}
                className="btn-ghost h-8 w-8 p-0"
                aria-label="Close inspector"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {detailLoading || !detail ? (
              <div className="flex justify-center py-12">
                <Spinner label="Loading user details…" />
              </div>
            ) : (
              <div className="mt-5 space-y-5 text-xs">
                {/* Profile & Subscription Metadata */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-line bg-canvas p-3.5 space-y-1.5">
                    <p className="font-semibold text-ink">Account Details</p>
                    <p className="text-muted">Role: <strong className="text-ink">{detail.user.role}</strong></p>
                    <p className="text-muted">Status: <strong className="text-ink">{detail.user.accountStatus}</strong></p>
                    <p className="text-muted">Joined: <strong className="text-ink">{fmtDate(detail.user.createdAt)}</strong></p>
                    <p className="text-muted">Last login: <strong className="text-ink">{fmtDate(detail.user.lastLoginAt)}</strong></p>
                  </div>

                  <div className="rounded-xl border border-line bg-canvas p-3.5 space-y-1.5">
                    <p className="font-semibold text-ink">Membership &amp; Subscription</p>
                    <p className="text-muted">
                      Active tier:{' '}
                      <strong className="text-ink">
                        {detail.entitlement.isPremium ? `Premium (${detail.entitlement.subscriptionPlan})` : 'Free'}
                      </strong>
                    </p>
                    <p className="text-muted">Status: <strong className="text-ink">{detail.entitlement.subscriptionStatus}</strong></p>
                    <p className="text-muted">Valid until: <strong className="text-ink">{fmtDate(detail.entitlement.premiumUntil)}</strong></p>
                    <p className="text-muted">
                      Usage: <strong className="text-ink">{detail.counts.portfolios} portfolios · {detail.counts.aiProjects} AI projects</strong>
                    </p>
                  </div>
                </div>

                {/* Administrative Controls */}
                <div className="rounded-xl border border-line bg-canvas p-4 space-y-3">
                  <p className="font-semibold text-ink">Administrative Permissions &amp; Controls</p>
                  <div className="flex flex-wrap gap-2">
                    {detail.user.id !== currentAdmin?.id ? (
                      <>
                        {detail.user.role === 'USER' ? (
                          <button
                            type="button"
                            disabled={savingAction}
                            onClick={() => applyUserAction(detail.user.id, { role: 'ADMIN' })}
                            className="btn-secondary btn-sm"
                          >
                            <Shield size={12} className="text-brandCyan-ink" aria-hidden="true" />
                            Grant ADMIN Role
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={savingAction}
                            onClick={() => applyUserAction(detail.user.id, { role: 'USER' })}
                            className="btn-secondary btn-sm"
                          >
                            Revoke ADMIN Role
                          </button>
                        )}

                        {detail.user.accountStatus === 'active' ? (
                          <button
                            type="button"
                            disabled={savingAction}
                            onClick={() =>
                              applyUserAction(detail.user.id, {
                                accountStatus: 'suspended',
                                suspendedReason: 'Administrative account suspension',
                              })
                            }
                            className="btn-danger btn-sm"
                          >
                            <Ban size={12} aria-hidden="true" />
                            Suspend Account
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={savingAction}
                            onClick={() => applyUserAction(detail.user.id, { accountStatus: 'active' })}
                            className="btn-secondary btn-sm"
                          >
                            <CheckCircle2 size={12} className="text-success" aria-hidden="true" />
                            Reactivate Account
                          </button>
                        )}
                      </>
                    ) : (
                      <span className="text-muted">
                        Self-lockout guard active: you cannot suspend or demote your own administrator session.
                      </span>
                    )}

                    {!detail.entitlement.isPremium ? (
                      <button
                        type="button"
                        disabled={savingAction}
                        onClick={() =>
                          applyUserAction(detail.user.id, {
                            planAction: 'grant_premium',
                            planInterval: 'monthly',
                          })
                        }
                        className="btn-primary btn-sm"
                      >
                        <Crown size={12} aria-hidden="true" />
                        Grant 30-Day Premium
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={savingAction}
                        onClick={() => applyUserAction(detail.user.id, { planAction: 'revoke_premium' })}
                        className="btn-secondary btn-sm"
                      >
                        Revert to Free Plan
                      </button>
                    )}
                  </div>
                </div>

                {/* User Portfolio Metadata Summary */}
                <div>
                  <p className="mb-2 font-semibold text-ink">Portfolios ({detail.portfolios.length})</p>
                  {detail.portfolios.length ? (
                    <ul className="divide-y divide-line rounded-lg border border-line bg-canvas">
                      {detail.portfolios.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">{p.title}</p>
                            <p className="truncate text-[11px] text-muted">
                              Template: {p.templateId} · {p.published ? `Published (/p/${p.slug})` : 'Draft (private)'}
                            </p>
                          </div>
                          <span className={p.published ? 'badge-published' : 'badge-draft'}>
                            {p.published ? 'Published' : 'Draft'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted">No portfolios created yet.</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
