import { api } from './api.js';

const toQuery = (params = {}) => {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value) !== '') {
      sp.set(key, String(value));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
};

export const adminService = {
  overview: (params) => api.get(`/admin/overview${toQuery(params)}`),

  listUsers: (params) => api.get(`/admin/users${toQuery(params)}`),
  getUserDetail: (id) => api.get(`/admin/users/${id}`),
  updateUser: (id, payload) => api.patch(`/admin/users/${id}`, payload),

  listPortfolios: (params) => api.get(`/admin/portfolios${toQuery(params)}`),
  moderatePortfolio: (id, payload) => api.patch(`/admin/portfolios/${id}`, payload),

  listSubscriptions: (params) => api.get(`/admin/subscriptions${toQuery(params)}`),
  manageSubscription: (userId, payload) => api.patch(`/admin/subscriptions/${userId}`, payload),

  listPayments: (params) => api.get(`/admin/payments${toQuery(params)}`),

  listTemplates: () => api.get('/admin/templates'),
  updateTemplate: (templateId, payload) => api.patch(`/admin/templates/${templateId}`, payload),

  listAiProjects: (params) => api.get(`/admin/ai-projects${toQuery(params)}`),
  updateAiProjectIssue: (id, payload) => api.patch(`/admin/ai-projects/${id}/issue`, payload),

  listAuditLogs: (params) => api.get(`/admin/audit-logs${toQuery(params)}`),
  updateProfile: (payload) => api.patch('/admin/settings/profile', payload),
};
