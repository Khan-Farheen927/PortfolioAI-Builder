import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  Briefcase,
  Calendar,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  Globe,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  Pause,
  Play,
  Send,
} from 'lucide-react';
import { RIYA_PORTFOLIO, RIYA_SCENES } from '../../data/riyaPortfolioData.js';

const SCENE_INTERVAL_MS = 2550; // ~800ms smooth vertical scroll + ~1.75s stationary dwell per section

/**
 * Subtle, restrained ambient hero backdrop.
 *
 * Keeps the canvas predominantly deep black (#08090F) in dark mode with soft
 * violet radial lighting and an optional muted HTML5 <video> hook if configured.
 */
export function CinematicHeroBackdrop({ videoSrc, videoReady, videoFailed, onCanPlay, onError }) {
  return (
    <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 ambient-studio-canvas" />
      <div className="absolute inset-0 studio-grid opacity-70" />

      {!videoFailed ? (
        <video
          autoPlay={Boolean(videoSrc)}
          muted
          loop
          playsInline
          preload={videoSrc ? 'metadata' : 'none'}
          src={videoSrc || undefined}
          onCanPlay={onCanPlay}
          onError={onError}
          className={`h-full w-full object-cover transition-opacity duration-700 ${
            videoReady && videoSrc ? 'opacity-20' : 'opacity-0'
          }`}
        />
      ) : null}

      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--canvas) 65%, transparent) 78%, var(--canvas) 100%)',
        }}
      />
    </div>
  );
}

/**
 * Realistic Live Personal Portfolio Website Preview ("Riya Mahra — Full Stack Developer").
 *
 * Renders a complete 7-section personal portfolio webpage inside a clean browser
 * frame and smoothly scrolls vertically through Profile, About, Skills, Projects,
 * Blog, Experience & Education, and Contact before seamlessly returning to the top.
 */
export default function CinematicHeroStage() {
  const [sceneIndex, setSceneIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [maxScroll, setMaxScroll] = useState(1);

  const viewportRef = useRef(null);
  const sheetRef = useRef(null);
  const sectionRefs = useRef([]);

  // Respect prefers-reduced-motion and clean up listener on unmount
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(Boolean(media.matches));
    sync();
    if (media.addEventListener) {
      media.addEventListener('change', sync);
      return () => media.removeEventListener('change', sync);
    }
    media.addListener(sync);
    return () => media.removeListener(sync);
  }, []);

  // Measure section offsets inside the continuous portfolio webpage sheet
  const recalculateScroll = useCallback((targetIndex) => {
    const viewport = viewportRef.current;
    const sheet = sheetRef.current;
    const section = sectionRefs.current[targetIndex];
    if (!viewport || !sheet || !section) return;

    const totalScrollable = Math.max(0, sheet.scrollHeight - viewport.clientHeight);
    setMaxScroll(Math.max(1, totalScrollable));

    if (targetIndex === 0) {
      setScrollOffset(0);
      return;
    }

    const desired = Math.min(section.offsetTop, totalScrollable);
    setScrollOffset(Math.max(0, desired));
  }, []);

  useEffect(() => {
    recalculateScroll(sceneIndex);
  }, [sceneIndex, recalculateScroll]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleResize = () => recalculateScroll(sceneIndex);
    window.addEventListener('resize', handleResize);

    let observer = null;
    if (typeof ResizeObserver !== 'undefined' && sheetRef.current) {
      observer = new ResizeObserver(() => recalculateScroll(sceneIndex));
      observer.observe(sheetRef.current);
      if (viewportRef.current) observer.observe(viewportRef.current);
    }

    return () => {
      window.removeEventListener('resize', handleResize);
      if (observer) observer.disconnect();
    };
  }, [sceneIndex, recalculateScroll]);

  // Continuous auto-browsing timer with clean teardown
  useEffect(() => {
    if (!playing || hovered || reducedMotion) return undefined;
    const timer = window.setInterval(() => {
      setSceneIndex((current) => (current + 1) % RIYA_SCENES.length);
    }, SCENE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [playing, hovered, reducedMotion]);

  const activeScene = RIYA_SCENES[sceneIndex] || RIYA_SCENES[0];
  const scrollProgressRatio = Math.min(1, Math.max(0, scrollOffset / maxScroll));

  const handleSelectScene = (idx) => {
    setSceneIndex(idx);
  };

  return (
    <div
      className="portiai-hero-stage relative w-full"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Subtle violet ambient glow behind the browser window */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 -z-10 rounded-3xl opacity-75 blur-3xl"
        style={{ background: 'var(--hero-stage-glow)' }}
      />

      {/* Clean Dominant Browser Window Frame */}
      <div className="overflow-hidden rounded-2xl border border-white/[0.10] bg-surface shadow-float">
        {/* Top Browser Chrome */}
        <div className="flex items-center justify-between gap-2 border-b border-line bg-canvasAlt px-4 py-2.5 sm:px-4.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F56]/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#FFBD2E]/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#27C93F]/80" />
          </div>

          <div className="flex min-w-0 items-center gap-1.5 truncate rounded-md border border-line bg-surface px-3 py-1 font-mono text-[11px] text-muted">
            <Lock size={10} className="shrink-0 text-accent-secondary" aria-hidden="true" />
            <span className="truncate">https://{RIYA_PORTFOLIO.url}</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-accent-line bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-medium text-accent sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              {sceneIndex + 1}/{RIYA_SCENES.length} · {activeScene.label}
            </span>
            <button
              type="button"
              onClick={() => setPlaying((prev) => !prev)}
              className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-line bg-surface text-muted transition-colors hover:border-lineHover hover:text-ink"
              aria-label={playing ? 'Pause live portfolio tour' : 'Play live portfolio tour'}
              title={playing ? 'Pause auto-scroll' : 'Resume auto-scroll'}
            >
              {playing ? <Pause size={11} aria-hidden="true" /> : <Play size={11} aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Subtle Segmented Scene Progress Bar */}
        <div
          className="grid grid-cols-7 gap-1 border-b border-line bg-canvasAlt/70 px-3.5 py-1"
          aria-hidden="true"
        >
          {RIYA_SCENES.map((scene, idx) => {
            const isPast = idx < sceneIndex;
            const isCurrent = idx === sceneIndex;
            return (
              <div key={scene.id} className="h-[2px] overflow-hidden rounded-full bg-line">
                {isPast ? (
                  <div className="h-full w-full bg-accent-secondary" />
                ) : isCurrent ? (
                  <div
                    key={`${scene.id}-${playing && !hovered && !reducedMotion ? 'run' : 'hold'}`}
                    className={`h-full w-full bg-accent ${
                      playing && !hovered && !reducedMotion ? 'riya-progress-fill' : ''
                    }`}
                  />
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Sticky Personal Portfolio Website Header (Inside Riya Mahra's Site) */}
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] bg-[#0B0C14] px-4 py-2.5 text-white">
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={RIYA_PORTFOLIO.photo}
              alt={RIYA_PORTFOLIO.name}
              width="26"
              height="26"
              className="h-6 w-6 shrink-0 rounded-full object-cover object-top ring-1 ring-[#A855F7]/50"
            />
            <div className="min-w-0">
              <p className="truncate text-[12px] font-semibold tracking-[-0.01em] text-white">
                {RIYA_PORTFOLIO.name}
              </p>
            </div>
          </div>

          <nav
            aria-label="Riya Mahra portfolio sections"
            className="flex items-center gap-0.5 overflow-x-auto scrollbar-none"
          >
            {RIYA_SCENES.map((scene, idx) => {
              const active = idx === sceneIndex;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => handleSelectScene(idx)}
                  aria-current={active ? 'true' : undefined}
                  className={`shrink-0 rounded-md px-2 py-1 text-[10.5px] font-medium transition-colors ${
                    active
                      ? 'bg-[#9333EA]/25 text-[#E9D5FF] ring-1 ring-[#A855F7]/40'
                      : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  {scene.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Continuous Scrollable Portfolio Webpage Viewport */}
        <div
          ref={viewportRef}
          className="relative h-[475px] overflow-hidden bg-[#090A11] text-white sm:h-[535px] lg:h-[565px]"
        >
          {/* Realistic Website Scrollbar Indicator */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 right-1 top-2 z-20 w-1 rounded-full bg-white/[0.04]"
          >
            <div
              className="w-full rounded-full bg-[#A855F7]/55 transition-transform duration-700 ease-out"
              style={{
                height: '16%',
                transform: `translateY(${Math.round(scrollProgressRatio * 520)}%)`,
              }}
            />
          </div>

          {/* Continuous Webpage Sheet */}
          <div
            ref={sheetRef}
            className="riya-portfolio-sheet"
            style={{ transform: `translate3d(0, -${scrollOffset}px, 0)` }}
          >
            {/* ============================================================ */}
            {/* SCENE 1: PROFILE / INTRODUCTION                              */}
            {/* ============================================================ */}
            <section
              ref={(el) => {
                sectionRefs.current[0] = el;
              }}
              data-scene="profile"
              className="flex min-h-[475px] flex-col justify-center border-b border-white/[0.07] px-5 py-6 sm:min-h-[535px] sm:px-7 lg:min-h-[565px]"
              style={{
                background:
                  'radial-gradient(ellipse 70% 55% at 80% 24%, rgba(147, 51, 234, 0.16), transparent 68%), #090A11',
              }}
            >
              <div className="grid items-center gap-5 sm:grid-cols-[1.22fr_0.78fr] sm:gap-6">
                <div className="order-2 sm:order-1">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#A855F7]/30 bg-[#9333EA]/12 px-2.5 py-1 text-[10.5px] font-medium text-[#E9D5FF]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80]" />
                    {RIYA_PORTFOLIO.availability}
                  </div>

                  <h2 className="mt-3.5 text-[24px] font-semibold leading-[1.1] tracking-[-0.03em] text-white sm:text-[30px]">
                    {RIYA_PORTFOLIO.name}
                  </h2>
                  <p className="mt-1 text-[13.5px] font-medium text-[#C084FC] sm:text-[15px]">
                    {RIYA_PORTFOLIO.title}
                  </p>

                  <p className="mt-3 text-[12.5px] leading-relaxed text-[#A1A1AA] sm:text-[13px]">
                    {RIYA_PORTFOLIO.intro}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#A855F7] to-[#9333EA] px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-sm">
                      View Projects
                      <ArrowUpRight size={12} aria-hidden="true" />
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#14151F] px-3 py-1.5 text-[11.5px] font-medium text-[#E4E4E7]">
                      <Download size={11} aria-hidden="true" />
                      Resume PDF
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-white/[0.07] pt-3 text-[11px] text-[#A1A1AA]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={11} className="text-[#C084FC]" aria-hidden="true" />
                      {RIYA_PORTFOLIO.location}
                    </span>
                    {RIYA_PORTFOLIO.socials.map((soc) => (
                      <span key={soc.label} className="inline-flex items-center gap-1 text-[#D4D4D8]">
                        <Globe size={10} className="text-[#A855F7]" aria-hidden="true" />
                        {soc.label}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Large Realistic Portrait of Riya Mahra */}
                <div className="order-1 mx-auto w-full max-w-[175px] sm:order-2 sm:max-w-[210px]">
                  <div className="overflow-hidden rounded-2xl border border-white/12 bg-[#14151F] p-1.5 shadow-xl">
                    <img
                      src={RIYA_PORTFOLIO.photo}
                      alt={`${RIYA_PORTFOLIO.name} — ${RIYA_PORTFOLIO.title}`}
                      width="420"
                      height="500"
                      className="aspect-[4/4.7] w-full rounded-xl object-cover object-top"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* ============================================================ */}
            {/* SCENE 2: ABOUT ME                                            */}
            {/* ============================================================ */}
            <section
              ref={(el) => {
                sectionRefs.current[1] = el;
              }}
              data-scene="about"
              className="flex min-h-[475px] flex-col justify-center border-b border-white/[0.07] bg-[#0B0C14] px-5 py-6 sm:min-h-[535px] sm:px-7 lg:min-h-[565px]"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#C084FC]">
                    01 · About Me
                  </p>
                  <h3 className="mt-1 text-[18px] font-semibold tracking-[-0.02em] text-white sm:text-[20px]">
                    {RIYA_PORTFOLIO.about.headline}
                  </h3>
                </div>
                <img
                  src={RIYA_PORTFOLIO.photo}
                  alt={RIYA_PORTFOLIO.name}
                  width="36"
                  height="36"
                  className="hidden h-9 w-9 shrink-0 rounded-full object-cover object-top ring-1 ring-white/15 sm:block"
                />
              </div>

              <div className="mt-3.5 space-y-2.5 text-[12.5px] leading-relaxed text-[#A1A1AA]">
                {RIYA_PORTFOLIO.about.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {RIYA_PORTFOLIO.about.metrics.map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl border border-white/[0.08] bg-[#14151F] px-3 py-2.5"
                  >
                    <p className="text-[16px] font-semibold tracking-tight text-white sm:text-[18px]">
                      {metric.value}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-[#A1A1AA]">{metric.label}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#14151F]/80 p-3.5">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#D4D4D8]">
                  Engineering Focus &amp; Career Interests
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {RIYA_PORTFOLIO.about.interests.map((interest) => (
                    <div key={interest} className="flex items-center gap-2 text-[11.5px] text-[#E4E4E7]">
                      <CheckCircle2 size={12} className="shrink-0 text-[#A855F7]" aria-hidden="true" />
                      <span>{interest}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* ============================================================ */}
            {/* SCENE 3: TECHNICAL SKILLS                                    */}
            {/* ============================================================ */}
            <section
              ref={(el) => {
                sectionRefs.current[2] = el;
              }}
              data-scene="skills"
              className="flex min-h-[475px] flex-col justify-center border-b border-white/[0.07] bg-[#090A11] px-5 py-6 sm:min-h-[535px] sm:px-7 lg:min-h-[565px]"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#C084FC]">
                    02 · Technical Stack
                  </p>
                  <h3 className="mt-1 text-[18px] font-semibold tracking-[-0.02em] text-white sm:text-[20px]">
                    Core Languages, Frameworks &amp; Cloud Tooling
                  </h3>
                </div>
                <Code2 size={18} className="shrink-0 text-[#A855F7]" aria-hidden="true" />
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {RIYA_PORTFOLIO.skillGroups.map((group) => (
                  <div
                    key={group.category}
                    className="rounded-xl border border-white/[0.08] bg-[#14151F] p-3.5"
                  >
                    <p className="text-[12px] font-semibold text-white">{group.category}</p>
                    <div className="mt-3 space-y-2.5">
                      {group.skills.map((skill) => (
                        <div key={skill.name}>
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-[#E4E4E7]">{skill.name}</span>
                            <span className="font-mono text-[10px] text-[#C084FC]">{skill.level}%</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#9333EA] to-[#C084FC]"
                              style={{ width: `${skill.level}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-3.5 flex flex-wrap gap-1.5">
                {RIYA_PORTFOLIO.coreTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-white/[0.08] bg-[#14151F] px-2.5 py-1 text-[10.5px] font-medium text-[#D4D4D8]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </section>

            {/* ============================================================ */}
            {/* SCENE 4: FEATURED PROJECTS                                   */}
            {/* ============================================================ */}
            <section
              ref={(el) => {
                sectionRefs.current[3] = el;
              }}
              data-scene="projects"
              className="flex min-h-[475px] flex-col justify-center border-b border-white/[0.07] bg-[#0B0C14] px-5 py-6 sm:min-h-[535px] sm:px-7 lg:min-h-[565px]"
            >
              <div className="flex items-end justify-between gap-2">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#C084FC]">
                    03 · Featured Projects
                  </p>
                  <h3 className="mt-1 text-[18px] font-semibold tracking-[-0.02em] text-white sm:text-[20px]">
                    Production Applications by {RIYA_PORTFOLIO.name}
                  </h3>
                </div>
                <span className="font-mono text-[10.5px] text-[#A1A1AA]">Selected Work</span>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {RIYA_PORTFOLIO.projects.map((project) => (
                  <article
                    key={project.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-white/[0.10] bg-[#14151F] shadow-sm"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-white/[0.08] bg-[#08090F]">
                      <img
                        src={project.thumbnail}
                        alt={project.name}
                        width="720"
                        height="450"
                        className="h-full w-full object-cover object-top"
                      />
                      <span className="absolute right-2.5 top-2.5 rounded-full bg-black/70 px-2 py-0.5 text-[9.5px] font-medium text-white backdrop-blur-sm">
                        {project.role}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <h4 className="text-[13.5px] font-semibold leading-snug text-white">
                          {project.name}
                        </h4>
                        <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-[#A1A1AA]">
                          {project.description}
                        </p>
                      </div>
                      <div className="mt-3 space-y-2.5">
                        <div className="flex flex-wrap gap-1">
                          {project.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded border border-[#A855F7]/25 bg-[#9333EA]/12 px-1.5 py-0.5 text-[9.5px] font-medium text-[#E9D5FF]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                        <div className="flex items-center gap-3 border-t border-white/[0.07] pt-2 text-[10.5px] font-semibold text-[#C084FC]">
                          <span className="inline-flex items-center gap-1">
                            <ExternalLink size={11} aria-hidden="true" /> Live Demo
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#D4D4D8]">
                            <Code2 size={11} aria-hidden="true" /> GitHub
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* ============================================================ */}
            {/* SCENE 5: TECHNICAL BLOG                                      */}
            {/* ============================================================ */}
            <section
              ref={(el) => {
                sectionRefs.current[4] = el;
              }}
              data-scene="blog"
              className="flex min-h-[475px] flex-col justify-center border-b border-white/[0.07] bg-[#090A11] px-5 py-6 sm:min-h-[535px] sm:px-7 lg:min-h-[565px]"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#C084FC]">
                    04 · Engineering Blog
                  </p>
                  <h3 className="mt-1 text-[18px] font-semibold tracking-[-0.02em] text-white sm:text-[20px]">
                    Notes on Architecture, React &amp; Backend Systems
                  </h3>
                </div>
                <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-[#14151F] px-2.5 py-1 sm:flex">
                  <img
                    src={RIYA_PORTFOLIO.photo}
                    alt={RIYA_PORTFOLIO.name}
                    width="20"
                    height="20"
                    className="h-5 w-5 rounded-full object-cover object-top"
                  />
                  <span className="text-[10.5px] font-medium text-[#E4E4E7]">{RIYA_PORTFOLIO.name}</span>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {RIYA_PORTFOLIO.blogPosts.map((post) => (
                  <article
                    key={post.id}
                    className="grid gap-3 rounded-xl border border-white/[0.08] bg-[#14151F] p-3 sm:grid-cols-[136px_1fr] sm:items-center"
                  >
                    <div className="hidden aspect-[16/10] overflow-hidden rounded-lg border border-white/[0.08] bg-[#08090F] sm:block">
                      <img
                        src={post.thumbnail}
                        alt={post.title}
                        width="272"
                        height="170"
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-[#A1A1AA]">
                        <span className="rounded bg-[#9333EA]/15 px-1.5 py-0.5 font-medium text-[#E9D5FF]">
                          {post.category}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={10} aria-hidden="true" />
                          {post.date}
                        </span>
                        <span>· {post.readTime}</span>
                      </div>
                      <h4 className="mt-1.5 text-[13.5px] font-semibold leading-snug text-white">
                        {post.title}
                      </h4>
                      <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-[#A1A1AA]">
                        {post.excerpt}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* ============================================================ */}
            {/* SCENE 6: EXPERIENCE & EDUCATION                              */}
            {/* ============================================================ */}
            <section
              ref={(el) => {
                sectionRefs.current[5] = el;
              }}
              data-scene="experience"
              className="flex min-h-[475px] flex-col justify-center border-b border-white/[0.07] bg-[#0B0C14] px-5 py-6 sm:min-h-[535px] sm:px-7 lg:min-h-[565px]"
            >
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#C084FC]">
                  05 · Experience &amp; Education
                </p>
                <h3 className="mt-1 text-[18px] font-semibold tracking-[-0.02em] text-white sm:text-[20px]">
                  Career Timeline &amp; Academic Background
                </h3>
              </div>

              <div className="relative mt-4 space-y-3 border-l border-white/12 pl-4">
                {RIYA_PORTFOLIO.timeline.map((item) => (
                  <div
                    key={`${item.role}-${item.period}`}
                    className="relative rounded-xl border border-white/[0.08] bg-[#14151F] p-3"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute -left-[21px] top-4 h-2.5 w-2.5 rounded-full border-2 border-[#0B0C14] bg-[#A855F7]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        {item.type === 'Education' ? (
                          <GraduationCap size={13} className="text-[#C084FC]" aria-hidden="true" />
                        ) : (
                          <Briefcase size={13} className="text-[#A855F7]" aria-hidden="true" />
                        )}
                        <span className="text-[12.5px] font-semibold text-white">{item.role}</span>
                      </div>
                      <span className="font-mono text-[10.5px] text-[#C084FC]">{item.period}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium text-[#D4D4D8]">{item.org}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#A1A1AA]">{item.detail}</p>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {RIYA_PORTFOLIO.achievements.map((ach) => (
                  <span
                    key={ach}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#14151F] px-2.5 py-1 text-[10.5px] text-[#E4E4E7]"
                  >
                    <Award size={11} className="shrink-0 text-[#C084FC]" aria-hidden="true" />
                    {ach}
                  </span>
                ))}
              </div>
            </section>

            {/* ============================================================ */}
            {/* SCENE 7: CONTACT & PORTFOLIO FOOTER                          */}
            {/* ============================================================ */}
            <section
              ref={(el) => {
                sectionRefs.current[6] = el;
              }}
              data-scene="contact"
              className="flex min-h-[475px] flex-col justify-between bg-[#090A11] px-5 pb-4 pt-6 sm:min-h-[535px] sm:px-7 lg:min-h-[565px]"
            >
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#C084FC]">
                  06 · Get In Touch
                </p>
                <h3 className="mt-1 text-[18px] font-semibold tracking-[-0.02em] text-white sm:text-[20px]">
                  Let’s Build Something Exceptional Together
                </h3>

                <div className="mt-4 grid gap-4 sm:grid-cols-[0.92fr_1.08fr]">
                  {/* Direct Contact Card */}
                  <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#14151F] p-3.5">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <img
                          src={RIYA_PORTFOLIO.photo}
                          alt={RIYA_PORTFOLIO.name}
                          width="38"
                          height="38"
                          className="h-9 w-9 rounded-full object-cover object-top ring-1 ring-[#A855F7]/50"
                        />
                        <div>
                          <p className="text-[12.5px] font-semibold text-white">{RIYA_PORTFOLIO.name}</p>
                          <p className="text-[11px] text-[#A1A1AA]">{RIYA_PORTFOLIO.title}</p>
                        </div>
                      </div>

                      <div className="mt-3.5 space-y-2 text-[11.5px] text-[#D4D4D8]">
                        <p className="flex items-center gap-2">
                          <Mail size={12} className="shrink-0 text-[#C084FC]" aria-hidden="true" />
                          <span className="truncate">{RIYA_PORTFOLIO.email}</span>
                        </p>
                        <p className="flex items-center gap-2">
                          <MapPin size={12} className="shrink-0 text-[#A855F7]" aria-hidden="true" />
                          <span>{RIYA_PORTFOLIO.location}</span>
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-1.5 border-t border-white/[0.07] pt-3">
                      {RIYA_PORTFOLIO.socials.map((soc) => (
                        <span
                          key={soc.label}
                          className="rounded-md border border-white/10 bg-[#0D0E16] px-2 py-1 text-[10px] font-medium text-[#E4E4E7]"
                        >
                          {soc.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Realistic Portfolio Contact Form */}
                  <div className="rounded-xl border border-white/[0.08] bg-[#14151F] p-3.5">
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="block text-[10px] font-medium text-[#A1A1AA]">Your Name</span>
                          <div className="mt-1 rounded-md border border-white/10 bg-[#0D0E16] px-2.5 py-1.5 text-[11px] text-[#E4E4E7]">
                            Ananya Rao
                          </div>
                        </div>
                        <div>
                          <span className="block text-[10px] font-medium text-[#A1A1AA]">Work Email</span>
                          <div className="mt-1 truncate rounded-md border border-white/10 bg-[#0D0E16] px-2.5 py-1.5 text-[11px] text-[#E4E4E7]">
                            hiring@acmecloud.io
                          </div>
                        </div>
                      </div>
                      <div>
                        <span className="block text-[10px] font-medium text-[#A1A1AA]">Message</span>
                        <div className="mt-1 rounded-md border border-white/10 bg-[#0D0E16] px-2.5 py-2 text-[11px] leading-snug text-[#D4D4D8]">
                          Hi Riya — loved your LogiTrace architecture post. Let’s connect regarding our Senior Full-Stack Engineer opening.
                        </div>
                      </div>
                      <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#A855F7] to-[#9333EA] px-3 py-1.5 text-[11.5px] font-semibold text-white">
                        <Send size={11} aria-hidden="true" />
                        Send Message to Riya
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Personal Portfolio Footer */}
              <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3 text-[10.5px] text-[#A1A1AA]">
                <span>© {new Date().getFullYear()} {RIYA_PORTFOLIO.name} · All rights reserved</span>
                <span className="text-[#C084FC]">Published on {RIYA_PORTFOLIO.url}</span>
              </footer>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
