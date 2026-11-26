import { Router } from 'express';
import { STAFF_ROLE } from '../config/constants.js';
import * as authController from '../controllers/auth.controller.js';
import { authenticate, requireRole } from '../middleware/auth.middleware.js';
import { authRateLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

router.post('/login', authRateLimiter, authController.login);
router.post('/verify-pin', authRateLimiter, authController.verifyPin);

router.get('/me', authenticate, authController.getMe);
router.patch('/change-pin', authenticate, authRateLimiter, authController.changePin);

router.get(
  '/staff',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN),
  authController.listStaff
);
router.post(
  '/staff',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN),
  authController.createStaff
);
router.patch(
  '/staff/:id',
  authenticate,
  requireRole(STAFF_ROLE.ADMIN),
  authController.updateStaff
);

export default router;
