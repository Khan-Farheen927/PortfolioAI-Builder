import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  Check,
  Copy,
  ExternalLink,
  Eye,
  FileArchive,
  FileCheck2,
  FileDown,
  FolderGit2,
  GraduationCap,
  Layers,
  ListOrdered,
  Loader2,
  Maximize2,
  Monitor,
  Palette,
  Redo2,
  Save,
  Send,
  Settings as SettingsIcon,
  Share2,
  Smartphone,
  Sparkles,
  Tablet,
  Undo2,
  User,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { aiService, portfolioService } from '../services/portfolioService.js';
import { draftFromPortfolio, draftToPayload, setIn } from '../utils/portfolioDraft.js';
import { PortfolioForm } from '../components/editor/PortfolioForm.jsx';
import PortfolioRenderer from '../templates/PortfolioRenderer.jsx';
import { Button } from '../components/ui/Primitives.jsx';
import PremiumDialog from '../components/templates/PremiumDialog.jsx';
import useUnsavedWarning from '../components/editor/useUnsavedWarning.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useAlexa } from '../context/AlexaContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const SECTIONS = [
  { id: 'profile', label: 'Basic Information', icon: User },
  { id: 'about', label: 'About Me', icon: UserCheck },
  { id: 'skills', label: 'Skills', icon: Wrench },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'experience', label: 'Experience', icon: Briefcase },
  { id: 'education', label: 'Education', icon: GraduationCap },
  { id: 'blog', label: 'Blog', icon: BookOpen },
  { id: 'social', label: 'Social Links', icon: Share2 },
  { id: 'design', label: 'Appearance', icon: Palette },
  { id: 'sections', label: 'Section Ordering', icon: ListOrdered },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

const MAX_HISTORY = 40;

export function Editor() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { isPremium } = useAuth();
  const {
    isOpen: alexaOpen,
    toggleAlexa,
    registerWorkspaceContext,
    focusFieldForAlexa,
  } = useAlexa();

  const initialTab = searchParams.get('tab');
  const [meta, setMeta] = useState(null);
  const [draft, setDraft] = useState(null);
  const [section, setSection] = useState(
    SECTIONS.some((s) => s.id === initialTab) ? initialTab : 'profile'
  );
  const [device, setDevice] = useState('desktop');
  const [mobileTab, setMobileTab] = useState('edit');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saveState, setSaveState] = useState('saved');
  const [saveError, setSaveError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [exportBusy, setExportBusy] = useState('');
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fullPreviewOpen, setFullPreviewOpen] = useState(false);
  const [upgradeModal, setUpgradeModal] = useState({ open: false, reason: '' });

  // Undo / Redo snapshot history
  const [historyState, setHistoryState] = useState({ past: [], future: [] });

  const saveTimerRef = useRef(null);
  const draftRef = useRef(null);
  const downloadMenuRef = useRef(null);
  draftRef.current = draft;

  useUnsavedWarning(saveState === 'dirty' || saveState === 'saving');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    Promise.all([
      portfolioService.get(id),
      aiService.status().catch(() => ({ configured: false })),
    ])
      .then(([res, ai]) => {
        if (!active) return;
        const p = res?.portfolio || res;
        setMeta(p);
        setDraft(draftFromPortfolio(p));
        setHistoryState({ past: [], future: [] });
        setAiAvailable(Boolean(ai?.configured));
        setSaveState('saved');
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Could not load that portfolio.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [id]);

  // Close Download menu when clicking outside
  useEffect(() => {
    if (!downloadMenuOpen) return undefined;
    const onDown = (event) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(event.target)) {
        setDownloadMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [downloadMenuOpen]);

  /**
   * Persists current draft to MongoDB. Returns true when saved cleanly,
   * or false on failure so publish/export workflows never proceed with stale/failed writes.
   */
  const persist = useCallback(
    async (snapshot) => {
      if (!snapshot) return false;
      setSaveState('saving');
      setSaveError('');
      try {
        const res = await portfolioService.update(id, draftToPayload(snapshot));
        const updated = res?.portfolio || res;
        setMeta((prev) => ({ ...(prev || {}), ...updated }));
        setSaveState('saved');
        return true;
      } catch (err) {
        setSaveState('error');
        if (err?.code === 'PREMIUM_REQUIRED') {
          setUpgradeModal({ open: true, reason: err.message });
        } else {
          setSaveError(err?.message || 'Changes could not be saved.');
        }
        return false;
      }
    },
    [id]
  );

  const scheduleAutosave = useCallback(
    (nextDraft) => {
      setSaveState('dirty');
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        persist(nextDraft);
      }, 900);
    },
    [persist]
  );

  const handleDraftChange = useCallback(
    (updaterOrNext) => {
      setDraft((curr) => {
        const next = typeof updaterOrNext === 'function' ? updaterOrNext(curr) : updaterOrNext;
        if (!next || next === curr) return curr;
        setHistoryState((h) => ({
          past: [...h.past.slice(-(MAX_HISTORY - 1)), curr],
          future: [],
        }));
        scheduleAutosave(next);
        return next;
      });
    },
    [scheduleAutosave]
  );

  const canUndo = historyState.past.length > 0;
  const canRedo = historyState.future.length > 0;

  const handleUndo = useCallback(() => {
    setHistoryState((h) => {
      if (!h.past.length || !draftRef.current) return h;
      const previous = h.past[h.past.length - 1];
      const nextPast = h.past.slice(0, -1);
      const nextFuture = [draftRef.current, ...h.future].slice(0, MAX_HISTORY);
      setDraft(previous);
      scheduleAutosave(previous);
      return { past: nextPast, future: nextFuture };
    });
  }, [scheduleAutosave]);

  const handleRedo = useCallback(() => {
    setHistoryState((h) => {
      if (!h.future.length || !draftRef.current) return h;
      const nextSnap = h.future[0];
      const nextFuture = h.future.slice(1);
      const nextPast = [...h.past, draftRef.current].slice(-MAX_HISTORY);
      setDraft(nextSnap);
      scheduleAutosave(nextSnap);
      return { past: nextPast, future: nextFuture };
    });
  }, [scheduleAutosave]);

  // Keyboard shortcuts for Undo (Ctrl/Cmd+Z) and Redo (Ctrl/Cmd+Shift+Z or Ctrl+Y)
  useEffect(() => {
    const onKeyDown = (event) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      const tag = event.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault();
        handleUndo();
      } else if (
        (event.key.toLowerCase() === 'z' && event.shiftKey) ||
        event.key.toLowerCase() === 'y'
      ) {
        event.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  const handleManualSave = async () => {
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    const ok = await persist(draftRef.current);
    if (ok) toast.success('Draft saved.');
  };

  /**
   * Reliable End-to-End Publish Workflow:
   * 1. Flushes any unsaved edits to MongoDB first (aborts if save fails).
   * 2. Calls PATCH /portfolios/:id/publish to validate fields, generate/preserve unique slug,
   *    and persist published=true in MongoDB.
   * 3. Navigates to PublishSuccess (/dashboard/publish/:id) on publish.
   */
  const handlePublishAction = async (targetPublished = true) => {
    setPublishing(true);
    setSaveError('');
    try {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      const savedOk = await persist(draftRef.current);
      if (!savedOk) {
        return;
      }

      const res = await portfolioService.setPublished(id, targetPublished);
      const updated = res?.portfolio || res;
      setMeta((prev) => ({ ...(prev || {}), ...updated }));

      if (targetPublished) {
        toast.success('Portfolio published live!');
        navigate(`/dashboard/publish/${id}`);
      } else {
        toast.success('Portfolio moved back to Draft.');
      }
    } catch (err) {
      const message = err?.message || 'Could not update publishing status.';
      setSaveError(message);
      toast.error(message);
    } finally {
      setPublishing(false);
    }
  };

  const handleUpdateSlug = async (desiredSlug) => {
    const res = await portfolioService.updateSlug(id, desiredSlug);
    const updated = res?.portfolio || res;
    setMeta((prev) => ({ ...(prev || {}), ...updated }));
    toast.success(`Public URL updated to /p/${updated.slug}`);
    return updated;
  };

  const flushBeforeDownload = async () => {
    if (saveState === 'dirty') {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      const ok = await persist(draftRef.current);
      if (!ok) throw new Error('Please resolve save errors before downloading.');
    }
  };

  const handleExportPdf = async () => {
    setDownloadMenuOpen(false);
    setExportBusy('pdf');
    setSaveError('');
    try {
      await flushBeforeDownload();
      const { filename } = await portfolioService.downloadPdf(
        id,
        `${draft?.title || 'Portfolio'}.pdf`
      );
      toast.success(`Downloaded ${filename}`, {
        description: 'Your complete template-styled Portfolio PDF is ready.',
      });
    } catch (err) {
      if (err?.code === 'PREMIUM_REQUIRED') {
        setUpgradeModal({ open: true, reason: err.message });
      } else {
        setSaveError(err?.message || 'Could not export PDF.');
        toast.error(err?.message || 'Could not export PDF.');
      }
    } finally {
      setExportBusy('');
    }
  };

  const handleExportZip = async () => {
    setDownloadMenuOpen(false);
    setExportBusy('zip');
    setSaveError('');
    try {
      await flushBeforeDownload();
      const { filename } = await portfolioService.downloadWebsiteZip(
        id,
        `${draft?.title || 'Portfolio'}-Website.zip`
      );
      toast.success(`Downloaded ${filename}`, {
        description:
          'Standalone static portfolio website archive (index.html, styles.css, script.js & assets) is ready.',
      });
    } catch (err) {
      if (err?.code === 'PREMIUM_REQUIRED') {
        setUpgradeModal({ open: true, reason: err.message });
      } else {
        setSaveError(err?.message || 'Could not export Website ZIP.');
        toast.error(err?.message || 'Could not export Website ZIP.');
      }
    } finally {
      setExportBusy('');
    }
  };

  const handleFocusAlexaField = useCallback(
    (target) => {
      focusFieldForAlexa(target);
    },
    [focusFieldForAlexa]
  );

  const handleAlexaInsertIntoDraft = useCallback(
    (field, value) => {
      handleDraftChange((curr) => {
        if (field === 'bio') return setIn(curr, ['profile', 'bio'], value);
        if (field === 'summary') return setIn(curr, ['profile', 'summary'], value);
        if (field === 'blog.intro') return setIn(curr, ['blog', 'intro'], value);
        if (field === 'skills') {
          const items = String(value || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const existing = new Set((curr.skills || []).map((s) => s?.name?.toLowerCase()));
          const additions = items
            .filter((name) => !existing.has(name.toLowerCase()))
            .map((name) => ({ name: name.slice(0, 80), category: 'technical' }));
          return { ...curr, skills: [...(curr.skills || []), ...additions].slice(0, 40) };
        }
        if (field === 'project.description') {
          if (!curr.projects?.length) return curr;
          const nextProjects = curr.projects.map((p, i) =>
            i === 0 ? { ...p, description: value } : p
          );
          return { ...curr, projects: nextProjects };
        }
        if (field === 'experience.responsibilities') {
          if (!curr.experience?.length) return curr;
          const nextExp = curr.experience.map((e, i) =>
            i === 0 ? { ...e, responsibilities: value } : e
          );
          return { ...curr, experience: nextExp };
        }
        if (field === 'education.achievements') {
          if (!curr.education?.length) return curr;
          const nextEdu = curr.education.map((ed, i) =>
            i === 0 ? { ...ed, achievements: value } : ed
          );
          return { ...curr, education: nextEdu };
        }
        return setIn(curr, ['profile', 'bio'], value);
      });
    },
    [handleDraftChange]
  );

  // Sync live Builder state with Global Alexa
  useEffect(() => {
    if (!draft) return undefined;
    return registerWorkspaceContext({
      portfolioId: id,
      activeSection: section,
      draft,
      onInsertIntoDraft: handleAlexaInsertIntoDraft,
      pageContext: {
        templateId: draft.templateId,
        currentPublished: Boolean(meta?.published),
        publicUrl: meta?.publicUrl || (meta?.slug ? `/p/${meta.slug}` : ''),
        analyzerScore: meta?.analysis?.score ?? null,
      },
    });
  }, [id, section, draft, meta, handleAlexaInsertIntoDraft, registerWorkspaceContext]);

  const sectionCounts = useMemo(() => {
    if (!draft) return {};
    const socialCount =
      [
        draft.socialLinks?.github,
        draft.socialLinks?.linkedin,
        draft.socialLinks?.twitter,
        draft.socialLinks?.website,
      ].filter(Boolean).length + (draft.profile?.links?.length || 0);
    return {
      about: draft.profile?.bio?.trim() ? '✓' : '',
      skills: draft.skills?.length || 0,
      projects: draft.projects?.length || 0,
      experience: draft.experience?.length || 0,
      education: draft.education?.length || 0,
      blog: draft.blog?.enabled ? 'On' : '',
      social: socialCount || '',
    };
  }, [draft]);

  const publicUrl =
    meta?.publicUrl ||
    (meta?.slug && typeof window !== 'undefined'
      ? `${window.location.origin}/p/${meta.slug}`
      : '');

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-muted">
        <Loader2 size={18} className="animate-spin text-accent" />
        <span>Opening Portfolio Builder...</span>
      </div>
    );
  }

  if (error || !draft) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <div className="form-alert error" role="alert">
          {error || 'Portfolio not found.'}
        </div>
        <Button
          variant="secondary"
          onClick={() => navigate('/dashboard/portfolios')}
          style={{ marginTop: 12 }}
        >
          Back to My Portfolios
        </Button>
      </div>
    );
  }

  const blogHref = draft.blog?.enabled && meta?.slug ? `/p/${meta.slug}/blog` : undefined;

  return (
    <div className="portiai-builder-root">
      {/* Top Studio Toolbar */}
      <header className="portiai-builder-header">
        <div className="portiai-builder-header-left">
          <Link
            to="/dashboard/portfolios"
            className="btn-ghost btn-sm inline-flex items-center gap-1.5"
            aria-label="Back to My Portfolios"
          >
            <ArrowLeft size={15} />
            <span className="hide-sm">Portfolios</span>
          </Link>

          <input
            className="portiai-builder-title-input"
            value={draft.title}
            maxLength={140}
            aria-label="Portfolio name"
            onChange={(e) => handleDraftChange((c) => setIn(c, 'title', e.target.value))}
          />

          <span className={`badge ${meta.published ? 'badge-success' : ''}`}>
            {meta.published ? 'Published' : 'Draft'}
          </span>

          {/* Undo / Redo Controls */}
          <div className="hidden items-center gap-0.5 rounded-md border border-line bg-canvas p-0.5 sm:inline-flex">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="rounded p-1 text-muted transition-colors hover:bg-elevated hover:text-ink disabled:opacity-35"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
              className="rounded p-1 text-muted transition-colors hover:bg-elevated hover:text-ink disabled:opacity-35"
            >
              <Redo2 size={14} />
            </button>
          </div>

          <span className={`portiai-save-pill state-${saveState}`} aria-live="polite">
            {saveState === 'saving' && 'Saving...'}
            {saveState === 'dirty' && 'Unsaved changes'}
            {saveState === 'saved' && 'All changes saved'}
            {saveState === 'error' && 'Save failed'}
          </span>
        </div>

        <div className="portiai-builder-header-actions">
          <button
            type="button"
            className={`${alexaOpen ? 'btn-secondary' : 'btn-ghost'} btn-sm inline-flex items-center gap-1.5`}
            onClick={toggleAlexa}
            title="Toggle Alexa Personal AI Assistant"
          >
            <Sparkles size={14} style={{ color: 'var(--accent)' }} />
            <span className="hide-sm">Alexa</span>
          </button>

          <Link
            to={`/dashboard/portfolio/${id}/analyze`}
            className="btn-ghost btn-sm inline-flex items-center gap-1.5"
            title="Analyze portfolio"
          >
            <FileCheck2 size={14} /> <span className="hide-sm">Analyze</span>
          </Link>

          <Button
            size="sm"
            variant="ghost"
            onClick={() => setFullPreviewOpen(true)}
            title="Fullscreen preview"
          >
            <Eye size={14} /> <span className="hide-sm">Preview</span>
          </Button>

          {meta.published && meta.slug && (
            <>
              <button
                type="button"
                className="btn-ghost btn-sm hide-sm inline-flex items-center gap-1.5"
                onClick={copyUrl}
                title="Copy Portfolio Link"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? 'Copied' : 'Copy Portfolio Link'}
              </button>
              <a
                href={`/p/${meta.slug}`}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost btn-sm hide-sm inline-flex items-center gap-1.5"
                title="View Published Portfolio"
              >
                <ExternalLink size={14} /> View Published Portfolio
              </a>
            </>
          )}

          {/* Prominent Download Portfolio PDF & Download Website (ZIP) Buttons */}
          <Button
            size="sm"
            variant="secondary"
            disabled={Boolean(exportBusy)}
            onClick={handleExportPdf}
            title="Download your complete portfolio as a template-styled PDF"
          >
            {exportBusy === 'pdf' ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <FileDown size={14} />
            )}
            <span className="hide-sm">
              {exportBusy === 'pdf' ? 'Generating PDF…' : 'Download Portfolio PDF'}
            </span>
          </Button>

          <Button
            size="sm"
            variant="secondary"
            disabled={Boolean(exportBusy)}
            onClick={handleExportZip}
            data-testid="builder-export-zip-btn"
            title="Download your standalone static Portfolio Website as a deployable ZIP archive"
          >
            {exportBusy === 'zip' ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <FileArchive size={14} />
            )}
            <span className="hide-sm">
              {exportBusy === 'zip' ? 'Packaging ZIP…' : 'Download Website (ZIP)'}
            </span>
          </Button>

          <Button
            size="sm"
            variant="ghost"
            onClick={handleManualSave}
            disabled={saveState === 'saving'}
            title="Save changes now"
          >
            <Save size={14} /> <span className="hide-sm">Save</span>
          </Button>

          {meta.published ? (
            <div className="inline-flex items-center gap-1">
              <Button
                size="sm"
                variant="primary"
                onClick={() => handlePublishAction(true)}
                disabled={publishing}
              >
                {publishing ? 'Updating…' : 'Update & Share'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => handlePublishAction(false)}
                disabled={publishing}
                title="Move back to Draft"
              >
                Unpublish
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              variant="primary"
              onClick={() => handlePublishAction(true)}
              disabled={publishing}
            >
              <Send size={13} />
              {publishing ? 'Publishing…' : 'Publish Portfolio'}
            </Button>
          )}
        </div>
      </header>

      {saveError && (
        <div className="form-alert error portiai-builder-alert" role="alert">
          {saveError}
        </div>
      )}

      {/* Mobile Tab & Section Bar (Visible below 1024px) */}
      <div className="portiai-builder-mobile-bar">
        <div className="portiai-mobile-mode-switch" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'edit'}
            className={mobileTab === 'edit' ? 'active' : ''}
            onClick={() => setMobileTab('edit')}
          >
            <Layers size={14} /> Edit Section
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'preview'}
            className={mobileTab === 'preview' ? 'active' : ''}
            onClick={() => setMobileTab('preview')}
          >
            <Eye size={14} /> Live Preview
          </button>
        </div>

        {mobileTab === 'edit' && (
          <div className="portiai-mobile-section-pills" role="tablist" aria-label="Portfolio sections">
            {SECTIONS.map(({ id: secId, label, icon: Icon }) => (
              <button
                key={secId}
                type="button"
                role="tab"
                aria-selected={section === secId}
                className={`portiai-mobile-sec-pill ${section === secId ? 'active' : ''}`}
                onClick={() => setSection(secId)}
              >
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Main Clean 3-Part Studio Workspace */}
      <div className="portiai-builder-workspace">
        {/* 1. Left Navigation Panel (11 Sections) */}
        <nav className="portiai-builder-sidebar" aria-label="Portfolio builder sections">
          <div className="portiai-builder-sidebar-label">Portfolio Sections</div>
          {SECTIONS.map(({ id: secId, label, icon: Icon }) => {
            const count = sectionCounts[secId];
            return (
              <button
                key={secId}
                type="button"
                className={`portiai-builder-nav-item ${section === secId ? 'active' : ''}`}
                onClick={() => setSection(secId)}
              >
                <span className="row gap-8" style={{ alignItems: 'center' }}>
                  <Icon size={15} />
                  <span>{label}</span>
                </span>
                {count ? <span className="portiai-nav-count">{count}</span> : null}
              </button>
            );
          })}
        </nav>

        {/* 2. Middle Panel: Active Section Form ONLY */}
        <section
          className={`portiai-builder-center ${mobileTab === 'preview' ? 'mobile-hidden' : ''}`}
          aria-label="Active section form"
        >
          <div className="portiai-builder-center-inner">
            <PortfolioForm
              section={section}
              draft={draft}
              meta={meta}
              onChange={handleDraftChange}
              aiAvailable={aiAvailable}
              isPremium={isPremium}
              onFocusAlexaField={handleFocusAlexaField}
              onUpdateSlug={handleUpdateSlug}
              onExportPdf={handleExportPdf}
              onExportZip={handleExportZip}
              exportBusy={exportBusy}
              onPublish={() => handlePublishAction(true)}
              publishing={publishing}
              onCopyLink={copyUrl}
              copied={copied}
            />
          </div>
        </section>

        {/* 3. Right Panel: Wide Dedicated Live Portfolio Preview */}
        <section
          className={`portiai-builder-preview ${mobileTab === 'edit' ? 'mobile-hidden' : ''}`}
          aria-label="Live portfolio preview"
        >
          <div className="portiai-preview-toolbar">
            <div className="flex items-center gap-2">
              <span className="muted small" style={{ fontWeight: 600 }}>
                Live Preview
              </span>
              <span className="hidden rounded border border-line bg-surface px-1.5 py-0.5 text-[10.5px] text-muted sm:inline">
                {draft.templateId}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={Boolean(exportBusy)}
                title="Download Portfolio PDF"
                className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[11.5px] font-medium text-ink transition-colors hover:border-accent hover:text-accent-hover disabled:opacity-60"
              >
                {exportBusy === 'pdf' ? <Loader2 size={12} className="animate-spin" /> : <FileDown size={12} />}
                <span>PDF</span>
              </button>

              <button
                type="button"
                onClick={handleExportZip}
                disabled={Boolean(exportBusy)}
                title="Download Website (ZIP)"
                className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[11.5px] font-medium text-ink transition-colors hover:border-accent hover:text-accent-hover disabled:opacity-60"
              >
                {exportBusy === 'zip' ? <Loader2 size={12} className="animate-spin" /> : <FileArchive size={12} />}
                <span>ZIP</span>
              </button>

              {meta.published && meta.slug ? (
                <>
                  <button
                    type="button"
                    onClick={copyUrl}
                    title="Copy Portfolio Link"
                    className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[11.5px] font-medium text-ink transition-colors hover:border-accent hover:text-accent-hover"
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                    <span className="hide-sm">{copied ? 'Copied' : 'Copy Link'}</span>
                  </button>
                  <a
                    href={`/p/${meta.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    title="View Published Portfolio"
                    className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[11.5px] font-medium text-ink transition-colors hover:border-accent hover:text-accent-hover"
                  >
                    <ExternalLink size={12} />
                    <span className="hide-sm">View Live</span>
                  </a>
                </>
              ) : null}

              <div className="device-toggle" role="group" aria-label="Preview viewport size">
                {[
                  { id: 'desktop', icon: Monitor, label: 'Desktop' },
                  { id: 'tablet', icon: Tablet, label: 'Tablet' },
                  { id: 'mobile', icon: Smartphone, label: 'Mobile' },
                ].map(({ id: dev, icon: Icon, label }) => (
                  <button
                    key={dev}
                    type="button"
                    className={`device-btn ${device === dev ? 'active' : ''}`}
                    onClick={() => setDevice(dev)}
                    aria-label={`${label} preview`}
                    title={`${label} preview`}
                  >
                    <Icon size={14} />
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setFullPreviewOpen(true)}
                title="Expand fullscreen preview"
                aria-label="Expand fullscreen preview"
                className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[11.5px] font-medium text-muted transition-colors hover:border-lineStrong hover:text-ink"
              >
                <Maximize2 size={12} />
                <span className="hide-sm">Expand</span>
              </button>
            </div>
          </div>

          <div className="portiai-preview-scroll">
            <div className={`preview-stage device-${device}`}>
              <PortfolioRenderer portfolio={draft} blogHref={blogHref} />
            </div>
          </div>
        </section>
      </div>

      {/* Fullscreen Live Portfolio Preview Modal */}
      {fullPreviewOpen && (
        <div
          className="portiai-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen portfolio preview"
          onClick={() => setFullPreviewOpen(false)}
        >
          <div
            className="portiai-full-preview-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="portiai-media-header">
              <div className="row gap-8" style={{ alignItems: 'center' }}>
                <strong>Fullscreen Portfolio Preview</strong>
                <span className="badge">{draft.title}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={Boolean(exportBusy)}
                  onClick={handleExportPdf}
                >
                  {exportBusy === 'pdf' ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <FileDown size={13} />
                  )}
                  {exportBusy === 'pdf' ? 'Generating PDF…' : 'Download Portfolio PDF'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={Boolean(exportBusy)}
                  onClick={handleExportZip}
                >
                  {exportBusy === 'zip' ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <FileArchive size={13} />
                  )}
                  {exportBusy === 'zip' ? 'Packaging ZIP…' : 'Download Website (ZIP)'}
                </Button>
                {meta.published && meta.slug ? (
                  <>
                    <Button size="sm" variant="secondary" onClick={copyUrl}>
                      {copied ? <Check size={13} /> : <Copy size={13} />}
                      {copied ? 'Copied' : 'Copy Portfolio Link'}
                    </Button>
                    <a
                      href={`/p/${meta.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary btn-sm inline-flex items-center gap-1.5"
                    >
                      <ExternalLink size={13} /> View Published Portfolio
                    </a>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={publishing}
                    onClick={() => handlePublishAction(true)}
                  >
                    <Send size={13} />
                    {publishing ? 'Publishing…' : 'Publish Portfolio'}
                  </Button>
                )}
                <button
                  type="button"
                  className="btn-ghost btn-sm inline-flex items-center gap-1"
                  onClick={() => setFullPreviewOpen(false)}
                >
                  <X size={18} /> Close
                </button>
              </div>
            </div>
            <div className="portiai-full-preview-scroll">
              <PortfolioRenderer portfolio={draft} blogHref={blogHref} />
            </div>
          </div>
        </div>
      )}

      <PremiumDialog
        open={upgradeModal.open}
        featureTitle="Premium Feature"
        featureDescription={upgradeModal.reason}
        onClose={() => setUpgradeModal({ open: false, reason: '' })}
      />
    </div>
  );
}

export default Editor;
