import type { PaymentStatus, Prisma } from '@prisma/client';
import { Router } from 'express';
import { ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { runPaymentReconciliation } from '@/jobs/reconciliation';
import { can, requireAdmin } from '@/middleware/adminAuth';
import { getPaymentAdapter } from '@/payments';
import { processVerifiedGatewayPayment } from '@/services/payments';
import { maskGhanaPhone } from '@/utils/adminMasking';
import ApiError from '@/utils/ApiError';

const router = Router();

router.get('/', requireAdmin, can('payments.read'), async (req, res) => {
	const rawStatus =
		typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
	const status =
		rawStatus === 'PENDING' ||
		rawStatus === 'SUCCESS' ||
		rawStatus === 'FAILED' ||
		rawStatus === 'EXPIRED' ||
		rawStatus === 'REVIEW_REQUIRED'
			? (rawStatus as PaymentStatus)
			: undefined;
	const shopId =
		typeof req.query.shopId === 'string' && req.query.shopId.trim()
			? req.query.shopId.trim()
			: undefined;
	const cursor =
		typeof req.query.cursor === 'string' && req.query.cursor.trim()
			? req.query.cursor.trim()
			: undefined;
	const rawLimit = Number(req.query.limit ?? 30);
	const limit = Number.isFinite(rawLimit)
		? Math.min(Math.max(Math.trunc(rawLimit), 1), 100)
		: 30;

	const where: Prisma.PaymentWhereInput = {
		...(status ? { status } : {}),
		...(shopId ? { shopId } : {}),
	};

	const rows = await prisma.payment.findMany({
		where,
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		take: limit + 1,
		...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
		select: {
			id: true,
			shopId: true,
			customerId: true,
			amount: true,
			provider: true,
			providerRef: true,
			status: true,
			ledgerEntryId: true,
			createdAt: true,
			updatedAt: true,
			shop: { select: { id: true, name: true } },
			customer: { select: { id: true, name: true, phone: true } },
		},
	});

	const hasMore = rows.length > limit;
	const items = (hasMore ? rows.slice(0, limit) : rows).map((p) => ({
		id: p.id,
		shopId: p.shopId,
		shopName: p.shop.name,
		customerId: p.customerId,
		customerName: p.customer.name,
		customerPhoneMasked: maskGhanaPhone(p.customer.phone),
		amountPesewas: p.amount,
		provider: p.provider,
		providerRef: p.providerRef,
		status: p.status,
		ledgerEntryId: p.ledgerEntryId,
		createdAt: p.createdAt.toISOString(),
		updatedAt: p.updatedAt.toISOString(),
	}));
	const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

	res.status(200).json({ items, nextCursor });
});

router.post('/recheck', requireAdmin, can('payments.recheck'), async (req, res) => {
	const summary = await runPaymentReconciliation({ staleMinutes: 0 });

	await prisma.auditEvent.create({
		data: {
			shopId: null,
			actor: req.admin!.id,
			actorType: 'admin',
			action: 'ADMIN_PAYMENTS_RECHECKED',
			ip: req.ip ?? null,
			metadata: {
				actorRole: req.admin!.role,
				...summary,
			},
		},
	});

	res.status(200).json({ summary });
});

router.post(
	'/:id/settle',
	requireAdmin,
	can('payments.recheck'),
	async (req, res) => {
		const payment = await prisma.payment.findUnique({
			where: { id: String(req.params.id) },
			select: { id: true, shopId: true, providerRef: true, status: true },
		});

		if (!payment) {
			throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Payment not found.');
		}

		if (payment.status === 'SUCCESS') {
			res.status(200).json({ outcome: 'ALREADY_SETTLED', paymentId: payment.id });
			return;
		}

		const adapter = getPaymentAdapter();
		const gatewayStatus = await adapter.getStatus(payment.providerRef);

		if (gatewayStatus.status === 'PENDING') {
			throw new ApiError(
				409,
				ERROR_CODES.CONFLICT,
				'Gateway reports this payment is still pending.',
			);
		}

		const result = await processVerifiedGatewayPayment({
			providerRef: gatewayStatus.providerRef,
			status: gatewayStatus.status,
			amountPesewas: gatewayStatus.amountPesewas,
			rawEvent: gatewayStatus.rawResponse ?? {
				source: 'admin_recheck',
				adminId: req.admin!.id,
			},
		});

		await prisma.auditEvent.create({
			data: {
				shopId: payment.shopId,
				actor: req.admin!.id,
				actorType: 'admin',
				action: 'ADMIN_PAYMENT_SETTLED',
				targetId: payment.id,
				sensitive: true,
				ip: req.ip ?? null,
				metadata: {
					actorRole: req.admin!.role,
					outcome: result.outcome,
					providerRef: payment.providerRef,
				},
			},
		});

		res.status(200).json(result);
	},
);

export default router;
