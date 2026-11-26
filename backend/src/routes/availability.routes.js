import { Router } from 'express';
import { STAFF_ROLE } from '../config/constants.js';
import * as availabilityController from '../controllers/availability.controller.js';
import { authenticate, optionalAuth, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', optionalAuth, availabilityController.listAvailability);
router.get('/check', availabilityController.checkAvailability);
router.get(
  '/low-stock',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  availabilityController.getLowStockAlerts
);
router.get('/models/:phoneModelId', optionalAuth, availabilityController.getAvailabilityByModel);

router.put(
  '/',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  availabilityController.upsertAvailability
);
router.post(
  '/bulk',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  availabilityController.bulkUpdateAvailability
);
router.patch(
  '/:id/adjust',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  availabilityController.adjustStock
);

export default router;
