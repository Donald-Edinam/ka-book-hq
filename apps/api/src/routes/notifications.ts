import { Router } from 'express';
import {
	markNotificationsReadSchema,
	type MarkNotificationsReadInput,
} from '@ka-book/shared';
import { requireOwner } from '@/middleware/auth';
import { shopScope } from '@/middleware/shopScope';
import { validate } from '@/middleware/validate';
import {
	listShopNotifications,
	markShopNotificationsRead,
} from '@/services/notifications';

const router = Router();

router.use(requireOwner, shopScope);

router.get('/', async (req, res) => {
	const result = await listShopNotifications({
		shopId: req.shopId!,
	});
	res.status(200).json(result);
});

router.post(
	'/read',
	validate({ body: markNotificationsReadSchema }),
	async (req, res) => {
		const input = (req.validated?.body ?? {}) as MarkNotificationsReadInput;
		const result = await markShopNotificationsRead({
			shopId: req.shopId!,
			actorId: req.owner!.id,
			input,
		});
		res.status(200).json(result);
	},
);

export default router;
