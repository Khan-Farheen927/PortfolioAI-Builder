import { Router } from 'express';
import {
  listGeneratedProjects,
  getGeneratedProject,
  generateProject,
  createGeneratedProject,
  updateGeneratedProject,
  deleteGeneratedProject,
  addGeneratedProjectToPortfolio,
  reportGeneratedProjectIssue,
} from '../controllers/projectBuilderController.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePremium } from '../services/subscriptionService.js';
import { aiLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.use(requireAuth);

// Saved project history remains viewable even if subscription later expires (Phase 7)
router.get('/', listGeneratedProjects);
router.get('/:id', getGeneratedProject);
router.post('/:id/report-issue', reportGeneratedProjectIssue);
router.delete('/:id', deleteGeneratedProject);

// Premium-gated AI Project Builder actions (enforced server-side)
router.post('/generate', requirePremium('AI Project Builder'), aiLimiter, generateProject);
router.post('/', requirePremium('AI Project Builder'), createGeneratedProject);
router.put('/:id', requirePremium('AI Project Builder'), updateGeneratedProject);
router.post('/:id/add-to-portfolio', requirePremium('AI Project Builder'), addGeneratedProjectToPortfolio);

export default router;
