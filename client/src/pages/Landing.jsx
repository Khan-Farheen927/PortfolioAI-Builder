import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Eye,
  FileDown,
  Globe,
  Layers,
  Sparkles,
} from 'lucide-react';
import AnnouncementMarquee from '../components/marketing/AnnouncementMarquee.jsx';
import CinematicHeroStage, {
  CinematicHeroBackdrop,
} from '../components/marketing/CinematicHeroStage.jsx';
import TemplateCard, {
  TemplatePreviewModal,
} from '../components/templates/TemplateCard.jsx';
import PremiumDialog from '../components/templates/PremiumDialog.jsx';
import {
  TEMPLATE_CATALOGUE,
  TEMPLATE_COUNT,
  FREE_TEMPLATE_COUNT,
} from '../data/templateCatalogue.js';
import useTemplateCatalogue from '../hooks/useTemplateCatalogue.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import usePricing from '../hooks/usePricing.js';
import { portfolioService } from '../services/portfolioService.js';
import { ApiError } from '../services/api.js';

const HERO_VIDEO_SRC = (import.meta.env?.VITE_HERO_VIDEO_URL || '').trim();

const FEATURED_TEMPLATE_IDS = [
  'developer',
  'designer',
  'dark',
  'stack-obsidian-column',
  'bento-soft-tiles',
  'showcase-premiere',
];

const HOW_IT_WORKS = [
  {
    step: '01',
    icon: Layers,
    title: 'Choose a Template or Ask Alexa',
    body: `Start with one of ${TEMPLATE_COUNT} live-rendered designs or share quick notes in English, Hindi, or Hinglish with Alexa AI.`,
  },
  {
    step: '02',
    icon: Sparkles,
    title: 'Customize in the 3-Panel Studio',
    body: 'Edit one clean section at a time, upload project screenshots, and watch your live responsive portfolio update immediately.',
  },
  {
    step: '03',
    icon: FileDown,
    title: 'Publish, Download PDF & Share',
    body: 'Publish your unique /p/your-name public URL, copy your portfolio link in one click, or download a template-styled Portfolio PDF.',
  },
];

const PORTFOLIO_SHOWCASE_EXAMPLES = [
  {
    role: 'Full Stack Developer',
    name: 'Riya Mahra',
    templateId: 'developer',
    summary:
      'API observability architecture, full-stack case studies, technical blog posts, and verified GitHub repositories.',
    tags: ['React 18', 'Node.js', 'MongoDB', 'Docker'],
  },
  {
    role: 'Product & UI/UX Designer',
    name: 'Aarav Kulkarni',
    templateId: 'designer',
    summary:
      'Multi-image design system galleries, interactive Figma prototypes, accessibility reviews, and shipped product flows.',
    tags: ['Figma', 'Design Systems', 'Prototyping', 'WCAG AA'],
  },
  {
    role: 'Final-Year CS Student',
    name: 'Ananya Deshmukh',
    templateId: 'student',
    summary:
      'Capstone machine learning & web builds, hackathon highlights, academic coursework, and internship-ready links.',
    tags: ['Python', 'TypeScript', 'PostgreSQL'],
  },
  {
    role: 'Independent Consultant',
    name: 'Kabir Mehta',
    templateId: 'freelancer',
    summary:
      'Client engineering engagements, architecture retrospectives, service scope overview, and direct contact.',
    tags: ['Next.js', 'System Design', 'Cloud'],
  },
];

export default function Landing() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { user, isPremium } = useAuth();
  const { pricing } = usePricing();
  const liveCatalogue = useTemplateCatalogue() || TEMPLATE_CATALOGUE;

  const startHref = user ? '/dashboard/create' : '/signup';
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState(null);
  const [upgradeFor, setUpgradeFor] = useState(null);
  const [busyId, setBusyId] = useState('');
  const [existingPortfolios, setExistingPortfolios] = useState([]);

  useEffect(() => {
    const id = location.hash?.replace('#', '');
    const timer = setTimeout(() => {
      const element = id ? document.getElementById(id) : null;
      if (element) element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else if (!id && typeof window !== 'undefined') window.scrollTo({ top: 0 });
    }, 60);
    return () => clearTimeout(timer);
  }, [location.hash, location.pathname]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    portfolioService
      .list({ sort: 'updated' })
      .then((data) => {
        if (active) setExistingPortfolios(data?.portfolios || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);

  // Strictly 6 featured templates from the real catalogue
  const featuredTemplates = useMemo(() => {
    const picked = [];
    const seen = new Set();
    for (const id of FEATURED_TEMPLATE_IDS) {
      const found =
        liveCatalogue.find((t) => t.id === id) ||
        TEMPLATE_CATALOGUE.find((t) => t.id === id);
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        picked.push(found);
      }
    }
    for (const item of liveCatalogue) {
      if (picked.length >= 6) break;
      if (!seen.has(item.id)) {
        seen.add(item.id);
        picked.push(item);
      }
    }
    return picked.slice(0, 6);
  }, [liveCatalogue]);

  const handleUseTemplate = useCallback(
    async (template) => {
      if (!template) return;
      const locked = template.tier === 'premium' && !isPremium;
      if (locked) {
        setPreviewTemplate(null);
        setUpgradeFor(template);
        return;
      }
      if (!user) {
        setPreviewTemplate(null);
        navigate(`/signup?template=${encodeURIComponent(template.id)}`);
        return;
      }

      setBusyId(template.id);
      try {
        const target = existingPortfolios[0];
        if (target?.id) {
          await portfolioService.selectTemplate(target.id, template.id);
          toast.success(`Switched to ${template.name}`, {
            description: '100% of your existing portfolio content was preserved.',
          });
          navigate(`/dashboard/portfolio/${target.id}/edit`);
        } else {
          const data = await portfolioService.create({
            templateId: template.id,
            title: `${template.name} portfolio`,
          });
          toast.success(`${template.name} selected.`);
          navigate(`/dashboard/portfolio/${data.portfolio.id}/edit`);
        }
      } catch (err) {
        if (err instanceof ApiError && err.code === 'PREMIUM_REQUIRED') {
          setUpgradeFor(template);
        } else {
          toast.error(err?.message || 'Could not select template.');
        }
      } finally {
        setBusyId('');
        setPreviewTemplate(null);
      }
    },
    [existingPortfolios, isPremium, navigate, toast, user]
  );

  return (
    <div className="bg-canvas text-ink">
      {/* Infinite Left-to-Right Announcement Bar */}
      <AnnouncementMarquee />

      {/* ================================================================ */}
      {/* 1. PREMIUM HERO SECTION                                          */}
      {/* ================================================================ */}
      <section className="relative isolate flex min-h-[calc(100vh-6.5rem)] items-center overflow-hidden border-b border-line">
        <CinematicHeroBackdrop
          videoSrc={HERO_VIDEO_SRC}
          videoReady={videoReady}
          videoFailed={videoFailed}
          onCanPlay={() => setVideoReady(true)}
          onError={() => setVideoFailed(true)}
        />

        <div className="mx-auto w-full max-w-[1380px] px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-[0.82fr_1.18fr] lg:gap-12 xl:grid-cols-[0.78fr_1.22fr]">
            <div className="max-w-xl animate-rise">
              <div className="flex flex-wrap items-center gap-2">
                <span className="eyebrow-accent">
                  <Sparkles size={12} aria-hidden="true" />
                  AI Portfolio Builder &amp; Publishing Studio
                </span>
                <span className="badge-cyan">{TEMPLATE_COUNT} Live Templates</span>
              </div>

              <h1 className="mt-5 text-balance text-[36px] font-semibold leading-[1.06] tracking-[-0.035em] text-ink sm:text-[48px] lg:text-[54px]">
                Create, publish &amp; share a{' '}
                <span className="text-gradient-accent">standout portfolio.</span>
              </h1>

              <p className="mt-5 max-w-xl text-[15.5px] leading-7 text-muted sm:text-[16px]">
                Built for students, freshers, job seekers, and professionals. Collaborate with Alexa AI, customize{' '}
                {TEMPLATE_COUNT} responsive templates in a clean 3-panel studio, publish a shareable{' '}
                <code className="rounded border border-line bg-surfaceRaised px-1.5 py-0.5 font-mono text-[13px] text-ink">
                  /p/your-name
                </code>{' '}
                portfolio link, and download a polished Portfolio PDF.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to={startHref} className="btn-primary h-11 px-6 text-[14px]">
                  {user ? 'Start Building' : 'Start Building'}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
                <Link to="/templates" className="btn-secondary h-11 px-5 text-[14px]">
                  Explore Templates
                </Link>
              </div>

              <ul className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12.5px] text-muted">
                {[
                  `First portfolio + ${FREE_TEMPLATE_COUNT} templates free`,
                  'Publish public link & Download Portfolio PDF',
                  pricing?.intro
                    ? `${pricing.intro.display} for ${pricing.intro.days}-day Premium access`
                    : `${TEMPLATE_COUNT} templates included`,
                ].map((item) => (
                  <li key={item} className="inline-flex items-center gap-1.5">
                    <Check size={13} className="shrink-0 text-brandCyan-ink" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Cinematic Live Animated Portfolio Preview */}
            <CinematicHeroStage />
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 2. FEATURED TEMPLATES SECTION (EXACTLY 6 TEMPLATES)              */}
      {/* ================================================================ */}
      <section id="templates" className="border-b border-line py-20">
        <div className="container-wide">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="eyebrow">Featured Templates</p>
              <h2 className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-ink sm:text-[34px]">
                Curated designs, rendered live.
              </h2>
              <p className="mt-2 text-[14.5px] leading-7 text-muted">
                Switch templates anytime without losing your writing, photos, or project case studies. Explore six
                signature layouts below or browse all {TEMPLATE_COUNT} designs in the gallery.
              </p>
            </div>
            <Link to="/templates" className="btn-secondary shrink-0">
              View All Templates
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featuredTemplates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                locked={template.tier === 'premium' && !isPremium}
                used={existingPortfolios.some((p) => p.templateId === template.id)}
                busy={busyId === template.id}
                onPreview={setPreviewTemplate}
                onUse={handleUseTemplate}
              />
            ))}
          </div>

          <div className="mt-10 flex justify-center">
            <Link to="/templates" className="btn-primary px-6">
              View All Templates ({TEMPLATE_COUNT})
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 3. HOW IT WORKS SECTION (3 CLEAN STEPS)                          */}
      {/* ================================================================ */}
      <section id="how-it-works" className="border-b border-line bg-surface/40 py-20">
        <div className="container-wide">
          <div className="max-w-2xl">
            <p className="eyebrow">How It Works</p>
            <h2 className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-ink sm:text-[34px]">
              From notes to a live portfolio in three steps.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {HOW_IT_WORKS.map(({ step, icon: Icon, title, body }) => (
              <div key={step} className="surface-card flex flex-col p-6">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent-hover">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="font-mono text-[12px] font-semibold text-faint">
                    STEP {step}
                  </span>
                </div>
                <h3 className="mt-5 text-[17px] font-semibold text-ink">{title}</h3>
                <p className="mt-2 text-[13.5px] leading-6 text-muted">{body}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface px-5 py-4">
            <p className="text-[13.5px] text-muted">
              Want to explore Alexa AI, AI Project Builder, Portfolio Analyzer, Blog Studio, and Portfolio PDF Export in depth?
            </p>
            <Link to="/features" className="btn-secondary btn-sm shrink-0">
              Explore All 12 Platform Features
              <ArrowRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 4. PORTFOLIO EXAMPLES SECTION                                    */}
      {/* ================================================================ */}
      <section id="examples" className="border-b border-line py-20">
        <div className="container-wide">
          <div className="max-w-2xl">
            <p className="eyebrow">Portfolio Examples</p>
            <h2 className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-ink sm:text-[34px]">
              Structured for every engineering &amp; creative track.
            </h2>
            <p className="mt-2 text-[14.5px] leading-7 text-muted">
              Preview how different disciplines organize case studies, technical stacks, and live links on PortiAI.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PORTFOLIO_SHOWCASE_EXAMPLES.map((example) => (
              <article
                key={example.name}
                className="surface-card flex flex-col justify-between p-5"
              >
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-hover">
                    <Globe size={12} aria-hidden="true" />
                    {example.role}
                  </span>
                  <h3 className="mt-2 text-[16px] font-semibold text-ink">{example.name}</h3>
                  <p className="mt-2 text-[13px] leading-6 text-muted">{example.summary}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {example.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded border border-line bg-canvas px-2 py-0.5 text-[11px] text-muted"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-5 border-t border-line pt-3.5">
                  <Link
                    to={`/templates/${example.templateId}`}
                    className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-accent-hover hover:underline"
                  >
                    <Eye size={13} aria-hidden="true" />
                    Preview {example.templateId} layout
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* 5. FINAL CALL-TO-ACTION SECTION                                  */}
      {/* ================================================================ */}
      <section className="py-20">
        <div className="container-wide">
          <div className="rounded-2xl border border-line bg-surface px-6 py-12 text-center sm:px-12 sm:py-16">
            <span className="eyebrow-accent">
              <Sparkles size={12} aria-hidden="true" />
              Ready to Launch
            </span>
            <h2 className="mx-auto mt-4 max-w-2xl text-balance text-[28px] font-semibold tracking-[-0.03em] text-ink sm:text-[38px]">
              Create, publish, download &amp; share your professional portfolio today.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-[14.5px] leading-7 text-muted">
              Start free, switch across templates anytime without losing content, share your unique public portfolio link, and download a recruiter-ready Portfolio PDF.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Link to={startHref} className="btn-primary h-11 px-6 text-[14px]">
                Start Building
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link to="/templates" className="btn-secondary h-11 px-5 text-[14px]">
                Explore Templates
              </Link>
              <Link to="/features" className="btn-ghost h-11 px-4 text-[14px]">
                See All Features
              </Link>
            </div>
          </div>
        </div>
      </section>

      <TemplatePreviewModal
        template={previewTemplate}
        onClose={() => setPreviewTemplate(null)}
        onUse={handleUseTemplate}
        locked={previewTemplate ? previewTemplate.tier === 'premium' && !isPremium : false}
        busy={Boolean(busyId)}
      />

      <PremiumDialog
        template={upgradeFor}
        open={Boolean(upgradeFor)}
        onClose={() => setUpgradeFor(null)}
      />
    </div>
  );
}
