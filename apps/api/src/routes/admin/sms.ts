import type { Prisma, SmsKind, SmsStatus } from '@prisma/client';
import { Router } from 'express';
import { ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { can, requireAdmin } from '@/middleware/adminAuth';
import { maskGhanaPhone } from '@/utils/adminMasking';
import ApiError from '@/utils/ApiError';

const router = Router();

router.get('/', requireAdmin, can('sms.read'), async (req, res) => {
	const rawStatus =
		typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
	const status =
		rawStatus === 'QUEUED' ||
		rawStatus === 'SENT' ||
		rawStatus === 'DELIVERED' ||
		rawStatus === 'UNDELIVERED' ||
		rawStatus === 'FAILED'
			? (rawStatus as SmsStatus)
			: undefined;
	const rawKind =
		typeof req.query.kind === 'string' ? req.query.kind.toUpperCase() : '';
	const kind =
		rawKind === 'OTP' ||
		rawKind === 'CREDIT_ALERT' ||
		rawKind === 'PAYMENT_RECEIPT' ||
		rawKind === 'REMINDER' ||
		rawKind === 'ORDER_UPDATE'
			? (rawKind as SmsKind)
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

	const where: Prisma.SmsMessageWhereInput = {
		...(status ? { status } : {}),
		...(kind ? { kind } : {}),
		...(shopId ? { shopId } : {}),
	};

	const rows = await prisma.smsMessage.findMany({
		where,
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		take: limit + 1,
		...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
		select: {
			id: true,
			shopId: true,
			customerId: true,
			toPhone: true,
			kind: true,
			status: true,
			attempts: true,
			lastError: true,
			sendAfter: true,
			sentAt: true,
			deliveredAt: true,
			createdAt: true,
			shop: { select: { id: true, name: true } },
		},
	});

	const hasMore = rows.length > limit;
	const items = (hasMore ? rows.slice(0, limit) : rows).map((m) => ({
		id: m.id,
		shopId: m.shopId,
		shopName: m.shop?.name ?? null,
		customerId: m.customerId,
		toPhoneMasked: maskGhanaPhone(m.toPhone),
		kind: m.kind,
		status: m.status,
		attempts: m.attempts,
		lastError: m.lastError,
		sendAfter: m.sendAfter.toISOString(),
		sentAt: m.sentAt?.toISOString() ?? null,
		deliveredAt: m.deliveredAt?.toISOString() ?? null,
		createdAt: m.createdAt.toISOString(),
	}));
	const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

	res.status(200).json({ items, nextCursor });
});

router.get('/summary', requireAdmin, can('sms.read'), async (_req, res) => {
	const [queued, sent, delivered, undelivered, failed] = await Promise.all([
		prisma.smsMessage.count({ where: { status: 'QUEUED' } }),
		prisma.smsMessage.count({ where: { status: 'SENT' } }),
		prisma.smsMessage.count({ where: { status: 'DELIVERED' } }),
		prisma.smsMessage.count({ where: { status: 'UNDELIVERED' } }),
		prisma.smsMessage.count({ where: { status: 'FAILED' } }),
	]);

	res.status(200).json({
		provider: process.env.SMS_PROVIDER?.trim() || 'mock',
		counts: { queued, sent, delivered, undelivered, failed },
	});
});

router.post('/:id/retry', requireAdmin, can('sms.retry'), async (req, res) => {
	const now = new Date();
	const sms = await prisma.smsMessage.findUnique({
		where: { id: String(req.params.id) },
		select: { id: true, shopId: true, status: true },
	});

	if (!sms) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'SMS message not found.');
	}

	if (sms.status !== 'FAILED' && sms.status !== 'UNDELIVERED') {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'Only failed or undelivered messages can be retried.',
		);
	}

	const updated = await prisma.$transaction(async (tx) => {
		const saved = await tx.smsMessage.update({
			where: { id: sms.id },
			data: {
				status: 'QUEUED',
				attempts: 0,
				lastError: null,
				sendAfter: now,
			},
			select: { id: true, status: true, sendAfter: true },
		});

		await tx.auditEvent.create({
			data: {
				shopId: sms.shopId,
				actor: req.admin!.id,
				actorType: 'admin',
				action: 'ADMIN_SMS_RETRIED',
				targetId: sms.id,
				ip: req.ip ?? null,
				metadata: {
					actorRole: req.admin!.role,
					previousStatus: sms.status,
				},
			},
		});

		return saved;
	});

	res.status(200).json({ sms: updated });
});

export default router;
