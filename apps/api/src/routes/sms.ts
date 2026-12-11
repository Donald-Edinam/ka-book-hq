import { Router } from 'express';
import { listSmsQuerySchema, type ListSmsQuery } from '@ka-book/shared';
import { requireOwner } from '@/middleware/auth';
import { shopWriteRateLimiter } from '@/middleware/rateLimit';
import { shopScope } from '@/middleware/shopScope';
import { validate } from '@/middleware/validate';
import {
	listShopSmsMessages,
	retryShopSmsMessage,
} from '@/services/reminders';

const router = Router();

router.use(requireOwner, shopScope);

router.get(
	'/',
	validate({ query: listSmsQuerySchema }),
	async (req, res) => {
		const query = (req.validated?.query ?? {}) as ListSmsQuery;
		const result = await listShopSmsMessages({
			shopId: req.shopId!,
			customerId: query.customerId,
			cursor: query.cursor,
			limit: query.limit,
		});
		res.status(200).json(result);
	},
);

router.post('/:id/retry', shopWriteRateLimiter, async (req, res) => {
	const result = await retryShopSmsMessage({
		shopId: req.shopId!,
		smsId: String(req.params.id),
		actorId: req.owner!.id,
	});
	res.status(200).json(result);
});

export default router;
