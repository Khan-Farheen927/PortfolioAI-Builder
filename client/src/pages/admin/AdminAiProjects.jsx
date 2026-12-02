import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw, Search, X } from 'lucide-react';
import { adminService } from '../../services/adminService.js';
import { useToast } from '../../context/ToastContext.jsx';
import useDebouncedValue from '../../hooks/useDebouncedValue.js';
import { Spinner } from '../../components/ui/Primitives.jsx';

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export default function AdminAiProjects() {
  const toast = useToast();
  const [issueStatus, setIssueStatus] = useState('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 220);

  const [projects, setProjects] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState(null);
  const [statusValue, setStatusValue] = useState('open');
  const [adminNote, setAdminNote] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.listAiProjects({
        issueStatus,
        q: debouncedSearch,
      });
      setProjects(res.projects || []);
      setSummary(res.summary || {});
    } catch (err) {
      toast.error(err.message || 'Could not load AI projects.');
    } finally {
      setLoading(false);
    }
  }, [issueStatus, debouncedSearch, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const openIssueModal = (project) => {
    setEditing(project);
    setStatusValue(
      project.issueReport?.status && project.issueReport.status !== 'none'
        ? project.issueReport.status
        : 'investigating'
    );
    setAdminNote(project.issueReport?.adminNote || '');
  };

  const saveIssueUpdate = async (event) => {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const res = await adminService.updateAiProjectIssue(editing.id, {
        status: statusValue,
        adminNote,
      });
      toast.success(res.message || 'Issue updated.');
      setEditing(null);
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not update issue.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="surface-card p-4">
          <p className="text-xs text-muted">Generated AI Projects</p>
          <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">{summary.total ?? 0}</p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted">Open Issues</p>
          <p className="mt-1 text-2xl font-semibold text-warning tabular-nums">{summary.openIssues ?? 0}</p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted">Investigating</p>
          <p className="mt-1 text-2xl font-semibold text-brandCyan-ink tabular-nums">{summary.investigatingIssues ?? 0}</p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted">Resolved Issues</p>
          <p className="mt-1 text-2xl font-semibold text-success tabular-nums">{summary.resolvedIssues ?? 0}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="surface-card p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search AI projects by title, category, issue text, or owner…"
              className="input pl-9"
            />
          </div>

          <select value={issueStatus} onChange={(e) => setIssueStatus(e.target.value)} className="select-sm">
            <option value="all">All generated projects</option>
            <option value="reported">Reported issues</option>
            <option value="open">Status: Open</option>
            <option value="investigating">Status: Investigating</option>
            <option value="resolved">Status: Resolved</option>
          </select>

          <button type="button" onClick={load} className="btn-secondary h-9 px-3 text-xs">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* Generated Projects Table */}
      <div className="surface-card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner label="Loading AI project records…" />
          </div>
        ) : projects.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted">No AI project records match your filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvasAlt text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Project Record</th>
                  <th className="px-4 py-3 font-semibold">Owner</th>
                  <th className="px-4 py-3 font-semibold">Category &amp; Source</th>
                  <th className="px-4 py-3 font-semibold">Issue Status</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 text-right font-semibold">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {projects.map((proj) => {
                  const st = proj.issueReport?.status || 'none';
                  return (
                    <tr key={proj.id} className="hover:bg-surfaceRaised/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{proj.title}</p>
                        <p className="truncate max-w-xs text-muted">
                          {(proj.technologies || []).slice(0, 5).join(', ') || 'No stack tags'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{proj.owner?.name || '—'}</p>
                        <p className="text-muted">{proj.owner?.email || proj.userId}</p>
                      </td>
                      <td className="px-4 py-3 text-inkSoft">
                        {proj.category} · <span className="font-mono text-[11px] text-muted">{proj.source}</span>
                      </td>
                      <td className="px-4 py-3">
                        {st === 'none' ? (
                          <span className="badge-free">No issues</span>
                        ) : st === 'resolved' ? (
                          <span className="badge-published">
                            <CheckCircle2 size={10} aria-hidden="true" />
                            Resolved
                          </span>
                        ) : (
                          <span className="badge border-warningLine bg-warningSoft text-warning">
                            <AlertTriangle size={10} aria-hidden="true" />
                            {st}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted">{fmtDate(proj.createdAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openIssueModal(proj)}
                          className="btn-secondary btn-sm"
                        >
                          Manage Issue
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

      {/* Issue Management Modal */}
      {editing ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Manage AI project issue"
        >
          <form
            onSubmit={saveIssueUpdate}
            className="w-full max-w-lg rounded-2xl border border-line bg-surface p-6 shadow-float space-y-4"
          >
            <div className="flex items-start justify-between gap-2 border-b border-line pb-3">
              <div>
                <span className="eyebrow-accent">AI Project Issue Triage</span>
                <h2 className="mt-1 text-base font-semibold text-ink">{editing.title}</h2>
                <p className="text-xs text-muted">Owner: {editing.owner?.email || editing.userId}</p>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="btn-ghost h-8 w-8 p-0">
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            {editing.issueReport?.reason ? (
              <div className="rounded-lg border border-warningLine bg-warningSoft p-3 text-xs text-ink">
                <p className="font-semibold text-warning">Reported Reason:</p>
                <p className="mt-1">{editing.issueReport.reason}</p>
              </div>
            ) : (
              <p className="text-xs text-muted">No user-reported reason attached to this record.</p>
            )}

            <div>
              <label className="field-label">Issue Status</label>
              <select
                value={statusValue}
                onChange={(e) => setStatusValue(e.target.value)}
                className="select"
              >
                <option value="open">Open</option>
                <option value="investigating">Investigating</option>
                <option value="resolved">Resolved</option>
                <option value="none">Clear Issue Flag</option>
              </select>
            </div>

            <div>
              <label className="field-label">Administrator Resolution Note</label>
              <textarea
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Document triage findings or resolution notes…"
                className="textarea min-h-[84px]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="btn-ghost btn-sm">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn-primary btn-sm">
                {saving ? 'Saving…' : 'Save Update'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
