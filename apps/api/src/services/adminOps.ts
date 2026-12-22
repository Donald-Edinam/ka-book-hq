import type { LedgerEntryType, Prisma, ShopStatus } from '@prisma/client';
import {
	ERROR_CODES,
	expandPhoneSearchTokens,
	smartFilter,
	type AdminRoleKey,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import { computeBalance } from '@/ledger';
import { maskGhanaPhone } from '@/utils/adminMasking';
import ApiError from '@/utils/ApiError';

export async function getAdminOverview(range: '7d' | '30d' | 'all' = '7d') {
	const now = new Date();
	const since =
		range === 'all'
			? undefined
			: new Date(
					now.getTime() - (range === '30d' ? 30 : 7) * 24 * 60 * 60 * 1000,
				);

	const [
		activeShops,
		pausedShops,
		flaggedShops,
		ledgerSum,
		momoAgg,
		smsTotal,
		smsDelivered,
	] = await Promise.all([
		prisma.shop.count({ where: { status: 'ACTIVE', closedAt: null } }),
		prisma.shop.count({ where: { status: 'PAUSED' } }),
		prisma.shop.count({ where: { flagged: true } }),
		prisma.ledgerEntry.aggregate({ _sum: { amount: true } }),
		prisma.payment.aggregate({
			where: {
				status: 'SUCCESS',
				...(since ? { createdAt: { gte: since } } : {}),
			},
			_sum: { amount: true },
			_count: { _all: true },
		}),
		prisma.smsMessage.count({
			where: since ? { createdAt: { gte: since } } : undefined,
		}),
		prisma.smsMessage.count({
			where: {
				status: { in: ['SENT', 'DELIVERED'] },
				...(since ? { createdAt: { gte: since } } : {}),
			},
		}),
	]);

	const deliveryRatePercent =
		smsTotal > 0 ? Math.round((smsDelivered / smsTotal) * 1000) / 10 : 100;

	return {
		range,
		shops: {
			active: activeShops,
			paused: pausedShops,
			flagged: flaggedShops,
		},
		ledger: {
			totalOwedPesewas: Math.max(0, ledgerSum._sum.amount ?? 0),
		},
		momo: {
			volumePesewas: momoAgg._sum.amount ?? 0,
			successfulCount: momoAgg._count._all,
		},
		sms: {
			total: smsTotal,
			deliveredOrSent: smsDelivered,
			deliveryRatePercent,
		},
		providers: {
			payment: process.env.PAYMENT_PROVIDER?.trim() || 'mock',
			sms: process.env.SMS_PROVIDER?.trim() || 'mock',
		},
	};
}

export async function listAdminShops(params: {
	status?: ShopStatus;
	flagged?: boolean;
	q?: string;
	cursor?: string;
	limit?: number;
}) {
	const limit = Math.min(Math.max(params.limit ?? 25, 1), 100);
	const where: Prisma.ShopWhereInput = {
		...(params.status ? { status: params.status } : {}),
		...(params.flagged !== undefined ? { flagged: params.flagged } : {}),
	};

	const rawRows = await prisma.shop.findMany({
		where,
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		...(params.q?.trim()
			? {}
			: {
					take: limit + 1,
					...(params.cursor
						? { cursor: { id: params.cursor }, skip: 1 }
						: {}),
				}),
		select: {
			id: true,
			name: true,
			area: true,
			kind: true,
			status: true,
			flagged: true,
			creditTermsDays: true,
			dailySmsCap: true,
			createdAt: true,
			owners: {
				take: 1,
				orderBy: { createdAt: 'asc' },
				select: { phone: true },
			},
			_count: {
				select: {
					customers: true,
					entries: true,
				},
			},
		},
	});

	let rows = rawRows;
	if (params.q?.trim()) {
		rows = smartFilter(rawRows, params.q, (s) => ({
			primary: s.name,
			phones: s.owners.map((o) => o.phone),
			secondary: [s.area, s.kind, s.status],
		}));
		if (params.cursor) {
			const idx = rows.findIndex((r) => r.id === params.cursor);
			if (idx >= 0) rows = rows.slice(idx + 1);
		}
		rows = rows.slice(0, limit + 1);
	}

	const hasMore = rows.length > limit;
	const items = (hasMore ? rows.slice(0, limit) : rows).map((s) => ({
		id: s.id,
		name: s.name,
		area: s.area,
		kind: s.kind,
		status: s.status,
		flagged: s.flagged,
		creditTermsDays: s.creditTermsDays,
		dailySmsCap: s.dailySmsCap,
		ownerPhoneMasked: maskGhanaPhone(s.owners[0]?.phone),
		customerCount: s._count.customers,
		entryCount: s._count.entries,
		createdAt: s.createdAt.toISOString(),
	}));
	const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

	return { items, nextCursor };
}

export async function getAdminShopDetail(shopId: string) {
	const shop = await prisma.shop.findUnique({
		where: { id: shopId },
		select: {
			id: true,
			name: true,
			area: true,
			kind: true,
			status: true,
			statusReason: true,
			statusChangedBy: true,
			statusChangedAt: true,
			flagged: true,
			language: true,
			creditTermsDays: true,
			dailySmsCap: true,
			createdAt: true,
			owners: {
				select: {
					id: true,
					phone: true,
					lastSeenAt: true,
				},
			},
			_count: {
				select: {
					customers: true,
					entries: true,
					orders: true,
					payments: true,
					smsMessages: true,
				},
			},
		},
	});

	if (!shop) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Shop not found.');
	}

	const [balanceAgg, creditAgg, paymentAgg] = await Promise.all([
		prisma.ledgerEntry.aggregate({
			where: { shopId },
			_sum: { amount: true },
		}),
		prisma.ledgerEntry.aggregate({
			where: { shopId, type: 'CREDIT' },
			_sum: { amount: true },
		}),
		prisma.payment.aggregate({
			where: { shopId, status: 'SUCCESS' },
			_sum: { amount: true },
			_count: { _all: true },
		}),
	]);

	return {
		shop: {
			id: shop.id,
			name: shop.name,
			area: shop.area,
			kind: shop.kind,
			status: shop.status,
			statusReason: shop.statusReason,
			statusChangedBy: shop.statusChangedBy,
			statusChangedAt: shop.statusChangedAt?.toISOString() ?? null,
			flagged: shop.flagged,
			language: shop.language,
			creditTermsDays: shop.creditTermsDays,
			dailySmsCap: shop.dailySmsCap,
			createdAt: shop.createdAt.toISOString(),
			owners: shop.owners.map((o) => ({
				id: o.id,
				phoneMasked: maskGhanaPhone(o.phone),
				lastSeenAt: o.lastSeenAt?.toISOString() ?? null,
			})),
			counts: shop._count,
			metrics: {
				totalOwedPesewas: Math.max(0, balanceAgg._sum.amount ?? 0),
				totalCreditIssuedPesewas: creditAgg._sum.amount ?? 0,
				momoCollectedPesewas: paymentAgg._sum.amount ?? 0,
				momoSuccessCount: paymentAgg._count._all,
			},
		},
	};
}

export async function setAdminShopStatus(params: {
	shopId: string;
	status: Extract<ShopStatus, 'ACTIVE' | 'PAUSED'>;
	reason: string;
	actorId: string;
	actorRole: AdminRoleKey;
	ip?: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const shop = await prisma.shop.findUnique({
		where: { id: params.shopId },
		select: { id: true, status: true, closedAt: true },
	});

	if (!shop) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Shop not found.');
	}
	if (shop.status === 'CLOSED' || shop.closedAt !== null) {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'Closed shops cannot be paused or unpaused.',
		);
	}

	const updated = await prisma.$transaction(async (tx) => {
		const saved = await tx.shop.update({
			where: { id: shop.id },
			data: {
				status: params.status,
				statusReason: params.reason,
				statusChangedBy: params.actorId,
				statusChangedAt: now,
			},
			select: {
				id: true,
				name: true,
				status: true,
				statusReason: true,
				statusChangedAt: true,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId: shop.id,
				actor: params.actorId,
				actorType: 'admin',
				action:
					params.status === 'PAUSED'
						? 'ADMIN_SHOP_PAUSED'
						: 'ADMIN_SHOP_UNPAUSED',
				targetId: shop.id,
				reason: params.reason,
				sensitive: true,
				ip: params.ip ?? null,
				metadata: {
					actorRole: params.actorRole,
					beforeStatus: shop.status,
					afterStatus: params.status,
				},
			},
		});

		return saved;
	});

	return { shop: updated };
}

export async function setAdminShopFlag(params: {
	shopId: string;
	flagged: boolean;
	reason: string;
	actorId: string;
	actorRole: AdminRoleKey;
	ip?: string;
}) {
	const shop = await prisma.shop.findUnique({
		where: { id: params.shopId },
		select: { id: true, flagged: true },
	});

	if (!shop) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Shop not found.');
	}

	const updated = await prisma.$transaction(async (tx) => {
		const saved = await tx.shop.update({
			where: { id: shop.id },
			data: { flagged: params.flagged },
			select: { id: true, name: true, status: true, flagged: true },
		});

		await tx.auditEvent.create({
			data: {
				shopId: shop.id,
				actor: params.actorId,
				actorType: 'admin',
				action: params.flagged
					? 'ADMIN_SHOP_FLAGGED'
					: 'ADMIN_SHOP_UNFLAGGED',
				targetId: shop.id,
				reason: params.reason,
				sensitive: true,
				ip: params.ip ?? null,
				metadata: {
					actorRole: params.actorRole,
					beforeFlagged: shop.flagged,
					afterFlagged: params.flagged,
				},
			},
		});

		return saved;
	});

	return { shop: updated };
}

export async function signOutShopOwnerSessions(params: {
	shopId: string;
	reason: string;
	actorId: string;
	actorRole: AdminRoleKey;
	ip?: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const shop = await prisma.shop.findUnique({
		where: { id: params.shopId },
		select: { id: true },
	});

	if (!shop) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Shop not found.');
	}

	const revokedCount = await prisma.$transaction(async (tx) => {
		const res = await tx.session.updateMany({
			where: {
				owner: { shopId: shop.id },
				revokedAt: null,
			},
			data: { revokedAt: now },
		});

		await tx.auditEvent.create({
			data: {
				shopId: shop.id,
				actor: params.actorId,
				actorType: 'admin',
				action: 'ADMIN_OWNER_SESSIONS_REVOKED',
				targetId: shop.id,
				reason: params.reason,
				sensitive: true,
				ip: params.ip ?? null,
				metadata: {
					actorRole: params.actorRole,
					revokedSessionCount: res.count,
				},
			},
		});

		return res.count;
	});

	return { revokedSessionCount: revokedCount };
}

export async function searchAdminCustomers(params: {
	phone?: string;
	query?: string;
	reason: string;
	actorId: string;
	actorRole: AdminRoleKey;
	ip?: string;
	cursor?: string;
	limit?: number;
}) {
	const limit = Math.min(Math.max(params.limit ?? 25, 1), 100);
	const where: Prisma.CustomerWhereInput = {};

	if (params.phone) {
		const phoneVariants = expandPhoneSearchTokens(params.phone);
		const candidates =
			phoneVariants.length > 0 ? phoneVariants : [params.phone.trim()];
		where.OR = candidates.map((token) => ({
			phone: { contains: token },
		}));
	} else if (params.query) {
		const phoneVariants = expandPhoneSearchTokens(params.query);
		where.OR = [
			{ name: { contains: params.query, mode: 'insensitive' } },
			{ phone: { contains: params.query } },
			...phoneVariants.map((token) => ({ phone: { contains: token } })),
		];
	}

	const [rows] = await Promise.all([
		prisma.customer.findMany({
			where,
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			take: limit + 1,
			...(params.cursor
				? { cursor: { id: params.cursor }, skip: 1 }
				: {}),
			select: {
				id: true,
				shopId: true,
				name: true,
				phone: true,
				creditLimit: true,
				archivedAt: true,
				createdAt: true,
				shop: { select: { id: true, name: true, status: true } },
				entries: { select: { amount: true } },
			},
		}),
		prisma.auditEvent.create({
			data: {
				shopId: null,
				actor: params.actorId,
				actorType: 'admin',
				action: 'ADMIN_CUSTOMER_LOOKUP',
				reason: params.reason,
				sensitive: true,
				ip: params.ip ?? null,
				metadata: {
					actorRole: params.actorRole,
					phoneQuery: params.phone ? maskGhanaPhone(params.phone) : null,
					textQuery: params.query ?? null,
				},
			},
		}),
	]);

	const hasMore = rows.length > limit;
	const items = (hasMore ? rows.slice(0, limit) : rows).map((c) => ({
		id: c.id,
		shopId: c.shopId,
		shopName: c.shop.name,
		shopStatus: c.shop.status,
		name: c.name,
		phoneMasked: maskGhanaPhone(c.phone),
		creditLimitPesewas: c.creditLimit,
		balancePesewas: computeBalance(c.entries),
		archivedAt: c.archivedAt?.toISOString() ?? null,
		createdAt: c.createdAt.toISOString(),
	}));
	const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

	return { items, nextCursor };
}

export async function getAdminCustomerDetail(customerId: string) {
	const customer = await prisma.customer.findUnique({
		where: { id: customerId },
		select: {
			id: true,
			shopId: true,
			name: true,
			phone: true,
			creditLimit: true,
			archivedAt: true,
			anonymisedAt: true,
			lastReminderAt: true,
			createdAt: true,
			shop: { select: { id: true, name: true, status: true } },
			entries: {
				orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
				select: {
					id: true,
					type: true,
					amount: true,
					note: true,
					source: true,
					createdAt: true,
				},
			},
			_count: {
				select: { orders: true, payments: true, smsMessages: true },
			},
		},
	});

	if (!customer) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Customer not found.');
	}

	return {
		customer: {
			id: customer.id,
			shopId: customer.shopId,
			shop: customer.shop,
			name: customer.name,
			phoneMasked: maskGhanaPhone(customer.phone),
			creditLimitPesewas: customer.creditLimit,
			balancePesewas: computeBalance(customer.entries),
			archivedAt: customer.archivedAt?.toISOString() ?? null,
			anonymisedAt: customer.anonymisedAt?.toISOString() ?? null,
			lastReminderAt: customer.lastReminderAt?.toISOString() ?? null,
			createdAt: customer.createdAt.toISOString(),
			counts: customer._count,
			recentEntries: customer.entries.slice(0, 25).map((e) => ({
				id: e.id,
				type: e.type,
				amountPesewas: e.amount,
				note: e.note,
				source: e.source,
				createdAt: e.createdAt.toISOString(),
			})),
		},
	};
}

export async function revealAdminCustomerPhone(params: {
	customerId: string;
	reason: string;
	actorId: string;
	actorRole: AdminRoleKey;
	ip?: string;
}) {
	const customer = await prisma.customer.findUnique({
		where: { id: params.customerId },
		select: { id: true, shopId: true, name: true, phone: true },
	});

	if (!customer) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Customer not found.');
	}

	await prisma.auditEvent.create({
		data: {
			shopId: customer.shopId,
			actor: params.actorId,
			actorType: 'admin',
			action: 'ADMIN_CUSTOMER_PHONE_REVEALED',
			targetId: customer.id,
			reason: params.reason,
			sensitive: true,
			ip: params.ip ?? null,
			metadata: {
				actorRole: params.actorRole,
			},
		},
	});

	return {
		customerId: customer.id,
		phone: customer.phone,
	};
}

export async function listAdminTransactions(params: {
	type?: LedgerEntryType;
	shopId?: string;
	from?: string;
	to?: string;
	q?: string;
	cursor?: string;
	limit?: number;
}) {
	const limit = Math.min(Math.max(params.limit ?? 30, 1), 100);
	const where: Prisma.LedgerEntryWhereInput = {
		...(params.type ? { type: params.type } : {}),
		...(params.shopId ? { shopId: params.shopId } : {}),
		...(params.from || params.to
			? {
					createdAt: {
						...(params.from ? { gte: new Date(params.from) } : {}),
						...(params.to ? { lte: new Date(params.to) } : {}),
					},
				}
			: {}),
		...(params.q
			? {
					OR: [
						{ note: { contains: params.q, mode: 'insensitive' } },
						{
							customer: {
								name: { contains: params.q, mode: 'insensitive' },
							},
						},
						{
							shop: {
								name: { contains: params.q, mode: 'insensitive' },
							},
						},
					],
				}
			: {}),
	};

	const rows = await prisma.ledgerEntry.findMany({
		where,
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		take: limit + 1,
		...(params.cursor
			? { cursor: { id: params.cursor }, skip: 1 }
			: {}),
		select: {
			id: true,
			shopId: true,
			customerId: true,
			type: true,
			amount: true,
			note: true,
			source: true,
			reversesId: true,
			createdAt: true,
			shop: { select: { id: true, name: true } },
			customer: { select: { id: true, name: true, phone: true } },
		},
	});

	const hasMore = rows.length > limit;
	const items = (hasMore ? rows.slice(0, limit) : rows).map((e) => ({
		id: e.id,
		shopId: e.shopId,
		shopName: e.shop.name,
		customerId: e.customerId,
		customerName: e.customer.name,
		customerPhoneMasked: maskGhanaPhone(e.customer.phone),
		type: e.type,
		amountPesewas: e.amount,
		note: e.note,
		source: e.source,
		reversesId: e.reversesId,
		createdAt: e.createdAt.toISOString(),
	}));
	const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

	return { items, nextCursor };
}
