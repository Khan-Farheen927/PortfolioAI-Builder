import { api, apiBaseUrl, ApiError } from './api.js';

const parseFilenameFromDisposition = (header, fallback = 'Portfolio-Download') => {
  if (!header) return fallback;
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match?.[1]?.trim() || fallback;
};

const triggerBinaryDownload = async (
  endpointPath,
  fallbackName = 'Portfolio.zip',
  acceptHeader = '*/*'
) => {
  const url = `${apiBaseUrl}${endpointPath}`;
  let response;
  try {
    response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: `${acceptHeader}, application/json` },
    });
  } catch {
    throw new ApiError('Could not reach the server to prepare your download.', {
      code: 'NETWORK_ERROR',
    });
  }

  if (!response.ok) {
    let message = `Unable to generate download (${response.status}).`;
    try {
      const json = await response.json();
      if (json?.error?.message) message = json.error.message;
    } catch {
      /* response was not json */
    }
    throw new ApiError(message, { status: response.status, code: 'EXPORT_FAILED' });
  }

  const blob = await response.blob();
  const filename = parseFilenameFromDisposition(
    response.headers.get('content-disposition'),
    fallbackName
  );

  const blobUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 2000);
  return { filename, size: blob.size };
};

export const portfolioService = {
  list: (params) => api.get('/portfolios', { query: params }),
  create: (payload = {}) => api.post('/portfolios', payload),
  get: (id) => api.get(`/portfolios/${id}`),
  update: (id, payload) => api.put(`/portfolios/${id}`, payload),
  selectTemplate: (id, templateId, options = {}) =>
    api.patch(`/portfolios/${id}/template`, { templateId, ...options }),
  updateSlug: (id, slug) => api.patch(`/portfolios/${id}/slug`, { slug }),
  remove: (id) => api.delete(`/portfolios/${id}`),
  duplicate: (id) => api.post(`/portfolios/${id}/duplicate`),
  setPublished: (id, published) => api.patch(`/portfolios/${id}/publish`, { published }),
  analyze: (id, options = {}) => api.post(`/portfolios/${id}/analyze`, options),
  getPublic: (slug) => api.get(`/public/${encodeURIComponent(slug)}`),
  downloadWebsiteZip: (id, fallbackName = 'Portfolio-Website.zip') =>
    triggerBinaryDownload(`/portfolios/${id}/export/zip`, fallbackName, 'application/zip'),
  downloadHtml: (id, fallbackName = 'Portfolio.html') =>
    triggerBinaryDownload(`/portfolios/${id}/export/html`, fallbackName, 'text/html'),
  downloadPdf: (id, fallbackName = 'Portfolio.pdf') =>
    triggerBinaryDownload(`/portfolios/${id}/pdf`, fallbackName, 'application/pdf'),
  downloadPublicPdf: (slug, fallbackName = 'Portfolio.pdf') =>
    triggerBinaryDownload(
      `/public/${encodeURIComponent(slug)}/pdf`,
      fallbackName,
      'application/pdf'
    ),
};

export const aiService = {
  status: () => api.get('/ai/status'),
  /** Conversational builder: facts in, structured portfolio copy out. */
  build: (facts, options = {}) => api.post('/ai/builder', { facts, ...options }),
  generate: (payload) => api.post('/ai/generate', payload),
  improve: (payload) => api.post('/ai/improve', payload),
  analyze: (payload) => api.post('/ai/analyze', payload),
  /** Alexa — PortiAI Global Personal AI Assistant & Builder Copilot. */
  copilot: (payload) => api.post('/ai/copilot', payload),
};
