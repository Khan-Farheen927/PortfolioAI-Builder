import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  getAdminOverview,
  listAdminUsers,
  getAdminUserDetail,
  updateAdminUser,
  listAdminPortfolios,
  moderateAdminPortfolio,
  listAdminSubscriptions,
  manageAdminSubscription,
  listAdminPayments,
  listAdminTemplates,
  updateAdminTemplate,
  listAdminAiProjects,
  updateAdminAiProjectIssue,
  listAdminAuditLogs,
  updateAdminSettingsProfile,
} from '../controllers/adminController.js';

const router = Router();

// Every /api/admin/* route requires an authenticated session AND live role === 'ADMIN'.
router.use(requireAuth, requireAdmin);

router.get('/overview', getAdminOverview);

router.get('/users', listAdminUsers);
router.get('/users/:id', getAdminUserDetail);
router.patch('/users/:id', updateAdminUser);

router.get('/portfolios', listAdminPortfolios);
router.patch('/portfolios/:id', moderateAdminPortfolio);

router.get('/subscriptions', listAdminSubscriptions);
router.patch('/subscriptions/:userId', manageAdminSubscription);

router.get('/payments', listAdminPayments);

router.get('/templates', listAdminTemplates);
router.patch('/templates/:templateId', updateAdminTemplate);

router.get('/ai-projects', listAdminAiProjects);
router.patch('/ai-projects/:id/issue', updateAdminAiProjectIssue);

router.get('/audit-logs', listAdminAuditLogs);
router.patch('/settings/profile', updateAdminSettingsProfile);

export default router;
