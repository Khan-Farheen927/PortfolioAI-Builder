import { Router } from 'express';
import { generate, improve, analyze, aiStatus, build, copilot } from '../controllers/aiController.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  generateRequestSchema,
  improveRequestSchema,
  analyzeRequestSchema,
  builderRequestSchema,
  copilotRequestSchema,
} from '../validators/portfolioInput.js';
import { aiLimiter } from '../middleware/rateLimit.js';

const router = Router();

// Global Alexa personal AI assistant works across public pages & authenticated workspaces
router.post('/copilot', optionalAuth, aiLimiter, validate(copilotRequestSchema), copilot);

router.use(requireAuth, aiLimiter);

router.get('/status', aiStatus);
router.post('/generate', validate(generateRequestSchema), generate);
router.post('/builder', validate(builderRequestSchema), build);
router.post('/improve', validate(improveRequestSchema), improve);
router.post('/analyze', validate(analyzeRequestSchema), analyze);

export default router;
