import { Router } from 'express';
import { STAFF_ROLE } from '../config/constants.js';
import * as designController from '../controllers/design.controller.js';
import { authenticate, optionalAuth, requireRole } from '../middleware/auth.middleware.js';
import { acceptSingleImage } from '../middleware/upload.middleware.js';

const router = Router();

// Design Categories
router.get('/categories', optionalAuth, designController.listCategories);
router.post(
  '/categories',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  designController.createCategory
);
router.put(
  '/categories/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  designController.updateCategory
);
router.patch(
  '/categories/:id/toggle',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  designController.toggleCategoryActive
);
router.delete(
  '/categories/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN),
  designController.deleteCategory
);

// Design Templates
router.get('/', optionalAuth, designController.listDesigns);
router.patch(
  '/reorder',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  designController.reorderDesigns
);
router.get('/:identifier', optionalAuth, designController.getDesign);

router.post(
  '/',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  acceptSingleImage('image', 'file'),
  designController.createDesign
);
router.put(
  '/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  acceptSingleImage('image', 'file'),
  designController.updateDesign
);
router.patch(
  '/:id/toggle',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  designController.toggleDesignActive
);
router.delete(
  '/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN),
  designController.deleteDesign
);

export default router;
