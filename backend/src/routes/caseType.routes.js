import { Router } from 'express';
import { STAFF_ROLE } from '../config/constants.js';
import * as caseTypeController from '../controllers/caseType.controller.js';
import { authenticate, optionalAuth, requireRole } from '../middleware/auth.middleware.js';

const router = Router();

router.get('/', optionalAuth, caseTypeController.listCaseTypes);
router.patch(
  '/reorder',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  caseTypeController.reorderCaseTypes
);
router.get('/:identifier', optionalAuth, caseTypeController.getCaseType);

router.post(
  '/',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  caseTypeController.createCaseType
);
router.put(
  '/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  caseTypeController.updateCaseType
);
router.patch(
  '/:id/toggle',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  caseTypeController.toggleCaseTypeActive
);
router.put(
  '/:id/stock',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  caseTypeController.upsertCaseStock
);
router.delete(
  '/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN),
  caseTypeController.deleteCaseType
);

export default router;
