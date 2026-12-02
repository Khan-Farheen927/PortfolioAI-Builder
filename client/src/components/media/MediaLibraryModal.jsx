import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  FolderOpen,
  ImagePlus,
  Search,
  Trash2,
  X,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { Button } from '../ui/Primitives.jsx';
import { uploadService } from '../../services/uploadService.js';

const CATEGORIES = [
  { id: 'all', label: 'All Media' },
  { id: 'project', label: 'Projects' },
  { id: 'blog', label: 'Blog' },
  { id: 'profile', label: 'Profile' },
  { id: 'general', label: 'General' },
];

const formatBytes = (bytes = 0) => {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
};

/**
 * Reusable per-user Media Library modal for selecting, uploading, inspecting,
 * and safely deleting uploaded images across Projects, Profile, and Blog posts.
 */
export function MediaLibraryModal({
  open = false,
  onClose,
  onSelect,
  multiple = true,
  defaultCategory = 'project',
  title = 'Media Library',
}) {
  const [uploads, setUploads] = useState([]);
  const [quota, setQuota] = useState({ used: 0, max: 80 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [uploading, setUploading] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [metaSaving, setMetaSaving] = useState(false);
  const [metaDraft, setMetaDraft] = useState({ alt: '', caption: '', category: 'general' });
  const fileInputRef = useRef(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await uploadService.list({
        category: category === 'all' ? undefined : category,
        q: search.trim() || undefined,
      });
      const payload = res?.data || res || {};
      const list = payload.uploads || [];
      setUploads(list);
      if (payload.quota) setQuota(payload.quota);
    } catch (err) {
      setError(err?.message || 'Unable to load your media library.');
    } finally {
      setLoading(false);
    }
  }, [category, search]);

  useEffect(() => {
    if (!open) return;
    setSelectedIds([]);
    loadLibrary();
  }, [open, loadLibrary]);

  const filteredUploads = useMemo(() => {
    if (!unusedOnly) return uploads;
    return uploads.filter((u) => !u.inUse);
  }, [uploads, unusedOnly]);

  const activeItem = useMemo(
    () => uploads.find((u) => u.id === activeId) || uploads.find((u) => selectedIds.includes(u.id)) || null,
    [uploads, activeId, selectedIds]
  );

  useEffect(() => {
    if (activeItem) {
      setMetaDraft({
        alt: activeItem.alt || '',
        caption: activeItem.caption || '',
        category: activeItem.category || 'general',
      });
    }
  }, [activeItem]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const toggleSelect = (item) => {
    setActiveId(item.id);
    if (!multiple) {
      setSelectedIds([item.id]);
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
    );
  };

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setError('');
    setUploading({ current: 1, total: files.length, filename: files[0].name });
    try {
      const targetCat = defaultCategory === 'all' ? 'general' : defaultCategory || 'general';
      const { uploaded, errors } = await uploadService.uploadMultipleImages(
        files,
        { maxDimension: 1280, category: targetCat },
        (progress) => setUploading(progress)
      );
      if (errors.length) {
        setError(errors.map((e) => `${e.filename}: ${e.message}`).join(' · '));
      }
      await loadLibrary();
      if (uploaded.length) {
        const newIds = uploaded.map((u) => u.id);
        setActiveId(newIds[0]);
        setSelectedIds((prev) => (multiple ? [...new Set([...prev, ...newIds])] : [newIds[0]]));
      }
    } finally {
      setUploading(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const saveMetadata = async () => {
    if (!activeItem) return;
    setMetaSaving(true);
    setError('');
    try {
      const res = await uploadService.updateMeta(activeItem.id, metaDraft);
      const updated = res?.upload || res?.data?.upload;
      if (updated) {
        setUploads((prev) =>
          prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
        );
      }
    } catch (err) {
      setError(err?.message || 'Could not update image details.');
    } finally {
      setMetaSaving(false);
    }
  };

  const handleDelete = async (item) => {
    const confirmMsg = item.inUse
      ? `This image is currently referenced in ${item.usageCount || 1} place(s) (${(item.usedIn || []).join(', ')}). Force delete anyway?`
      : `Delete "${item.filename || 'this image'}" from your Media Library?`;
    if (!window.confirm(confirmMsg)) return;
    setError('');
    try {
      await uploadService.remove(item.id, { force: Boolean(item.inUse) });
      setUploads((prev) => prev.filter((u) => u.id !== item.id));
      setSelectedIds((prev) => prev.filter((id) => id !== item.id));
      if (activeId === item.id) setActiveId(null);
    } catch (err) {
      setError(err?.message || 'Unable to delete image.');
    }
  };

  const confirmSelection = () => {
    const chosen = uploads
      .filter((u) => selectedIds.includes(u.id))
      .map((u) => ({
        id: u.id,
        url: u.url,
        alt: u.alt || '',
        caption: u.caption || '',
        filename: u.filename || '',
      }));
    if (!chosen.length) return;
    onSelect?.(multiple ? chosen : chosen[0]);
    onClose?.();
  };

  return createPortal(
    <div
      className="portiai-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="portiai-media-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="portiai-media-header">
          <div>
            <div className="row gap-8" style={{ alignItems: 'center' }}>
              <FolderOpen size={18} style={{ color: 'var(--accent)' }} />
              <h2 className="h3" style={{ margin: 0 }}>{title}</h2>
              <span className="badge">
                {quota.used ?? uploads.length} / {quota.max ?? 80} stored
              </span>
            </div>
            <p className="muted small" style={{ marginTop: 4 }}>
              Upload PNG, JPG, JPEG, or WebP images once and reuse them across Projects and Blog posts.
            </p>
          </div>
          <div className="row gap-8">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              multiple={multiple}
              hidden
              onChange={(e) => handleFiles(e.target.files)}
            />
            <Button
              variant="primary"
              size="sm"
              disabled={Boolean(uploading)}
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus size={15} />
              {uploading
                ? `Uploading ${uploading.current}/${uploading.total}...`
                : 'Upload Images'}
            </Button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClose}
              aria-label="Close Media Library"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="portiai-media-toolbar">
          <div className="portiai-media-search">
            <Search size={15} />
            <input
              type="search"
              placeholder="Search filename, alt text, or caption..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="row wrap gap-6">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`chip ${category === cat.id ? 'chip-accent' : ''}`}
                style={{ cursor: 'pointer' }}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
            <label className="row gap-6 small muted" style={{ marginLeft: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={unusedOnly}
                onChange={(e) => setUnusedOnly(e.target.checked)}
              />
              Unused only
            </label>
          </div>
        </div>

        {error && (
          <div className="form-alert error" style={{ margin: '10px 20px 0' }} role="alert">
            <AlertCircle size={15} style={{ marginRight: 6, verticalAlign: 'text-bottom' }} />
            {error}
          </div>
        )}

        <div className="portiai-media-body">
          <div
            className={`portiai-media-grid-pane ${dragOver ? 'drag-over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
            }}
          >
            {loading ? (
              <div className="muted small" style={{ padding: 32, textAlign: 'center' }}>
                Loading your Media Library...
              </div>
            ) : filteredUploads.length === 0 ? (
              <div className="portiai-media-empty">
                <Sparkles size={24} style={{ color: 'var(--accent)' }} />
                <strong>No images found</strong>
                <p className="muted small">
                  Drag and drop PNG, JPG, or WebP screenshots right here, or click Upload Images above.
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus size={14} /> Choose Files
                </Button>
              </div>
            ) : (
              <div className="portiai-media-grid">
                {filteredUploads.map((item) => {
                  const isSelected = selectedIds.includes(item.id);
                  const isActive = activeItem?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`portiai-media-tile ${isSelected ? 'selected' : ''} ${
                        isActive ? 'focused' : ''
                      }`}
                      onClick={() => toggleSelect(item)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleSelect(item);
                        }
                      }}
                    >
                      <div className="portiai-media-thumb">
                        <img
                          src={item.url}
                          alt={item.alt || item.filename || 'Uploaded media'}
                          loading="lazy"
                        />
                        <span className={`portiai-media-check ${isSelected ? 'on' : ''}`}>
                          <Check size={13} />
                        </span>
                        <span className={`portiai-media-usage ${item.inUse ? 'used' : 'unused'}`}>
                          {item.inUse ? `In use (${item.usageCount || 1})` : 'Unused'}
                        </span>
                      </div>
                      <div className="portiai-media-meta">
                        <span className="truncate">{item.filename || 'Untitled image'}</span>
                        <span className="faint" style={{ fontSize: 11 }}>
                          {formatBytes(item.bytes)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <aside className="portiai-media-inspector">
            {activeItem ? (
              <div className="stack-sm">
                <div className="portiai-media-inspector-preview">
                  <img src={activeItem.url} alt={activeItem.alt || 'Selected preview'} />
                </div>
                <div>
                  <strong style={{ fontSize: 13, wordBreak: 'break-word' }}>
                    {activeItem.filename || 'Uploaded image'}
                  </strong>
                  <div className="faint small">
                    {activeItem.width && activeItem.height
                      ? `${activeItem.width} × ${activeItem.height}px · `
                      : ''}
                    {formatBytes(activeItem.bytes)}
                  </div>
                </div>

                {activeItem.inUse && activeItem.usedIn?.length > 0 && (
                  <div className="panel" style={{ padding: '8px 10px', fontSize: 12 }}>
                    <strong>Used in:</strong> {activeItem.usedIn.join(', ')}
                  </div>
                )}

                <label className="field">
                  <span className="field-label">Alt text (accessibility)</span>
                  <input
                    className="input"
                    value={metaDraft.alt}
                    maxLength={200}
                    placeholder="Describe this screenshot..."
                    onChange={(e) => setMetaDraft((d) => ({ ...d, alt: e.target.value }))}
                  />
                </label>

                <label className="field">
                  <span className="field-label">Caption (optional)</span>
                  <input
                    className="input"
                    value={metaDraft.caption}
                    maxLength={300}
                    placeholder="Shown below image in galleries"
                    onChange={(e) => setMetaDraft((d) => ({ ...d, caption: e.target.value }))}
                  />
                </label>

                <label className="field">
                  <span className="field-label">Folder / Category</span>
                  <select
                    className="select"
                    value={metaDraft.category}
                    onChange={(e) => setMetaDraft((d) => ({ ...d, category: e.target.value }))}
                  >
                    <option value="project">Project</option>
                    <option value="blog">Blog</option>
                    <option value="profile">Profile</option>
                    <option value="general">General</option>
                  </select>
                </label>

                <div className="row between gap-8" style={{ paddingTop: 4 }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={metaSaving}
                    onClick={saveMetadata}
                  >
                    {metaSaving ? 'Saving...' : 'Save details'}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => handleDelete(activeItem)}
                  >
                    <Trash2 size={13} /> Delete
                  </Button>
                </div>
              </div>
            ) : (
              <div className="muted small" style={{ padding: '24px 8px', textAlign: 'center' }}>
                Select any image on the left to inspect or edit its alt text, caption, or usage.
              </div>
            )}
          </aside>
        </div>

        <div className="portiai-media-footer">
          <span className="muted small">
            {selectedIds.length === 0
              ? 'Click one or more images to select'
              : `${selectedIds.length} image${selectedIds.length === 1 ? '' : 's'} selected`}
          </span>
          <div className="row gap-8">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={selectedIds.length === 0}
              onClick={confirmSelection}
            >
              Insert {selectedIds.length > 0 ? `(${selectedIds.length})` : ''}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
