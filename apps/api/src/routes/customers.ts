import { Router } from 'express';
import {
	archiveCustomerSchema,
	createCustomerSchema,
	importCustomersSchema,
	listCustomersQuerySchema,
	updateCustomerSchema,
	type ArchiveCustomerInput,
	type CreateCustomerInput,
	type ImportCustomersInput,
	type ListCustomersQuery,
	type UpdateCustomerInput,
} from '@ka-book/shared';
import { requireOwner } from '@/middleware/auth';
import { shopScope } from '@/middleware/shopScope';
import { validate } from '@/middleware/validate';
import {
	archiveShopCustomer,
	createShopCustomer,
	deleteCustomerPersonalData,
	getShopCustomerDetail,
	importShopCustomers,
	listShopCustomers,
	resetCustomerPortalLink,
	restoreShopCustomer,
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

router.post(
	'/:id/archive',
	validate({ body: archiveCustomerSchema }),
	async (req, res) => {
		const body = (req.validated?.body ?? {}) as ArchiveCustomerInput;
		const result = await archiveShopCustomer({
			shopId: req.shopId!,
			customerId: String(req.params.id),
			actorId: req.owner!.id,
			creditTermsDays: req.owner!.shop.creditTermsDays,
			confirmWithBalance: body.confirmWithBalance,
		});
		res.status(200).json(result);
	},
);

router.post('/:id/restore', async (req, res) => {
	const result = await restoreShopCustomer({
		shopId: req.shopId!,
		customerId: String(req.params.id),
		actorId: req.owner!.id,
		creditTermsDays: req.owner!.shop.creditTermsDays,
	});
	res.status(200).json(result);
});

router.post('/:id/portal-link', async (req, res) => {
	const result = await resetCustomerPortalLink({
		shopId: req.shopId!,
		customerId: String(req.params.id),
		actorId: req.owner!.id,
	});
	res.status(200).json(result);
});

router.delete('/:id/personal-data', async (req, res) => {
	const result = await deleteCustomerPersonalData({
		shopId: req.shopId!,
		customerId: String(req.params.id),
		actorId: req.owner!.id,
	});
	res.status(200).json(result);
});

export default router;
