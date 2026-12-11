import { Router } from 'express';
import {
	declineOrderSchema,
	listOrdersQuerySchema,
	type DeclineOrderInput,
	type ListOrdersQuery,
} from '@ka-book/shared';
import { requireOwner } from '@/middleware/auth';
import { shopWriteRateLimiter } from '@/middleware/rateLimit';
import { shopScope } from '@/middleware/shopScope';
import { validate } from '@/middleware/validate';
import {
	acceptShopOrder,
	declineShopOrder,
	getShopOrderDetail,
	listShopOrders,
} from '@/services/orders';

const router = Router();

router.use(requireOwner, shopScope);

router.get(
	'/',
	validate({ query: listOrdersQuerySchema }),
	async (req, res) => {
		const query = (req.validated?.query ?? {}) as ListOrdersQuery;
		const result = await listShopOrders({
			shopId: req.shopId!,
			query,
		});
		res.status(200).json(result);
	},
);

router.get('/:id', async (req, res) => {
	const result = await getShopOrderDetail({
		shopId: req.shopId!,
		orderId: String(req.params.id),
	});
	res.status(200).json(result);
});

router.post('/:id/accept', shopWriteRateLimiter, async (req, res) => {
	const result = await acceptShopOrder({
		shopId: req.shopId!,
		shopName: req.owner!.shop.name,
		orderId: String(req.params.id),
		actorId: req.owner!.id,
	});
	res.status(200).json(result);
});

router.post(
	'/:id/decline',
	shopWriteRateLimiter,
	validate({ body: declineOrderSchema }),
	async (req, res) => {
		const body = (req.validated?.body ?? {}) as DeclineOrderInput;
		const result = await declineShopOrder({
			shopId: req.shopId!,
			shopName: req.owner!.shop.name,
			orderId: String(req.params.id),
			actorId: req.owner!.id,
			reason: body.reason,
		});
		res.status(200).json(result);
	},
);

export default router;
