import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Cpu,
  Crown,
  Edit3,
  Eye,
  FileCode2,
  Flag,
  FolderOpen,
  FolderPlus,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import PremiumDialog from '../components/templates/PremiumDialog.jsx';
import { MediaLibraryModal } from '../components/media/MediaLibraryModal.jsx';
import { ImageLightbox } from '../components/ui/ImageLightbox.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { projectBuilderService } from '../services/projectBuilderService.js';
import { portfolioService } from '../services/portfolioService.js';
import { uploadService } from '../services/uploadService.js';

const PROJECT_CATEGORIES = [
  'Full-Stack Web App',
  'Backend API & Microservices',
  'AI / Machine Learning',
  'Frontend & Design System',
  'Mobile Application',
  'Developer Tooling / CLI',
  'Data Engineering & Analytics',
];

export default function ProjectBuilder() {
  const { isPremium } = useAuth();
  const toast = useToast();

  // Prompt form state
  const [idea, setIdea] = useState('');
  const [promptDescription, setPromptDescription] = useState('');
  const [category, setCategory] = useState('Full-Stack Web App');
  const [techInput, setTechInput] = useState('');
  const [technologies, setTechnologies] = useState(['React', 'Node.js', 'MongoDB']);
  const [briefGithubUrl, setBriefGithubUrl] = useState('');
  const [briefProjectUrl, setBriefProjectUrl] = useState('');
  const [briefCoverUrl, setBriefCoverUrl] = useState('');
  const [briefScreenshots, setBriefScreenshots] = useState([]);
  const [regenerateHint, setRegenerateHint] = useState('');

  // Saved projects history & active selection
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [activeProject, setActiveProject] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [activeTab, setActiveTab] = useState('preview'); // 'preview' | 'edit' | 'readme'

  // Portfolio integration state
  const [portfolios, setPortfolios] = useState([]);
  const [selectedPortfolioId, setSelectedPortfolioId] = useState('');

  // Async action flags
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addingToPortfolio, setAddingToPortfolio] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingShot, setUploadingShot] = useState(false);
  const [mediaModal, setMediaModal] = useState({ open: false, target: 'cover', scope: 'edit' });
  const [lightboxIdx, setLightboxIdx] = useState(null);
  const [copiedReadme, setCopiedReadme] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const [projRes, portRes] = await Promise.all([
        projectBuilderService.list(),
        portfolioService.list(),
      ]);
      const items = projRes?.projects || [];
      setHistory(items);
      if (items.length && !activeProject) {
        setActiveProject(items[0]);
        setEditDraft(items[0]);
      }
      const userPortfolios = portRes?.portfolios || [];
      setPortfolios(userPortfolios);
      if (userPortfolios.length && !selectedPortfolioId) {
        setSelectedPortfolioId(userPortfolios[0].id);
      }
    } catch (err) {
      toast.error(err.message || 'Could not load AI Project Builder workspace.');
    } finally {
      setLoadingHistory(false);
    }
  }, [activeProject, selectedPortfolioId, toast]);

  useEffect(() => {
    loadWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectHistoryItem = (item) => {
    setActiveProject(item);
    setEditDraft({ ...item });
    setIdea(item.idea || item.title || '');
    setPromptDescription(item.promptDescription || '');
    setCategory(item.category || 'Full-Stack Web App');
    setTechnologies(item.technologies || []);
    setBriefGithubUrl(item.githubUrl || '');
    setBriefProjectUrl(item.projectUrl || '');
    setBriefCoverUrl(item.coverUrl || item.screenshots?.[0] || '');
    setBriefScreenshots(item.screenshots || []);
    setActiveTab('preview');
  };

  const startFreshDraft = () => {
    setActiveProject(null);
    setEditDraft(null);
    setIdea('');
    setPromptDescription('');
    setRegenerateHint('');
    setCategory('Full-Stack Web App');
    setTechnologies(['React', 'Node.js', 'MongoDB']);
    setBriefGithubUrl('');
    setBriefProjectUrl('');
    setBriefCoverUrl('');
    setBriefScreenshots([]);
  };

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportingIssue, setReportingIssue] = useState(false);

  const handleReportIssue = async (event) => {
    event.preventDefault();
    if (!activeProject?.id) return;
    if (reportReason.trim().length < 5) {
      toast.error('Please describe the issue in at least a few words.');
      return;
    }
    setReportingIssue(true);
    try {
      const res = await projectBuilderService.reportIssue(activeProject.id, reportReason.trim());
      if (res?.project) {
        setActiveProject(res.project);
        setHistory((prev) => prev.map((item) => (item.id === res.project.id ? res.project : item)));
      }
      setReportReason('');
      setReportOpen(false);
      toast.success('Issue reported to platform administrators.');
    } catch (err) {
      toast.error(err.message || 'Could not submit issue report.');
    } finally {
      setReportingIssue(false);
    }
  };

  const addTechTag = (e) => {
    e?.preventDefault?.();
    const cleaned = techInput.trim();
    if (!cleaned) return;
    const parts = cleaned
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setTechnologies((prev) => [...new Set([...prev, ...parts])].slice(0, 18));
    setTechInput('');
  };

  const removeTechTag = (tag) => {
    setTechnologies((prev) => prev.filter((t) => t !== tag));
  };

  const handleGenerate = async ({ regenerate = false } = {}) => {
    if (!isPremium) {
      setUpgradeOpen(true);
      return;
    }
    const targetIdea = idea.trim() || activeProject?.title || '';
    if (targetIdea.length < 3) {
      toast.error('Enter a project idea (at least 3 characters) to generate a specification.');
      return;
    }

    setGenerating(true);
    try {
      const res = await projectBuilderService.generate({
        projectId: regenerate && activeProject?.id ? activeProject.id : undefined,
        idea: targetIdea,
        description: promptDescription,
        category,
        technologies,
        regenerateHint: regenerate ? regenerateHint : '',
        githubUrl: editDraft?.githubUrl || briefGithubUrl || '',
        projectUrl: editDraft?.projectUrl || briefProjectUrl || '',
        coverUrl: editDraft?.coverUrl || briefCoverUrl || briefScreenshots[0] || '',
        screenshots: (editDraft?.screenshots?.length ? editDraft.screenshots : briefScreenshots) || [],
        save: true,
      });

      const created = res.project;
      setActiveProject(created);
      setEditDraft({ ...created });
      setBriefCoverUrl(created.coverUrl || created.screenshots?.[0] || '');
      setBriefScreenshots(created.screenshots || []);
      setActiveTab('preview');
      setHistory((prev) => {
        const filtered = prev.filter((p) => p.id !== created.id);
        return [created, ...filtered];
      });
      toast.success(
        regenerate
          ? 'Project specification regenerated and saved.'
          : 'Project specification generated and saved to History.'
      );
    } catch (err) {
      if (err.code === 'PREMIUM_REQUIRED' || err.status === 403) {
        setUpgradeOpen(true);
      } else {
        toast.error(err.message || 'Could not generate project specification.');
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEdits = async () => {
    if (!isPremium) {
      setUpgradeOpen(true);
      return;
    }
    if (!editDraft?.id) return;
    if (!editDraft.title?.trim()) {
      toast.error('Project title is required.');
      return;
    }

    setSaving(true);
    try {
      const res = await projectBuilderService.update(editDraft.id, editDraft);
      const updated = res.project;
      setActiveProject(updated);
      setEditDraft({ ...updated });
      setHistory((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setActiveTab('preview');
      toast.success('Project details saved.');
    } catch (err) {
      if (err.code === 'PREMIUM_REQUIRED' || err.status === 403) {
        setUpgradeOpen(true);
      } else {
        toast.error(err.message || 'Could not save edits.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async (id) => {
    try {
      await projectBuilderService.remove(id);
      const remaining = history.filter((p) => p.id !== id);
      setHistory(remaining);
      if (activeProject?.id === id) {
        setActiveProject(remaining[0] || null);
        setEditDraft(remaining[0] ? { ...remaining[0] } : null);
      }
      toast.success('Removed from project history.');
    } catch (err) {
      toast.error(err.message || 'Could not delete project.');
    }
  };

  const handleUploadCover = async (e, scope = 'edit') => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isPremium) {
      setUpgradeOpen(true);
      return;
    }

    setUploadingCover(true);
    try {
      const { url } = await uploadService.uploadImage(file, {
        maxDimension: 1280,
        category: 'project',
      });
      if (scope === 'brief') {
        setBriefCoverUrl(url);
      } else {
        setEditDraft((prev) => ({ ...(prev || {}), coverUrl: url }));
      }
      toast.success('Project cover image uploaded.');
    } catch (err) {
      toast.error(err.message || 'Cover image upload failed.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleUploadScreenshot = async (e, scope = 'edit', replaceIdx = null) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    if (!isPremium) {
      setUpgradeOpen(true);
      return;
    }

    setUploadingShot(true);
    try {
      if (replaceIdx !== null) {
        const { url } = await uploadService.uploadImage(files[0], {
          maxDimension: 1280,
          category: 'project',
        });
        if (scope === 'brief') {
          setBriefScreenshots((prev) => prev.map((s, i) => (i === replaceIdx ? url : s)));
        } else {
          setEditDraft((prev) => ({
            ...prev,
            screenshots: (prev?.screenshots || []).map((s, i) => (i === replaceIdx ? url : s)),
          }));
        }
        toast.success('Screenshot replaced.');
        return;
      }

      const { uploaded, errors } = await uploadService.uploadMultipleImages(files, {
        maxDimension: 1280,
        category: 'project',
      });
      if (errors?.length) {
        toast.error(errors[0].message);
      }
      if (uploaded?.length) {
        const urls = uploaded.map((u) => u.url);
        if (scope === 'brief') {
          setBriefScreenshots((prev) => [...prev, ...urls].slice(0, 8));
          setBriefCoverUrl((prev) => prev || urls[0] || '');
        } else {
          setEditDraft((prev) => ({
            ...prev,
            coverUrl: prev?.coverUrl || urls[0] || '',
            screenshots: [...(prev?.screenshots || []), ...urls].slice(0, 8),
          }));
        }
        toast.success(
          scope === 'brief'
            ? `${urls.length} screenshot(s) ready for generation.`
            : `${urls.length} screenshot(s) uploaded. Click Save Changes to persist.`
        );
      }
    } catch (err) {
      toast.error(err.message || 'Screenshot upload failed.');
    } finally {
      setUploadingShot(false);
    }
  };

  const moveEditScreenshot = (idx, delta) => {
    setEditDraft((prev) => {
      const list = [...(prev?.screenshots || [])];
      const target = idx + delta;
      if (target < 0 || target >= list.length) return prev;
      [list[idx], list[target]] = [list[target], list[idx]];
      return { ...prev, screenshots: list };
    });
  };

  const handleAddToPortfolio = async () => {
    if (!isPremium) {
      setUpgradeOpen(true);
      return;
    }
    if (!activeProject?.id) return;
    if (!selectedPortfolioId) {
      toast.error('Create a portfolio first so you can attach this project to it.');
      return;
    }

    setAddingToPortfolio(true);
    try {
      const res = await projectBuilderService.addToPortfolio(activeProject.id, selectedPortfolioId);
      setActiveProject(res.project);
      setHistory((prev) => prev.map((p) => (p.id === res.project.id ? res.project : p)));
      toast.success(res.message || 'Added to portfolio! It is now visible in Live Preview and PDF export.');
    } catch (err) {
      if (err.code === 'PREMIUM_REQUIRED' || err.status === 403) {
        setUpgradeOpen(true);
      } else {
        toast.error(err.message || 'Could not add project to portfolio.');
      }
    } finally {
      setAddingToPortfolio(false);
    }
  };

  const copyDocumentation = async () => {
    if (!activeProject?.documentation) return;
    try {
      await navigator.clipboard.writeText(activeProject.documentation);
      setCopiedReadme(true);
      window.setTimeout(() => setCopiedReadme(false), 1800);
      toast.success('README Markdown blueprint copied to clipboard.');
    } catch {
      toast.error('Could not copy to clipboard.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="eyebrow-accent">
              <Cpu size={12} aria-hidden="true" />
              AI Project Builder
            </span>
            <span className="badge-premium">
              <Crown size={10} aria-hidden="true" />
              Premium Studio
            </span>
          </div>
          <h1 className="mt-2.5 text-[22px] font-semibold tracking-[-0.025em] text-ink sm:text-[26px]">
            Generate structured project case studies &amp; sync to your portfolio
          </h1>
          <p className="mt-1 max-w-3xl text-[13px] leading-6 text-muted">
            Turn your project ideas and tech stack into polished portfolio case studies, feature breakdowns, technical
            architecture notes, and Markdown README blueprints. (Generates structured showcase documentation — link your
            own GitHub repo &amp; live deployment URL when ready.)
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={startFreshDraft} className="btn-secondary btn-sm">
            <Plus size={13} aria-hidden="true" />
            New Project Spec
          </button>
          {!isPremium ? (
            <button type="button" onClick={() => setUpgradeOpen(true)} className="btn-primary btn-sm">
              <Sparkles size={13} aria-hidden="true" />
              Unlock Premium
            </button>
          ) : null}
        </div>
      </div>

      {/* Free Plan / Expired Plan Lock Banner */}
      {!isPremium ? (
        <div className="flex flex-col gap-4 rounded-xl border border-accent-line bg-accent-soft/45 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-contrast">
              <Lock size={16} aria-hidden="true" />
            </span>
            <div>
              <p className="text-[14px] font-semibold text-ink">
                AI Project Builder is a PortiAI Premium feature
              </p>
              <p className="mt-0.5 text-[12.5px] leading-5 text-inkSoft">
                Upgrade to generate structured project titles, descriptions, feature lists, technical documentation, and
                add projects directly to any portfolio.{' '}
                {history.length > 0
                  ? `Your ${history.length} previously saved project(s) remain safely viewable below.`
                  : ''}
              </p>
            </div>
          </div>
          <button type="button" onClick={() => setUpgradeOpen(true)} className="btn-primary shrink-0">
            <Sparkles size={14} aria-hidden="true" />
            Upgrade to Unlock
          </button>
        </div>
      ) : null}

      {/* Main 3-Zone Studio Grid */}
      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Left Column: Generator Inputs + Saved History */}
        <div className="space-y-5">
          <div className="surface-card p-5 space-y-4">
            <h2 className="text-[14px] font-semibold text-ink">1. Project Brief</h2>

            <div>
              <label htmlFor="pb-idea" className="label">
                Project Idea / Working Name
              </label>
              <input
                id="pb-idea"
                type="text"
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="e.g., Real-time Campus Placement Tracker"
                className="input"
              />
            </div>

            <div>
              <label htmlFor="pb-category" className="label">
                Category
              </label>
              <select
                id="pb-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="select"
              >
                {PROJECT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="pb-desc" className="label">
                Problem &amp; Context (optional)
              </label>
              <textarea
                id="pb-desc"
                rows={3}
                value={promptDescription}
                onChange={(e) => setPromptDescription(e.target.value)}
                placeholder="What problem does it solve, who uses it, and what did you focus on?"
                className="textarea min-h-[84px]"
              />
            </div>

            <div>
              <label htmlFor="pb-tech" className="label">
                Tech Stack
              </label>
              <div className="flex gap-1.5">
                <input
                  id="pb-tech"
                  type="text"
                  value={techInput}
                  onChange={(e) => setTechInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addTechTag(e);
                  }}
                  placeholder="Add tool (e.g. TypeScript, Redis)"
                  className="input"
                />
                <button type="button" onClick={addTechTag} className="btn-secondary px-3">
                  Add
                </button>
              </div>
              {technologies.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {technologies.map((tech) => (
                    <span
                      key={tech}
                      className="inline-flex items-center gap-1 rounded border border-line bg-canvasAlt px-2 py-0.5 text-[11.5px] text-inkSoft"
                    >
                      {tech}
                      <button
                        type="button"
                        onClick={() => removeTechTag(tech)}
                        aria-label={`Remove ${tech}`}
                        className="text-faint hover:text-ink"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Links & Visual Media right inside Project Brief */}
            <div className="space-y-3 border-t border-line pt-3.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="pb-github" className="label">
                    GitHub URL (optional)
                  </label>
                  <input
                    id="pb-github"
                    type="url"
                    value={briefGithubUrl}
                    onChange={(e) => setBriefGithubUrl(e.target.value)}
                    placeholder="https://github.com/..."
                    className="input text-[12px]"
                  />
                </div>
                <div>
                  <label htmlFor="pb-live" className="label">
                    Live Demo URL (optional)
                  </label>
                  <input
                    id="pb-live"
                    type="url"
                    value={briefProjectUrl}
                    onChange={(e) => setBriefProjectUrl(e.target.value)}
                    placeholder="https://app.example.com"
                    className="input text-[12px]"
                  />
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <label className="label mb-0">Cover &amp; Screenshots</label>
                  <div className="flex items-center gap-1">
                    <label className="btn-secondary btn-sm cursor-pointer px-2.5 py-1 text-[11px]">
                      {uploadingCover ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <ImagePlus size={11} />
                      )}
                      {briefCoverUrl ? 'Replace Cover' : 'Cover'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        hidden
                        onChange={(e) => handleUploadCover(e, 'brief')}
                      />
                    </label>
                    <label className="btn-secondary btn-sm cursor-pointer px-2.5 py-1 text-[11px]">
                      {uploadingShot ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <ImagePlus size={11} />
                      )}
                      + Screenshots
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        hidden
                        onChange={(e) => handleUploadScreenshot(e, 'brief')}
                      />
                    </label>
                  </div>
                </div>

                {briefCoverUrl ? (
                  <div className="relative mt-2 overflow-hidden rounded-lg border border-line bg-canvasAlt">
                    <img
                      src={uploadService.resolveUrl(briefCoverUrl)}
                      alt="Project cover preview"
                      className="h-24 w-full object-cover"
                    />
                    <span className="absolute left-2 top-2 rounded bg-navy/85 px-1.5 py-0.5 text-[10px] font-medium text-white">
                      Cover Image
                    </span>
                    <button
                      type="button"
                      onClick={() => setBriefCoverUrl('')}
                      aria-label="Remove cover image"
                      className="absolute right-1.5 top-1.5 rounded bg-navy/85 p-1 text-white hover:bg-danger"
                    >
                      <X size={11} />
                    </button>
                  </div>
                ) : null}

                {briefScreenshots.length > 0 ? (
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    {briefScreenshots.map((shot, idx) => (
                      <div key={`${shot}-${idx}`} className="relative overflow-hidden rounded-md border border-line">
                        <img
                          src={uploadService.resolveUrl(shot)}
                          alt={`Screenshot ${idx + 1}`}
                          className="h-14 w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setBriefScreenshots((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Remove screenshot"
                          className="absolute right-1 top-1 rounded bg-navy/85 p-0.5 text-white hover:bg-danger"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-[11px] text-faint">
                    PNG, JPG, or WebP · Auto-optimized &le; 500 KB · Up to 8 screenshots
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={generating}
              onClick={() => handleGenerate({ regenerate: false })}
              className="btn-primary w-full justify-center"
            >
              {generating ? (
                <>
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                  Generating Specification…
                </>
              ) : isPremium ? (
                <>
                  <Sparkles size={14} aria-hidden="true" />
                  Generate Project Spec
                </>
              ) : (
                <>
                  <Lock size={13} aria-hidden="true" />
                  Unlock to Generate
                </>
              )}
            </button>
          </div>

          {/* Saved History List */}
          <div className="surface-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-ink">Saved Project History</h2>
              <span className="text-[11.5px] text-muted">{history.length} saved</span>
            </div>

            {loadingHistory ? (
              <div className="mt-3 space-y-2">
                <div className="skeleton h-12 w-full" />
                <div className="skeleton h-12 w-full" />
              </div>
            ) : history.length === 0 ? (
              <p className="mt-3 text-[12.5px] leading-5 text-muted">
                Generated project specifications appear here so you can refine them and attach them to portfolios anytime.
              </p>
            ) : (
              <ul className="mt-3 max-h-[320px] space-y-2 overflow-y-auto pr-1 scroll-slim">
                {history.map((item) => {
                  const selected = activeProject?.id === item.id;
                  return (
                    <li
                      key={item.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 transition-colors ${
                        selected
                          ? 'border-accent bg-accent-soft/50'
                          : 'border-line bg-canvas hover:border-lineStrong'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectHistoryItem(item)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-[13px] font-medium text-ink">{item.title}</p>
                        <p className="truncate text-[11px] text-muted">
                          {item.category} · {item.technologies?.slice(0, 3).join(', ')}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProject(item.id)}
                        className="rounded p-1 text-faint transition-colors hover:bg-dangerSoft hover:text-danger"
                        aria-label={`Delete ${item.title}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right Column: Live Project Preview, Editor, README & Add to Portfolio */}
        <div className="space-y-5">
          {!activeProject ? (
            <div className="surface-card flex min-h-[420px] flex-col items-center justify-center p-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-accent-line bg-accent-soft text-accent-hover">
                <Cpu size={22} aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-[17px] font-semibold text-ink">
                Ready to structure your next portfolio project
              </h2>
              <p className="mt-2 max-w-md text-[13.5px] leading-6 text-muted">
                Enter your project idea, category, and preferred stack on the left to generate a complete case study,
                feature list, technical architecture breakdown, and README blueprint.
              </p>
            </div>
          ) : (
            <>
              {/* Workspace Toolbar + Add to Portfolio Bar */}
              <div className="surface-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 rounded-lg border border-line bg-canvas p-1">
                    <button
                      type="button"
                      onClick={() => setActiveTab('preview')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                        activeTab === 'preview'
                          ? 'bg-surfaceRaised text-ink shadow-sm'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      <Eye size={13} aria-hidden="true" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditDraft({ ...activeProject });
                        setActiveTab('edit');
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                        activeTab === 'edit'
                          ? 'bg-surfaceRaised text-ink shadow-sm'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      <Edit3 size={13} aria-hidden="true" />
                      Edit Details
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('readme')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                        activeTab === 'readme'
                          ? 'bg-surfaceRaised text-ink shadow-sm'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      <FileCode2 size={13} aria-hidden="true" />
                      README Blueprint
                    </button>
                  </div>

                  {/* Regenerate Control */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={regenerateHint}
                      onChange={(e) => setRegenerateHint(e.target.value)}
                      placeholder="Optional regenerate focus…"
                      className="input h-8 w-44 text-[12px]"
                    />
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => handleGenerate({ regenerate: true })}
                      className="btn-secondary btn-sm"
                    >
                      <RefreshCw size={12} className={generating ? 'animate-spin' : ''} aria-hidden="true" />
                      Regenerate
                    </button>
                    {activeProject?.id ? (
                      <button
                        type="button"
                        onClick={() => setReportOpen((v) => !v)}
                        className="btn-ghost btn-sm"
                        title="Report an issue with this generated specification"
                      >
                        <Flag size={12} aria-hidden="true" />
                        {activeProject?.issueReport?.status && activeProject.issueReport.status !== 'none'
                          ? `Issue (${activeProject.issueReport.status})`
                          : 'Report issue'}
                      </button>
                    ) : null}
                  </div>
                </div>

                {reportOpen && activeProject?.id ? (
                  <form
                    onSubmit={handleReportIssue}
                    className="rounded-lg border border-line bg-canvas p-3 space-y-2"
                  >
                    <label className="block text-xs font-medium text-inkSoft">
                      Report an issue with this AI project specification
                    </label>
                    <input
                      type="text"
                      value={reportReason}
                      onChange={(e) => setReportReason(e.target.value)}
                      placeholder="Describe inaccurate details, formatting issues, or stack mismatch…"
                      className="input h-9 text-xs"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReportOpen(false)}
                        className="btn-ghost btn-sm"
                      >
                        Cancel
                      </button>
                      <button type="submit" disabled={reportingIssue} className="btn-primary btn-sm">
                        {reportingIssue ? 'Submitting…' : 'Submit Report'}
                      </button>
                    </div>
                  </form>
                ) : null}

                {/* Add to Portfolio Integration Bar */}
                <div className="flex flex-col gap-2.5 rounded-lg border border-accent-line bg-accent-soft/35 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-ink">Add directly to a Portfolio</p>
                    <p className="text-[11.5px] text-muted">
                      Syncs title, description, features, tech stack, links &amp; screenshots into Live Preview, Public URL, and PDF.
                    </p>
                  </div>

                  {portfolios.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedPortfolioId}
                        onChange={(e) => setSelectedPortfolioId(e.target.value)}
                        aria-label="Target portfolio"
                        className="select h-9 w-48 py-1 text-[12.5px]"
                      >
                        {portfolios.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={addingToPortfolio}
                        onClick={handleAddToPortfolio}
                        className="btn-primary btn-sm h-9"
                      >
                        {addingToPortfolio ? (
                          <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <FolderPlus size={13} aria-hidden="true" />
                        )}
                        Add to Portfolio
                      </button>
                      {selectedPortfolioId ? (
                        <Link
                          to={`/dashboard/portfolio/${selectedPortfolioId}/edit`}
                          className="btn-secondary btn-sm h-9"
                        >
                          Open Editor
                          <ArrowUpRight size={12} aria-hidden="true" />
                        </Link>
                      ) : null}
                    </div>
                  ) : (
                    <Link to="/dashboard/create" className="btn-primary btn-sm shrink-0">
                      Create a Portfolio First
                    </Link>
                  )}
                </div>
              </div>

              {/* TAB 1: PREVIEW */}
              {activeTab === 'preview' ? (
                <div className="surface-card p-6 space-y-5">
                  {activeProject.coverUrl ? (
                    <div className="overflow-hidden rounded-xl border border-line bg-canvasAlt">
                      <img
                        src={uploadService.resolveUrl(activeProject.coverUrl)}
                        alt={`${activeProject.title} cover`}
                        className="max-h-[260px] w-full object-cover"
                      />
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="badge-premium">{activeProject.category}</span>
                        <span className="text-[11.5px] text-faint">
                          {activeProject.source === 'ai'
                            ? 'AI-generated specification'
                            : 'Deterministic blueprint (AI key not set)'}
                        </span>
                      </div>
                      <h2 className="mt-2 text-[22px] font-semibold text-ink">{activeProject.title}</h2>
                      {activeProject.tagline ? (
                        <p className="mt-1 text-[13.5px] text-muted">{activeProject.tagline}</p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {activeProject.projectUrl ? (
                        <a
                          href={activeProject.projectUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary btn-sm"
                        >
                          Live Demo
                          <ArrowUpRight size={12} />
                        </a>
                      ) : null}
                      {activeProject.githubUrl ? (
                        <a
                          href={activeProject.githubUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary btn-sm"
                        >
                          GitHub Repo
                          <ArrowUpRight size={12} />
                        </a>
                      ) : null}
                    </div>
                  </div>

                  {activeProject.alternativeTitles?.length > 0 ? (
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-faint">
                        Alternative Title Ideas
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {activeProject.alternativeTitles.map((alt) => (
                          <span
                            key={alt}
                            className="rounded border border-line bg-canvas px-2.5 py-1 text-[12px] text-inkSoft"
                          >
                            {alt}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <h3 className="text-[13px] font-semibold text-ink">Project Overview</h3>
                    <p className="mt-1.5 text-[13.5px] leading-6 text-inkSoft">{activeProject.description}</p>
                  </div>

                  {activeProject.features?.length > 0 ? (
                    <div>
                      <h3 className="text-[13px] font-semibold text-ink">Key Features</h3>
                      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                        {activeProject.features.map((feat, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 rounded-lg border border-line bg-canvas p-3 text-[12.5px] text-inkSoft"
                          >
                            <Check size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {activeProject.technicalDetails ? (
                    <div>
                      <h3 className="text-[13px] font-semibold text-ink">Technical Architecture &amp; Design</h3>
                      <p className="mt-1.5 text-[13px] leading-6 text-muted">{activeProject.technicalDetails}</p>
                    </div>
                  ) : null}

                  {activeProject.contributions ? (
                    <div>
                      <h3 className="text-[13px] font-semibold text-ink">Engineering Ownership</h3>
                      <p className="mt-1.5 text-[13px] leading-6 text-muted">{activeProject.contributions}</p>
                    </div>
                  ) : null}

                  {activeProject.technologies?.length > 0 ? (
                    <div>
                      <h3 className="text-[13px] font-semibold text-ink">Tech Stack</h3>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {activeProject.technologies.map((tech) => (
                          <span
                            key={tech}
                            className="rounded-md border border-accent-line bg-accent-soft px-2.5 py-1 text-[12px] font-medium text-accent-hover"
                          >
                            {tech}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {activeProject.screenshots?.length > 0 ? (
                    <div>
                      <h3 className="text-[13px] font-semibold text-ink">
                        Project Screenshots ({activeProject.screenshots.length})
                      </h3>
                      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {activeProject.screenshots.map((shot, idx) => (
                          <button
                            key={`${shot}-${idx}`}
                            type="button"
                            onClick={() => setLightboxIdx(idx)}
                            className="group relative overflow-hidden rounded-lg border border-line text-left"
                          >
                            <img
                              src={uploadService.resolveUrl(shot)}
                              alt={`${activeProject.title} screenshot ${idx + 1}`}
                              className="h-32 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* TAB 2: EDIT DETAILS */}
              {activeTab === 'edit' && editDraft ? (
                <div className="surface-card p-6 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label">Project Title</label>
                      <input
                        type="text"
                        value={editDraft.title || ''}
                        onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                        className="input"
                      />
                    </div>
                    <div>
                      <label className="label">Category</label>
                      <input
                        type="text"
                        value={editDraft.category || ''}
                        onChange={(e) => setEditDraft({ ...editDraft, category: e.target.value })}
                        className="input"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="label">Project Description</label>
                    <textarea
                      rows={4}
                      value={editDraft.description || ''}
                      onChange={(e) => setEditDraft({ ...editDraft, description: e.target.value })}
                      className="textarea"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="label">GitHub Repository URL</label>
                      <input
                        type="url"
                        value={editDraft.githubUrl || ''}
                        onChange={(e) => setEditDraft({ ...editDraft, githubUrl: e.target.value })}
                        placeholder="https://github.com/username/project"
                        className="input"
                      />
                    </div>
                    <div>
                      <label className="label">Live Deployment URL</label>
                      <input
                        type="url"
                        value={editDraft.projectUrl || ''}
                        onChange={(e) => setEditDraft({ ...editDraft, projectUrl: e.target.value })}
                        placeholder="https://your-project.example.com"
                        className="input"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="label">Tech Stack (comma-separated)</label>
                    <input
                      type="text"
                      value={(editDraft.technologies || []).join(', ')}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          technologies: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="input"
                    />
                  </div>

                  <div>
                    <label className="label">Key Features (one per line)</label>
                    <textarea
                      rows={5}
                      value={(editDraft.features || []).join('\n')}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          features: e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="textarea"
                    />
                  </div>

                  <div>
                    <label className="label">Technical Architecture Notes</label>
                    <textarea
                      rows={3}
                      value={editDraft.technicalDetails || ''}
                      onChange={(e) => setEditDraft({ ...editDraft, technicalDetails: e.target.value })}
                      className="textarea"
                    />
                  </div>

                  <div>
                    <label className="label">Key Contributions</label>
                    <textarea
                      rows={2}
                      value={editDraft.contributions || ''}
                      onChange={(e) => setEditDraft({ ...editDraft, contributions: e.target.value })}
                      className="textarea min-h-[72px]"
                    />
                  </div>

                  {/* Project Cover Image + Multi-Screenshot Gallery Upload */}
                  <div className="space-y-4 rounded-xl border border-line bg-canvasAlt p-4">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <label className="label mb-0">Project Cover Image</label>
                          <p className="text-[11px] text-muted">
                            Displayed on portfolio cards, case study headers, and Recent Projects.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <label className="btn-secondary btn-sm cursor-pointer">
                            {uploadingCover ? (
                              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                            ) : editDraft.coverUrl ? (
                              <RefreshCw size={12} aria-hidden="true" />
                            ) : (
                              <ImagePlus size={12} aria-hidden="true" />
                            )}
                            {editDraft.coverUrl ? 'Replace Cover' : 'Upload Cover'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={(e) => handleUploadCover(e, 'edit')}
                              className="sr-only"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setMediaModal({ open: true, target: 'cover', scope: 'edit' })
                            }
                            className="btn-ghost btn-sm"
                          >
                            <FolderOpen size={12} aria-hidden="true" />
                            Media Library
                          </button>
                          {editDraft.coverUrl ? (
                            <button
                              type="button"
                              onClick={() => setEditDraft({ ...editDraft, coverUrl: '' })}
                              className="btn-ghost btn-sm text-danger"
                            >
                              Remove
                            </button>
                          ) : null}
                        </div>
                      </div>

                      {editDraft.coverUrl ? (
                        <div className="mt-2.5 overflow-hidden rounded-lg border border-line bg-surface">
                          <img
                            src={uploadService.resolveUrl(editDraft.coverUrl)}
                            alt="Project cover"
                            className="h-36 w-full object-cover"
                          />
                        </div>
                      ) : null}
                    </div>

                    <div className="border-t border-line pt-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <label className="label mb-0">
                            Project Screenshots ({(editDraft.screenshots || []).length}/8)
                          </label>
                          <p className="text-[11px] text-muted">
                            Upload multiple PNG, JPEG, or WebP screenshots · Replace, reorder, or remove anytime.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <label className="btn-secondary btn-sm cursor-pointer">
                            {uploadingShot ? (
                              <Loader2 size={12} className="animate-spin" aria-hidden="true" />
                            ) : (
                              <ImagePlus size={13} aria-hidden="true" />
                            )}
                            Upload Screenshots
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              multiple
                              onChange={(e) => handleUploadScreenshot(e, 'edit')}
                              className="sr-only"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setMediaModal({ open: true, target: 'screenshots', scope: 'edit' })
                            }
                            className="btn-ghost btn-sm"
                          >
                            <FolderOpen size={12} aria-hidden="true" />
                            Library
                          </button>
                        </div>
                      </div>

                      {(editDraft.screenshots || []).length > 0 ? (
                        <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                          {editDraft.screenshots.map((shot, idx) => (
                            <div
                              key={`${shot}-${idx}`}
                              className="overflow-hidden rounded-lg border border-line bg-surface"
                            >
                              <div className="relative">
                                <img
                                  src={uploadService.resolveUrl(shot)}
                                  alt={`Screenshot ${idx + 1}`}
                                  className="h-24 w-full object-cover"
                                />
                              </div>
                              <div className="flex items-center justify-between border-t border-line px-2 py-1 text-[11px]">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => moveEditScreenshot(idx, -1)}
                                    aria-label="Move screenshot left"
                                    className="rounded p-0.5 text-faint hover:text-ink disabled:opacity-30"
                                  >
                                    <ArrowLeft size={11} />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === editDraft.screenshots.length - 1}
                                    onClick={() => moveEditScreenshot(idx, 1)}
                                    aria-label="Move screenshot right"
                                    className="rounded p-0.5 text-faint hover:text-ink disabled:opacity-30"
                                  >
                                    <ArrowRight size={11} />
                                  </button>
                                </div>
                                <div className="flex items-center gap-1">
                                  <label
                                    className="cursor-pointer rounded p-0.5 text-faint hover:text-accent"
                                    title="Replace screenshot"
                                    aria-label="Replace screenshot"
                                  >
                                    <RefreshCw size={11} />
                                    <input
                                      type="file"
                                      accept="image/png,image/jpeg,image/webp"
                                      hidden
                                      onChange={(e) => handleUploadScreenshot(e, 'edit', idx)}
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditDraft({
                                        ...editDraft,
                                        screenshots: editDraft.screenshots.filter((_, i) => i !== idx),
                                      })
                                    }
                                    className="rounded p-0.5 text-faint hover:text-danger"
                                    aria-label="Remove screenshot"
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-1.5 text-[12px] text-muted">
                          Upload PNG, JPEG, or WebP screenshots (max 500 KB after automatic client downscaling) to showcase your UI.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 border-t border-line pt-4">
                    <button type="button" onClick={() => setActiveTab('preview')} className="btn-secondary">
                      Cancel
                    </button>
                    <button type="button" disabled={saving} onClick={handleSaveEdits} className="btn-primary">
                      {saving ? (
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Save size={14} aria-hidden="true" />
                      )}
                      Save Changes
                    </button>
                  </div>
                </div>
              ) : null}

              {/* TAB 3: README BLUEPRINT */}
              {activeTab === 'readme' ? (
                <div className="surface-card p-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-[14.5px] font-semibold text-ink">Markdown README Blueprint</h3>
                      <p className="text-[12px] text-muted">
                        Copy into your repository’s README.md and adjust commands to match your codebase.
                      </p>
                    </div>
                    <button type="button" onClick={copyDocumentation} className="btn-secondary btn-sm">
                      {copiedReadme ? <Check size={13} /> : <Copy size={13} />}
                      {copiedReadme ? 'Copied' : 'Copy Markdown'}
                    </button>
                  </div>
                  <pre className="max-h-[480px] overflow-auto rounded-lg border border-line bg-canvas p-4 font-mono text-[12.5px] leading-6 text-inkSoft scroll-slim whitespace-pre-wrap">
                    {activeProject.documentation || '# No README documentation generated yet.'}
                  </pre>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      <MediaLibraryModal
        open={mediaModal.open}
        onClose={() => setMediaModal((m) => ({ ...m, open: false }))}
        multiple={mediaModal.target === 'screenshots'}
        defaultCategory="project"
        title={
          mediaModal.target === 'cover'
            ? 'Select Project Cover Image'
            : 'Select Project Screenshots'
        }
        onSelect={(chosen) => {
          if (mediaModal.target === 'cover') {
            const item = Array.isArray(chosen) ? chosen[0] : chosen;
            if (!item?.url) return;
            if (mediaModal.scope === 'brief') {
              setBriefCoverUrl(item.url);
            } else {
              setEditDraft((prev) => ({ ...(prev || {}), coverUrl: item.url }));
            }
            return;
          }
          const items = Array.isArray(chosen) ? chosen : [chosen];
          const urls = items.map((i) => i?.url).filter(Boolean);
          if (!urls.length) return;
          if (mediaModal.scope === 'brief') {
            setBriefScreenshots((prev) => [...new Set([...prev, ...urls])].slice(0, 8));
            setBriefCoverUrl((prev) => prev || urls[0] || '');
          } else {
            setEditDraft((prev) => ({
              ...(prev || {}),
              coverUrl: prev?.coverUrl || urls[0] || '',
              screenshots: [...new Set([...(prev?.screenshots || []), ...urls])].slice(0, 8),
            }));
          }
        }}
      />

      <ImageLightbox
        open={lightboxIdx !== null}
        initialIndex={lightboxIdx || 0}
        images={(activeProject?.screenshots || []).map((url, idx) => ({
          url: uploadService.resolveUrl(url),
          alt: `${activeProject?.title || 'Project'} screenshot ${idx + 1}`,
        }))}
        onClose={() => setLightboxIdx(null)}
      />

      <PremiumDialog
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        featureTitle="Unlock AI Project Builder"
        featureDescription="Generate structured project case studies, feature breakdowns, technical architecture notes, and add them to your portfolios in one click."
      />
    </div>
  );
}
