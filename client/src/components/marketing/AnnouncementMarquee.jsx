import { Sparkles } from 'lucide-react';
import { PORTIAI_ANNOUNCEMENTS } from '../../data/announcements.js';

function MarqueeRun({ items, duplicate = false }) {
  return (
    <ul
      aria-hidden={duplicate ? 'true' : undefined}
      className="flex shrink-0 items-center gap-7 pr-7 sm:gap-9 sm:pr-9"
    >
      {items.map((item) => (
        <li
          key={`${duplicate ? 'dup' : 'src'}-${item.id}`}
          className="inline-flex shrink-0 items-center gap-7 sm:gap-9"
        >
          <span className="inline-flex items-center gap-2.5 text-[12.5px] font-medium tracking-[-0.005em] text-ink sm:text-[13px]">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                item.accent === 'cyan' ? 'bg-brandCyan' : 'bg-accent'
              }`}
            />
            <span>{item.text}</span>
          </span>
          <Sparkles
            size={12}
            aria-hidden="true"
            className={item.accent === 'cyan' ? 'shrink-0 text-brandCyan-ink' : 'shrink-0 text-accent-hover'}
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * Infinite Horizontal Marquee / Scrolling Announcement Ticker.
 *
 * - Positioned directly below the main navigation bar on the landing page.
 * - Scrolls smoothly from left to right (`portiai-marquee-ltr`) using pure CSS
 *   keyframes with two identical content tracks so there are zero jumps or JS timers.
 * - Pauses on pointer hover or keyboard focus, and respects `prefers-reduced-motion`.
 */
export default function AnnouncementMarquee({ items = PORTIAI_ANNOUNCEMENTS }) {
  if (!Array.isArray(items) || items.length === 0) return null;

  return (
    <aside
      aria-label="PortiAI platform highlights"
      className="relative isolate border-b border-line bg-sidebar"
      style={{
        backgroundImage: 'var(--marquee-bg)',
      }}
    >
      <div
        className="portiai-marquee-shell py-2.5"
        style={{
          WebkitMaskImage:
            'linear-gradient(90deg, transparent 0%, #000 4%, #000 96%, transparent 100%)',
          maskImage:
            'linear-gradient(90deg, transparent 0%, #000 4%, #000 96%, transparent 100%)',
        }}
      >
        <div className="portiai-marquee-track">
          <MarqueeRun items={items} />
          <MarqueeRun items={items} duplicate />
        </div>
      </div>
    </aside>
  );
}
