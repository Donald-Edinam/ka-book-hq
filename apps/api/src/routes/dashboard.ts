import { Router } from 'express';
import { requireOwner } from '@/middleware/auth';
import { shopScope } from '@/middleware/shopScope';
import { getOwnerDashboard } from '@/services/dashboard';

const router = Router();

router.use(requireOwner, shopScope);

router.get('/', async (req, res) => {
	const dashboard = await getOwnerDashboard({
		shopId: req.shopId!,
		creditTermsDays: req.owner!.shop.creditTermsDays,
	});
	res.status(200).json({ dashboard });
});

export default router;
