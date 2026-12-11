import { Router } from 'express';
import {
	createCustomerSchema,
	importCustomersSchema,
	listCustomersQuerySchema,
	updateCustomerSchema,
	type CreateCustomerInput,
	type ImportCustomersInput,
	type ListCustomersQuery,
	type UpdateCustomerInput,
} from '@ka-book/shared';
import { requireOwner } from '@/middleware/auth';
import { shopScope } from '@/middleware/shopScope';
import { validate } from '@/middleware/validate';
import {
	createShopCustomer,
	getShopCustomerDetail,
	importShopCustomers,
	listShopCustomers,
	updateShopCustomer,
} from '@/services/customers';

const router = Router();

router.use(requireOwner, shopScope);

router.get(
	'/',
	validate({ query: listCustomersQuerySchema }),
	async (req, res) => {
		const query = (req.validated?.query ?? {}) as ListCustomersQuery;
		const result = await listShopCustomers({
			shopId: req.shopId!,
			creditTermsDays: req.owner!.shop.creditTermsDays,
			query,
		});
		res.status(200).json(result);
	},
);

router.post('/', validate({ body: createCustomerSchema }), async (req, res) => {
	const input = req.validated?.body as CreateCustomerInput;
	const result = await createShopCustomer({
		shopId: req.shopId!,
		actorId: req.owner!.id,
		creditTermsDays: req.owner!.shop.creditTermsDays,
		input,
	});
	res.status(201).json(result);
});

router.post(
	'/import',
	validate({ body: importCustomersSchema }),
	async (req, res) => {
		const { customers } = req.validated?.body as ImportCustomersInput;
		const result = await importShopCustomers({
			shopId: req.shopId!,
			actorId: req.owner!.id,
			creditTermsDays: req.owner!.shop.creditTermsDays,
			customers,
		});
		res.status(201).json(result);
	},
);

router.get('/:id', async (req, res) => {
	const result = await getShopCustomerDetail({
		shopId: req.shopId!,
		customerId: String(req.params.id),
		creditTermsDays: req.owner!.shop.creditTermsDays,
	});
	res.status(200).json(result);
});

router.patch(
	'/:id',
	validate({ body: updateCustomerSchema }),
	async (req, res) => {
		const updates = req.validated?.body as UpdateCustomerInput;
		const result = await updateShopCustomer({
			shopId: req.shopId!,
			customerId: String(req.params.id),
			actorId: req.owner!.id,
			creditTermsDays: req.owner!.shop.creditTermsDays,
			updates,
		});
		res.status(200).json(result);
	},
);

export default router;
