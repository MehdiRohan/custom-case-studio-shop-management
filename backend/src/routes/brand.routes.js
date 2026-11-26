import { Router } from 'express';
import { STAFF_ROLE } from '../config/constants.js';
import * as brandController from '../controllers/brand.controller.js';
import { authenticate, optionalAuth, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', optionalAuth, brandController.listBrands);
router.patch(
  '/reorder',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  brandController.reorderBrands
);
router.get('/:identifier', optionalAuth, brandController.getBrand);

router.post(
  '/',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  brandController.createBrand
);
router.put(
  '/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  brandController.updateBrand
);
router.patch(
  '/:id/toggle',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  brandController.toggleBrandActive
);
router.delete(
  '/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN),
  brandController.deleteBrand
);

export default router;
