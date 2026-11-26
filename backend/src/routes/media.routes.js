import { Router } from 'express';
import { STAFF_ROLE } from '../config/constants.js';
import * as mediaController from '../controllers/media.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { acceptSingleImage } from '../middleware/upload.middleware.js';

const router = Router();

router.get(
  '/',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  mediaController.listMedia
);

router.post(
  '/upload',
  acceptSingleImage('file', 'image'),
  mediaController.uploadCustomerMedia
);
router.post(
  '/upload-preview',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  acceptSingleImage('file', 'image'),
  mediaController.uploadRenderedAsset
);

router.get(
  '/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  mediaController.getMedia
);
router.delete(
  '/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  mediaController.deleteMedia
);

export default router;
