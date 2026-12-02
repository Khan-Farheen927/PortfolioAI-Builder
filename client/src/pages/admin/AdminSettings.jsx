import { useCallback, useEffect, useState } from 'react';
import { KeyRound, RefreshCw, Save, Search, ShieldCheck } from 'lucide-react';
import { adminService } from '../../services/adminService.js';
import { useAuth } from '../../context/AuthContext.jsx';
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

export default function AdminSettings() {
  const { user, refresh } = useAuth();
  const toast = useToast();

  // Admin Profile & Password state
  const [name, setName] = useState(user?.name || '');
  const [headline, setHeadline] = useState(user?.headline || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Audit logs state
  const [logs, setLogs] = useState([]);
  const [logsLoading, setLogsLoading] = useState(true);
  const [targetType, setTargetType] = useState('all');
  const [logSearch, setLogSearch] = useState('');
  const debouncedLogSearch = useDebouncedValue(logSearch, 220);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setHeadline(user.headline || '');
    }
  }, [user]);

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const res = await adminService.listAuditLogs({
        targetType,
        q: debouncedLogSearch,
      });
      setLogs(res.logs || []);
    } catch (err) {
      toast.error(err.message || 'Could not load administrative audit logs.');
    } finally {
      setLogsLoading(false);
    }
  }, [targetType, debouncedLogSearch, toast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    try {
      const payload = { name: name.trim(), headline: headline.trim() };
      if (newPassword) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword;
      }
      const res = await adminService.updateProfile(payload);
      toast.success(res.message || 'Administrator settings saved.');
      setCurrentPassword('');
      setNewPassword('');
      await refresh();
      await loadLogs();
    } catch (err) {
      toast.error(err.message || 'Could not update administrator settings.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Profile & Account Security Grid */}
      <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <form onSubmit={handleSaveProfile} className="surface-card p-6 space-y-4">
          <div className="border-b border-line pb-3">
            <span className="eyebrow-accent">Administrator Account</span>
            <h2 className="mt-1.5 text-base font-semibold text-ink">Profile &amp; Password Security</h2>
            <p className="text-xs text-muted">
              Rotating your password increments your session version and signs out all other devices immediately.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="field-label">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                className="input"
              />
            </div>
            <div>
              <label className="field-label">Email Address (Read-only)</label>
              <input type="email" value={user?.email || ''} disabled className="input" />
            </div>
          </div>

          <div>
            <label className="field-label">Role / Title Headline</label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="Platform Operations & Security"
              className="input"
            />
          </div>

          <div className="rounded-xl border border-line bg-canvas p-4 space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <KeyRound size={13} className="text-brandCyan-ink" aria-hidden="true" />
              Rotate Administrator Password (Optional · Min 12 chars)
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                autoComplete="current-password"
                className="input"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New strong password (12+ chars)"
                autoComplete="new-password"
                className="input"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={savingProfile} className="btn-primary btn-sm">
              <Save size={13} aria-hidden="true" />
              {savingProfile ? 'Saving…' : 'Save Security Settings'}
            </button>
          </div>
        </form>

        {/* Security Posture Summary */}
        <div className="surface-card p-6 space-y-4">
          <div className="border-b border-line pb-3">
            <span className="badge-cyan">RBAC Posture</span>
            <h2 className="mt-1.5 text-base font-semibold text-ink">Active Security Safeguards</h2>
          </div>

          <ul className="space-y-3 text-xs text-muted">
            <li className="flex items-start gap-2.5">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brandCyan-ink" aria-hidden="true" />
              <span>
                <strong className="text-ink">Backend Role Verification:</strong> Every <code className="font-mono text-ink">/api/admin/*</code> endpoint checks live MongoDB <code className="font-mono text-ink">role === &apos;ADMIN&apos;</code> via <code className="font-mono text-ink">requireAdmin</code>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brandCyan-ink" aria-hidden="true" />
              <span>
                <strong className="text-ink">Zero Public Admin Escalation:</strong> Public registration strictly assigns <code className="font-mono text-ink">role: &apos;USER&apos;</code>; client-supplied role fields are ignored.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brandCyan-ink" aria-hidden="true" />
              <span>
                <strong className="text-ink">Credential Redaction:</strong> Password hashes, session token versions, Razorpay API secrets, and webhook secrets are excluded from every response and audit record.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brandCyan-ink" aria-hidden="true" />
              <span>
                <strong className="text-ink">User Ownership Isolation:</strong> Private drafts, unpublished sections, AI project blueprints, and payment records are scoped per owner ID.
              </span>
            </li>
          </ul>
        </div>
      </div>

      {/* Administrative Activity Logs */}
      <section className="surface-card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">Administrative Activity Logs</h2>
            <p className="text-xs text-muted">Immutable trail of logins, role updates, moderation, and configuration changes</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" aria-hidden="true" />
              <input
                type="search"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Search audit events…"
                className="input h-9 w-52 pl-8 text-xs"
              />
            </div>

            <select value={targetType} onChange={(e) => setTargetType(e.target.value)} className="select-sm">
              <option value="all">All targets</option>
              <option value="user">Users</option>
              <option value="portfolio">Portfolios</option>
              <option value="subscription">Subscriptions</option>
              <option value="template">Templates</option>
              <option value="ai_project">AI Projects</option>
            </select>

            <button type="button" onClick={loadLogs} className="btn-secondary h-9 px-3 text-xs">
              <RefreshCw size={12} className={logsLoading ? 'animate-spin' : ''} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>

        {logsLoading ? (
          <div className="flex justify-center py-10">
            <Spinner label="Loading audit trail…" />
          </div>
        ) : logs.length === 0 ? (
          <p className="py-10 text-center text-xs text-muted">No matching administrative audit events found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvasAlt text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Summary</th>
                  <th className="px-4 py-3 font-semibold">Administrator</th>
                  <th className="px-4 py-3 font-semibold">Target</th>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-surfaceRaised/60">
                    <td className="px-4 py-3">
                      <span className="badge-premium">{log.action}</span>
                    </td>
                    <td className="px-4 py-3 font-medium text-ink">{log.summary}</td>
                    <td className="px-4 py-3 text-muted">{log.actorEmail}</td>
                    <td className="px-4 py-3 font-mono text-[11px] text-muted">
                      {log.targetType}{log.targetId ? `:${log.targetId.slice(0, 10)}` : ''}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-faint">{fmtDateTime(log.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
