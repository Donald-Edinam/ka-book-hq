import { Router } from 'express';
import adminAuthRoutes from '@/routes/admin/auth';
import adminAuditRoutes from '@/routes/admin/audit';
import adminTeamRoutes from '@/routes/admin/team';

const router = Router();

router.use('/', adminAuthRoutes);
router.use('/team', adminTeamRoutes);
router.use('/audit', adminAuditRoutes);

export default router;
