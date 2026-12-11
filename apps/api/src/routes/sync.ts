import { Router } from 'express';
import { syncRequestSchema, type SyncRequestInput } from '@ka-book/shared';
import { requireOwner } from '@/middleware/auth';
import { shopWriteRateLimiter } from '@/middleware/rateLimit';
import { shopScope } from '@/middleware/shopScope';
import { validate } from '@/middleware/validate';
import { processOfflineSync } from '@/services/sync';

const router = Router();

router.use(requireOwner, shopScope);

router.post(
	'/',
	shopWriteRateLimiter,
	validate({ body: syncRequestSchema }),
	async (req, res) => {
		const input = req.validated?.body as SyncRequestInput;
		const result = await processOfflineSync({
			shopId: req.shopId!,
			shopName: req.owner!.shop.name,
			actorId: req.owner!.id,
			creditTermsDays: req.owner!.shop.creditTermsDays,
			input,
		});

		res.status(200).json(result);
	},
);

export default router;
