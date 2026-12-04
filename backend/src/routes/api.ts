// All /api routes. Each feature has its own file; this one only combines them.
// donorStats.ts (mounted at /api/donor in index.ts) is the one exception.
import { Router } from 'express';
import authRoutes from './auth';
import donorRoutes from './donors';
import adminRoutes from './admin';
import sosRoutes from './sos';
import patientRoutes from './patient';
import aiRoutes from './ai';
import directionsRoutes from './directions';

const router = Router();
router.use(authRoutes);
router.use(donorRoutes);
router.use(adminRoutes);
router.use(sosRoutes);
router.use(patientRoutes);
router.use(aiRoutes);
router.use(directionsRoutes);

export default router;
