import { useState } from 'react';
import { BarChart3 } from 'lucide-react';

export function ChartEmptyState({ message = 'No recorded activity in this time range yet.' }) {
  return (
    <div className="flex h-[210px] flex-col items-center justify-center rounded-lg border border-dashed border-line bg-canvas/40 px-4 text-center">
      <BarChart3 size={20} className="mb-2 text-faint" aria-hidden="true" />
      <p className="text-xs font-medium text-muted">{message}</p>
      <p className="mt-1 text-[11px] text-faint">
        Real database metrics will populate automatically as platform activity occurs.
      </p>
    </div>
  );
}

/**
 * Interactive SVG Line / Area Chart used for User Registration Growth,
 * Revenue Analytics, Subscription Growth, and User Portfolio Views.
 */
export function InteractiveLineAreaChart({
  data = [],
  valueKey = 'count',
  labelKey = 'label',
  color = '#E8B45A',
  fillArea = false,
  valuePrefix = '',
  valueSuffix = '',
  emptyMessage,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const values = data.map((d) => Number(d?.[valueKey]) || 0);
  const totalSum = values.reduce((a, b) => a + b, 0);
  const maxVal = Math.max(...values, 0);

  if (!data.length || maxVal === 0) {
    return <ChartEmptyState message={emptyMessage} />;
  }

  const width = 560;
  const height = 200;
  const padLeft = 38;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const ceiling = maxVal <= 4 ? 4 : Math.ceil(maxVal * 1.15);

  const points = data.map((item, idx) => {
    const x =
      data.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (data.length - 1)) * plotW;
    const val = Number(item?.[valueKey]) || 0;
    const y = padTop + plotH - (val / ceiling) * plotH;
    return { x, y, val, label: item?.[labelKey] || '', raw: item };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(
    padTop + plotH
  ).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

  const gradId = `grad-${valueKey}-${fillArea ? 'area' : 'line'}`;
  const labelStride = Math.max(1, Math.ceil(points.length / 6));
  const hovered = hoverIdx !== null ? points[hoverIdx] : null;

  return (
    <div className="relative select-none">
      {hovered && (
        <div className="pointer-events-none absolute right-2 top-0 z-10 rounded-md border border-lineStrong bg-surfaceHigh px-2.5 py-1 text-[11px] shadow-md">
          <span className="text-muted">{hovered.label}: </span>
          <strong className="text-ink">
            {valuePrefix}
            {hovered.val.toLocaleString('en-IN')}
            {valueSuffix}
          </strong>
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[210px] w-full overflow-visible"
        role="img"
        aria-label={`Time series chart, total ${totalSum}`}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.34" />
            <stop offset="100%" stopColor={color} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + plotH - ratio * plotH;
          const tickVal = Math.round(ceiling * ratio);
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--line)"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 7}
                y={y + 3.5}
                textAnchor="end"
                fontSize="10"
                fill="var(--faint)"
              >
                {valuePrefix}
                {tickVal}
              </text>
            </g>
          );
        })}

        {fillArea && <path d={areaPath} fill={`url(#${gradId})`} />}

        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((pt, idx) => (
          <g key={idx}>
            <circle
              cx={pt.x}
              cy={pt.y}
              r={hoverIdx === idx ? 5 : 3}
              fill={hoverIdx === idx ? '#FFFFFF' : color}
              stroke={color}
              strokeWidth="2"
            />
            <rect
              x={pt.x - plotW / Math.max(points.length * 2, 2)}
              y={padTop}
              width={plotW / Math.max(points.length, 1)}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
            {idx % labelStride === 0 || idx === points.length - 1 ? (
              <text
                x={pt.x}
                y={height - 8}
                textAnchor="middle"
                fontSize="10"
                fill="var(--faint)"
              >
                {pt.label}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
    </div>
  );
}

/**
 * Interactive Grouped / Single SVG Bar Chart used for Portfolio Creation
 * (Created vs Published) and Subscription Growth.
 */
export function InteractiveBarChart({
  data = [],
  primaryKey = 'created',
  primaryLabel = 'Created',
  primaryColor = '#E8B45A',
  secondaryKey = '',
  secondaryLabel = '',
  secondaryColor = '#10B981',
  labelKey = 'label',
  emptyMessage,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const maxVal = Math.max(
    ...data.map((d) =>
      Math.max(Number(d?.[primaryKey]) || 0, secondaryKey ? Number(d?.[secondaryKey]) || 0 : 0)
    ),
    0
  );

  if (!data.length || maxVal === 0) {
    return <ChartEmptyState message={emptyMessage} />;
  }

  const width = 560;
  const height = 200;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const ceiling = maxVal <= 4 ? 4 : Math.ceil(maxVal * 1.15);
  const slotW = plotW / data.length;
  const barW = Math.min(22, Math.max(5, slotW * (secondaryKey ? 0.34 : 0.56)));
  const labelStride = Math.max(1, Math.ceil(data.length / 6));
  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="relative select-none">
      {hovered && (
        <div className="pointer-events-none absolute right-2 top-0 z-10 rounded-md border border-lineStrong bg-surfaceHigh px-2.5 py-1 text-[11px] shadow-md">
          <span className="text-muted">{hovered[labelKey]}: </span>
          <strong className="text-ink">
            {primaryLabel} {hovered[primaryKey] || 0}
          </strong>
          {secondaryKey ? (
            <span className="ml-2 text-success">
              · {secondaryLabel} {hovered[secondaryKey] || 0}
            </span>
          ) : null}
        </div>
      )}

      <svg viewBox={`0 0 ${width} ${height}`} className="h-[210px] w-full">
        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + plotH - ratio * plotH;
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--line)"
                strokeDasharray="3 3"
              />
              <text x={padLeft - 6} y={y + 3.5} textAnchor="end" fontSize="10" fill="var(--faint)">
                {Math.round(ceiling * ratio)}
              </text>
            </g>
          );
        })}

        {data.map((row, idx) => {
          const center = padLeft + idx * slotW + slotW / 2;
          const v1 = Number(row?.[primaryKey]) || 0;
          const h1 = (v1 / ceiling) * plotH;
          const v2 = secondaryKey ? Number(row?.[secondaryKey]) || 0 : 0;
          const h2 = (v2 / ceiling) * plotH;

          return (
            <g
              key={idx}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <rect
                x={center - slotW / 2}
                y={padTop}
                width={slotW}
                height={plotH}
                fill={hoverIdx === idx ? 'var(--accent-soft)' : 'transparent'}
                rx="4"
              />
              <rect
                x={secondaryKey ? center - barW - 1 : center - barW / 2}
                y={padTop + plotH - h1}
                width={barW}
                height={Math.max(h1, v1 > 0 ? 3 : 0)}
                rx="3"
                fill={primaryColor}
              />
              {secondaryKey ? (
                <rect
                  x={center + 1}
                  y={padTop + plotH - h2}
                  width={barW}
                  height={Math.max(h2, v2 > 0 ? 3 : 0)}
                  rx="3"
                  fill={secondaryColor}
                />
              ) : null}

              {idx % labelStride === 0 || idx === data.length - 1 ? (
                <text
                  x={center}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--faint)"
                >
                  {row?.[labelKey]}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Clean SVG Donut Chart for Free vs Premium User Distribution.
 */
export function PlanDonutChart({ free = 0, premium = 0 }) {
  const total = (Number(free) || 0) + (Number(premium) || 0);
  if (total === 0) {
    return <ChartEmptyState message="No registered users yet." />;
  }

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const premiumRatio = premium / total;
  const premiumDash = premiumRatio * circumference;
  const freePct = Math.round((free / total) * 100);
  const premPct = 100 - freePct;

  return (
    <div className="flex flex-col items-center justify-center gap-6 py-2 sm:flex-row">
      <div className="relative flex h-[156px] w-[156px] items-center justify-center">
        <svg viewBox="0 0 156 156" className="h-full w-full -rotate-90">
          <circle
            cx="78"
            cy="78"
            r={radius}
            fill="none"
            stroke="var(--surface-high)"
            strokeWidth="18"
          />
          {free > 0 && (
            <circle
              cx="78"
              cy="78"
              r={radius}
              fill="none"
              stroke="#636374"
              strokeWidth="18"
              strokeDasharray={`${circumference} ${circumference}`}
            />
          )}
          {premium > 0 && (
            <circle
              cx="78"
              cy="78"
              r={radius}
              fill="none"
              stroke="#E8B45A"
              strokeWidth="18"
              strokeDasharray={`${premiumDash} ${circumference}`}
              strokeLinecap="round"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-semibold text-ink">{total}</span>
          <span className="text-[10px] uppercase tracking-wider text-faint">Total Users</span>
        </div>
      </div>

      <div className="space-y-3 text-xs">
        <div className="flex items-center gap-2.5">
          <span className="h-3 w-3 rounded-sm bg-[#E8B45A]" />
          <div>
            <p className="font-semibold text-ink">
              Premium Plan · {premium} ({premPct}%)
            </p>
            <p className="text-[11px] text-muted">Active paid &amp; promotional subscribers</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="h-3 w-3 rounded-sm bg-[#636374]" />
          <div>
            <p className="font-semibold text-ink">
              Free Tier · {free} ({freePct}%)
            </p>
            <p className="text-[11px] text-muted">Standard workspace accounts</p>
          </div>
        </div>
      </div>
    </div>
  );
}
