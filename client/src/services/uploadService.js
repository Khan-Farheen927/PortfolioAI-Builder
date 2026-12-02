import { api, apiBaseUrl } from './api.js';

export const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_SOURCE_BYTES = 10 * 1024 * 1024;
const TARGET_PAYLOAD_BYTES = 460 * 1024;

/**
 * Uploads are stored by the API and referenced by a short path such as
 * `/api/uploads/6f1…`. In development that path is proxied by Vite; in
 * production `VITE_API_BASE_URL` points at the API origin.
 */
export const resolveUploadUrl = (path) => {
  if (!path) return '';
  const loopbackMatch = String(path).match(/^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(\/api\/uploads\/.+)$/i);
  if (loopbackMatch && !/^https?:\/\//i.test(apiBaseUrl)) {
    return loopbackMatch[1];
  }
  if (/^https?:\/\//i.test(path)) return path;
  if (/^https?:\/\//i.test(apiBaseUrl)) return `${apiBaseUrl.replace(/\/api$/, '')}${path}`;
  return path;
};

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read that image file.'));
    reader.readAsDataURL(file);
  });

const estimateBase64Bytes = (dataUrl = '') => {
  const idx = dataUrl.indexOf(',');
  const b64 = idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
  return Math.floor((b64.length * 3) / 4);
};

/**
 * Resizes and adaptively compresses an image in the browser so high-resolution
 * project screenshots and blog images upload swiftly within MongoDB's 500 KB cap.
 */
const prepareDataUrl = async (file, maxDimension = 1280) => {
  const raw = await readAsDataUrl(file);
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return { dataUrl: raw, width: 0, height: 0 };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const naturalW = img.naturalWidth || img.width || 0;
      const naturalH = img.naturalHeight || img.height || 0;
      const longest = Math.max(naturalW, naturalH);

      if (longest <= maxDimension && file.size <= TARGET_PAYLOAD_BYTES && file.type !== 'image/jpg') {
        resolve({ dataUrl: raw, width: naturalW, height: naturalH });
        return;
      }

      const scale = longest > maxDimension ? maxDimension / longest : 1;
      let width = Math.max(1, Math.round(naturalW * scale));
      let height = Math.max(1, Math.round(naturalH * scale));

      const renderAt = (w, h, mime, quality) => {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        if (mime === 'image/jpeg') {
          ctx.fillStyle = '#0D0E16';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(img, 0, 0, w, h);
        return canvas.toDataURL(mime, quality);
      };

      const preferredMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
      const qualities = [0.86, 0.78, 0.68, 0.58];

      for (const q of qualities) {
        const candidate =
          renderAt(width, height, preferredMime, q) || renderAt(width, height, 'image/jpeg', q);
        if (candidate && estimateBase64Bytes(candidate) <= TARGET_PAYLOAD_BYTES) {
          resolve({ dataUrl: candidate, width, height });
          return;
        }
      }

      width = Math.max(1, Math.round(width * 0.78));
      height = Math.max(1, Math.round(height * 0.78));
      const fallback = renderAt(width, height, 'image/jpeg', 0.72) || raw;
      resolve({ dataUrl: fallback, width, height });
    };
    img.onerror = () => resolve({ dataUrl: raw, width: 0, height: 0 });
    img.src = raw;
  });
};

export const validateImageFile = (file) => {
  if (!file) return 'Choose an image file first.';
  const mime = String(file.type || '').toLowerCase();
  const extOk = /\.(png|jpe?g|webp)$/i.test(file.name || '');
  if (!ALLOWED_IMAGE_MIMES.includes(mime) && !extOk) {
    return 'Unsupported format. Please choose a PNG, JPG, JPEG, or WebP image.';
  }
  if (file.size > MAX_SOURCE_BYTES) {
    return 'That image is larger than 10 MB. Choose a smaller image file.';
  }
  return null;
};

/**
 * Uploads an image file to the authenticated user's Media Library and returns
 * `{ id, url, path, filename, mimeType, size, bytes, width, height, category, alt, caption, upload }`.
 */
export const uploadImage = async (file, options = {}) => {
  const opts = typeof options === 'number' ? { maxDimension: options } : options || {};
  const {
    maxDimension = 1280,
    category = 'general',
    alt = '',
    caption = '',
  } = opts;

  const validationError = validateImageFile(file);
  if (validationError) throw new Error(validationError);

  const { dataUrl, width, height } = await prepareDataUrl(file, maxDimension);
  const cleanBaseName = String(file.name || 'image')
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .trim();

  const data = await api.post('/uploads', {
    dataUrl,
    filename: file.name || 'upload.jpg',
    category,
    alt: alt || cleanBaseName.slice(0, 120),
    caption,
    width,
    height,
  });

  const storedPath = data.path || data.upload?.path || data.upload?.url || '';
  const resolved = data.url || resolveUploadUrl(storedPath);
  return {
    ...(data.upload || {}),
    path: storedPath,
    url: storedPath || resolved,
    resolvedUrl: resolved,
    upload: data.upload,
  };
};

export const uploadMultipleImages = async (files = [], options = {}, onProgress) => {
  const list = Array.from(files || []);
  const uploaded = [];
  const errors = [];

  for (let idx = 0; idx < list.length; idx += 1) {
    const file = list[idx];
    if (onProgress) {
      onProgress({ current: idx + 1, total: list.length, filename: file.name });
    }
    try {
      const item = await uploadImage(file, options);
      uploaded.push(item);
    } catch (err) {
      errors.push({ filename: file.name, message: err?.message || 'Upload failed' });
    }
  }

  return { uploaded, errors };
};

export const uploadService = {
  uploadImage,
  uploadMultipleImages,
  resolveUrl: resolveUploadUrl,
  list: (params) => api.get('/uploads', { query: params }),
  updateMeta: (id, payload) => api.patch(`/uploads/${id}`, payload),
  remove: (id, { force = false } = {}) =>
    api.delete(`/uploads/${id}${force ? '?force=true' : ''}`),
};
