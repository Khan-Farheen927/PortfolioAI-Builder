import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Lock, Search } from 'lucide-react';
import { TEMPLATE_CATALOGUE } from '../../data/templateCatalogue.js';
import useTemplateCatalogue from '../../hooks/useTemplateCatalogue.js';
import { filterTemplates } from '../../utils/templateQuery.js';
import { useAuth } from '../../context/AuthContext.jsx';
import PremiumDialog from './PremiumDialog.jsx';
import useDebouncedValue from '../../hooks/useDebouncedValue.js';

const INITIAL_LIMIT = 18;

/**
 * Compact template chooser for the Portfolio Builder's Appearance section.
 * Separates template presentation from user portfolio content: selecting a
 * design updates ONLY `templateId` while preserving 100% of user content.
 */
export default function TemplatePicker({ value, onSelect, onChange, isPremium: isPremiumProp }) {
  const auth = useAuth();
  const isPremium = isPremiumProp ?? auth?.isPremium ?? false;
  const catalogue = useTemplateCatalogue() || TEMPLATE_CATALOGUE;

  const [search, setSearch] = useState('');
  const [access, setAccess] = useState('all');
  const [limit, setLimit] = useState(INITIAL_LIMIT);
  const [upgradeFor, setUpgradeFor] = useState(null);
  const debounced = useDebouncedValue(search, 150);

  const activeTemplate = useMemo(
    () => catalogue.find((item) => item.id === value) || TEMPLATE_CATALOGUE.find((item) => item.id === value) || null,
    [catalogue, value]
  );

  const results = useMemo(
    () => filterTemplates(catalogue, { search: debounced, access, sort: 'featured' }),
    [catalogue, debounced, access]
  );
  const visible = results.slice(0, limit);

  const handleChoose = (template) => {
    const locked = template.tier === 'premium' && !isPremium;
    if (locked) {
      setUpgradeFor(template);
      return;
    }
    if (typeof onChange === 'function') {
      onChange(template.id, template);
    }
    if (typeof onSelect === 'function') {
      onSelect(template);
    }
  };

  return (
    <div>
      {activeTemplate && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/35 bg-accent-soft/40 px-3 py-2 text-[12px]">
          <div>
            <span className="text-muted">Active template: </span>
            <strong className="font-semibold text-ink">{activeTemplate.name}</strong>
            <span className="ml-1.5 text-muted">
              ({activeTemplate.layoutLabel} · {activeTemplate.styleLabel})
            </span>
          </div>
          <span className="text-[11px] text-muted">Switching keeps 100% of your content</span>
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setLimit(INITIAL_LIMIT);
            }}
            placeholder={`Search ${catalogue.length} templates by name, layout, or role…`}
            aria-label="Search templates"
            className="input h-9 pl-9 text-[13px]"
          />
        </div>

        <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5 text-[11.5px]" role="tablist">
          {[
            { id: 'all', label: 'All' },
            { id: 'free', label: 'Free' },
            { id: 'premium', label: 'Premium' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={access === tab.id}
              onClick={() => {
                setAccess(tab.id);
                setLimit(INITIAL_LIMIT);
              }}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                access === tab.id ? 'bg-accent text-accent-contrast' : 'text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 grid max-h-[420px] gap-2 overflow-y-auto pr-1 scroll-slim sm:grid-cols-2">
        {visible.map((template) => {
          const active = value === template.id;
          const locked = template.tier === 'premium' && !isPremium;
          return (
            <button
              key={template.id}
              type="button"
              onClick={() => handleChoose(template)}
              aria-pressed={active}
              className={`rounded-lg border p-3 text-left transition-colors ${
                active
                  ? 'border-accent bg-accent-soft ring-1 ring-accent'
                  : 'border-line bg-surface hover:border-lineStrong hover:bg-canvasAlt'
              }`}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate text-[12.5px] font-semibold text-ink">
                    {template.name}
                  </span>
                  <span className="mt-0.5 block truncate text-[11px] text-muted">
                    {template.layoutLabel} · {template.styleLabel}
                  </span>
                </span>
                {active ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-contrast">
                    <Check size={11} aria-hidden="true" /> Selected
                  </span>
                ) : locked ? (
                  <Lock size={12} className="mt-0.5 shrink-0 text-faint" aria-label="Premium template" />
                ) : null}
              </span>
              <span className="mt-2 flex items-center gap-1.5">
                {template.swatches.map((color, index) => (
                  <span
                    key={index}
                    className="h-2.5 w-2.5 rounded-full border border-black/10"
                    style={{ background: color }}
                  />
                ))}
                <span
                  className={`ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium ${
                    template.tier === 'free'
                      ? 'bg-successSoft text-success'
                      : 'bg-accent-soft text-accent-hover'
                  }`}
                >
                  {template.tier === 'free' ? 'Free' : 'Premium'}
                </span>
              </span>
            </button>
          );
        })}
        {!visible.length ? (
          <p className="px-1 py-6 text-center text-[12.5px] text-muted sm:col-span-2">
            No templates match “{search}”.
          </p>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <p className="text-[11.5px] text-muted">
          Showing {visible.length} of {results.length} templates
        </p>
        <div className="flex items-center gap-3">
          {visible.length < results.length ? (
            <button
              type="button"
              onClick={() => setLimit((count) => count + INITIAL_LIMIT)}
              className="btn-secondary btn-sm"
            >
              Load more
            </button>
          ) : null}
          <Link
            to="/dashboard/templates"
            className="text-[12px] font-medium text-accent-hover hover:underline hover:underline-offset-4"
          >
            Open full gallery
          </Link>
        </div>
      </div>

      <PremiumDialog
        template={upgradeFor}
        open={Boolean(upgradeFor)}
        onClose={() => setUpgradeFor(null)}
      />
    </div>
  );
}
