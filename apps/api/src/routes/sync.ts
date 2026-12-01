import { Router } from 'express';
import { requireAuth } from '@/middleware/auth';
import { requireShopScope } from '@/middleware/shopScope';

const router = Router();

router.use(requireAuth, requireShopScope);

router.post('/', (_req, res) => {
	res.status(501).json({ message: 'Offline outbox sync not implemented yet' });
});

export default router;
