import { Router } from 'express';
import {
	closeShopSchema,
	ERROR_CODES,
	momoNameCheckSchema,
	setMomoSchema,
	updateShopSchema,
	type CloseShopInput,
	type MomoNameCheckInput,
	type SetMomoInput,
	type UpdateShopInput,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import ApiError from '@/utils/ApiError';
import { requireOwner } from '@/middleware/auth';
import { shopScope } from '@/middleware/shopScope';
import { validate } from '@/middleware/validate';
import { checkMomoAccountName } from '@/payments/nameCheck';
import { buildShopBookCsv } from '@/services/exportCsv';
import { consumeOtp } from '@/services/otp';
import { clearSessionCookie } from '@/services/session';

const router = Router();

router.use(requireOwner, shopScope);

const SHOP_PUBLIC_SELECT = {
	id: true,
	name: true,
	area: true,
	kind: true,
	momoNumber: true,
	momoNetwork: true,
	language: true,
	voiceGuide: true,
	creditTermsDays: true,
	dailySmsCap: true,
	createdAt: true,
	updatedAt: true,
} as const;

router.get('/', async (req, res) => {
	const shop = await prisma.shop.findUnique({
		where: { id: req.shopId! },
		select: SHOP_PUBLIC_SELECT,
	});

	if (!shop) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Shop not found.');
	}

	res.status(200).json({ shop });
});

router.patch('/', validate({ body: updateShopSchema }), async (req, res) => {
	const updates = req.validated?.body as UpdateShopInput;
	const shopId = req.shopId!;
	const ownerId = req.owner!.id;

	const shop = await prisma.$transaction(async (tx) => {
		const updated = await tx.shop.update({
			where: { id: shopId },
			data: updates,
			select: SHOP_PUBLIC_SELECT,
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: ownerId,
				action: 'SHOP_UPDATED',
				targetId: shopId,
				metadata: { fields: Object.keys(updates) },
			},
		});

		return updated;
	});

	res.status(200).json({ shop });
});

router.put('/momo', validate({ body: setMomoSchema }), async (req, res) => {
	const { momoNumber, momoNetwork } = req.validated?.body as SetMomoInput;
	const shopId = req.shopId!;
	const ownerId = req.owner!.id;

	const shop = await prisma.$transaction(async (tx) => {
		const updated = await tx.shop.update({
			where: { id: shopId },
			data: { momoNumber, momoNetwork },
			select: SHOP_PUBLIC_SELECT,
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: ownerId,
				action: 'SHOP_MOMO_UPDATED',
				targetId: shopId,
				metadata: { momoNetwork, momoLast4: momoNumber.slice(-4) },
			},
		});

		return updated;
	});

	res.status(200).json({ shop });
});

router.post(
	'/momo/name-check',
	validate({ body: momoNameCheckSchema }),
	async (req, res) => {
		const { momoNumber, momoNetwork } = req.validated
			?.body as MomoNameCheckInput;
		const result = await checkMomoAccountName({ momoNumber, momoNetwork });
		res.status(200).json(result);
	},
);

router.get('/export', async (req, res) => {
	const shopId = req.shopId!;
	const ownerId = req.owner!.id;

	const entries = await prisma.ledgerEntry.findMany({
		where: { shopId },
		include: {
			customer: {
				select: { name: true, phone: true },
			},
		},
		orderBy: { createdAt: 'asc' },
	});

	await prisma.auditEvent.create({
		data: {
			shopId,
			actor: ownerId,
			action: 'SHOP_EXPORTED',
			targetId: shopId,
			metadata: { entryCount: entries.length },
		},
	});

	const csv = buildShopBookCsv(
		entries.map((entry) => ({
			id: entry.id,
			createdAt: entry.createdAt,
			customerName: entry.customer.name,
			customerPhone: entry.customer.phone,
			type: entry.type,
			amountPesewas: entry.amount,
			source: entry.source,
			note: entry.note,
			reversesId: entry.reversesId,
		})),
	);

	res.setHeader('Content-Type', 'text/csv; charset=utf-8');
	res.setHeader(
		'Content-Disposition',
		'attachment; filename="ka-book-export.csv"',
	);
	res.status(200).send(csv);
});

router.delete('/', validate({ body: closeShopSchema }), async (req, res) => {
	const { code } = req.validated?.body as CloseShopInput;
	const owner = req.owner!;
	const shopId = req.shopId!;
	const now = new Date();

	await consumeOtp({ phone: owner.phone, code, now });

	await prisma.$transaction(async (tx) => {
		await tx.shop.update({
			where: { id: shopId },
			data: { closedAt: now },
		});

		await tx.session.updateMany({
			where: { ownerId: owner.id, revokedAt: null },
			data: { revokedAt: now },
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: owner.id,
				action: 'SHOP_CLOSED',
				targetId: shopId,
			},
		});
	});

	clearSessionCookie(res);
	res.status(200).json({ closed: true });
});

export default router;
