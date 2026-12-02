import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  Cpu,
  FileText,
  FolderKanban,
  Gauge,
  Globe,
  Layers,
  MessageSquareText,
  Palette,
  Share2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  TEMPLATE_COUNT,
  FREE_TEMPLATE_COUNT,
  PREMIUM_TEMPLATE_COUNT,
  TEMPLATE_LAYOUTS,
} from '../data/templateCatalogue.js';
import { TEMPLATE_STYLES } from '../data/templateStyles.js';
import { useAuth } from '../context/AuthContext.jsx';

const FEATURE_CATEGORIES = [
  {
    id: 'ai-portfolio-builder',
    badge: '01 · Guided Creation',
    icon: Wand2,
    title: 'AI Portfolio Builder',
    description:
      'Build a complete, recruiter-ready portfolio inside a clean 3-panel studio (11 focused sections on the left, active section form in the center, and a wide live responsive preview on the right).',
    benefits: [
      'Renders only one active section at a time so forms never feel overwhelming',
      'Built-in Undo / Redo snapshot history, autosave status, and validation checks',
      'Desktop, Tablet, Mobile, and Fullscreen Expand live preview modes',
    ],
    demoLines: [
      { label: 'Left Sidebar', value: '11 structured sections (Basic Info → Settings)' },
      { label: 'Center Form', value: 'Focused active section with Ask Alexa hooks' },
      { label: 'Right Stage', value: 'Live interactive template preview + Expand' },
    ],
    ctaLabel: 'Open Portfolio Builder',
    ctaTo: '/dashboard/builder',
  },
  {
    id: 'alexa-ai-assistant',
    badge: '02 · Global Personal AI',
    icon: MessageSquareText,
    title: 'AI Writing Assistant (Alexa)',
    description:
      'Meet Alexa — your global personal AI assistant accessible across every page of PortiAI. Switch seamlessly between Page Context Mode and General Career & Tech Chat Mode.',
    benefits: [
      'Understands English, Hindi, and Hinglish with browser SpeechRecognition voice input',
      'Rewrite, Improve Grammar, Translate to English, Shorten, Expand & Explain Fields',
      'Strict non-hallucination & confirm-before-overwrite safety on every field',
    ],
    demoLines: [
      { label: 'Context Mode', value: 'Knows your active page, template, score & field' },
      { label: 'General Mode', value: 'Resumes, English intros, roadmaps & interviews' },
      { label: 'Voice Input', value: 'Speak in en-IN or hi-IN; review before sending' },
    ],
    ctaLabel: 'Start Writing with Alexa',
    ctaTo: '/signup',
  },
  {
    id: 'ai-project-builder',
    badge: '03 · Case Study Blueprints',
    icon: Cpu,
    title: 'AI Project Builder',
    description:
      'Turn raw project notes and technology stacks into structured engineering case studies with problem statements, architecture breakdowns, feature lists, and README documentation.',
    benefits: [
      'Transforms rough project ideas into structured portfolio-ready case studies',
      'Saves reusable project specifications in your workspace library',
      'Attach generated projects directly into any portfolio in one click',
    ],
    demoLines: [
      { label: 'Input', value: 'Project concept, target stack & your real features' },
      { label: 'Output', value: 'Summary, architecture notes, milestones & README' },
      { label: 'Sync', value: 'Push directly to your portfolio Projects section' },
    ],
    ctaLabel: 'Open AI Project Builder',
    ctaTo: '/dashboard/project-builder',
  },
  {
    id: 'portfolio-analyzer',
    badge: '04 · 100-Point Rubric',
    icon: Gauge,
    title: 'Portfolio Analyzer',
    description:
      'Evaluate your portfolio against a transparent 100-point hiring rubric across seven dimensions, paired with optional AI-enriched feedback and before/after rewrite suggestions.',
    benefits: [
      'Deterministic 7-part scoring: Completeness, Summary, Projects, Skills, Experience, Links & Clarity',
      'Actionable priority fixes showing exactly which section to strengthen next',
      'Alexa integration to fix flagged weak spots using your verified facts',
    ],
    demoLines: [
      { label: 'Completeness & Depth', value: '45 / 45 pts (Profile + Project Evidence)' },
      { label: 'Summary & Experience', value: '30 / 30 pts (Clarity + Action Bullets)' },
      { label: 'Skills, Links & Polish', value: '25 / 25 pts (Stack + Contactability)' },
    ],
    ctaLabel: 'Analyze Your Portfolio',
    ctaTo: '/dashboard/analyzer',
  },
  {
    id: 'template-gallery',
    badge: '05 · Layout × Style Matrix',
    icon: Layers,
    title: 'Template Gallery',
    description: `Browse ${TEMPLATE_COUNT} live-rendered portfolio templates (${FREE_TEMPLATE_COUNT} Free originals and ${PREMIUM_TEMPLATE_COUNT} Premium designs built from ${TEMPLATE_LAYOUTS.length} structural layouts × ${TEMPLATE_STYLES.length} visual styles).`,
    benefits: [
      'Presentation is strictly separated from content — switch templates with zero data loss',
      'Preview every template at Desktop, Tablet, and Mobile widths before selecting',
      'Filter by Developer, Designer, Student, Business, Dark/Light appearance, or tier',
    ],
    demoLines: [
      { label: 'Free Forever', value: `${FREE_TEMPLATE_COUNT} classic templates included on every account` },
      { label: 'Premium Matrix', value: `${PREMIUM_TEMPLATE_COUNT} combinations across 10 layouts × 10 styles` },
      { label: 'Safe Switching', value: '100% of bio, photos, skills & projects preserved' },
    ],
    ctaLabel: `Browse All ${TEMPLATE_COUNT} Templates`,
    ctaTo: '/templates',
  },
  {
    id: 'project-management',
    badge: '06 · Visual Proof & Media',
    icon: FolderKanban,
    title: 'Project Management',
    description:
      'Organize rich project entries with multi-image screenshot galleries, reusable Media Library uploads, technology tags, cover image selection, and verified GitHub + Live Demo links.',
    benefits: [
      'Dedicated modal project editor with multi-screenshot gallery ordering and captions',
      'Centralized Media Library so uploaded screenshots can be reused across portfolios',
      'Interactive fullscreen image lightbox on both public URLs and exported static sites',
    ],
    demoLines: [
      { label: 'Media Library', value: 'Upload PNG/JPG/WebP once, reuse anywhere' },
      { label: 'Gallery Controls', value: 'Choose cover frame, alt text & captions' },
      { label: 'Proof Links', value: 'Direct GitHub repo & live deployment buttons' },
    ],
    ctaLabel: 'Manage Projects',
    ctaTo: '/dashboard/portfolios',
  },
  {
    id: 'blog-studio',
    badge: '07 · Technical Publishing',
    icon: BookOpen,
    title: 'Blog Studio',
    description:
      'Write and publish technical articles, architecture retrospectives, and design notes with Markdown formatting, inline figures, multi-image gallery blocks, and reading-time metadata.',
    benefits: [
      'Dedicated public blog index at /p/:slug/blog and clean article URLs',
      'Safe Markdown rendering with code blocks, headings, lists, and image galleries',
      'Integrated seamlessly with your published portfolio navigation',
    ],
    demoLines: [
      { label: 'Public Route', value: '/p/your-name/blog/:article-slug' },
      { label: 'Rich Media', value: 'Markdown + fenced multi-image gallery blocks' },
      { label: 'Alexa Assist', value: 'Brainstorm titles, hooks & article outlines' },
    ],
    ctaLabel: 'Open Blog Studio',
    ctaTo: '/dashboard/blog',
  },
  {
    id: 'portfolio-pdf-export',
    badge: '08 · Recruiter-Ready Document',
    icon: FileText,
    title: 'Download Portfolio PDF',
    description:
      'Generate a genuine, multi-page A4 vector PDF containing your complete portfolio — About, Skills, Education, Experience, Projects, Certifications, Achievements, and Contact details — styled to match your chosen template.',
    benefits: [
      'Preserves your selected template palette, accent color, and typography across every page',
      'Server-rendered selectable text, embedded profile & project images, and proper page breaks',
      'Clickable email, GitHub, LinkedIn, live project, and public portfolio links',
    ],
    demoLines: [
      { label: 'Format', value: 'Genuine multi-page A4 vector PDF document' },
      { label: 'Sections', value: 'About · Skills · Projects · Experience · Education · Certs' },
      { label: 'Styling', value: 'Template-aligned colors, fonts & clickable links' },
    ],
    ctaLabel: 'Download Portfolio PDF',
    ctaTo: '/dashboard/portfolios',
  },
  {
    id: 'portfolio-sharing',
    badge: '09 · One-Click Sharing',
    icon: Share2,
    title: 'Share & Copy Portfolio Link',
    description:
      'Share your live portfolio effortlessly across job applications, LinkedIn, campus placement portals, and resumes with one-click Copy Portfolio Link and View Published Portfolio actions.',
    benefits: [
      'Instant Copy Portfolio Link & View Published Portfolio actions in Preview and My Portfolios',
      'Visitors can view your responsive live portfolio and download a clean PDF copy',
      'Included for both Free and Premium members according to membership rules',
    ],
    demoLines: [
      { label: 'Share Actions', value: 'Copy Portfolio Link · View Published Portfolio' },
      { label: 'Placements', value: 'Portfolio Preview · Editor · My Portfolios · Public Bar' },
      { label: 'Visitor Access', value: 'Instant load on desktop & mobile without login' },
    ],
    ctaLabel: 'Manage & Share Portfolios',
    ctaTo: '/dashboard/portfolios',
  },
  {
    id: 'portfolio-publishing',
    badge: '10 · Instant Live Hosting',
    icon: Globe,
    title: 'Portfolio Publishing',
    description:
      'Publish your portfolio in one click to a clean, collision-safe /p/your-name public URL that opens instantaneously for recruiters without requiring login.',
    benefits: [
      'Validates required fields and saves draft changes before marking published',
      'Customizable URL slug in Builder Settings with automatic uniqueness checks',
      'Dedicated Publish Success hub with Copy Link, Open Portfolio, Share & Unpublish controls',
    ],
    demoLines: [
      { label: 'Public URL', value: 'https://your-domain/p/your-custom-slug' },
      { label: 'Access Control', value: 'Public when published · 404 private when draft' },
      { label: 'Updates', value: 'Republish anytime while keeping the same link' },
    ],
    ctaLabel: 'Publish Your Portfolio',
    ctaTo: '/signup',
  },
  {
    id: 'customization-and-themes',
    badge: '11 · Visual Precision',
    icon: Palette,
    title: 'Customization and Themes',
    description:
      'Tailor accent colors, font pairings, section visibility, custom section ordering, and layout density — while enjoying Obsidian Dark and warm Alabaster Light workspace modes.',
    benefits: [
      'Custom hex accent picker + curated palette swatches with live preview updates',
      'Reorder or hide portfolio sections to spotlight your strongest credentials first',
      'Accessible contrast ratios across both Dark and Light workspace themes',
    ],
    demoLines: [
      { label: 'Workspace Theme', value: 'Deep Navy (#0A0C12), Golden Amber (#E8B45A) & Light (#FAFAFA)' },
      { label: 'Typography', value: 'Sans, Editorial Serif & Developer Mono pairs' },
      { label: 'Section Control', value: 'Toggle visibility & custom top-to-bottom order' },
    ],
    ctaLabel: 'Customize Appearance',
    ctaTo: '/templates',
  },
  {
    id: 'dashboard-and-analytics',
    badge: '12 · Workspace & Real Insights',
    icon: BarChart3,
    title: 'Dashboard and Analytics',
    description:
      'Manage drafts, published portfolios, blog articles, analyzer scores, and real 14-day public visitor view timelines from a unified workspace — with zero fabricated metrics.',
    benefits: [
      'Real visitor view counters recorded strictly from genuine public portfolio visits',
      'Quick actions to Edit, Preview, Publish, Copy Portfolio Link, or Download Portfolio PDF',
      'Contextual Alexa next-step guidance tailored to your actual portfolio status',
    ],
    demoLines: [
      { label: 'Metrics Policy', value: '100% real database counts — never fake numbers' },
      { label: 'View Timeline', value: '14-day daily view chart across published sites' },
      { label: 'One-Click Actions', value: 'Edit · Preview · Download PDF · Copy Link' },
    ],
    ctaLabel: 'Open Workspace Dashboard',
    ctaTo: '/dashboard',
  },
];

export default function FeaturesPage() {
  const { user } = useAuth();

  return (
    <div id="about" className="bg-canvas text-ink">
      {/* Page Hero */}
      <section className="border-b border-line hero-glow py-16 sm:py-20">
        <div className="container-wide">
          <div className="max-w-3xl">
            <span className="eyebrow-accent">
              <Sparkles size={12} aria-hidden="true" />
              Complete Platform Capabilities
            </span>
            <h1 className="mt-4 text-balance text-[32px] font-semibold leading-[1.08] tracking-[-0.035em] text-ink sm:text-[44px]">
              Everything you need to create, publish, download, and share your portfolio.
            </h1>
            <p className="mt-4 text-[15.5px] leading-7 text-muted">
              PortiAI combines a focused 3-panel portfolio studio, {TEMPLATE_COUNT} live templates, global Alexa AI
              assistance, a 100-point rubric analyzer, instant public hosting, and template-styled Portfolio PDF downloads.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to={user ? '/dashboard/create' : '/signup'} className="btn-primary h-11 px-6">
                Start Building
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <Link to="/templates" className="btn-secondary h-11 px-5">
                Explore {TEMPLATE_COUNT} Templates
              </Link>
            </div>
          </div>

          {/* Quick Category Jump Pills */}
          <nav
            aria-label="Feature categories"
            className="mt-10 flex gap-2 overflow-x-auto pb-2"
          >
            {FEATURE_CATEGORIES.map((cat) => (
              <a
                key={cat.id}
                href={`#${cat.id}`}
                className="shrink-0 rounded-full border border-line bg-surface px-3 py-1.5 text-[12px] font-medium text-muted transition-colors hover:border-accent/50 hover:text-ink"
              >
                {cat.title}
              </a>
            ))}
          </nav>
        </div>
      </section>

      {/* 12 Organized Feature Sections */}
      <section className="py-14 sm:py-20">
        <div className="container-wide space-y-12">
          {FEATURE_CATEGORIES.map((feature, index) => {
            const Icon = feature.icon;
            const reversed = index % 2 === 1;
            return (
              <article
                key={feature.id}
                id={feature.id}
                className="scroll-mt-24 rounded-2xl border border-line bg-surface p-6 sm:p-8 lg:p-10"
              >
                <div className="grid items-center gap-8 lg:grid-cols-12">
                  {/* Copy & Benefits */}
                  <div className={`lg:col-span-7 ${reversed ? 'lg:order-2' : ''}`}>
                    <div className="inline-flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-accent-hover">
                      <Icon size={14} aria-hidden="true" />
                      <span>{feature.badge}</span>
                    </div>
                    <h2 className="mt-2.5 text-[24px] font-semibold tracking-[-0.025em] text-ink sm:text-[28px]">
                      {feature.title}
                    </h2>
                    <p className="mt-3 text-[14.5px] leading-7 text-muted">
                      {feature.description}
                    </p>

                    <ul className="mt-5 space-y-2.5">
                      {feature.benefits.map((benefit) => (
                        <li
                          key={benefit}
                          className="flex items-start gap-2.5 text-[13.5px] leading-6 text-inkSoft"
                        >
                          <Check
                            size={15}
                            className="mt-1 shrink-0 text-accent-hover"
                            aria-hidden="true"
                          />
                          <span>{benefit}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-6">
                      <Link to={feature.ctaTo} className="btn-secondary">
                        {feature.ctaLabel}
                        <ArrowRight size={13} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>

                  {/* Clean Visual Architecture / Workflow Demonstration Card */}
                  <div className={`lg:col-span-5 ${reversed ? 'lg:order-1' : ''}`}>
                    <div className="rounded-xl border border-line bg-canvas p-5">
                      <div className="flex items-center justify-between border-b border-line pb-3">
                        <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-ink">
                          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-accent-soft text-accent-hover">
                            <Icon size={14} aria-hidden="true" />
                          </span>
                          {feature.title}
                        </span>
                        <span className="rounded border border-line bg-surface px-2 py-0.5 font-mono text-[10px] text-faint">
                          LIVE WORKFLOW
                        </span>
                      </div>

                      <div className="mt-4 space-y-2.5">
                        {feature.demoLines.map((row) => (
                          <div
                            key={row.label}
                            className="rounded-lg border border-line bg-surface px-3.5 py-2.5"
                          >
                            <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint">
                              {row.label}
                            </p>
                            <p className="mt-0.5 text-[12.5px] font-medium text-ink">
                              {row.value}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="border-t border-line py-16">
        <div className="container-wide flex flex-col items-center justify-between gap-6 rounded-2xl border border-line bg-surface p-8 text-center sm:flex-row sm:text-left">
          <div>
            <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">
              Ready to build your portfolio website?
            </h2>
            <p className="mt-1 text-[14px] text-muted">
              Create your account for free, collaborate with Alexa AI, publish your unique link, and download your Portfolio PDF anytime.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link to={user ? '/dashboard/create' : '/signup'} className="btn-primary">
              Start Building
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
            <Link to="/premium" className="btn-secondary">
              Compare Plans
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
