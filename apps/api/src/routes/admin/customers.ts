import { Router } from 'express';
import { can, needsReason, requireAdmin } from '@/middleware/adminAuth';
import {
	getAdminCustomerDetail,
	revealAdminCustomerPhone,
	searchAdminCustomers,
} from '@/services/adminOps';

const router = Router();

router.get(
	'/',
	requireAdmin,
	can('customers.read'),
	needsReason,
	async (req, res) => {
		const phone =
			typeof req.query.phone === 'string' && req.query.phone.trim()
				? req.query.phone.trim()
				: undefined;
		const query =
			typeof req.query.query === 'string' && req.query.query.trim()
				? req.query.query.trim()
				: undefined;
		const cursor =
			typeof req.query.cursor === 'string' && req.query.cursor.trim()
				? req.query.cursor.trim()
				: undefined;
		const rawLimit = Number(req.query.limit ?? 25);
		const limit = Number.isFinite(rawLimit) ? rawLimit : 25;

		const result = await searchAdminCustomers({
			phone,
			query,
			reason: req.adminReason!,
			actorId: req.admin!.id,
			actorRole: req.admin!.role,
			ip: req.ip,
			cursor,
			limit,
		});
		res.status(200).json(result);
	},
);

router.get('/:id', requireAdmin, can('customers.read'), async (req, res) => {
	const result = await getAdminCustomerDetail(String(req.params.id));
	res.status(200).json(result);
});

router.post(
	'/:id/phone',
	requireAdmin,
	can('customers.read_phone'),
	needsReason,
	async (req, res) => {
		const result = await revealAdminCustomerPhone({
			customerId: String(req.params.id),
			reason: req.adminReason!,
			actorId: req.admin!.id,
			actorRole: req.admin!.role,
			ip: req.ip,
		});
		res.status(200).json(result);
	},
);

export default router;
