import { Router } from 'express';
import adminAuthRoutes from '@/routes/admin/auth';

const router = Router();

router.use('/', adminAuthRoutes);

export default router;
