import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Check,
  Copy,
  Cpu,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileEdit,
  FolderKanban,
  Gauge,
  Globe2,
  LayoutTemplate,
  Loader2,
  MoreHorizontal,
  Newspaper,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button, EmptyState, Spinner } from '../components/ui/Primitives.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import Modal from '../components/ui/Modal.jsx';
import PortfolioRenderer from '../templates/PortfolioRenderer.jsx';
import PremiumDialog from '../components/templates/PremiumDialog.jsx';
import TemplateThumb from '../components/templates/TemplateThumb.jsx';
import { InteractiveLineAreaChart } from '../components/admin/AnalyticsCharts.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useAlexa } from '../context/AlexaContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { portfolioService } from '../services/portfolioService.js';
import { blogService } from '../services/blogService.js';
import { projectBuilderService } from '../services/projectBuilderService.js';
import { uploadService } from '../services/uploadService.js';
import { formatDate, formatRelative } from '../utils/format.js';
import { TEMPLATES, getTemplate } from '../utils/templates.js';

export default function Dashboard() {
  const { user, isPremium, subscription } = useAuth();
  const { openAlexa, registerWorkspaceContext } = useAlexa();
  const navigate = useNavigate();
  const toast = useToast();

  const [portfolios, setPortfolios] = useState([]);
  const [posts, setPosts] = useState([]);
  const [aiProjects, setAiProjects] = useState([]);
  const [stats, setStats] = useState({ total: 0, published: 0, drafts: 0, totalViews: 0 });
  const [viewsTimeline, setViewsTimeline] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [pdfBusyId, setPdfBusyId] = useState(null);
  const [zipBusyId, setZipBusyId] = useState(null);
  const [previewTarget, setPreviewTarget] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [upgradeModal, setUpgradeModal] = useState({ open: false, title: '', desc: '' });

  const load = useCallback(async () => {
    setError('');
    try {
      const [portfolioData, blogData, aiProjData] = await Promise.all([
        portfolioService.list({ sort: 'updated' }),
        blogService.list({}).catch(() => ({ posts: [] })),
        projectBuilderService.list().catch(() => ({ projects: [] })),
      ]);
      setPortfolios(portfolioData.portfolios || []);
      setStats(
        portfolioData.stats || {
          total: (portfolioData.portfolios || []).length,
          published: 0,
          drafts: 0,
          totalViews: 0,
        }
      );
      setViewsTimeline(portfolioData.viewsTimeline || []);
      setPosts(blogData.posts || []);
      setAiProjects(aiProjData.projects || []);
    } catch (err) {
      setError(err.message || 'Could not load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const firstName = useMemo(() => {
    const raw = (user?.name || '').trim();
    return raw ? raw.split(/\s+/)[0] : 'Creator';
  }, [user?.name]);

  const latestPortfolio = portfolios[0] || null;
  const publishedPortfolios = useMemo(
    () => portfolios.filter((p) => p.published),
    [portfolios]
  );

  useEffect(() => {
    if (loading) return undefined;
    return registerWorkspaceContext({
      pageContext: {
        portfolioCount: stats.total || portfolios.length,
        publishedCount: stats.published || publishedPortfolios.length,
        draftCount: stats.drafts || Math.max(0, portfolios.length - publishedPortfolios.length),
        currentPublished: latestPortfolio ? Boolean(latestPortfolio.published) : undefined,
        analyzerScore: latestPortfolio?.analysisScore ?? null,
      },
    });
  }, [loading, stats, portfolios.length, publishedPortfolios.length, latestPortfolio, registerWorkspaceContext]);

  const timelineChartData = useMemo(
    () =>
      (viewsTimeline || []).map((entry) => {
        const dt = entry.date ? new Date(`${entry.date}T00:00:00Z`) : null;
        const label =
          dt && !Number.isNaN(dt.getTime())
            ? dt.toLocaleString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
            : entry.date;
        return { label, views: Number(entry.views) || 0 };
      }),
    [viewsTimeline]
  );

  const recentProjects = useMemo(() => {
    const items = [];
    const seenNames = new Set();

    for (const p of portfolios) {
      const pProjects = Array.isArray(p.projects) ? p.projects : [];
      pProjects.forEach((proj, idx) => {
        const title = (proj?.name || proj?.title || '').trim();
        if (!title) return;
        const key = title.toLowerCase();
        if (seenNames.has(key)) return;
        seenNames.add(key);
        const rawCover =
          proj.coverUrl ||
          proj.gallery?.[0]?.url ||
          proj.screenshots?.[0] ||
          '';
        items.push({
          id: `port-${p.id}-${idx}`,
          title,
          description: proj.shortDescription || proj.description || '',
          technologies: Array.isArray(proj.technologies) ? proj.technologies.slice(0, 4) : [],
          coverUrl: rawCover ? uploadService.resolveUrl(rawCover) : '',
          sourceLabel: p.title || 'Portfolio',
          githubUrl: proj.githubUrl || '',
          projectUrl: proj.projectUrl || '',
          editTo: `/dashboard/portfolio/${p.id}/edit?tab=projects`,
          timestamp: p.updatedAt || p.createdAt,
        });
      });
    }

    for (const ap of aiProjects) {
      const title = (ap?.title || '').trim();
      if (!title) continue;
      const key = title.toLowerCase();
      if (seenNames.has(key)) continue;
      seenNames.add(key);
      const rawCover = ap.coverUrl || ap.screenshots?.[0] || '';
      items.push({
        id: `ai-${ap.id}`,
        title,
        description: ap.tagline || ap.description || '',
        technologies: Array.isArray(ap.technologies) ? ap.technologies.slice(0, 4) : [],
        coverUrl: rawCover ? uploadService.resolveUrl(rawCover) : '',
        sourceLabel: 'AI Project Builder',
        githubUrl: ap.githubUrl || '',
        projectUrl: ap.projectUrl || '',
        editTo: '/dashboard/project-builder',
        timestamp: ap.updatedAt || ap.createdAt,
      });
    }

    return items
      .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
      .slice(0, 6);
  }, [portfolios, aiProjects]);

  const recentActivity = useMemo(() => {
    const events = [
      ...portfolios.map((p) => ({
        id: `p-${p.id}`,
        title: p.published ? `Published "${p.title}"` : `Updated draft "${p.title}"`,
        meta: `${getTemplate(p.templateId)?.name || p.templateId} · ${
          p.viewCount ? `${p.viewCount} view${p.viewCount === 1 ? '' : 's'}` : 'Workspace'
        }`,
        timestamp: p.updatedAt || p.createdAt,
        to: `/dashboard/portfolio/${p.id}/edit`,
      })),
      ...posts.map((post) => ({
        id: `b-${post.id}`,
        title: post.published ? `Published article "${post.title}"` : `Edited article "${post.title}"`,
        meta: 'Blog Studio',
        timestamp: post.updatedAt || post.createdAt,
        to: `/dashboard/blog/${post.id}`,
      })),
    ];
    return events
      .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
      .slice(0, 6);
  }, [portfolios, posts]);

  const handleTogglePublish = async (portfolio) => {
    setBusyId(portfolio.id);
    try {
      await portfolioService.setPublished(portfolio.id, !portfolio.published);
      toast.success(
        portfolio.published ? 'Portfolio moved back to draft.' : 'Portfolio published live!'
      );
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not update publish status.');
    } finally {
      setBusyId(null);
      setOpenMenuId(null);
    }
  };

  const handleDuplicate = async (portfolio) => {
    setBusyId(portfolio.id);
    try {
      const res = await portfolioService.duplicate(portfolio.id);
      const created = res?.portfolio || res?.data?.portfolio;
      toast.success('Portfolio duplicated.');
      await load();
      if (created?.id) navigate(`/dashboard/portfolio/${created.id}/edit`);
    } catch (err) {
      if (err.code === 'PREMIUM_REQUIRED') {
        setUpgradeModal({
          open: true,
          title: 'Multiple Portfolios (Premium)',
          desc: err.message,
        });
      } else {
        toast.error(err.message || 'Could not duplicate portfolio.');
      }
    } finally {
      setBusyId(null);
      setOpenMenuId(null);
    }
  };

  const handleCopyUrl = async (slug) => {
    const url = `${window.location.origin}/p/${slug}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Portfolio link copied to clipboard.');
    } catch {
      toast.info(url);
    }
    setOpenMenuId(null);
  };

  const handleDownloadPdf = async (portfolio) => {
    if (!portfolio?.id) return;
    setPdfBusyId(portfolio.id);
    setOpenMenuId(null);
    try {
      const { filename } = await portfolioService.downloadPdf(
        portfolio.id,
        `${portfolio.slug || portfolio.title || 'Portfolio'}.pdf`
      );
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(err.message || 'Could not export Portfolio PDF.');
    } finally {
      setPdfBusyId(null);
    }
  };

  const handleDownloadZip = async (portfolio) => {
    if (!portfolio?.id) return;
    setZipBusyId(portfolio.id);
    setOpenMenuId(null);
    try {
      const { filename } = await portfolioService.downloadWebsiteZip(
        portfolio.id,
        `${portfolio.slug || portfolio.title || 'Portfolio'}-Website.zip`
      );
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(err.message || 'Could not export Website ZIP.');
    } finally {
      setZipBusyId(null);
    }
  };

  const handleOpenPreview = async (portfolio) => {
    setPreviewTarget(portfolio);
    setPreviewLoading(true);
    setPreviewData(null);
    try {
      const data = await portfolioService.get(portfolio.id);
      setPreviewData(data.portfolio || data);
    } catch (err) {
      toast.error(err.message || 'Could not load portfolio preview.');
      setPreviewTarget(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await portfolioService.remove(deleteTarget.id);
      toast.success('Portfolio deleted.');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      toast.error(err.message || 'Could not delete portfolio.');
    } finally {
      setDeleting(false);
    }
  };

  const recommendedTemplates = useMemo(() => TEMPLATES.slice(0, 4), []);

  return (
    <div className="space-y-7" onClick={() => openMenuId && setOpenMenuId(null)}>
      {/* 1. Personalized Welcome Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-line bg-surface p-6 sm:p-7">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, var(--accent) 0%, transparent 70%)' }}
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent-line bg-accent-soft px-3 py-1 text-[11px] font-semibold text-accent">
              <Sparkles size={12} aria-hidden="true" />
              {isPremium ? 'PortiAI Premium Workspace' : 'PortiAI Creator Workspace'}
            </div>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Welcome back, {firstName}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              Build, refine, and publish recruiter-ready portfolios with Alexa AI Copilot, multi-image project galleries, and real visitor analytics.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/dashboard/create" className="btn-primary inline-flex items-center gap-2">
              <Plus size={15} aria-hidden="true" />
              Create New Portfolio
            </Link>
            {isPremium ? (
              <Link
                to="/dashboard/project-builder"
                className="btn-secondary inline-flex items-center gap-2"
              >
                <Cpu size={15} aria-hidden="true" />
                Create AI Project
              </Link>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setUpgradeModal({
                    open: true,
                    title: 'Create AI Project',
                    desc: 'AI Project Builder generates structured engineering case studies, technical details, and READMEs as part of PortiAI Premium.',
                  })
                }
                className="btn-secondary inline-flex items-center gap-2"
              >
                <Cpu size={15} aria-hidden="true" />
                Create AI Project
                <span className="badge badge-accent text-[10px]">PRO</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div className="form-alert error" role="alert">
          {error}
        </div>
      )}

      {/* 2. Four Real Quick Stat Cards */}
      <section aria-label="Workspace statistics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: 'Total Portfolios',
            value: stats.total ?? 0,
            hint: isPremium ? 'Unlimited workspace' : 'Free plan: 1 active slot',
            icon: FolderKanban,
          },
          {
            label: 'Published Portfolios',
            value: stats.published ?? 0,
            hint: stats.published ? 'Live on public URLs' : 'Publish when ready',
            icon: Globe2,
          },
          {
            label: 'Draft Portfolios',
            value: stats.drafts ?? 0,
            hint: 'Private until you publish',
            icon: FileEdit,
          },
          {
            label: 'Total Portfolio Views',
            value: (stats.totalViews ?? 0).toLocaleString('en-IN'),
            hint:
              (stats.totalViews ?? 0) > 0
                ? 'Real public page visits'
                : 'Share live link to record views',
            icon: Eye,
          },
        ].map(({ label, value, hint, icon: Icon }) => (
          <div
            key={label}
            className="rounded-xl border border-line bg-surface p-5 transition-colors hover:border-lineStrong"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-muted">{label}</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-ink">
                  {loading ? '—' : value}
                </p>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent-line bg-accent-soft text-accent">
                <Icon size={17} aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-[11.5px] text-faint">{hint}</p>
          </div>
        ))}
      </section>

      {/* 2b. Quick Actions Bar */}
      <section aria-label="Quick actions" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          to="/dashboard/create"
          className="group flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-3.5 transition-all hover:border-accent"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <Plus size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink group-hover:text-accent">
                New Portfolio
              </p>
              <p className="truncate text-[11px] text-muted">Start from template or AI</p>
            </div>
          </div>
          <ArrowRight size={14} className="shrink-0 text-faint group-hover:text-accent" />
        </Link>

        <Link
          to="/dashboard/templates"
          className="group flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-3.5 transition-all hover:border-accent"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <LayoutTemplate size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink group-hover:text-accent">
                Template Gallery
              </p>
              <p className="truncate text-[11px] text-muted">106 live portfolio designs</p>
            </div>
          </div>
          <ArrowRight size={14} className="shrink-0 text-faint group-hover:text-accent" />
        </Link>

        <Link
          to="/dashboard/blog"
          className="group flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-3.5 transition-all hover:border-accent"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <Newspaper size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink group-hover:text-accent">
                Blog Studio
              </p>
              <p className="truncate text-[11px] text-muted">Write &amp; attach galleries</p>
            </div>
          </div>
          <ArrowRight size={14} className="shrink-0 text-faint group-hover:text-accent" />
        </Link>

        <button
          type="button"
          onClick={() => openAlexa({ mode: 'context' })}
          className="group flex items-center justify-between rounded-xl border border-line bg-surface px-4 py-3.5 text-left transition-all hover:border-accent"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              <Sparkles size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink group-hover:text-accent">
                Ask Alexa AI
              </p>
              <p className="truncate text-[11px] text-muted">English, Hindi &amp; Hinglish coach</p>
            </div>
          </div>
          <ArrowRight size={14} className="shrink-0 text-faint group-hover:text-accent" />
        </button>
      </section>

      {/* 3. Continue Editing Quick Resume */}
      {latestPortfolio && (
        <section className="flex flex-col justify-between gap-4 rounded-xl border border-accent-line bg-surfaceRaised p-4 sm:flex-row sm:items-center sm:px-5">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-contrast">
              <Pencil size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                Continue Editing
              </p>
              <p className="truncate text-sm font-semibold text-ink">
                {latestPortfolio.title}
                <span className="ml-2 font-normal text-muted">
                  · Updated {formatRelative(latestPortfolio.updatedAt)}
                </span>
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {latestPortfolio.published && (
              <a
                href={`/p/${latestPortfolio.slug}`}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost btn-sm inline-flex items-center gap-1.5"
              >
                <ExternalLink size={13} /> Live Page
              </a>
            )}
            <Link
              to={`/dashboard/portfolio/${latestPortfolio.id}/edit`}
              className="btn-primary btn-sm inline-flex items-center gap-1.5"
            >
              Open in Builder <ArrowRight size={13} />
            </Link>
          </div>
        </section>
      )}

      {/* 4. My Portfolios Visual Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-ink">My Portfolios</h2>
            <p className="text-xs text-muted">
              Manage drafts, live links, PDF exports, and multi-image project galleries.
            </p>
          </div>
          <Link
            to="/dashboard/portfolios"
            className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
          >
            View all portfolios <ArrowRight size={12} />
          </Link>
        </div>

        {loading ? (
          <div className="flex min-h-[180px] items-center justify-center rounded-xl border border-line bg-surface">
            <Spinner label="Loading your portfolios…" />
          </div>
        ) : portfolios.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="Create your first portfolio"
            description="Pick from 106 templates or let Alexa & the AI Builder structure your profile, skills, and projects in minutes."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link to="/dashboard/create" className="btn-primary btn-sm">
                  <Plus size={14} /> Create New Portfolio
                </Link>
                <Link to="/dashboard/builder" className="btn-secondary btn-sm">
                  <Sparkles size={14} /> Guided AI Builder
                </Link>
              </div>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {portfolios.slice(0, 6).map((portfolio) => {
              const tpl = getTemplate(portfolio.templateId);
              const coverImg = portfolio.coverUrl
                ? uploadService.resolveUrl(portfolio.coverUrl)
                : '';

              return (
                <article
                  key={portfolio.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface transition-all hover:border-lineStrong"
                >
                  {/* Visual Portfolio Preview Thumbnail */}
                  <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-line bg-canvasAlt">
                    {coverImg ? (
                      <img
                        src={coverImg}
                        alt={portfolio.title}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <TemplateThumb template={tpl} className="h-full w-full" />
                    )}
                    <div className="absolute left-3 top-3 flex items-center gap-1.5">
                      <span className={`badge ${portfolio.published ? 'badge-success' : ''}`}>
                        {portfolio.published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <div className="absolute right-3 top-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
                        <Eye size={11} /> {(portfolio.viewCount || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h3 className="truncate text-base font-semibold text-ink">
                        {portfolio.title}
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        Template: <span className="text-inkSoft">{tpl?.name || portfolio.templateId}</span>
                        {' · '}Updated {formatRelative(portfolio.updatedAt)}
                      </p>
                    </div>

                    {/* Action Bar: Edit, Preview, Download PDF, Publish / Share Link */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          to={`/dashboard/portfolio/${portfolio.id}/edit`}
                          className="btn-primary btn-sm inline-flex items-center gap-1"
                        >
                          <Pencil size={12} /> Edit
                        </Link>

                        <button
                          type="button"
                          onClick={() => handleOpenPreview(portfolio)}
                          className="btn-secondary btn-sm inline-flex items-center gap-1"
                          title="Preview portfolio"
                        >
                          <Eye size={12} /> Preview
                        </button>

                        <button
                          type="button"
                          disabled={pdfBusyId === portfolio.id}
                          onClick={() => handleDownloadPdf(portfolio)}
                          className="btn-secondary btn-sm inline-flex items-center gap-1"
                          title="Download Portfolio PDF"
                        >
                          {pdfBusyId === portfolio.id ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Download size={12} />
                          )}
                          <span>PDF</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownloadZip(portfolio)}
                          disabled={zipBusyId === portfolio.id}
                          className="btn-ghost btn-sm inline-flex items-center gap-1"
                          title="Download Website (ZIP)"
                        >
                          {zipBusyId === portfolio.id ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <FileArchive size={12} />
                          )}
                          <span>ZIP</span>
                        </button>

                        {portfolio.published && portfolio.slug ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleCopyUrl(portfolio.slug)}
                              className="btn-ghost btn-sm inline-flex items-center gap-1"
                              title="Copy Portfolio Link"
                            >
                              <Copy size={12} /> Copy Link
                            </button>
                            <a
                              href={`/p/${portfolio.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-ghost btn-sm inline-flex items-center gap-1"
                              title="View Published Portfolio"
                            >
                              <ExternalLink size={12} /> View Live
                            </a>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busyId === portfolio.id}
                            onClick={() => handleTogglePublish(portfolio)}
                          >
                            <Send size={12} />
                            {busyId === portfolio.id ? 'Publishing…' : 'Publish Portfolio'}
                          </Button>
                        )}
                      </div>

                      {/* More Actions Dropdown */}
                      <div
                        className="relative"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          aria-label="More portfolio actions"
                          onClick={() =>
                            setOpenMenuId((curr) => (curr === portfolio.id ? null : portfolio.id))
                          }
                          className="btn-ghost btn-sm px-2"
                        >
                          <MoreHorizontal size={15} />
                        </button>

                        {openMenuId === portfolio.id && (
                          <div className="absolute bottom-full right-0 z-30 mb-1.5 w-48 rounded-lg border border-lineStrong bg-surfaceHigh p-1 shadow-xl">
                            <Link
                              to={`/dashboard/portfolio/${portfolio.id}/analyze`}
                              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-ink hover:bg-surface"
                            >
                              <Gauge size={13} /> Analyze Score
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleDownloadPdf(portfolio)}
                              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-ink hover:bg-surface"
                            >
                              <Download size={13} /> Download Portfolio PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadZip(portfolio)}
                              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-ink hover:bg-surface"
                            >
                              <FileArchive size={13} /> Download Website (ZIP)
                            </button>
                            {portfolio.published && portfolio.slug && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleCopyUrl(portfolio.slug)}
                                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-ink hover:bg-surface"
                                >
                                  <Copy size={13} /> Copy Portfolio Link
                                </button>
                                <a
                                  href={`/p/${portfolio.slug}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-ink hover:bg-surface"
                                >
                                  <ExternalLink size={13} /> View Published Portfolio
                                </a>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                handleTogglePublish(portfolio);
                              }}
                              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-ink hover:bg-surface"
                            >
                              <Send size={13} /> {portfolio.published ? 'Unpublish' : 'Publish Portfolio'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicate(portfolio)}
                              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-ink hover:bg-surface"
                            >
                              <Check size={13} /> Duplicate
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setDeleteTarget(portfolio);
                              }}
                              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-danger hover:bg-dangerSoft"
                            >
                              <Trash2 size={13} /> Delete Portfolio
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4b. Recent Projects Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-ink">Recent Projects</h2>
            <p className="text-xs text-muted">
              Showcase case studies, cover images, and multi-screenshot galleries across your portfolios.
            </p>
          </div>
          <Link
            to={
              latestPortfolio
                ? `/dashboard/portfolio/${latestPortfolio.id}/edit?tab=projects`
                : '/dashboard/project-builder'
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
          >
            Manage projects <ArrowRight size={12} />
          </Link>
        </div>

        {recentProjects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-surface p-6 text-center">
            <p className="text-xs font-medium text-muted">No projects added yet</p>
            <p className="mt-1 text-[11.5px] text-faint">
              Add projects with cover screenshots, GitHub repositories, and live demo URLs inside the Portfolio Builder or AI Project Builder.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {recentProjects.map((proj) => (
              <article
                key={proj.id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-lineStrong"
              >
                <div>
                  {proj.coverUrl ? (
                    <div className="aspect-[16/9] overflow-hidden border-b border-line bg-canvasAlt">
                      <img
                        src={proj.coverUrl}
                        alt={proj.title}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    </div>
                  ) : (
                    <div className="flex aspect-[16/7] items-center justify-between border-b border-line bg-canvasAlt px-4">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-accent-line bg-accent-soft text-accent">
                        <Cpu size={15} aria-hidden="true" />
                      </span>
                      <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-[10.5px] text-muted">
                        {proj.sourceLabel}
                      </span>
                    </div>
                  )}
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="truncate text-sm font-semibold text-ink">{proj.title}</h3>
                      {proj.coverUrl && (
                        <span className="shrink-0 rounded border border-line bg-canvasAlt px-2 py-0.5 text-[10px] text-faint">
                          {proj.sourceLabel}
                        </span>
                      )}
                    </div>
                    {proj.description ? (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted">
                        {proj.description}
                      </p>
                    ) : null}
                    {proj.technologies.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-1">
                        {proj.technologies.map((tech) => (
                          <span
                            key={tech}
                            className="rounded border border-line bg-canvasAlt px-2 py-0.5 text-[10.5px] text-inkSoft"
                          >
                            {tech}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    {proj.projectUrl ? (
                      <a
                        href={proj.projectUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-muted hover:text-ink"
                      >
                        Live <ExternalLink size={11} />
                      </a>
                    ) : null}
                    {proj.githubUrl ? (
                      <a
                        href={proj.githubUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-muted hover:text-ink"
                      >
                        GitHub <ExternalLink size={11} />
                      </a>
                    ) : null}
                  </div>
                  <Link
                    to={proj.editTo}
                    className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                  >
                    Edit <ArrowRight size={11} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 5. User Portfolio Analytics Section */}
      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
                <BarChart3 size={16} className="text-accent" /> Portfolio Views Over Time
              </h2>
              <p className="text-xs text-muted">
                Real visitor views recorded on your published `/p/:slug` links (last 14 days)
              </p>
            </div>
            <span className="badge badge-accent">
              {(stats.totalViews ?? 0).toLocaleString('en-IN')} total views
            </span>
          </div>

          <InteractiveLineAreaChart
            data={timelineChartData}
            valueKey="views"
            labelKey="label"
            color="#9333EA"
            fillArea
            emptyMessage="No public portfolio views recorded yet — publish a portfolio and share its link to see visitor activity."
          />
        </div>

        <div className="rounded-xl border border-line bg-surface p-5">
          <h2 className="text-base font-semibold text-ink">Published Portfolio Performance</h2>
          <p className="mt-0.5 text-xs text-muted">
            Live public links and real visitor engagement per portfolio.
          </p>

          {publishedPortfolios.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-lg border border-dashed border-line px-4 py-10 text-center">
              <Globe2 size={20} className="mb-2 text-faint" />
              <p className="text-xs font-medium text-muted">No published portfolios yet</p>
              <p className="mt-1 text-[11px] text-faint">
                Open any draft and click Publish to make your portfolio live.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {publishedPortfolios.slice(0, 5).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                  <div className="min-w-0">
                    <a
                      href={`/p/${p.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate font-semibold text-ink hover:text-accent hover:underline"
                    >
                      {p.title}
                    </a>
                    <p className="truncate text-[11px] text-muted">
                      /p/{p.slug}
                      {p.lastViewedAt ? ` · Last visited ${formatRelative(p.lastViewedAt)}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="font-semibold text-ink">
                      {(p.viewCount || 0).toLocaleString('en-IN')}
                    </span>
                    <p className="text-[10.5px] text-faint">views</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* 6. Recommended Templates + Recent Activity + Subscription Plan */}
      <section className="grid gap-4 lg:grid-cols-3">
        {/* Recommended Templates */}
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <LayoutTemplate size={15} className="text-accent" /> Recommended Templates
            </h2>
            <Link to="/dashboard/templates" className="text-xs font-medium text-accent hover:underline">
              Browse 106 →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {recommendedTemplates.map((tpl) => (
              <Link
                key={tpl.id}
                to={`/dashboard/create?template=${tpl.id}`}
                className="group overflow-hidden rounded-lg border border-line bg-canvasAlt transition-all hover:border-accent"
              >
                <div className="aspect-[16/10] overflow-hidden border-b border-line">
                  <TemplateThumb template={tpl} className="h-full w-full" />
                </div>
                <div className="p-2">
                  <p className="truncate text-xs font-semibold text-ink group-hover:text-accent">
                    {tpl.name}
                  </p>
                  <p className="truncate text-[10.5px] text-faint">{tpl.category || 'Portfolio'}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="rounded-xl border border-line bg-surface p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Activity size={15} className="text-accent" /> Recent Activity
            </h2>
            <Link to="/dashboard/blog" className="text-xs font-medium text-accent hover:underline">
              <Newspaper size={12} className="mr-1 inline" /> Blog Studio
            </Link>
          </div>
          {recentActivity.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted">
              Your workspace edits, publications, and blog updates will appear here.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {recentActivity.map((ev) => (
                <li key={ev.id} className="py-2.5 text-xs">
                  <Link to={ev.to} className="block hover:text-accent">
                    <p className="truncate font-medium text-ink">{ev.title}</p>
                    <p className="mt-0.5 flex items-center justify-between text-[11px] text-muted">
                      <span className="truncate">{ev.meta}</span>
                      <span className="shrink-0 text-faint">{formatRelative(ev.timestamp)}</span>
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Current Subscription Plan & Upgrade to Premium */}
        <div className="flex flex-col justify-between rounded-xl border border-line bg-surface p-5">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Crown size={15} className="text-accent" /> Subscription Plan
              </h2>
              <span className={`badge ${isPremium ? 'badge-accent' : ''}`}>
                {isPremium ? 'Premium Active' : 'Free Plan'}
              </span>
            </div>

            {isPremium ? (
              <div className="mt-4 space-y-2 text-xs text-muted">
                <div className="flex flex-wrap items-center gap-1.5 text-ink">
                  <span className="font-semibold capitalize">
                    {subscription?.subscriptionPlan || 'monthly'} Plan
                  </span>
                  {subscription?.planDisplayAmount ? (
                    <span className="font-mono text-inkSoft">
                      · {subscription.planDisplayAmount} {subscription?.planCurrency || 'INR'}
                    </span>
                  ) : null}
                  {(subscription?.isSimulated || subscription?.source === 'dev') ? (
                    <span className="rounded-full border border-warningLine bg-warningSoft px-2 py-0.5 text-[10.5px] font-semibold text-warning">
                      Simulated Payment
                    </span>
                  ) : null}
                </div>
                <p className="text-inkSoft">
                  You have full access to all <strong>106 templates</strong>, <strong>AI Project Builder</strong>, unlimited portfolios, and executive AI analysis.
                </p>
                {subscription?.premiumUntil && (
                  <p className="text-[11px] text-faint">
                    Current billing period until {formatDate(subscription.premiumUntil)}
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-2.5 text-xs text-muted">
                <p className="text-inkSoft">
                  Upgrade to <strong>PortiAI Premium</strong> to unlock:
                </p>
                <ul className="space-y-1.5 text-[11.5px]">
                  <li className="flex items-center gap-2">
                    <Check size={13} className="text-accent" /> All 100+ Premium portfolio templates
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={13} className="text-accent" /> Unlimited portfolios &amp; AI Project Builder
                  </li>
                  <li className="flex items-center gap-2">
                    <Check size={13} className="text-accent" /> Higher daily AI Copilot &amp; Analyzer limits
                  </li>
                </ul>
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-line pt-4">
            {isPremium ? (
              <Link
                to="/dashboard/settings"
                className="btn-secondary btn-sm inline-flex w-full items-center justify-center gap-1.5"
              >
                <CreditCard size={13} /> Manage Billing &amp; Plan
              </Link>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setUpgradeModal({
                    open: true,
                    title: 'Upgrade to PortiAI Premium',
                    desc: 'Unlock all 100+ Premium templates, AI Project Builder, unlimited portfolios, and higher daily AI limits.',
                  })
                }
                className="btn-primary btn-sm inline-flex w-full items-center justify-center gap-1.5"
              >
                <Sparkles size={13} /> Upgrade to Premium
              </button>
            )}
          </div>
        </div>
      </section>

      <Modal
        open={Boolean(previewTarget)}
        onClose={() => {
          setPreviewTarget(null);
          setPreviewData(null);
        }}
        title={previewTarget ? `Portfolio Preview — ${previewTarget.title}` : 'Portfolio Preview'}
        description="Rendered with your saved content and selected template."
        size="xl"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setPreviewTarget(null);
                setPreviewData(null);
              }}
            >
              Close
            </Button>
            {previewTarget && (
              <Button
                variant="secondary"
                disabled={pdfBusyId === previewTarget.id}
                onClick={() => handleDownloadPdf(previewTarget)}
              >
                {pdfBusyId === previewTarget.id ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Download size={14} />
                )}
                Download Portfolio PDF
              </Button>
            )}
            {previewTarget?.published && previewTarget?.slug ? (
              <>
                <Button
                  variant="secondary"
                  onClick={() => handleCopyUrl(previewTarget.slug)}
                >
                  <Copy size={14} /> Copy Portfolio Link
                </Button>
                <a
                  href={`/p/${previewTarget.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary inline-flex items-center gap-1.5"
                >
                  <ExternalLink size={14} /> View Published Portfolio
                </a>
              </>
            ) : previewTarget ? (
              <Button
                variant="secondary"
                disabled={busyId === previewTarget.id}
                onClick={() => handleTogglePublish(previewTarget)}
              >
                <Send size={14} /> Publish Portfolio
              </Button>
            ) : null}
            {previewTarget && (
              <Link
                to={`/dashboard/portfolio/${previewTarget.id}/edit`}
                className="btn-primary inline-flex items-center gap-1.5"
                onClick={() => setPreviewTarget(null)}
              >
                <Pencil size={14} /> Edit Portfolio
              </Link>
            )}
          </>
        }
      >
        {previewLoading ? (
          <div className="flex justify-center py-12">
            <Spinner label="Loading portfolio preview…" />
          </div>
        ) : previewData ? (
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <div className="h-[60vh] overflow-y-auto">
              <PortfolioRenderer
                portfolio={previewData}
                blogHref={
                  previewData.blog?.enabled && previewData.slug
                    ? `/p/${previewData.slug}/blog`
                    : undefined
                }
              />
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        busy={deleting}
        title="Delete this portfolio?"
        description={`"${deleteTarget?.title || 'This portfolio'}" and its public URL will be permanently removed.`}
        confirmLabel="Delete portfolio"
      />

      <PremiumDialog
        open={upgradeModal.open}
        featureTitle={upgradeModal.title}
        featureDescription={upgradeModal.desc}
        onClose={() => setUpgradeModal({ open: false, title: '', desc: '' })}
      />
    </div>
  );
}
