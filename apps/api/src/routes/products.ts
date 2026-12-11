import { Router } from 'express';
import {
	createProductSchema,
	updateProductSchema,
	type CreateProductInput,
	type UpdateProductInput,
} from '@ka-book/shared';
import { requireOwner } from '@/middleware/auth';
import { shopWriteRateLimiter } from '@/middleware/rateLimit';
import { shopScope } from '@/middleware/shopScope';
import { validate } from '@/middleware/validate';
import {
	createShopProduct,
	listShopProducts,
	updateShopProduct,
} from '@/services/products';

const router = Router();

router.use(requireOwner, shopScope);

router.get('/', async (req, res) => {
	const result = await listShopProducts({ shopId: req.shopId! });
	res.status(200).json(result);
});

router.post(
	'/',
	shopWriteRateLimiter,
	validate({ body: createProductSchema }),
	async (req, res) => {
		const input = req.validated?.body as CreateProductInput;
		const result = await createShopProduct({
			shopId: req.shopId!,
			actorId: req.owner!.id,
			input,
		});
		res.status(201).json(result);
	},
);

router.patch(
	'/:id',
	shopWriteRateLimiter,
	validate({ body: updateProductSchema }),
	async (req, res) => {
		const updates = req.validated?.body as UpdateProductInput;
		const result = await updateShopProduct({
			shopId: req.shopId!,
			productId: String(req.params.id),
			actorId: req.owner!.id,
			updates,
		});
		res.status(200).json(result);
	},
);

export default router;
