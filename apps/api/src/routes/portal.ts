import { Router } from 'express';
import {
	createOrderSchema,
	createPortalPaymentSchema,
	ERROR_CODES,
	type CreateOrderInput,
	type CreatePortalPaymentInput,
	type PortalCheckInput,
	portalCheckSchema,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import { computeBalance, computeCreditLeft } from '@/ledger';
import {
	issuePortalActionPass,
	portalRateLimiter,
	requirePortalActionPass,
	requirePortalToken,
} from '@/middleware/portalToken';
import { validate } from '@/middleware/validate';
import { createCustomerCreditOrder } from '@/services/orders';
import { initiateCustomerMomoPayment } from '@/services/payments';
import ApiError from '@/utils/ApiError';

const router = Router();
const portalAuth = [portalRateLimiter, requirePortalToken] as const;

const PORTAL_CHECK_MAX_ATTEMPTS = 5;
const PORTAL_LOCK_DURATION_MS = 60 * 60 * 1000;

function formatPortalEntry(entry: {
	id: string;
	type: string;
	amount: number;
	note: string | null;
	items: unknown;
	createdAt: Date;
}) {
	return {
		id: entry.id,
		type: entry.type,
		amountPesewas: entry.amount,
		note: entry.note,
		items: entry.items,
		createdAt: entry.createdAt.toISOString(),
	};
}

router.get('/:token', ...portalAuth, async (req, res) => {
	const customer = req.portalCustomer!;

	const allEntries = await prisma.ledgerEntry.findMany({
		where: {
			shopId: customer.shopId,
			customerId: customer.id,
		},
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		select: {
			id: true,
			type: true,
			amount: true,
			note: true,
			items: true,
			createdAt: true,
		},
	});

	const balancePesewas = computeBalance(allEntries);
	const creditLeftPesewas = computeCreditLeft(
		customer.creditLimit,
		balancePesewas,
	);

	// Oldest CREDIT entry when customer owes a balance
	let oldestUnpaid: { amountPesewas: number; createdAt: string } | null = null;
	if (balancePesewas > 0) {
		for (let i = allEntries.length - 1; i >= 0; i -= 1) {
			const entry = allEntries[i];
			if (entry && entry.type === 'CREDIT' && entry.amount > 0) {
				oldestUnpaid = {
					amountPesewas: entry.amount,
					createdAt: entry.createdAt.toISOString(),
				};
				break;
			}
		}
	}

	res.status(200).json({
		shop: customer.shop,
		customer: {
			id: customer.id,
			firstName: customer.firstName,
			creditLimitPesewas: customer.creditLimit,
			balancePesewas,
			creditLeftPesewas,
			oldestUnpaid,
		},
		recentEntries: allEntries.slice(0, 20).map(formatPortalEntry),
	});
});

router.get('/:token/entries', ...portalAuth, async (req, res) => {
	const customer = req.portalCustomer!;
	const rawLimit = Number(req.query.limit ?? 25);
	const limit = Number.isFinite(rawLimit)
		? Math.min(Math.max(Math.trunc(rawLimit), 1), 100)
		: 25;
	const cursor =
		typeof req.query.cursor === 'string' && req.query.cursor.trim()
			? req.query.cursor.trim()
			: undefined;

	const rows = await prisma.ledgerEntry.findMany({
		where: {
			shopId: customer.shopId,
			customerId: customer.id,
		},
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		take: limit + 1,
		...(cursor
			? {
					cursor: { id: cursor },
					skip: 1,
				}
			: {}),
		select: {
			id: true,
			type: true,
			amount: true,
			note: true,
			items: true,
			createdAt: true,
		},
	});

	const hasMore = rows.length > limit;
	const items = (hasMore ? rows.slice(0, limit) : rows).map(formatPortalEntry);
	const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

	res.status(200).json({
		items,
		nextCursor,
	});
});

router.get('/:token/products', ...portalAuth, async (req, res) => {
	const customer = req.portalCustomer!;

	const products = await prisma.product.findMany({
		where: {
			shopId: customer.shopId,
			active: true,
		},
		orderBy: [{ name: 'asc' }, { id: 'asc' }],
		select: {
			id: true,
			name: true,
			category: true,
			price: true,
			photoUrl: true,
		},
	});

	res.status(200).json({
		items: products.map((p) => ({
			id: p.id,
			name: p.name,
			category: p.category,
			pricePesewas: p.price,
			photoUrl: p.photoUrl,
		})),
	});
});

router.get('/:token/orders/:id', ...portalAuth, async (req, res) => {
	const customer = req.portalCustomer!;

	const order = await prisma.order.findFirst({
		where: {
			id: String(req.params.id),
			shopId: customer.shopId,
			customerId: customer.id,
		},
		select: {
			id: true,
			status: true,
			lines: true,
			total: true,
			declineReason: true,
			decidedAt: true,
			ledgerEntryId: true,
			createdAt: true,
			updatedAt: true,
		},
	});

	if (!order) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Order not found.');
	}

	res.status(200).json({
		order: {
			id: order.id,
			status: order.status,
			lines: order.lines,
			totalPesewas: order.total,
			declineReason: order.declineReason,
			decidedAt: order.decidedAt?.toISOString() ?? null,
			ledgerEntryId: order.ledgerEntryId,
			createdAt: order.createdAt.toISOString(),
			updatedAt: order.updatedAt.toISOString(),
		},
	});
});

router.get('/:token/payments/:id', ...portalAuth, async (req, res) => {
	const customer = req.portalCustomer!;

	const payment = await prisma.payment.findFirst({
		where: {
			id: String(req.params.id),
			shopId: customer.shopId,
			customerId: customer.id,
		},
		select: {
			id: true,
			amount: true,
			provider: true,
			providerRef: true,
			status: true,
			ledgerEntryId: true,
			createdAt: true,
			updatedAt: true,
		},
	});

	if (!payment) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Payment not found.');
	}

	res.status(200).json({
		payment: {
			id: payment.id,
			amountPesewas: payment.amount,
			provider: payment.provider,
			providerRef: payment.providerRef,
			status: payment.status,
			ledgerEntryId: payment.ledgerEntryId,
			createdAt: payment.createdAt.toISOString(),
			updatedAt: payment.updatedAt.toISOString(),
		},
	});
});

router.post(
	'/:token/check',
	...portalAuth,
	validate({ body: portalCheckSchema }),
	async (req, res) => {
		const customer = req.portalCustomer!;
		const body = req.validated!.body as PortalCheckInput;
		const now = new Date();

		if (customer.portalLockedUntil && customer.portalLockedUntil > now) {
			throw new ApiError(
				429,
				ERROR_CODES.PORTAL_LOCKED,
				'Too many wrong attempts. Actions are locked for 1 hour.',
			);
		}

		const expectedLastFour = customer.phone.replace(/\D/g, '').slice(-4);

		if (body.lastFourDigits !== expectedLastFour) {
			const nextFailed = customer.portalFailedChecks + 1;
			const shouldLock = nextFailed >= PORTAL_CHECK_MAX_ATTEMPTS;
			const portalLockedUntil = shouldLock
				? new Date(now.getTime() + PORTAL_LOCK_DURATION_MS)
				: null;

			await prisma.customer.update({
				where: { id: customer.id },
				data: {
					portalFailedChecks: nextFailed,
					portalLockedUntil,
				},
			});

			if (shouldLock) {
				throw new ApiError(
					429,
					ERROR_CODES.PORTAL_LOCKED,
					'Too many wrong attempts. Actions are locked for 1 hour.',
				);
			}

			throw new ApiError(
				401,
				ERROR_CODES.UNAUTHORIZED,
				'The last 4 digits do not match.',
			);
		}

		if (
			customer.portalFailedChecks > 0 ||
			customer.portalLockedUntil !== null
		) {
			await prisma.customer.update({
				where: { id: customer.id },
				data: {
					portalFailedChecks: 0,
					portalLockedUntil: null,
				},
			});
		}

		const pass = issuePortalActionPass({
			customerId: customer.id,
			shopId: customer.shopId,
			now,
		});

		res.status(200).json(pass);
	},
);

router.post(
	'/:token/orders',
	...portalAuth,
	requirePortalActionPass,
	validate({ body: createOrderSchema }),
	async (req, res) => {
		const customer = req.portalCustomer!;
		const body = req.validated!.body as CreateOrderInput;

		const { order } = await createCustomerCreditOrder({
			shopId: customer.shopId,
			customerId: customer.id,
			input: body,
		});

		res.status(201).json({
			order: {
				id: order.id,
				status: order.status,
				lines: order.lines,
				totalPesewas: order.totalPesewas,
				declineReason: order.declineReason,
				decidedAt: order.decidedAt,
				ledgerEntryId: order.ledgerEntryId,
				createdAt: order.createdAt,
				updatedAt: order.updatedAt,
			},
		});
	},
);

router.post(
	'/:token/payments',
	...portalAuth,
	requirePortalActionPass,
	validate({ body: createPortalPaymentSchema }),
	async (req, res) => {
		const customer = req.portalCustomer!;
		const body = req.validated!.body as CreatePortalPaymentInput;

		const result = await initiateCustomerMomoPayment({
			shopId: customer.shopId,
			customerId: customer.id,
			amountPesewas: body.amountPesewas,
			momoNumber: body.momoNumber,
			momoNetwork: body.momoNetwork,
		});

		res.status(201).json(result);
	},
);

export default router;
