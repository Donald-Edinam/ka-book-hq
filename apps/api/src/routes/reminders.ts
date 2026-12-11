import { Router } from 'express';
import { bulkRemindSchema, type BulkRemindInput } from '@ka-book/shared';
import { requireOwner } from '@/middleware/auth';
import { shopWriteRateLimiter } from '@/middleware/rateLimit';
import { shopScope } from '@/middleware/shopScope';
import { validate } from '@/middleware/validate';
import { sendBulkReminders } from '@/services/reminders';

const router = Router();

router.use(requireOwner, shopScope);

router.post(
	'/bulk',
	shopWriteRateLimiter,
	validate({ body: bulkRemindSchema }),
	async (req, res) => {
		const input = (req.validated?.body ?? {}) as BulkRemindInput;
		const result = await sendBulkReminders({
			shopId: req.shopId!,
			shopName: req.owner!.shop.name,
			creditTermsDays: req.owner!.shop.creditTermsDays,
			actorId: req.owner!.id,
			input,
		});
		res.status(input.preview ? 200 : 201).json(result);
	},
);

export default router;
