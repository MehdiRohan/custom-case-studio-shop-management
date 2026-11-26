import { Router } from 'express';
import authRoutes from './auth.routes.js';
import brandRoutes from './brand.routes.js';
import modelRoutes from './model.routes.js';
import caseTypeRoutes from './caseType.routes.js';
import availabilityRoutes from './availability.routes.js';
import designRoutes from './design.routes.js';
import selectionRoutes from './selection.routes.js';
import mediaRoutes from './media.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/brands', brandRoutes);
router.use('/models', modelRoutes);
router.use('/case-types', caseTypeRoutes);
router.use('/availability', availabilityRoutes);
router.use('/designs', designRoutes);
router.use('/selections', selectionRoutes);
router.use('/media', mediaRoutes);

export default router;
