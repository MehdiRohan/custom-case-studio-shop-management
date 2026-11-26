import { Router } from 'express';
import { STAFF_ROLE } from '../config/constants.js';
import * as selectionController from '../controllers/selection.controller.js';
import {
  authenticate,
  optionalAuth,
  requireRole,
} from '../middleware/auth.middleware.js';

const router = Router();

router.get(
  '/',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  selectionController.listSelections
);
router.get(
  '/queue',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  selectionController.getSelectionQueue
);
router.get(
  '/stats',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  selectionController.getSelectionStats
);

router.post('/sync-draft', selectionController.syncDraft);

router.get('/:idOrCode', optionalAuth, selectionController.getSelection);
router.post('/', optionalAuth, selectionController.createSelection);
router.put(
  '/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  selectionController.updateSelection
);
router.patch(
  '/:id/status',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  selectionController.updateSelectionStatus
);
router.delete(
  '/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN, STAFF_ROLE.OPERATOR),
  selectionController.deleteSelection
);

export default router;
