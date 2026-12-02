import { api } from './api.js';

export const projectBuilderService = {
  list: () => api.get('/ai-projects'),
  get: (id) => api.get(`/ai-projects/${id}`),
  generate: (payload) => api.post('/ai-projects/generate', payload),
  create: (payload) => api.post('/ai-projects', payload),
  update: (id, payload) => api.put(`/ai-projects/${id}`, payload),
  remove: (id) => api.delete(`/ai-projects/${id}`),
  addToPortfolio: (id, portfolioId) =>
    api.post(`/ai-projects/${id}/add-to-portfolio`, { portfolioId }),
  reportIssue: (id, reason) =>
    api.post(`/ai-projects/${id}/report-issue`, { reason }),
};
