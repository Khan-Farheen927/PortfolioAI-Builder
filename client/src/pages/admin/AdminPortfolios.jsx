import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, EyeOff, RefreshCw, Search } from 'lucide-react';
import { adminService } from '../../services/adminService.js';
import { useToast } from '../../context/ToastContext.jsx';
import useDebouncedValue from '../../hooks/useDebouncedValue.js';
import { Spinner } from '../../components/ui/Primitives.jsx';

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export default function AdminPortfolios() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [tierFilter, setTierFilter] = useState('all');
  const debouncedSearch = useDebouncedValue(search, 220);

  const [portfolios, setPortfolios] = useState([]);
  const [summary, setSummary] = useState({ total: 0, published: 0, drafts: 0 });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.listPortfolios({
        q: debouncedSearch,
        status: statusFilter,
        tier: tierFilter,
      });
      setPortfolios(res.portfolios || []);
      setSummary(res.summary || { total: 0, published: 0, drafts: 0 });
    } catch (err) {
      toast.error(err.message || 'Could not load portfolios.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, tierFilter, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUnpublish = async (portfolio) => {
    setBusyId(portfolio.id);
    try {
      await adminService.moderatePortfolio(portfolio.id, {
        published: false,
        reason: 'Unpublished by administrator from Portfolio Management.',
      });
      toast.success(`Unpublished "${portfolio.title}".`);
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not update portfolio.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="surface-card p-4">
          <p className="text-xs text-muted">Total Portfolios</p>
          <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">{summary.total}</p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted">Published Public Links</p>
          <p className="mt-1 text-2xl font-semibold text-brandCyan-ink tabular-nums">{summary.published}</p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-muted">Private Drafts</p>
          <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">{summary.drafts}</p>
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
              placeholder="Search by portfolio title, slug, template, or owner…"
              className="input pl-9"
            />
          </div>

          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="select-sm">
            <option value="all">All statuses</option>
            <option value="published">Published only</option>
            <option value="draft">Drafts only</option>
          </select>

          <select value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} className="select-sm">
            <option value="all">All template tiers</option>
            <option value="free">Free templates</option>
            <option value="premium">Premium templates</option>
          </select>

          <button type="button" onClick={load} className="btn-secondary h-9 px-3 text-xs">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* Portfolio Metadata Table */}
      <div className="surface-card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner label="Loading portfolio metadata…" />
          </div>
        ) : portfolios.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted">No portfolios match your filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvasAlt text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Portfolio</th>
                  <th className="px-4 py-3 font-semibold">Owner</th>
                  <th className="px-4 py-3 font-semibold">Template</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Metadata</th>
                  <th className="px-4 py-3 font-semibold">Updated</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {portfolios.map((p) => (
                  <tr key={p.id} className="hover:bg-surfaceRaised/60">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{p.title}</p>
                      <p className="font-mono text-[11px] text-muted">{p.slug ? `/p/${p.slug}` : 'No slug'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{p.owner?.name || '—'}</p>
                      <p className="text-muted">{p.owner?.email || '—'}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11.5px] text-inkSoft">{p.templateId}</td>
                    <td className="px-4 py-3">
                      <span className={p.published ? 'badge-published' : 'badge-draft'}>
                        {p.published ? 'Published' : 'Private Draft'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {p.sectionCounts?.projects ?? 0} projects · {p.sectionCounts?.skills ?? 0} skills
                      {p.analysisScore !== null ? ` · Score ${p.analysisScore}/100` : ''}
                    </td>
                    <td className="px-4 py-3 text-muted">{fmtDate(p.updatedAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {p.published && p.publicUrlPath ? (
                          <>
                            <Link
                              to={p.publicUrlPath}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-secondary btn-sm"
                            >
                              View
                              <ExternalLink size={11} aria-hidden="true" />
                            </Link>
                            <button
                              type="button"
                              disabled={busyId === p.id}
                              onClick={() => handleUnpublish(p)}
                              className="btn-danger btn-sm"
                            >
                              <EyeOff size={11} aria-hidden="true" />
                              Unpublish
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] text-faint">Owner private</span>
                        )}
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
