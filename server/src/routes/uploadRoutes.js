import { Router } from 'express';
import {
  listUploads,
  createUpload,
  updateUploadMeta,
  deleteUpload,
  getUpload,
} from '../controllers/uploadController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Listing and mutating Media Library uploads requires authentication & ownership.
router.get('/', requireAuth, listUploads);
router.post('/', requireAuth, createUpload);
router.patch('/:id', requireAuth, updateUploadMeta);
router.delete('/:id', requireAuth, deleteUpload);

// Reading an uploaded image is public: it is used on published portfolios & blogs.
router.get('/:id', getUpload);

export default router;
