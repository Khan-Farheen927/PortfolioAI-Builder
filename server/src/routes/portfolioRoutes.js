import { Router } from 'express';
import {
  listPortfolios,
  createPortfolio,
  getPortfolio,
  updatePortfolio,
  selectPortfolioTemplate,
  updatePortfolioSlug,
  duplicatePortfolio,
  setPublishState,
  deletePortfolio,
  downloadPortfolioWebsiteZip,
  downloadPortfolioHtml,
  downloadPortfolioPdf,
} from '../controllers/portfolioController.js';
import { analyze } from '../controllers/aiController.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createPortfolioSchema,
  selectTemplateSchema,
  updateSlugSchema,
} from '../validators/portfolioInput.js';
import { aiLimiter } from '../middleware/rateLimit.js';

const router = Router();

router.use(requireAuth);

router.get('/', listPortfolios);
router.post('/', validate(createPortfolioSchema), createPortfolio);
router.get('/:id', getPortfolio);
router.get('/:id/export/zip', downloadPortfolioWebsiteZip);
router.get('/:id/export/html', downloadPortfolioHtml);
router.get('/:id/pdf', downloadPortfolioPdf);
router.put('/:id', updatePortfolio);
router.patch('/:id/template', validate(selectTemplateSchema), selectPortfolioTemplate);
router.patch('/:id/slug', validate(updateSlugSchema), updatePortfolioSlug);
router.delete('/:id', deletePortfolio);
router.post('/:id/duplicate', duplicatePortfolio);
router.patch('/:id/publish', setPublishState);
router.post('/:id/analyze', aiLimiter, analyze);

export default router;
