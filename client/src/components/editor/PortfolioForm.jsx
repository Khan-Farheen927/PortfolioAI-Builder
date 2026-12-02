import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FolderOpen,
  ImagePlus,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '../ui/Primitives.jsx';
import AiAssist from './AiAssist.jsx';
import { ProjectEditorModal } from './ProjectEditorModal.jsx';
import { MediaLibraryModal } from '../media/MediaLibraryModal.jsx';
import TemplatePicker from '../templates/TemplatePicker.jsx';
import {
  emptyAchievement,
  emptyEducation,
  emptyExperience,
  emptyProject,
  normalizeProjectDraft,
  setIn,
} from '../../utils/portfolioDraft.js';
import { uploadImage, uploadService } from '../../services/uploadService.js';

const ACCENT_SWATCHES = ['#9333ea', '#a855f7', '#2563eb', '#0d9488', '#ea580c', '#e11d48', '#d97706'];

/**
 * Redesigned Center Content Editor of the Portfolio Builder.
 * Renders ONLY the selected section with clean grouped cards, required/optional
 * indicators, modal project management with multi-image galleries, Media Library
 * integration, and contextual "Ask Alexa" hooks.
 */
export function PortfolioForm({
  section,
  draft,
  meta = null,
  onChange,
  aiAvailable = false,
  isPremium = false,
  onFocusAlexaField,
  onUpdateSlug,
  onExportPdf,
  onExportZip,
  exportBusy = '',
  onPublish,
  publishing = false,
  onCopyLink,
  copied = false,
}) {
  const [slugInput, setSlugInput] = useState(() => meta?.slug || '');
  const [slugBusy, setSlugBusy] = useState(false);
  const [slugMessage, setSlugMessage] = useState('');
  const [slugError, setSlugError] = useState('');
  const update = (path, value) => onChange((current) => setIn(current, path, value));

  const updateListItem = (listKey, index, patch) =>
    onChange((current) => ({
      ...current,
      [listKey]: current[listKey].map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    }));

  const addListItem = (listKey, factory) =>
    onChange((current) => ({ ...current, [listKey]: [...current[listKey], factory()] }));

  const removeListItem = (listKey, index) =>
    onChange((current) => ({
      ...current,
      [listKey]: current[listKey].filter((_, idx) => idx !== index),
    }));

  const moveListItem = (listKey, index, delta) =>
    onChange((current) => {
      const next = [...current[listKey]];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, [listKey]: next };
    });

  // Profile photo upload & Media Library state
  const photoInputRef = useRef(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoLibraryOpen, setPhotoLibraryOpen] = useState(false);

  // Skills quick-add inputs
  const [techSkillInput, setTechSkillInput] = useState('');
  const [softSkillInput, setSoftSkillInput] = useState('');

  // Project modal state
  const [projectModal, setProjectModal] = useState({ open: false, index: null, initial: null });

  // Collapsible card state for Experience & Education
  const [openExpIdx, setOpenExpIdx] = useState(0);
  const [openEduIdx, setOpenEduIdx] = useState(0);
  const [certsExpanded, setCertsExpanded] = useState(false);

  const skillNamesList = (draft.skills || []).map((s) => s?.name).filter(Boolean);

  const handlePhotoUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoError('');
    setPhotoBusy(true);
    try {
      const uploaded = await uploadImage(file, { maxDimension: 640, category: 'profile' });
      update(['profile', 'photoUrl'], uploaded.url);
    } catch (err) {
      setPhotoError(err.message || 'Could not upload that image.');
    } finally {
      setPhotoBusy(false);
    }
  };

  /* 1. BASIC INFORMATION */
  if (section === 'profile') {
    const { profile, socialLinks } = draft;
    const resolvedPhoto = profile.photoUrl ? uploadService.resolveUrl(profile.photoUrl) : '';
    return (
      <div className="stack-md">
        <div className="portiai-section-heading">
          <div>
            <h2 className="h3">Basic Information</h2>
            <p className="muted small">
              Your core identity, portrait, professional introduction, and public contact links.
            </p>
          </div>
        </div>

        {/* Profile Portrait Card */}
        <div className="portiai-form-group-card">
          <div className="portiai-form-group-title">Profile Photo</div>
          <div className="photo-uploader">
            <div className="photo-uploader-preview" aria-hidden="true">
              {resolvedPhoto ? (
                <img src={resolvedPhoto} alt="" />
              ) : (
                <span>{(profile.fullName || '?').trim().slice(0, 2).toUpperCase() || '?'}</span>
              )}
            </div>
            <div className="stack-xs" style={{ flex: 1 }}>
              <span className="field-label">
                Headshot or Avatar <span className="portiai-opt-badge">Optional</span>
              </span>
              <div className="row wrap gap-8">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={handlePhotoUpload}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={photoBusy}
                  onClick={() => photoInputRef.current?.click()}
                >
                  <ImagePlus size={14} />
                  {photoBusy ? 'Uploading...' : profile.photoUrl ? 'Replace Photo' : 'Upload Photo'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setPhotoLibraryOpen(true)}
                >
                  <FolderOpen size={14} /> Media Library
                </Button>
                {profile.photoUrl && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => update(['profile', 'photoUrl'], '')}
                  >
                    Remove
                  </Button>
                )}
              </div>
              <span className="field-hint">
                PNG, JPG, or WebP · Auto-cropped cleanly across templates
              </span>
              {photoError && (
                <span className="field-error" role="alert">
                  {photoError}
                </span>
              )}
            </div>
          </div>

          <MediaLibraryModal
            open={photoLibraryOpen}
            onClose={() => setPhotoLibraryOpen(false)}
            multiple={false}
            defaultCategory="profile"
            title="Choose Profile Photo"
            onSelect={(chosen) => {
              if (chosen?.url) update(['profile', 'photoUrl'], chosen.url);
            }}
          />
        </div>

        {/* Identity & Contact Card */}
        <div className="portiai-form-group-card">
          <div className="portiai-form-group-title">Identity & Contact</div>

          <label className="field">
            <span className="field-label">
              Portfolio Workspace Title <span className="portiai-req-badge">Required</span>
            </span>
            <input
              className="input"
              value={draft.title}
              maxLength={140}
              onChange={(e) => update('title', e.target.value)}
              placeholder="e.g. Riya Mahra — Full Stack Developer Portfolio"
            />
          </label>

          <div className="grid-2">
            <label className="field">
              <span className="field-label">
                Full Name <span className="portiai-req-badge">Required</span>
              </span>
              <input
                className="input"
                value={profile.fullName}
                maxLength={120}
                onChange={(e) => update(['profile', 'fullName'], e.target.value)}
                placeholder="Riya Mahra"
              />
            </label>
            <label className="field">
              <span className="field-label">
                Professional Title <span className="portiai-req-badge">Required</span>
              </span>
              <input
                className="input"
                value={profile.title}
                maxLength={160}
                onChange={(e) => update(['profile', 'title'], e.target.value)}
                placeholder="Full Stack Developer"
              />
            </label>
          </div>

          <div className="grid-2">
            <label className="field">
              <span className="field-label">
                Location <span className="portiai-opt-badge">Optional</span>
              </span>
              <input
                className="input"
                value={profile.location}
                maxLength={120}
                onChange={(e) => update(['profile', 'location'], e.target.value)}
                placeholder="Bengaluru, India · Remote"
              />
            </label>
            <label className="field">
              <span className="field-label">
                Public Contact Email <span className="portiai-opt-badge">Optional</span>
              </span>
              <input
                className="input"
                type="email"
                value={profile.contactEmail}
                onChange={(e) => update(['profile', 'contactEmail'], e.target.value)}
                placeholder="hello@yourdomain.dev"
              />
            </label>
          </div>
        </div>

        {/* Summary & About Me Card */}
        <div className="portiai-form-group-card">
          <div className="portiai-form-group-title">Headline Summary & About Me</div>

          <label className="field">
            <div className="row between wrap gap-8">
              <span className="field-label">
                Short Summary <span className="portiai-opt-badge">Hero Subheadline · 1–2 sentences</span>
              </span>
              {onFocusAlexaField && (
                <button
                  type="button"
                  className="chip chip-accent"
                  style={{ cursor: 'pointer', fontSize: 11.5 }}
                  onClick={() =>
                    onFocusAlexaField({
                      section: 'profile',
                      field: 'summary',
                      fieldLabel: 'Short Summary',
                      currentValue: profile.summary,
                      onInsert: (val) => update(['profile', 'summary'], val),
                    })
                  }
                >
                  <Sparkles size={12} /> Ask Alexa
                </button>
              )}
            </div>
            <textarea
              className="textarea"
              rows={2}
              maxLength={600}
              value={profile.summary}
              onChange={(e) => update(['profile', 'summary'], e.target.value)}
              placeholder="What you build, who you build it for, and what sets your engineering work apart."
            />
          </label>

          <AiAssist
            label="Generate summary with AI"
            kind="summary"
            buildInput={() => ({
              fullName: profile.fullName,
              role: profile.title,
              skills: skillNamesList,
              notes: profile.bio || profile.summary,
            })}
            onApply={(text) => update(['profile', 'summary'], text)}
          />
        </div>
      </div>
    );
  }

  /* 2. ABOUT ME */
  if (section === 'about') {
    const { profile } = draft;
    return (
      <div className="stack-md">
        <div className="portiai-section-heading">
          <div>
            <h2 className="h3">About Me</h2>
            <p className="muted small">
              Write a clear, authentic 1–2 paragraph biography covering your background, core stack, and engineering or design focus.
            </p>
          </div>
          {onFocusAlexaField && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                onFocusAlexaField({
                  section: 'about',
                  field: 'bio',
                  fieldLabel: 'About Me (Bio)',
                  currentValue: profile.bio,
                  onInsert: (val) => update(['profile', 'bio'], val),
                })
              }
            >
              <Sparkles size={14} /> Ask Alexa
            </Button>
          )}
        </div>

        <div className="portiai-form-group-card">
          <div className="portiai-form-group-title">Biography &amp; Career Focus</div>
          <label className="field">
            <div className="row between wrap gap-8">
              <span className="field-label">
                About Me (Bio) <span className="portiai-req-badge">Recommended</span>
              </span>
              <span className="muted small">{(profile.bio || '').length} / 2000</span>
            </div>
            <textarea
              className="textarea"
              rows={7}
              maxLength={2000}
              value={profile.bio}
              onChange={(e) => update(['profile', 'bio'], e.target.value)}
              placeholder="Example: I am a Full Stack Developer specializing in React, TypeScript, and Node.js. I enjoy designing clean REST APIs, intuitive user interfaces, and reliable production systems..."
            />
            <span className="field-hint">
              Tip: You can share rough bullet points in English, Hindi, or Hinglish with Alexa and insert the polished paragraph here.
            </span>
          </label>

          <AiAssist
            label="Generate bio with AI"
            kind="bio"
            buildInput={() => ({
              fullName: profile.fullName,
              role: profile.title,
              skills: skillNamesList,
              highlights: draft.projects.map((p) => p.name).filter(Boolean),
              notes: profile.summary || profile.bio,
            })}
            onApply={(text) => update(['profile', 'bio'], text)}
          />
        </div>
      </div>
    );
  }

  /* 8. SOCIAL LINKS */
  if (section === 'social') {
    const { profile, socialLinks } = draft;
    return (
      <div className="stack-md">
        <div className="portiai-section-heading">
          <div>
            <h2 className="h3">Social Links</h2>
            <p className="muted small">
              Connect your GitHub, LinkedIn, X/Twitter, personal domain, and custom portfolio links.
            </p>
          </div>
          {onFocusAlexaField && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                onFocusAlexaField({
                  section: 'social',
                  field: 'socialLinks',
                  fieldLabel: 'Social Links',
                  currentValue: [socialLinks.github, socialLinks.linkedin, socialLinks.website]
                    .filter(Boolean)
                    .join(', '),
                })
              }
            >
              <Sparkles size={14} /> Ask Alexa
            </Button>
          )}
        </div>

        <div className="portiai-form-group-card">
          <div className="portiai-form-group-title">Primary Profiles</div>
          <div className="grid-2">
            <label className="field">
              <span className="field-label">GitHub</span>
              <input
                className="input"
                value={socialLinks.github}
                onChange={(e) => update(['socialLinks', 'github'], e.target.value)}
                placeholder="https://github.com/username"
              />
            </label>
            <label className="field">
              <span className="field-label">LinkedIn</span>
              <input
                className="input"
                value={socialLinks.linkedin}
                onChange={(e) => update(['socialLinks', 'linkedin'], e.target.value)}
                placeholder="https://linkedin.com/in/username"
              />
            </label>
            <label className="field">
              <span className="field-label">X / Twitter</span>
              <input
                className="input"
                value={socialLinks.twitter}
                onChange={(e) => update(['socialLinks', 'twitter'], e.target.value)}
                placeholder="https://x.com/username"
              />
            </label>
            <label className="field">
              <span className="field-label">Personal Website</span>
              <input
                className="input"
                value={socialLinks.website}
                onChange={(e) => update(['socialLinks', 'website'], e.target.value)}
                placeholder="https://yourdomain.dev"
              />
            </label>
          </div>
        </div>

        <div className="portiai-form-group-card">
          <div className="row between">
            <div className="portiai-form-group-title" style={{ marginBottom: 0 }}>
              Additional Custom Links
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                update(['profile', 'links'], [...(profile.links || []), { label: '', url: '' }])
              }
            >
              <Plus size={14} /> Add Link
            </Button>
          </div>
          <p className="muted small">
            Add links to Behance, Dribbble, LeetCode, Medium, or a downloadable resume.
          </p>
          {(profile.links || []).map((link, idx) => (
            <div key={idx} className="row gap-8">
              <input
                className="input"
                placeholder="Label (e.g. Behance, LeetCode)"
                value={link.label}
                onChange={(e) => {
                  const next = profile.links.map((l, i) =>
                    i === idx ? { ...l, label: e.target.value } : l
                  );
                  update(['profile', 'links'], next);
                }}
              />
              <input
                className="input"
                placeholder="https://..."
                value={link.url}
                onChange={(e) => {
                  const next = profile.links.map((l, i) =>
                    i === idx ? { ...l, url: e.target.value } : l
                  );
                  update(['profile', 'links'], next);
                }}
              />
              <Button
                size="sm"
                variant="ghost"
                aria-label="Remove link"
                onClick={() =>
                  update(
                    ['profile', 'links'],
                    profile.links.filter((_, i) => i !== idx)
                  )
                }
              >
                <Trash2 size={14} />
              </Button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  /* 2. SKILLS (Matches Portfolio.skills = [{ name, category: 'technical' | 'soft' }]) */
  if (section === 'skills') {
    const technicalSkills = (draft.skills || []).filter((s) => s?.category !== 'soft');
    const softSkills = (draft.skills || []).filter((s) => s?.category === 'soft');

    const appendSkills = (rawString, category) => {
      const candidates = String(rawString || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (!candidates.length) return;
      onChange((curr) => {
        const existingNames = new Set((curr.skills || []).map((s) => s.name?.toLowerCase()));
        const additions = [];
        for (const name of candidates) {
          if (!existingNames.has(name.toLowerCase())) {
            existingNames.add(name.toLowerCase());
            additions.push({ name: name.slice(0, 80), category });
          }
        }
        return { ...curr, skills: [...(curr.skills || []), ...additions].slice(0, 40) };
      });
    };

    const removeSkillByName = (name, category) => {
      onChange((curr) => ({
        ...curr,
        skills: (curr.skills || []).filter(
          (s) => !(s.name === name && (s.category || 'technical') === category)
        ),
      }));
    };

    return (
      <div className="stack-md">
        <div className="portiai-section-heading">
          <div>
            <h2 className="h3">Skills</h2>
            <p className="muted small">
              Organize your technical stack and collaboration strengths ({(draft.skills || []).length} / 40 skills).
            </p>
          </div>
          {onFocusAlexaField && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                onFocusAlexaField({
                  section: 'skills',
                  field: 'skills',
                  fieldLabel: 'Technical & Soft Skills',
                  currentValue: skillNamesList.join(', '),
                  onInsert: (val) => appendSkills(val, 'technical'),
                })
              }
            >
              <Sparkles size={14} /> Ask Alexa
            </Button>
          )}
        </div>

        {/* Technical Skills Card */}
        <div className="portiai-form-group-card">
          <div className="portiai-form-group-title">
            Technical Skills ({technicalSkills.length})
          </div>
          <div className="row gap-8">
            <input
              className="input"
              value={techSkillInput}
              placeholder="Type skills separated by commas (e.g. React, TypeScript, Node.js, PostgreSQL)"
              onChange={(e) => setTechSkillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  appendSkills(techSkillInput, 'technical');
                  setTechSkillInput('');
                }
              }}
            />
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                appendSkills(techSkillInput, 'technical');
                setTechSkillInput('');
              }}
            >
              <Plus size={14} /> Add
            </Button>
          </div>

          {technicalSkills.length === 0 ? (
            <p className="muted small">
              No technical skills added yet. Add programming languages, frameworks, databases, and tools.
            </p>
          ) : (
            <div className="row wrap gap-6">
              {technicalSkills.map((s) => (
                <span key={`tech-${s.name}`} className="chip" style={{ gap: 6 }}>
                  {s.name}
                  <button
                    type="button"
                    aria-label={`Remove ${s.name}`}
                    onClick={() => removeSkillByName(s.name, s.category || 'technical')}
                    style={{ opacity: 0.7, cursor: 'pointer' }}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Soft Skills Card */}
        <div className="portiai-form-group-card">
          <div className="portiai-form-group-title">
            Collaboration & Soft Skills ({softSkills.length})
          </div>
          <div className="row gap-8">
            <input
              className="input"
              value={softSkillInput}
              placeholder="e.g. System Architecture, Code Review, Agile Delivery, Technical Writing"
              onChange={(e) => setSoftSkillInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  appendSkills(softSkillInput, 'soft');
                  setSoftSkillInput('');
                }
              }}
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                appendSkills(softSkillInput, 'soft');
                setSoftSkillInput('');
              }}
            >
              <Plus size={14} /> Add
            </Button>
          </div>

          {softSkills.length > 0 && (
            <div className="row wrap gap-6">
              {softSkills.map((s) => (
                <span key={`soft-${s.name}`} className="chip" style={{ gap: 6 }}>
                  {s.name}
                  <button
                    type="button"
                    aria-label={`Remove ${s.name}`}
                    onClick={() => removeSkillByName(s.name, 'soft')}
                    style={{ opacity: 0.7, cursor: 'pointer' }}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <AiAssist
            label="Suggest skills from my profile & projects"
            kind="skills"
            applyShape="skills"
            buildInput={() => ({
              role: draft.profile?.title,
              notes: [
                draft.profile?.bio,
                ...(draft.projects || []).map((p) => `${p.name}: ${(p.technologies || []).join(', ')}`),
              ]
                .filter(Boolean)
                .join('\n'),
            })}
            onApply={({ technical = [], soft = [] }) => {
              appendSkills(technical.join(', '), 'technical');
              appendSkills(soft.join(', '), 'soft');
            }}
          />
        </div>
      </div>
    );
  }

  /* 3. PROJECTS (Card List + Modal Editor with Multi-Image Gallery!) */
  if (section === 'projects') {
    return (
      <div className="stack-md">
        <div className="portiai-section-heading">
          <div>
            <h2 className="h3">Projects</h2>
            <p className="muted small">
              Showcase real builds with multi-image screenshot galleries, cover images, tech tags, and live links.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() =>
              setProjectModal({ open: true, index: null, initial: emptyProject() })
            }
          >
            <Plus size={14} /> Add Project
          </Button>
        </div>

        {draft.projects.length === 0 ? (
          <div className="portiai-empty-section-card">
            <strong>No projects added yet</strong>
            <p className="muted small">
              Add 2–4 signature projects with real screenshots, architecture details, and GitHub/live demo links.
            </p>
            <Button
              size="sm"
              variant="primary"
              onClick={() =>
                setProjectModal({ open: true, index: null, initial: emptyProject() })
              }
            >
              <Plus size={14} /> Add Your First Project
            </Button>
          </div>
        ) : (
          <div className="stack-sm">
            {draft.projects.map((rawProj, idx) => {
              const proj = normalizeProjectDraft(rawProj);
              const rawCover = proj.coverUrl || proj.gallery?.[0]?.url || proj.screenshots?.[0] || '';
              const cover = rawCover ? uploadService.resolveUrl(rawCover) : '';
              const galleryCount = proj.gallery?.length || proj.screenshots?.length || 0;
              return (
                <div key={idx} className="portiai-project-summary-card">
                  <div
                    className="portiai-project-summary-thumb"
                    onClick={() =>
                      setProjectModal({ open: true, index: idx, initial: proj })
                    }
                  >
                    {cover ? (
                      <img src={cover} alt={proj.name || 'Project cover'} loading="lazy" />
                    ) : (
                      <div className="portiai-project-thumb-placeholder">
                        <ImagePlus size={18} />
                        <span>Add Gallery</span>
                      </div>
                    )}
                    {galleryCount > 0 && (
                      <span className="portiai-gallery-count-pill">
                        {galleryCount} {galleryCount === 1 ? 'image' : 'images'}
                      </span>
                    )}
                  </div>

                  <div className="portiai-project-summary-body">
                    <div className="row between wrap gap-8">
                      <div>
                        <strong style={{ fontSize: 15 }}>
                          {proj.name || `Untitled Project #${idx + 1}`}
                        </strong>
                        {proj.category && (
                          <span className="faint small" style={{ marginLeft: 8 }}>
                            · {proj.category}
                          </span>
                        )}
                      </div>
                      <div className="row gap-4">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={idx === 0}
                          onClick={() => moveListItem('projects', idx, -1)}
                          aria-label="Move project up"
                        >
                          <ArrowUp size={14} />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={idx === draft.projects.length - 1}
                          onClick={() => moveListItem('projects', idx, 1)}
                          aria-label="Move project down"
                        >
                          <ArrowDown size={14} />
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setProjectModal({ open: true, index: idx, initial: proj })
                          }
                        >
                          <Pencil size={13} /> Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => removeListItem('projects', idx)}
                          aria-label="Delete project"
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    </div>

                    <p className="muted small" style={{ margin: '6px 0 8px' }}>
                      {(proj.shortDescription || proj.description || 'No description yet — click Edit to add details and screenshots.').slice(
                        0,
                        180
                      )}
                      {(proj.shortDescription || proj.description || '').length > 180 ? '...' : ''}
                    </p>

                    <div className="row wrap gap-6">
                      {(proj.technologies || []).slice(0, 6).map((t) => (
                        <span key={t} className="chip" style={{ fontSize: 11 }}>
                          {t}
                        </span>
                      ))}
                      {proj.projectUrl && (
                        <span className="badge badge-success" style={{ fontSize: 10.5 }}>
                          Live URL
                        </span>
                      )}
                      {proj.githubUrl && (
                        <span className="badge" style={{ fontSize: 10.5 }}>
                          GitHub
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <ProjectEditorModal
          open={projectModal.open}
          initialProject={projectModal.initial}
          isNew={projectModal.index === null}
          aiAvailable={aiAvailable}
          isPremium={isPremium}
          profileContext={draft.profile}
          onAskAlexa={onFocusAlexaField}
          onClose={() => setProjectModal({ open: false, index: null, initial: null })}
          onSave={(savedProject) => {
            if (projectModal.index === null) {
              onChange((current) => ({
                ...current,
                projects: [...(current.projects || []), savedProject],
              }));
            } else {
              updateListItem('projects', projectModal.index, savedProject);
            }
            setProjectModal({ open: false, index: null, initial: null });
          }}
        />
      </div>
    );
  }

  /* 4. EXPERIENCE */
  if (section === 'experience') {
    return (
      <div className="stack-md">
        <div className="portiai-section-heading">
          <div>
            <h2 className="h3">Experience</h2>
            <p className="muted small">
              Full-time roles, internships, freelance engagements, or open-source maintainership.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              const nextIdx = draft.experience.length;
              addListItem('experience', emptyExperience);
              setOpenExpIdx(nextIdx);
            }}
          >
            <Plus size={14} /> Add Experience
          </Button>
        </div>

        {draft.experience.length === 0 && (
          <div className="portiai-empty-section-card">
            <strong>No work experience entries yet</strong>
            <p className="muted small">
              Include internships, part-time roles, freelance builds, or campus engineering leadership.
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                addListItem('experience', emptyExperience);
                setOpenExpIdx(0);
              }}
            >
              <Plus size={14} /> Add First Role
            </Button>
          </div>
        )}

        {draft.experience.map((exp, idx) => {
          const isOpen = openExpIdx === idx;
          return (
            <div key={idx} className="portiai-form-group-card">
              <div
                className="row between gap-8"
                style={{ cursor: 'pointer' }}
                onClick={() => setOpenExpIdx(isOpen ? -1 : idx)}
              >
                <div>
                  <strong style={{ fontSize: 14.5 }}>
                    {exp.role || `Role #${idx + 1}`}
                    {exp.organization ? ` · ${exp.organization}` : ''}
                  </strong>
                  <div className="faint small">
                    {[exp.startDate, exp.endDate].filter(Boolean).join(' — ') || 'Click to edit dates & responsibilities'}
                  </div>
                </div>
                <div className="row gap-4" onClick={(e) => e.stopPropagation()}>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={idx === 0}
                    onClick={() => moveListItem('experience', idx, -1)}
                    aria-label="Move role up"
                  >
                    <ArrowUp size={14} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={idx === draft.experience.length - 1}
                    onClick={() => moveListItem('experience', idx, 1)}
                    aria-label="Move role down"
                  >
                    <ArrowDown size={14} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => removeListItem('experience', idx)}
                    aria-label="Delete role"
                  >
                    <Trash2 size={14} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setOpenExpIdx(isOpen ? -1 : idx)}
                    aria-label={isOpen ? 'Collapse role' : 'Expand role'}
                  >
                    {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </Button>
                </div>
              </div>

              {isOpen && (
                <div className="stack-sm" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
                  <div className="grid-2">
                    <label className="field">
                      <span className="field-label">
                        Role Title <span className="portiai-req-badge">Required</span>
                      </span>
                      <input
                        className="input"
                        value={exp.role}
                        placeholder="Software Engineer Intern"
                        onChange={(e) => updateListItem('experience', idx, { role: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">
                        Company / Organization <span className="portiai-req-badge">Required</span>
                      </span>
                      <input
                        className="input"
                        value={exp.organization}
                        placeholder="Razorpay / Acme Labs"
                        onChange={(e) => updateListItem('experience', idx, { organization: e.target.value })}
                      />
                    </label>
                  </div>

                  <div className="grid-2">
                    <label className="field">
                      <span className="field-label">Start Date</span>
                      <input
                        className="input"
                        value={exp.startDate}
                        placeholder="Jan 2024"
                        onChange={(e) => updateListItem('experience', idx, { startDate: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">End Date</span>
                      <input
                        className="input"
                        value={exp.endDate}
                        placeholder="Present"
                        onChange={(e) => updateListItem('experience', idx, { endDate: e.target.value })}
                      />
                    </label>
                  </div>

                  <label className="field">
                    <div className="row between wrap gap-8">
                      <span className="field-label">Responsibilities</span>
                      {onFocusAlexaField && (
                        <button
                          type="button"
                          className="chip chip-accent"
                          style={{ cursor: 'pointer', fontSize: 11.5 }}
                          onClick={() =>
                            onFocusAlexaField({
                              section: 'experience',
                              field: 'experience.responsibilities',
                              fieldLabel: `Responsibilities (${exp.role || `Role #${idx + 1}`})`,
                              currentValue: exp.responsibilities,
                              onInsert: (val) => updateListItem('experience', idx, { responsibilities: val }),
                            })
                          }
                        >
                          <Sparkles size={12} /> Ask Alexa
                        </button>
                      )}
                    </div>
                    <textarea
                      className="textarea"
                      rows={3}
                      value={exp.responsibilities}
                      placeholder="What you owned, engineered, or collaborated on..."
                      onChange={(e) => updateListItem('experience', idx, { responsibilities: e.target.value })}
                    />
                  </label>

                  <AiAssist
                    label="Polish responsibilities with AI"
                    kind="experience"
                    buildInput={() => ({
                      role: exp.role,
                      organization: exp.organization,
                      notes: exp.responsibilities || exp.achievements,
                    })}
                    onApply={(text) => updateListItem('experience', idx, { responsibilities: text })}
                  />

                  <label className="field">
                    <span className="field-label">
                      Key Outcomes / Achievements <span className="portiai-opt-badge">Optional</span>
                    </span>
                    <textarea
                      className="textarea"
                      rows={2}
                      value={exp.achievements}
                      placeholder="Concrete metrics, shipped releases, or latency improvements..."
                      onChange={(e) => updateListItem('experience', idx, { achievements: e.target.value })}
                    />
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  /* 5. EDUCATION (& CERTIFICATIONS) */
  if (section === 'education') {
    return (
      <div className="stack-md">
        <div className="portiai-section-heading">
          <div>
            <h2 className="h3">Education</h2>
            <p className="muted small">
              Degrees, coursework, academic distinction, and certifications.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              const nextIdx = draft.education.length;
              addListItem('education', emptyEducation);
              setOpenEduIdx(nextIdx);
            }}
          >
            <Plus size={14} /> Add Education
          </Button>
        </div>

        {draft.education.length === 0 && (
          <div className="portiai-empty-section-card">
            <strong>No education entries yet</strong>
            <p className="muted small">
              Add your university degree, diploma, or technical bootcamp credentials.
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                addListItem('education', emptyEducation);
                setOpenEduIdx(0);
              }}
            >
              <Plus size={14} /> Add Education
            </Button>
          </div>
        )}

        {draft.education.map((edu, idx) => {
          const isOpen = openEduIdx === idx;
          return (
            <div key={idx} className="portiai-form-group-card">
              <div
                className="row between gap-8"
                style={{ cursor: 'pointer' }}
                onClick={() => setOpenEduIdx(isOpen ? -1 : idx)}
              >
                <div>
                  <strong style={{ fontSize: 14.5 }}>
                    {edu.degree || `Degree #${idx + 1}`}
                    {edu.institution ? ` · ${edu.institution}` : ''}
                  </strong>
                  <div className="faint small">
                    {[edu.field, [edu.startDate, edu.endDate].filter(Boolean).join(' – ')]
                      .filter(Boolean)
                      .join(' · ') || 'Click to edit academic details'}
                  </div>
                </div>
                <div className="row gap-4" onClick={(e) => e.stopPropagation()}>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => removeListItem('education', idx)}
                    aria-label="Delete education entry"
                  >
                    <Trash2 size={14} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setOpenEduIdx(isOpen ? -1 : idx)}
                  >
                    {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </Button>
                </div>
              </div>

              {isOpen && (
                <div className="stack-sm" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
                  <div className="grid-2">
                    <label className="field">
                      <span className="field-label">
                        Institution <span className="portiai-req-badge">Required</span>
                      </span>
                      <input
                        className="input"
                        value={edu.institution}
                        placeholder="University / College Name"
                        onChange={(e) => updateListItem('education', idx, { institution: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">
                        Degree <span className="portiai-req-badge">Required</span>
                      </span>
                      <input
                        className="input"
                        value={edu.degree}
                        placeholder="B.Tech / BCA / B.Sc"
                        onChange={(e) => updateListItem('education', idx, { degree: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Field of Study</span>
                      <input
                        className="input"
                        value={edu.field}
                        placeholder="Computer Science & Engineering"
                        onChange={(e) => updateListItem('education', idx, { field: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Grade / CGPA</span>
                      <input
                        className="input"
                        value={edu.grade}
                        placeholder="8.9 CGPA"
                        onChange={(e) => updateListItem('education', idx, { grade: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Start Year</span>
                      <input
                        className="input"
                        value={edu.startDate}
                        placeholder="2022"
                        onChange={(e) => updateListItem('education', idx, { startDate: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span className="field-label">Graduation Year</span>
                      <input
                        className="input"
                        value={edu.endDate}
                        placeholder="2026"
                        onChange={(e) => updateListItem('education', idx, { endDate: e.target.value })}
                      />
                    </label>
                  </div>

                  <label className="field">
                    <div className="row between wrap gap-8">
                      <span className="field-label">
                        Highlights & Coursework <span className="portiai-opt-badge">Optional</span>
                      </span>
                      {onFocusAlexaField && (
                        <button
                          type="button"
                          className="chip chip-accent"
                          style={{ cursor: 'pointer', fontSize: 11.5 }}
                          onClick={() =>
                            onFocusAlexaField({
                              section: 'education',
                              field: 'education.achievements',
                              fieldLabel: `Academic Highlights (${edu.degree || 'Education'})`,
                              currentValue: edu.achievements,
                              onInsert: (val) => updateListItem('education', idx, { achievements: val }),
                            })
                          }
                        >
                          <Sparkles size={12} /> Ask Alexa
                        </button>
                      )}
                    </div>
                    <textarea
                      className="textarea"
                      rows={2}
                      value={edu.achievements}
                      placeholder="Relevant coursework, societies, scholarships, or academic awards..."
                      onChange={(e) => updateListItem('education', idx, { achievements: e.target.value })}
                    />
                  </label>
                </div>
              )}
            </div>
          );
        })}

        {/* Collapsible Certifications & Awards Card */}
        <div className="portiai-form-group-card">
          <div className="row between wrap gap-8">
            <div
              style={{ cursor: 'pointer' }}
              onClick={() => setCertsExpanded((v) => !v)}
            >
              <div className="portiai-form-group-title" style={{ marginBottom: 2 }}>
                Certifications & Achievements ({draft.achievements.length})
              </div>
              <span className="muted small">
                Optional hackathon wins, cloud certifications, or publications.
              </span>
            </div>
            <div className="row gap-6">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  addListItem('achievements', emptyAchievement);
                  setCertsExpanded(true);
                }}
              >
                <Plus size={14} /> Add Certification
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setCertsExpanded((v) => !v)}
              >
                {certsExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </Button>
            </div>
          </div>

          {certsExpanded && draft.achievements.length > 0 && (
            <div className="stack-sm" style={{ marginTop: 12 }}>
              {draft.achievements.map((item, idx) => (
                <div key={idx} className="panel" style={{ padding: 14 }}>
                  <div className="row between" style={{ marginBottom: 8 }}>
                    <strong className="small">{item.title || `Certification #${idx + 1}`}</strong>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeListItem('achievements', idx)}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                  <div className="grid-2">
                    <input
                      className="input"
                      placeholder="Certification or Award Title"
                      value={item.title}
                      onChange={(e) => updateListItem('achievements', idx, { title: e.target.value })}
                    />
                    <input
                      className="input"
                      placeholder="Issuer (e.g. AWS, Coursera)"
                      value={item.issuer}
                      onChange={(e) => updateListItem('achievements', idx, { issuer: e.target.value })}
                    />
                  </div>
                  <div className="grid-2" style={{ marginTop: 8 }}>
                    <input
                      className="input"
                      placeholder="Date (e.g. 2025)"
                      value={item.date}
                      onChange={(e) => updateListItem('achievements', idx, { date: e.target.value })}
                    />
                    <input
                      className="input"
                      placeholder="Short note (optional)"
                      value={item.description}
                      onChange={(e) => updateListItem('achievements', idx, { description: e.target.value })}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  /* 6. APPEARANCE */
  if (section === 'design') {
    return (
      <div className="stack-md">
        <div className="portiai-section-heading">
          <div>
            <h2 className="h3">Appearance</h2>
            <p className="muted small">
              Switch portfolio templates, customize your brand accent colour, and adjust typography & spacing.
            </p>
          </div>
          <Link to="/dashboard/templates" className="btn btn-secondary btn-sm">
            Template Gallery
          </Link>
        </div>

        <div className="portiai-form-group-card">
          <div className="portiai-form-group-title">Template Design</div>
          <TemplatePicker
            value={draft.templateId}
            onChange={(nextId) => update('templateId', nextId)}
          />
        </div>

        <div className="portiai-form-group-card">
          <div className="portiai-form-group-title">Brand Accent & Typography</div>

          <div className="field">
            <span className="field-label">Accent Colour</span>
            <div className="row wrap gap-8">
              {ACCENT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Accent ${hex}`}
                  className={`swatch ${draft.theme.accent === hex ? 'active' : ''}`}
                  style={{ background: hex }}
                  onClick={() => update(['theme', 'accent'], hex)}
                />
              ))}
              <input
                type="color"
                aria-label="Custom accent colour"
                value={draft.theme.accent}
                onChange={(e) => update(['theme', 'accent'], e.target.value)}
                className="color-input"
              />
            </div>
          </div>

          <div className="grid-2">
            <label className="field">
              <span className="field-label">Typography Pairing</span>
              <select
                className="select"
                value={draft.theme.font}
                onChange={(e) => update(['theme', 'font'], e.target.value)}
              >
                <option value="sans">Sans-serif (Modern & Clean)</option>
                <option value="serif">Editorial Serif</option>
                <option value="mono">Developer Monospace</option>
              </select>
            </label>
            <label className="field">
              <span className="field-label">Layout Density</span>
              <select
                className="select"
                value={draft.theme.density}
                onChange={(e) => update(['theme', 'density'], e.target.value)}
              >
                <option value="compact">Compact</option>
                <option value="comfortable">Comfortable</option>
                <option value="spacious">Spacious</option>
              </select>
            </label>
          </div>
        </div>
      </div>
    );
  }

  /* 7. SECTION ORDER */
  if (section === 'sections') {
    const ordered = [...draft.visibleSections].sort((a, b) => a.order - b.order);
    const setOrdered = (list) =>
      update(
        'visibleSections',
        list.map((item, idx) => ({ ...item, order: idx }))
      );

    return (
      <div className="stack-md">
        <div className="portiai-section-heading">
          <div>
            <h2 className="h3">Section Order & Visibility</h2>
            <p className="muted small">
              Control which sections appear on your live portfolio and arrange their reading order.
            </p>
          </div>
        </div>

        <div className="portiai-form-group-card">
          <div className="stack-xs">
            {ordered.map((sec, idx) => (
              <div key={sec.id} className="section-order-row">
                <label className="row gap-8" style={{ cursor: 'pointer', flex: 1 }}>
                  <input
                    type="checkbox"
                    checked={sec.visible}
                    onChange={(e) => {
                      const next = ordered.map((s, i) =>
                        i === idx ? { ...s, visible: e.target.checked } : s
                      );
                      setOrdered(next);
                    }}
                  />
                  <strong>{sec.label}</strong>
                  {!sec.visible && <span className="faint small">(Hidden on public page)</span>}
                </label>
                <div className="row gap-4">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={idx === 0}
                    aria-label={`Move ${sec.label} up`}
                    onClick={() => {
                      const next = [...ordered];
                      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                      setOrdered(next);
                    }}
                  >
                    <ArrowUp size={14} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={idx === ordered.length - 1}
                    aria-label={`Move ${sec.label} down`}
                    onClick={() => {
                      const next = [...ordered];
                      [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                      setOrdered(next);
                    }}
                  >
                    <ArrowDown size={14} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  /* 8. BLOG */
  if (section === 'blog') {
    const blog = draft.blog || { enabled: false, title: '', intro: '' };
    return (
      <div className="stack-md">
        <div className="portiai-section-heading">
          <div>
            <h2 className="h3">Blog & Articles</h2>
            <p className="muted small">
              Attach a public technical blog with rich image galleries to your portfolio (`/p/:slug/blog`).
            </p>
          </div>
          <Link to="/dashboard/blog" className="btn btn-primary btn-sm">
            Open Blog Studio <ExternalLink size={13} />
          </Link>
        </div>

        <div className="portiai-form-group-card">
          <label className="section-order-row" style={{ cursor: 'pointer' }}>
            <span className="row gap-8">
              <input
                type="checkbox"
                checked={Boolean(blog.enabled)}
                onChange={(e) => update(['blog', 'enabled'], e.target.checked)}
              />
              <span>
                <strong>Enable Public Blog on This Portfolio</strong>
                <span className="muted small" style={{ display: 'block' }}>
                  Adds a Blog link to your portfolio navigation and publishes posts written in Blog Studio.
                </span>
              </span>
            </span>
          </label>

          <label className="field" style={{ marginTop: 8 }}>
            <span className="field-label">
              Blog Heading <span className="portiai-opt-badge">Optional</span>
            </span>
            <input
              className="input"
              maxLength={120}
              value={blog.title}
              onChange={(e) => update(['blog', 'title'], e.target.value)}
              placeholder={`${draft.profile.fullName || 'Engineering'} Notes & Case Studies`}
            />
          </label>

          <label className="field">
            <div className="row between wrap gap-8">
              <span className="field-label">
                Blog Introduction <span className="portiai-opt-badge">Shown above post index</span>
              </span>
              {onFocusAlexaField && (
                <button
                  type="button"
                  className="chip chip-accent"
                  style={{ cursor: 'pointer', fontSize: 11.5 }}
                  onClick={() =>
                    onFocusAlexaField({
                      section: 'blog',
                      field: 'blog.intro',
                      fieldLabel: 'Blog Introduction',
                      currentValue: blog.intro,
                      onInsert: (val) => update(['blog', 'intro'], val),
                    })
                  }
                >
                  <Sparkles size={12} /> Ask Alexa
                </button>
              )}
            </div>
            <textarea
              className="textarea"
              rows={3}
              maxLength={400}
              value={blog.intro}
              onChange={(e) => update(['blog', 'intro'], e.target.value)}
              placeholder="Deep dives on full-stack architecture, UI craft, and lessons learned shipping real products."
            />
          </label>
        </div>
      </div>
    );
  }

  /* 11. SETTINGS (Public URL Slug, Publish Readiness & Static Website Export) */
  if (section === 'settings') {
    const hasName = Boolean(draft.profile?.fullName?.trim());
    const hasBioOrSummary = Boolean(
      draft.profile?.bio?.trim() || draft.profile?.summary?.trim()
    );
    const hasBody = Boolean(
      draft.projects?.length ||
        draft.skills?.length ||
        draft.experience?.length ||
        draft.education?.length
    );

    const originPreview =
      typeof window !== 'undefined' ? window.location.origin : 'https://portiai.app';
    const currentSlug = slugInput || meta?.slug || 'your-name';

    const saveCustomSlug = async () => {
      if (!onUpdateSlug) return;
      setSlugBusy(true);
      setSlugError('');
      setSlugMessage('');
      try {
        const updated = await onUpdateSlug(slugInput);
        if (updated?.slug) setSlugInput(updated.slug);
        setSlugMessage(`Public URL updated to /p/${updated?.slug || slugInput}`);
      } catch (err) {
        setSlugError(err?.message || 'Could not update URL slug.');
      } finally {
        setSlugBusy(false);
      }
    };

    return (
      <div className="stack-md">
        <div className="portiai-section-heading">
          <div>
            <h2 className="h3">Settings</h2>
            <p className="muted small">
              Configure your public portfolio URL slug, review publish readiness, share your live link, and download your Portfolio PDF.
            </p>
          </div>
        </div>

        {/* Public URL Slug Card */}
        <div className="portiai-form-group-card">
          <div className="portiai-form-group-title">Public Portfolio URL</div>
          <label className="field">
            <span className="field-label">
              Custom URL Slug <span className="portiai-opt-badge">/p/your-slug</span>
            </span>
            <div className="row gap-8">
              <input
                className="input"
                value={slugInput}
                maxLength={60}
                onChange={(e) =>
                  setSlugInput(
                    e.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9-]+/g, '-')
                      .replace(/^-+/, '')
                  )
                }
                placeholder="riya-mahra"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={slugBusy || !slugInput.trim()}
                onClick={saveCustomSlug}
              >
                {slugBusy ? 'Saving…' : 'Save URL'}
              </Button>
            </div>
            <span className="field-hint">
              Shareable link: <strong>{originPreview}/p/{currentSlug}</strong>
            </span>
            {slugMessage && (
              <span className="text-[12px] font-medium text-success">{slugMessage}</span>
            )}
            {slugError && (
              <span className="field-error" role="alert">
                {slugError}
              </span>
            )}
          </label>
        </div>

        {/* Publish Readiness Checklist */}
        <div className="portiai-form-group-card">
          <div className="portiai-form-group-title">Publish Readiness Checklist</div>
          <div className="stack-xs">
            {[
              { ok: hasName, label: 'Full Name entered in Basic Information' },
              { ok: hasBioOrSummary, label: 'Headline Summary or About Me biography written' },
              { ok: hasBody, label: 'At least one Skill, Project, Experience, or Education item added' },
            ].map((item) => (
              <div key={item.label} className="row gap-8" style={{ alignItems: 'center' }}>
                <span
                  className={`badge ${item.ok ? 'badge-success' : ''}`}
                  style={{ minWidth: 56, textAlign: 'center' }}
                >
                  {item.ok ? 'Ready' : 'Needed'}
                </span>
                <span className="text-[13px] text-ink">{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Publish, Share & Export Portfolio (PDF + Website ZIP) */}
        <div className="portiai-form-group-card">
          <div className="portiai-form-group-title">Publish, Share &amp; Export Portfolio</div>
          <p className="muted small">
            Publish your portfolio to generate a unique shareable public URL, download a template-styled multi-page Portfolio PDF, or export a complete standalone static Website ZIP (<code className="font-mono text-[11px]">index.html</code>, <code className="font-mono text-[11px]">styles.css</code>, <code className="font-mono text-[11px]">script.js</code> &amp; image assets) ready for any host.
          </p>
          <div className="row wrap gap-8" style={{ marginTop: 10 }}>
            {onExportPdf && (
              <Button
                size="sm"
                variant="primary"
                disabled={Boolean(exportBusy)}
                onClick={onExportPdf}
              >
                {exportBusy === 'pdf' ? 'Generating PDF…' : 'Download Portfolio PDF'}
              </Button>
            )}
            {onExportZip && (
              <Button
                size="sm"
                variant="secondary"
                disabled={Boolean(exportBusy)}
                onClick={onExportZip}
              >
                {exportBusy === 'zip' ? 'Packaging ZIP…' : 'Download Website (ZIP)'}
              </Button>
            )}
            {meta?.published && meta?.slug ? (
              <>
                {onCopyLink && (
                  <Button size="sm" variant="secondary" onClick={onCopyLink}>
                    {copied ? 'Copied!' : 'Copy Portfolio Link'}
                  </Button>
                )}
                <a
                  href={`/p/${meta.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary btn-sm inline-flex items-center gap-1.5"
                >
                  View Published Portfolio
                </a>
              </>
            ) : (
              onPublish && (
                <Button size="sm" variant="secondary" disabled={publishing} onClick={onPublish}>
                  {publishing ? 'Publishing…' : 'Publish Portfolio'}
                </Button>
              )
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}

export default PortfolioForm;
