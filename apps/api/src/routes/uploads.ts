import { Router } from 'express';
import {
	productPhotoUploadSchema,
	type ProductPhotoUploadInput,
} from '@ka-book/shared';
import { requireOwner } from '@/middleware/auth';
import { shopWriteRateLimiter } from '@/middleware/rateLimit';
import { shopScope } from '@/middleware/shopScope';
import { validate } from '@/middleware/validate';
import { getUploadAdapter } from '@/uploads/r2';

const router = Router();

router.use(requireOwner, shopScope);

router.post(
	'/product-photo',
	shopWriteRateLimiter,
	validate({ body: productPhotoUploadSchema }),
	(req, res) => {
		const input = req.validated?.body as ProductPhotoUploadInput;
		const upload = getUploadAdapter().createSignedProductPhotoUpload({
			shopId: req.shopId!,
			input,
		});

		res.status(201).json({ upload });
	},
);

export default router;
