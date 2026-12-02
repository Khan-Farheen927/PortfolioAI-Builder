import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, RefreshCw, Search } from 'lucide-react';
import { adminService } from '../../services/adminService.js';
import { useToast } from '../../context/ToastContext.jsx';
import useDebouncedValue from '../../hooks/useDebouncedValue.js';
import { Spinner } from '../../components/ui/Primitives.jsx';

export default function AdminTemplates() {
  const toast = useToast();
  const [templates, setTemplates] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('all');
  const [availFilter, setAvailFilter] = useState('all');
  const debouncedSearch = useDebouncedValue(search, 180);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminService.listTemplates();
      setTemplates(res.templates || []);
      setSummary(res.summary || {});
    } catch (err) {
      toast.error(err.message || 'Could not load template configurations.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return templates.filter((t) => {
      if (tierFilter !== 'all' && t.tier !== tierFilter) return false;
      if (availFilter === 'enabled' && !t.enabled) return false;
      if (availFilter === 'disabled' && t.enabled) return false;
      if (q) {
        const hay = `${t.name} ${t.id} ${t.category} ${t.style}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [templates, tierFilter, availFilter, debouncedSearch]);

  const handleUpdate = async (templateId, payload) => {
    setBusyId(templateId);
    try {
      const res = await adminService.updateTemplate(templateId, payload);
      if (res?.template) {
        setTemplates((prev) => prev.map((t) => (t.id === templateId ? res.template : t)));
      }
      toast.success(res.message || 'Template updated.');
      await load();
    } catch (err) {
      toast.error(err.message || 'Template update failed.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Total Templates', val: summary.total ?? 0 },
          { label: 'Available (Enabled)', val: summary.enabled ?? 0 },
          { label: 'Disabled', val: summary.disabled ?? 0 },
          { label: 'Free Tier', val: summary.free ?? 0 },
          { label: 'Premium Tier', val: summary.premium ?? 0 },
        ].map((item) => (
          <div key={item.label} className="surface-card p-3.5">
            <p className="text-[11.5px] text-muted">{item.label}</p>
            <p className="mt-1 text-xl font-semibold text-ink tabular-nums">{item.val}</p>
          </div>
        ))}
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
              placeholder="Search 106 templates by name, ID, category, or style…"
              className="input pl-9"
            />
          </div>

          <select value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} className="select-sm">
            <option value="all">All tiers</option>
            <option value="free">Free</option>
            <option value="premium">Premium</option>
          </select>

          <select value={availFilter} onChange={(e) => setAvailFilter(e.target.value)} className="select-sm">
            <option value="all">All availability</option>
            <option value="enabled">Available</option>
            <option value="disabled">Disabled</option>
          </select>

          <button type="button" onClick={load} className="btn-secondary h-9 px-3 text-xs">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {/* Templates Table */}
      <div className="surface-card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12">
            <Spinner label="Loading template catalogue…" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvasAlt text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Template</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Effective Tier</th>
                  <th className="px-4 py-3 font-semibold">Availability</th>
                  <th className="px-4 py-3 font-semibold">Portfolios Using</th>
                  <th className="px-4 py-3 text-right font-semibold">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((tpl) => (
                  <tr key={tpl.id} className="hover:bg-surfaceRaised/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full border border-line"
                          style={{ background: tpl.accent }}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-semibold text-ink">{tpl.name}</p>
                          <p className="font-mono text-[11px] text-muted">{tpl.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-inkSoft">{tpl.category}</td>
                    <td className="px-4 py-3">
                      <select
                        value={tpl.tierOverride || 'default'}
                        disabled={busyId === tpl.id}
                        onChange={(e) => handleUpdate(tpl.id, { tierOverride: e.target.value })}
                        className="select-sm h-8 text-xs"
                        aria-label={`Tier for ${tpl.name}`}
                      >
                        <option value="default">Default ({tpl.defaultTier})</option>
                        <option value="free">Force Free</option>
                        <option value="premium">Force Premium</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      {tpl.enabled ? (
                        <span className="badge-published">Available</span>
                      ) : (
                        <span className="badge border-dangerLine bg-dangerSoft text-danger">Disabled</span>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-muted">{tpl.usageCount ?? 0}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/templates/${tpl.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-ghost btn-sm"
                        >
                          Preview
                          <ExternalLink size={11} aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          disabled={busyId === tpl.id}
                          onClick={() => handleUpdate(tpl.id, { enabled: !tpl.enabled })}
                          className={tpl.enabled ? 'btn-secondary btn-sm' : 'btn-primary btn-sm'}
                        >
                          {tpl.enabled ? 'Disable' : 'Enable'}
                        </button>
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
