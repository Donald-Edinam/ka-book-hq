import type { LedgerEntryType } from '@prisma/client';
import { Router } from 'express';
import { can, requireAdmin } from '@/middleware/adminAuth';
import { listAdminTransactions } from '@/services/adminOps';

const router = Router();

router.get('/', requireAdmin, can('ledger.read'), async (req, res) => {
	const rawType =
		typeof req.query.type === 'string' ? req.query.type.toUpperCase() : '';
	const type =
		rawType === 'CREDIT' ||
		rawType === 'PAYMENT_CASH' ||
		rawType === 'PAYMENT_MOMO' ||
		rawType === 'REVERSAL'
			? (rawType as LedgerEntryType)
			: undefined;
	const shopId =
		typeof req.query.shopId === 'string' && req.query.shopId.trim()
			? req.query.shopId.trim()
			: undefined;
	const from =
		typeof req.query.from === 'string' && req.query.from.trim()
			? req.query.from.trim()
			: undefined;
	const to =
		typeof req.query.to === 'string' && req.query.to.trim()
			? req.query.to.trim()
			: undefined;
	const q =
		typeof req.query.q === 'string' && req.query.q.trim()
			? req.query.q.trim()
			: undefined;
	const cursor =
		typeof req.query.cursor === 'string' && req.query.cursor.trim()
			? req.query.cursor.trim()
			: undefined;
	const rawLimit = Number(req.query.limit ?? 30);
	const limit = Number.isFinite(rawLimit) ? rawLimit : 30;

	const result = await listAdminTransactions({
		type,
		shopId,
		from,
		to,
		q,
		cursor,
		limit,
	});
	res.status(200).json(result);
});

export default router;
