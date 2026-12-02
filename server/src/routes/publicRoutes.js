import { Router } from 'express';
import {
  getPublicTemplateConfig,
  getPublicPortfolio,
  downloadPublicPortfolioPdf,
  listPublicPosts,
  getPublicPost,
} from '../controllers/publicController.js';
import { publicLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.get('/templates/config', publicLimiter, getPublicTemplateConfig);
router.get('/:slug/blog/:postSlug', publicLimiter, getPublicPost);
router.get('/:slug/blog', publicLimiter, listPublicPosts);
router.get('/:slug/pdf', publicLimiter, downloadPublicPortfolioPdf);
router.get('/:slug', publicLimiter, getPublicPortfolio);

export default router;
