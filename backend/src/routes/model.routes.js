import { Router } from 'express';
import { STAFF_ROLE } from '../config/constants.js';
import * as modelController from '../controllers/model.controller.js';
import { authenticate, optionalAuth, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', optionalAuth, modelController.listModels);
router.patch(
  '/reorder',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  modelController.reorderModels
);
router.get('/:identifier', optionalAuth, modelController.getModel);

router.post(
  '/',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  modelController.createModel
);
router.put(
  '/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  modelController.updateModel
);
router.patch(
  '/:id/toggle',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  modelController.toggleModelActive
);
router.delete(
  '/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN),
  modelController.deleteModel
);

export default router;
