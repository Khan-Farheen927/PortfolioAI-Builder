import { Upload } from '../models/Upload.js';
import { Portfolio } from '../models/Portfolio.js';
import { BlogPost } from '../models/BlogPost.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sanitizeText } from '../utils/sanitize.js';

const MAX_BYTES = 500 * 1024;
const MAX_PER_ACCOUNT = 80;
const ID_PATTERN = /^[a-f0-9]{24}$/i;
const ALLOWED_CATEGORIES = new Set(['general', 'profile', 'project', 'blog']);

const SIGNATURES = {
  'image/png': (buffer) =>
    buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47,
  'image/jpeg': (buffer) => buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
  'image/webp': (buffer) =>
    buffer.length > 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP',
};

const DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/;

/** Path the image is served from; kept relative so it works behind either origin. */
export const uploadPath = (id) => `/api/uploads/${id}`;

const buildFullUrl = (req, id) => `${req.protocol}://${req.get('host')}${uploadPath(id)}`;

const extractUploadIdsFromString = (value = '') => {
  if (typeof value !== 'string' || !value) return [];
  const matches = value.matchAll(/\/api\/uploads\/([a-f0-9]{24})/gi);
  return [...matches].map((m) => m[1].toLowerCase());
};

/**
 * Computes which uploads owned by `userId` are currently referenced across
 * their portfolios (profile photo, project cover/gallery/screenshots) and blog posts.
 */
const collectUserUploadReferences = async (userId) => {
  const [portfolios, posts] = await Promise.all([
    Portfolio.find({ userId })
      .select('title profile.photoUrl projects.name projects.coverUrl projects.screenshots projects.gallery')
      .lean(),
    BlogPost.find({ userId }).select('title coverUrl content gallery').lean(),
  ]);

  const usageMap = new Map();
  const addRef = (rawId, label) => {
    const id = String(rawId || '').toLowerCase();
    if (!ID_PATTERN.test(id)) return;
    if (!usageMap.has(id)) usageMap.set(id, new Set());
    usageMap.get(id).add(label);
  };

  for (const p of portfolios) {
    const pTitle = p.title || 'Untitled portfolio';
    for (const id of extractUploadIdsFromString(p.profile?.photoUrl)) {
      addRef(id, `${pTitle} (Profile photo)`);
    }
    for (const proj of p.projects || []) {
      const projLabel = `${pTitle} · Project "${proj.name || 'Untitled'}"`;
      for (const id of extractUploadIdsFromString(proj.coverUrl)) addRef(id, projLabel);
      for (const shot of proj.screenshots || []) {
        for (const id of extractUploadIdsFromString(shot)) addRef(id, projLabel);
      }
      for (const item of proj.gallery || []) {
        for (const id of extractUploadIdsFromString(item?.url)) addRef(id, projLabel);
      }
    }
  }

  for (const post of posts) {
    const postLabel = `Blog "${post.title || 'Untitled post'}"`;
    for (const id of extractUploadIdsFromString(post.coverUrl)) addRef(id, postLabel);
    for (const id of extractUploadIdsFromString(post.content)) addRef(id, postLabel);
    for (const item of post.gallery || []) {
      for (const id of extractUploadIdsFromString(item?.url)) addRef(id, postLabel);
    }
  }

  return usageMap;
};

/**
 * GET /api/uploads — Lists the signed-in user's Media Library items (never
 * binary bytes, and never another user's uploads), enriched with live reference usage.
 */
export const listUploads = asyncHandler(async (req, res) => {
  const { q = '', category = 'all' } = req.query;
  const query = { userId: req.user._id };

  if (ALLOWED_CATEGORIES.has(String(category))) {
    query.category = String(category);
  }

  const trimmed = String(q || '').trim().slice(0, 80);
  if (trimmed) {
    const safe = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(safe, 'i');
    query.$or = [{ filename: rx }, { alt: rx }, { caption: rx }];
  }

  const [uploads, usageMap, totalCount] = await Promise.all([
    Upload.find(query).select('-data').sort({ createdAt: -1 }).limit(MAX_PER_ACCOUNT),
    collectUserUploadReferences(req.user._id),
    Upload.countDocuments({ userId: req.user._id }),
  ]);

  res.json({
    success: true,
    data: {
      uploads: uploads.map((doc) => {
        const json = doc.toPublicJSON();
        const refs = [...(usageMap.get(json.id.toLowerCase()) || [])];
        return {
          ...json,
          url: buildFullUrl(req, json.id),
          inUse: refs.length > 0,
          usageCount: refs.length,
          usedIn: refs,
        };
      }),
      quota: {
        used: totalCount,
        limit: MAX_PER_ACCOUNT,
        maxFileBytes: MAX_BYTES,
      },
    },
  });
});

/**
 * POST /api/uploads — Accepts a base64 data URL, verifies cryptographic file
 * magic bytes, and saves the image in the signed-in user's Media Library.
 */
export const createUpload = asyncHandler(async (req, res) => {
  const { dataUrl, filename, alt, caption, category, width, height } = req.body || {};
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    throw ApiError.badRequest('Send the image as a base64 data URL in `dataUrl`.');
  }

  const match = DATA_URL.exec(dataUrl.trim());
  if (!match) {
    throw ApiError.badRequest('Only PNG, JPEG and WebP images are accepted.');
  }

  const [, mimeType, base64] = match;
  const buffer = Buffer.from(base64.replace(/\s/g, ''), 'base64');

  if (!buffer.length) throw ApiError.badRequest('The image could not be read. Try a different file.');
  if (buffer.length > MAX_BYTES) throw ApiError.badRequest('That image is larger than 500 KB. Choose a smaller file.');
  if (!SIGNATURES[mimeType](buffer)) {
    throw ApiError.badRequest('The file content does not match its image type.');
  }

  const existing = await Upload.countDocuments({ userId: req.user._id });
  if (existing >= MAX_PER_ACCOUNT) {
    throw ApiError.badRequest(
      `You have reached the limit of ${MAX_PER_ACCOUNT} stored Media Library images. Reuse an existing image or remove unused uploads first.`
    );
  }

  const cleanFilename = sanitizeText(filename, 140) || 'Uploaded image';
  const cleanCategory = ALLOWED_CATEGORIES.has(String(category)) ? String(category) : 'general';
  const cleanWidth = Number.isFinite(Number(width)) ? Math.max(0, Math.min(10000, Math.round(Number(width)))) : 0;
  const cleanHeight = Number.isFinite(Number(height)) ? Math.max(0, Math.min(10000, Math.round(Number(height)))) : 0;

  const upload = await Upload.create({
    userId: req.user._id,
    mimeType,
    size: buffer.length,
    filename: cleanFilename,
    alt: sanitizeText(alt, 200),
    caption: sanitizeText(caption, 300),
    category: cleanCategory,
    width: cleanWidth,
    height: cleanHeight,
    data: buffer,
  });

  const path = uploadPath(upload._id.toString());
  const url = buildFullUrl(req, upload._id.toString());

  res.status(201).json({
    success: true,
    data: { upload: upload.toPublicJSON(), path, url },
  });
});

/**
 * PATCH /api/uploads/:id — Updates metadata (filename, alt text, caption, category)
 * for an upload owned by the signed-in user.
 */
export const updateUploadMeta = asyncHandler(async (req, res) => {
  if (!ID_PATTERN.test(String(req.params.id))) throw ApiError.badRequest('Invalid upload id.');
  const upload = await Upload.findById(req.params.id).select('-data');
  if (!upload || upload.userId.toString() !== req.user._id.toString()) {
    throw ApiError.notFound('Media item not found.');
  }

  const body = req.body || {};
  if (typeof body.filename === 'string') upload.filename = sanitizeText(body.filename, 140) || upload.filename;
  if (typeof body.alt === 'string') upload.alt = sanitizeText(body.alt, 200);
  if (typeof body.caption === 'string') upload.caption = sanitizeText(body.caption, 300);
  if (ALLOWED_CATEGORIES.has(String(body.category))) upload.category = String(body.category);

  await upload.save();
  const json = upload.toPublicJSON();
  res.json({
    success: true,
    data: {
      upload: {
        ...json,
        url: buildFullUrl(req, json.id),
      },
    },
  });
});

/**
 * DELETE /api/uploads/:id — Deletes a Media Library item owned by `req.user._id`.
 * Prevents deleting images currently referenced in a portfolio or blog post unless `?force=true`.
 */
export const deleteUpload = asyncHandler(async (req, res) => {
  if (!ID_PATTERN.test(String(req.params.id))) throw ApiError.badRequest('Invalid upload id.');
  const upload = await Upload.findById(req.params.id).select('_id userId filename');
  if (!upload || upload.userId.toString() !== req.user._id.toString()) {
    throw ApiError.notFound('Media item not found.');
  }

  const force = String(req.query.force || '').toLowerCase() === 'true';
  if (!force) {
    const usageMap = await collectUserUploadReferences(req.user._id);
    const refs = [...(usageMap.get(upload._id.toString().toLowerCase()) || [])];
    if (refs.length > 0) {
      throw new ApiError(
        409,
        'UPLOAD_IN_USE',
        `This image is currently used in ${refs.join('; ')}. Remove it from those items before deleting.`,
        { usedIn: refs }
      );
    }
  }

  await Upload.deleteOne({ _id: upload._id });
  res.json({
    success: true,
    data: { id: upload._id.toString(), message: 'Image removed from Media Library.' },
  });
});

/** Public read: the id is random, and these images appear on public portfolios. */
export const getUpload = asyncHandler(async (req, res) => {
  if (!ID_PATTERN.test(String(req.params.id))) throw ApiError.notFound('That image is no longer available.');
  const upload = await Upload.findById(req.params.id).select('+data');
  if (!upload) throw ApiError.notFound('That image is no longer available.');

  res.set('Content-Type', upload.mimeType);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.set('Content-Disposition', 'inline');
  res.send(upload.data);
});
