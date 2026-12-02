import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  FolderOpen,
  GripVertical,
  ImagePlus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '../ui/Primitives.jsx';
import AiAssist from './AiAssist.jsx';
import { MediaLibraryModal } from '../media/MediaLibraryModal.jsx';
import { ImageLightbox } from '../ui/ImageLightbox.jsx';
import { uploadService } from '../../services/uploadService.js';
import { normalizeProjectDraft } from '../../utils/portfolioDraft.js';

const splitCsv = (val = '') =>
  String(val)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Structured modal editor for creating or editing a portfolio Project, including
 * multi-image gallery uploads, drag-and-drop reordering, cover selection,
 * captions/alt text, Media Library reuse, and live image preview.
 */
export function ProjectEditorModal({
  open = false,
  initialProject = null,
  isNew = false,
  aiAvailable = false,
  isPremium = false,
  profileContext = {},
  onAskAlexa,
  onSave,
  onClose,
}) {
  const [form, setForm] = useState(() => normalizeProjectDraft(initialProject || {}));
  const [techInput, setTechInput] = useState('');
  const [featuresInput, setFeaturesInput] = useState('');
  const [uploading, setUploading] = useState(null);
  const [uploadErr, setUploadErr] = useState('');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [replaceIndex, setReplaceIndex] = useState(null);
  const [lightboxIndex, setLightboxIndex] = useState(null);
  const [dragIdx, setDragIdx] = useState(null);
  const [validationErr, setValidationErr] = useState('');

  const fileInputRef = useRef(null);
  const replaceInputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const normalized = normalizeProjectDraft(initialProject || {});
    setForm(normalized);
    setTechInput((normalized.technologies || []).join(', '));
    setFeaturesInput((normalized.features || []).join('\n'));
    setUploadErr('');
    setValidationErr('');
  }, [open, initialProject]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !libraryOpen && lightboxIndex === null) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, libraryOpen, lightboxIndex, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const updateField = (key, val) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    if (key === 'name' && val.trim()) setValidationErr('');
  };

  const syncGallery = (nextGallery, explicitCover) => {
    const clean = (nextGallery || []).filter((item) => item?.url).slice(0, 12);
    const nextCover =
      explicitCover !== undefined
        ? explicitCover
        : clean.some((g) => g.url === form.coverUrl)
          ? form.coverUrl
          : clean[0]?.url || '';
    setForm((prev) => ({
      ...prev,
      gallery: clean,
      coverUrl: nextCover,
    }));
  };

  const handleMultiUpload = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setUploadErr('');
    setUploading({ current: 1, total: files.length });
    try {
      const { uploaded, errors } = await uploadService.uploadMultipleImages(
        files,
        { maxDimension: 1280, category: 'project' },
        (prog) => setUploading(prog)
      );
      if (errors.length) {
        setUploadErr(errors.map((e) => `${e.filename}: ${e.message}`).join(' · '));
      }
      if (uploaded.length) {
        const added = uploaded.map((u) => ({
          url: u.url,
          alt: u.alt || form.name || 'Project screenshot',
          caption: u.caption || '',
        }));
        syncGallery([...(form.gallery || []), ...added]);
      }
    } finally {
      setUploading(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleReplaceFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || replaceIndex === null) return;
    setUploadErr('');
    setUploading({ current: 1, total: 1 });
    try {
      const u = await uploadService.uploadImage(file, { maxDimension: 1280, category: 'project' });
      const prevTarget = form.gallery[replaceIndex];
      const next = form.gallery.map((item, idx) =>
        idx === replaceIndex
          ? {
              url: u.url,
              alt: item.alt || u.alt || form.name || 'Project screenshot',
              caption: item.caption || '',
            }
          : item
      );
      const nextCover = form.coverUrl === prevTarget?.url ? u.url : form.coverUrl;
      syncGallery(next, nextCover);
    } catch (err) {
      setUploadErr(err?.message || 'Could not replace screenshot.');
    } finally {
      setUploading(null);
      setReplaceIndex(null);
    }
  };

  const moveImage = (from, to) => {
    if (to < 0 || to >= form.gallery.length || from === to) return;
    const next = [...form.gallery];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    syncGallery(next);
  };

  const removeImage = (idx) => {
    const target = form.gallery[idx];
    const next = form.gallery.filter((_, i) => i !== idx);
    const nextCover = form.coverUrl === target?.url ? next[0]?.url || '' : form.coverUrl;
    syncGallery(next, nextCover);
  };

  const handleSave = (e) => {
    e?.preventDefault();
    if (!form.name.trim()) {
      setValidationErr('Project Title is required.');
      return;
    }
    const prepared = normalizeProjectDraft({
      ...form,
      technologies: splitCsv(techInput),
      features: featuresInput
        .split('\n')
        .map((line) => line.replace(/^[-*•]\s*/, '').trim())
        .filter(Boolean),
    });
    onSave?.(prepared);
  };

  return createPortal(
    <div
      className="portiai-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={isNew ? 'Add Project' : `Edit ${form.name || 'Project'}`}
      onClick={onClose}
    >
      <div
        className="portiai-project-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="portiai-media-header">
          <div>
            <h2 className="h3" style={{ margin: 0 }}>
              {isNew ? 'Add Project' : `Edit Project · ${form.name || 'Untitled'}`}
            </h2>
            <p className="muted small" style={{ marginTop: 2 }}>
              Add project details, technologies, live links, and screenshot gallery.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Close project modal"
          >
            <X size={18} />
          </button>
        </div>

        <form className="portiai-project-modal-body" onSubmit={handleSave}>
          {validationErr && (
            <div className="form-alert error" role="alert">
              {validationErr}
            </div>
          )}

          <div className="portiai-form-group-card">
            <div className="portiai-form-group-title">Core Project Details</div>
            <div className="grid-2">
              <label className="field">
                <span className="field-label">
                  Project Title <span className="portiai-req-badge">Required</span>
                </span>
                <input
                  className="input"
                  value={form.name}
                  placeholder="e.g. CloudPulse Analytics"
                  onChange={(e) => updateField('name', e.target.value)}
                  required
                />
              </label>
              <label className="field">
                <span className="field-label">
                  Category <span className="portiai-opt-badge">Optional</span>
                </span>
                <input
                  className="input"
                  value={form.category}
                  placeholder="e.g. Full Stack SaaS, Mobile App, Open Source"
                  onChange={(e) => updateField('category', e.target.value)}
                />
              </label>
            </div>

            <label className="field">
              <span className="field-label">
                Short Summary <span className="portiai-opt-badge">Card preview · up to 280 chars</span>
              </span>
              <input
                className="input"
                maxLength={280}
                value={form.shortDescription}
                placeholder="One crisp sentence summarizing what this project solves..."
                onChange={(e) => updateField('shortDescription', e.target.value)}
              />
            </label>

            <label className="field">
              <div className="row between wrap gap-8">
                <span className="field-label">Detailed Description</span>
                {onAskAlexa && (
                  <button
                    type="button"
                    className="chip chip-accent"
                    style={{ cursor: 'pointer', fontSize: 11.5 }}
                    onClick={() =>
                      onAskAlexa({
                        section: 'projects',
                        field: 'project.description',
                        fieldLabel: `Project Description (${form.name || 'New Project'})`,
                        currentValue: form.description,
                        onInsert: (txt) => updateField('description', txt),
                      })
                    }
                  >
                    <Sparkles size={12} /> Ask Alexa Copilot
                  </button>
                )}
              </div>
              <textarea
                className="textarea"
                rows={4}
                value={form.description}
                placeholder="Explain the problem, your architectural approach, and measurable impact..."
                onChange={(e) => updateField('description', e.target.value)}
              />
            </label>

            <AiAssist
              label="Generate description with AI"
              kind="project"
              buildInput={() => ({
                projectName: form.name,
                technologies: splitCsv(techInput),
                role: profileContext.title,
                notes: form.shortDescription || form.description,
              })}
              onApply={(text) => {
                updateField('description', text);
                updateField('aiGenerated', true);
              }}
            />
          </div>

          <div className="portiai-form-group-card">
            <div className="portiai-form-group-title">Tech Stack, Features & Links</div>
            <label className="field">
              <span className="field-label">Technologies / Tools Used (comma-separated)</span>
              <input
                className="input"
                value={techInput}
                placeholder="React, TypeScript, Node.js, PostgreSQL, Docker"
                onChange={(e) => setTechInput(e.target.value)}
              />
              {splitCsv(techInput).length > 0 && (
                <div className="row wrap gap-6" style={{ marginTop: 4 }}>
                  {splitCsv(techInput).map((tech) => (
                    <span key={tech} className="chip">
                      {tech}
                    </span>
                  ))}
                </div>
              )}
            </label>

            <div className="grid-2">
              <label className="field">
                <span className="field-label">Live Project URL</span>
                <input
                  className="input"
                  value={form.projectUrl}
                  placeholder="https://your-live-demo.app"
                  onChange={(e) => updateField('projectUrl', e.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">GitHub Repository URL</span>
                <input
                  className="input"
                  value={form.githubUrl}
                  placeholder="https://github.com/username/repo"
                  onChange={(e) => updateField('githubUrl', e.target.value)}
                />
              </label>
            </div>

            <label className="field">
              <span className="field-label">
                Key Features <span className="portiai-opt-badge">One feature per line</span>
              </span>
              <textarea
                className="textarea"
                rows={3}
                value={featuresInput}
                placeholder={'Real-time collaborative editing\nRole-based access control & JWT auth'}
                onChange={(e) => setFeaturesInput(e.target.value)}
              />
            </label>
          </div>

          {/* Project Image Gallery Manager */}
          <div className="portiai-form-group-card">
            <div className="row between wrap gap-8">
              <div>
                <div className="portiai-form-group-title" style={{ marginBottom: 2 }}>
                  Project Image Gallery ({form.gallery?.length || 0} / 12)
                </div>
                <p className="muted small">
                  Upload screenshots (PNG, JPG, WebP), drag thumbnails to reorder, and star a Cover Image.
                </p>
              </div>
              <div className="row wrap gap-8">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  multiple
                  hidden
                  onChange={(e) => handleMultiUpload(e.target.files)}
                />
                <input
                  ref={replaceInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  hidden
                  onChange={handleReplaceFile}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setLibraryOpen(true)}
                >
                  <FolderOpen size={14} /> Media Library
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={Boolean(uploading) || (form.gallery?.length || 0) >= 12}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus size={14} />
                  {uploading ? `Uploading ${uploading.current}/${uploading.total}...` : 'Upload Images'}
                </Button>
              </div>
            </div>

            {uploadErr && (
              <div className="form-alert error" role="alert">
                {uploadErr}
              </div>
            )}

            {(!form.gallery || form.gallery.length === 0) ? (
              <div
                className="portiai-dropzone"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer?.files?.length) handleMultiUpload(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus size={22} style={{ color: 'var(--accent)' }} />
                <strong>Drop project screenshots here or click to upload</strong>
                <span className="muted small">
                  Supports PNG, JPG, JPEG, WebP · Auto-optimized for fast portfolio loading
                </span>
              </div>
            ) : (
              <div className="portiai-gallery-editor-grid">
                {form.gallery.map((img, idx) => {
                  const isCover = form.coverUrl === img.url || (!form.coverUrl && idx === 0);
                  return (
                    <div
                      key={`${img.url}-${idx}`}
                      className={`portiai-gallery-card ${isCover ? 'is-cover' : ''} ${
                        dragIdx === idx ? 'dragging' : ''
                      }`}
                      draggable
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIdx !== null && dragIdx !== idx) moveImage(dragIdx, idx);
                        setDragIdx(null);
                      }}
                      onDragEnd={() => setDragIdx(null)}
                    >
                      <div className="portiai-gallery-card-media">
                        <img
                          src={img.url}
                          alt={img.alt || `${form.name || 'Project'} screenshot ${idx + 1}`}
                          loading="lazy"
                        />
                        <div className="portiai-gallery-card-badges">
                          <span className="portiai-drag-pill" title="Drag to reorder">
                            <GripVertical size={12} /> #{idx + 1}
                          </span>
                          {isCover ? (
                            <span className="portiai-cover-pill">
                              <Star size={11} /> Cover
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="portiai-set-cover-btn"
                              onClick={() => syncGallery(form.gallery, img.url)}
                            >
                              Set Cover
                            </button>
                          )}
                        </div>
                        <div className="portiai-gallery-card-actions">
                          <button
                            type="button"
                            title="Preview full image"
                            aria-label="Preview full image"
                            onClick={() => setLightboxIndex(idx)}
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            type="button"
                            title="Move earlier"
                            aria-label="Move image earlier"
                            disabled={idx === 0}
                            onClick={() => moveImage(idx, idx - 1)}
                          >
                            <ArrowLeft size={13} />
                          </button>
                          <button
                            type="button"
                            title="Move later"
                            aria-label="Move image later"
                            disabled={idx === form.gallery.length - 1}
                            onClick={() => moveImage(idx, idx + 1)}
                          >
                            <ArrowRight size={13} />
                          </button>
                          <button
                            type="button"
                            title="Replace image"
                            aria-label="Replace image"
                            onClick={() => {
                              setReplaceIndex(idx);
                              replaceInputRef.current?.click();
                            }}
                          >
                            <RefreshCw size={13} />
                          </button>
                          <button
                            type="button"
                            title="Remove image"
                            aria-label="Remove image"
                            onClick={() => removeImage(idx)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      <div className="portiai-gallery-card-inputs">
                        <input
                          className="input"
                          style={{ height: 32, fontSize: 12 }}
                          placeholder="Alt text (accessibility)"
                          value={img.alt || ''}
                          onChange={(e) => {
                            const next = form.gallery.map((g, i) =>
                              i === idx ? { ...g, alt: e.target.value } : g
                            );
                            syncGallery(next);
                          }}
                        />
                        <input
                          className="input"
                          style={{ height: 32, fontSize: 12 }}
                          placeholder="Optional caption"
                          value={img.caption || ''}
                          onChange={(e) => {
                            const next = form.gallery.map((g, i) =>
                              i === idx ? { ...g, caption: e.target.value } : g
                            );
                            syncGallery(next);
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="portiai-media-footer" style={{ padding: '14px 0 0', borderTop: '1px solid var(--line)' }}>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {isNew ? 'Add Project to Portfolio' : 'Save Project Changes'}
            </Button>
          </div>
        </form>

        <MediaLibraryModal
          open={libraryOpen}
          onClose={() => setLibraryOpen(false)}
          multiple
          defaultCategory="project"
          title="Select Project Screenshots"
          onSelect={(chosen) => {
            const list = Array.isArray(chosen) ? chosen : [chosen];
            const existingUrls = new Set((form.gallery || []).map((g) => g.url));
            const additions = list
              .filter((item) => item?.url && !existingUrls.has(item.url))
              .map((item) => ({
                url: item.url,
                alt: item.alt || form.name || 'Project screenshot',
                caption: item.caption || '',
              }));
            syncGallery([...(form.gallery || []), ...additions]);
          }}
        />

        <ImageLightbox
          open={lightboxIndex !== null}
          initialIndex={lightboxIndex || 0}
          images={form.gallery || []}
          onClose={() => setLightboxIndex(null)}
        />
      </div>
    </div>,
    document.body
  );
}
