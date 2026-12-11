import { Router } from 'express';
import {
	listPaymentsQuerySchema,
	type ListPaymentsQuery,
} from '@ka-book/shared';
import { requireOwner } from '@/middleware/auth';
import { shopScope } from '@/middleware/shopScope';
import { validate } from '@/middleware/validate';
import { listShopPayments } from '@/services/payments';

const router = Router();

router.use(requireOwner, shopScope);

router.get(
	'/',
	validate({ query: listPaymentsQuerySchema }),
	async (req, res) => {
		const query = (req.validated?.query ?? {}) as ListPaymentsQuery;
		const result = await listShopPayments({
			shopId: req.shopId!,
			status: query.status,
			customerId: query.customerId,
			cursor: query.cursor,
			limit: query.limit,
		});
		res.status(200).json(result);
	},
);

export default router;
