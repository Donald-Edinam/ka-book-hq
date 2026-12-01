import { Router } from 'express';
import { requireAuth } from '@/middleware/auth';
import { requireShopScope } from '@/middleware/shopScope';

const router = Router();

router.use(requireAuth, requireShopScope);

router.get('/', (_req, res) => {
	res.status(501).json({ message: 'List ledger entries not implemented yet' });
});

export default router;
