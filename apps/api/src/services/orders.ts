import { randomUUID } from 'node:crypto';
import type { OrderStatus, Prisma } from '@prisma/client';
import {
	assertIntegerPesewas,
	ERROR_CODES,
	formatGhs,
	type CreateOrderInput,
	type ListOrdersQuery,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import ApiError from '@/utils/ApiError';
import { computeCreditLeft, toSignedAmount } from '@/ledger';

export interface OrderLineSnapshot {
	productId: string;
	name: string;
	unitPricePesewas: number;
	quantity: number;
	lineTotalPesewas: number;
}

export interface OrderPublicView {
	id: string;
	shopId: string;
	customerId: string;
	customer: {
		id: string;
		name: string;
		phone: string;
		creditLimit: number | null;
	};
	status: OrderStatus;
	lines: OrderLineSnapshot[];
	totalPesewas: number;
	declineReason: string | null;
	decidedAt: string | null;
	ledgerEntryId: string | null;
	createdAt: string;
	updatedAt: string;
}

const ORDER_PUBLIC_SELECT = {
	id: true,
	shopId: true,
	customerId: true,
	status: true,
	lines: true,
	total: true,
	declineReason: true,
	decidedAt: true,
	ledgerEntryId: true,
	createdAt: true,
	updatedAt: true,
	customer: {
		select: {
			id: true,
			name: true,
			phone: true,
			creditLimit: true,
		},
	},
} as const;

const QUERY_STATUS_MAP: Record<'new' | 'accepted' | 'declined', OrderStatus> = {
	new: 'NEW',
	accepted: 'ACCEPTED',
	declined: 'DECLINED',
};

/**
 * Validates snapshot order lines and returns their exact integer pesewas sum.
 * Used before writing a CREDIT entry on order acceptance so price drift or
 * malformed snapshots can never corrupt the ledger.
 */
export function computeOrderLinesTotal(rawLines: unknown): number {
	if (!Array.isArray(rawLines) || rawLines.length === 0) {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'Order has no valid line items.',
		);
	}

	let sum = 0;
	for (const raw of rawLines) {
		if (!raw || typeof raw !== 'object') {
			throw new ApiError(
				409,
				ERROR_CODES.CONFLICT,
				'Order line item is malformed.',
			);
		}
		const line = raw as Partial<OrderLineSnapshot>;
		const unitPrice = line.unitPricePesewas;
		const quantity = line.quantity;

		if (
			typeof unitPrice !== 'number' ||
			!Number.isSafeInteger(unitPrice) ||
			unitPrice <= 0 ||
			typeof quantity !== 'number' ||
			!Number.isSafeInteger(quantity) ||
			quantity <= 0
		) {
			throw new ApiError(
				409,
				ERROR_CODES.CONFLICT,
				'Order line item has invalid price or quantity.',
			);
		}

		const expectedLineTotal = unitPrice * quantity;
		if (
			line.lineTotalPesewas !== undefined &&
			line.lineTotalPesewas !== expectedLineTotal
		) {
			throw new ApiError(
				409,
				ERROR_CODES.CONFLICT,
				'Order line total does not match unit price × quantity.',
			);
		}
		sum += expectedLineTotal;
	}

	return assertIntegerPesewas(sum, 'orderTotalPesewas');
}

function toOrderPublicView(row: {
	id: string;
	shopId: string;
	customerId: string;
	status: OrderStatus;
	lines: unknown;
	total: number;
	declineReason: string | null;
	decidedAt: Date | null;
	ledgerEntryId: string | null;
	createdAt: Date;
	updatedAt: Date;
	customer: {
		id: string;
		name: string;
		phone: string;
		creditLimit: number | null;
	};
}): OrderPublicView {
	return {
		id: row.id,
		shopId: row.shopId,
		customerId: row.customerId,
		customer: row.customer,
		status: row.status,
		lines: Array.isArray(row.lines) ? (row.lines as OrderLineSnapshot[]) : [],
		totalPesewas: row.total,
		declineReason: row.declineReason,
		decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
		ledgerEntryId: row.ledgerEntryId,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

function buildOrderUpdateSms(params: {
	shopName: string;
	totalPesewas: number;
	decision: 'accepted' | 'declined';
	balancePesewas?: number;
	reason?: string;
}): string {
	const shop = params.shopName.trim() || 'Ka Book';
	const totalStr = formatGhs(params.totalPesewas).replace('GH₵ ', 'GH₵');

	if (params.decision === 'accepted') {
		const balStr =
			params.balancePesewas !== undefined
				? ` You now owe ${formatGhs(Math.max(0, params.balancePesewas)).replace('GH₵ ', 'GH₵')}.`
				: '';
		return `${shop}: your order of ${totalStr} was accepted.${balStr}`.slice(
			0,
			160,
		);
	}

	const suffix = params.reason ? ` (${params.reason.trim()})` : '';
	return `${shop}: your order of ${totalStr} was declined.${suffix}`.slice(
		0,
		160,
	);
}

/**
 * Creates a customer credit order, snapshotting active product names and unit
 * prices into `Order.lines` JSON so future product edits never alter past orders.
 * Reused by the Customer Portal (`M36`).
 */
export async function createCustomerCreditOrder(params: {
	shopId: string;
	customerId: string;
	input: CreateOrderInput;
}) {
	const { shopId, customerId, input } = params;
	const productIds = Array.from(new Set(input.lines.map((l) => l.productId)));

	const products = await prisma.product.findMany({
		where: {
			shopId,
			id: { in: productIds },
			active: true,
		},
		select: { id: true, name: true, price: true },
	});

	const productMap = new Map(products.map((p) => [p.id, p]));
	const snapshotLines: OrderLineSnapshot[] = [];

	for (const line of input.lines) {
		const product = productMap.get(line.productId);
		if (!product) {
			throw new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				'One or more selected products are no longer available.',
			);
		}
		snapshotLines.push({
			productId: product.id,
			name: product.name,
			unitPricePesewas: product.price,
			quantity: line.quantity,
			lineTotalPesewas: product.price * line.quantity,
		});
	}

	const totalPesewas = computeOrderLinesTotal(snapshotLines);

	const created = await prisma.order.create({
		data: {
			shopId,
			customerId,
			status: 'NEW',
			lines: snapshotLines as unknown as Prisma.InputJsonValue,
			total: totalPesewas,
		},
		select: ORDER_PUBLIC_SELECT,
	});

	return { order: toOrderPublicView(created) };
}

export async function listShopOrders(params: {
	shopId: string;
	query: ListOrdersQuery;
}): Promise<{ orders: OrderPublicView[]; nextCursor: string | null }> {
	const { shopId, query } = params;
	const limit = query.limit ?? 30;
	const statusFilter = query.status ? QUERY_STATUS_MAP[query.status] : undefined;

	const rows = await prisma.order.findMany({
		where: {
			shopId,
			...(statusFilter ? { status: statusFilter } : {}),
		},
		select: ORDER_PUBLIC_SELECT,
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		take: limit + 1,
		...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
	});

	const hasMore = rows.length > limit;
	const sliced = hasMore ? rows.slice(0, limit) : rows;
	const nextCursor =
		hasMore && sliced.length > 0 ? sliced[sliced.length - 1].id : null;

	return {
		orders: sliced.map(toOrderPublicView),
		nextCursor,
	};
}

export async function getShopOrderDetail(params: {
	shopId: string;
	orderId: string;
}) {
	const { shopId, orderId } = params;

	const order = await prisma.order.findFirst({
		where: { id: orderId, shopId },
		select: ORDER_PUBLIC_SELECT,
	});

	if (!order) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Order not found.');
	}

	const agg = await prisma.ledgerEntry.aggregate({
		where: { shopId, customerId: order.customerId },
		_sum: { amount: true },
	});

	const balancePesewas = agg._sum.amount ?? 0;
	const creditLeftPesewas = computeCreditLeft(
		order.customer.creditLimit,
		balancePesewas,
	);

	return {
		order: toOrderPublicView(order),
		customerBalancePesewas: balancePesewas,
		customerCreditLeftPesewas: creditLeftPesewas,
	};
}

export async function acceptShopOrder(params: {
	shopId: string;
	shopName: string;
	orderId: string;
	actorId: string;
	now?: Date;
}) {
	const { shopId, shopName, orderId, actorId, now = new Date() } = params;

	return prisma.$transaction(async (tx) => {
		const order = await tx.order.findFirst({
			where: { id: orderId, shopId },
			select: {
				id: true,
				shopId: true,
				customerId: true,
				status: true,
				lines: true,
				total: true,
				customer: {
					select: {
						id: true,
						name: true,
						phone: true,
						creditLimit: true,
						archivedAt: true,
						anonymisedAt: true,
					},
				},
			},
		});

		if (!order) {
			throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Order not found.');
		}

		if (order.status !== 'NEW') {
			throw new ApiError(
				409,
				ERROR_CODES.ORDER_ALREADY_DECIDED,
				'This order has already been decided.',
			);
		}

		if (order.customer.archivedAt || order.customer.anonymisedAt) {
			throw new ApiError(
				409,
				ERROR_CODES.CUSTOMER_ARCHIVED,
				'Cannot accept an order for an archived customer.',
			);
		}

		// Re-verify stored total equals exact sum of snapshot lines before touching ledger
		const verifiedTotal = computeOrderLinesTotal(order.lines);
		if (verifiedTotal !== order.total) {
			throw new ApiError(
				409,
				ERROR_CODES.CONFLICT,
				'Order total does not match its snapshot line items.',
			);
		}

		// Atomic status guard against concurrent double-accept
		const claimed = await tx.order.updateMany({
			where: { id: order.id, shopId, status: 'NEW' },
			data: { status: 'ACCEPTED', decidedAt: now },
		});

		if (claimed.count === 0) {
			throw new ApiError(
				409,
				ERROR_CODES.ORDER_ALREADY_DECIDED,
				'This order has already been decided.',
			);
		}

		const signedAmount = toSignedAmount('CREDIT', verifiedTotal);
		const entry = await tx.ledgerEntry.create({
			data: {
				shopId,
				customerId: order.customerId,
				type: 'CREDIT',
				amount: signedAmount,
				note: 'Credit order',
				items: order.lines as Prisma.InputJsonValue,
				clientId: randomUUID(),
				source: 'ORDER',
				createdBy: actorId,
			},
			select: {
				id: true,
				shopId: true,
				customerId: true,
				type: true,
				amount: true,
				note: true,
				items: true,
				clientId: true,
				source: true,
				createdBy: true,
				reversesId: true,
				createdAt: true,
			},
		});

		const updatedOrder = await tx.order.update({
			where: { id: order.id },
			data: { ledgerEntryId: entry.id },
			select: ORDER_PUBLIC_SELECT,
		});

		const agg = await tx.ledgerEntry.aggregate({
			where: { shopId, customerId: order.customerId },
			_sum: { amount: true },
		});
		const balancePesewas = agg._sum.amount ?? signedAmount;

		await tx.smsMessage.create({
			data: {
				shopId,
				customerId: order.customerId,
				toPhone: order.customer.phone,
				kind: 'ORDER_UPDATE',
				body: buildOrderUpdateSms({
					shopName,
					totalPesewas: verifiedTotal,
					decision: 'accepted',
					balancePesewas,
				}),
				status: 'QUEUED',
				sendAfter: now,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'ORDER_ACCEPTED',
				targetId: order.id,
				metadata: {
					ledgerEntryId: entry.id,
					customerId: order.customerId,
					totalPesewas: verifiedTotal,
				},
			},
		});

		return {
			order: toOrderPublicView(updatedOrder),
			entry,
			balancePesewas,
		};
	});
}

export async function declineShopOrder(params: {
	shopId: string;
	shopName: string;
	orderId: string;
	actorId: string;
	reason?: string;
	now?: Date;
}) {
	const { shopId, shopName, orderId, actorId, reason, now = new Date() } =
		params;

	return prisma.$transaction(async (tx) => {
		const order = await tx.order.findFirst({
			where: { id: orderId, shopId },
			select: {
				id: true,
				shopId: true,
				customerId: true,
				status: true,
				total: true,
				customer: {
					select: {
						phone: true,
					},
				},
			},
		});

		if (!order) {
			throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Order not found.');
		}

		if (order.status !== 'NEW') {
			throw new ApiError(
				409,
				ERROR_CODES.ORDER_ALREADY_DECIDED,
				'This order has already been decided.',
			);
		}

		const claimed = await tx.order.updateMany({
			where: { id: order.id, shopId, status: 'NEW' },
			data: {
				status: 'DECLINED',
				declineReason: reason ?? null,
				decidedAt: now,
			},
		});

		if (claimed.count === 0) {
			throw new ApiError(
				409,
				ERROR_CODES.ORDER_ALREADY_DECIDED,
				'This order has already been decided.',
			);
		}

		const updatedOrder = await tx.order.findUniqueOrThrow({
			where: { id: order.id },
			select: ORDER_PUBLIC_SELECT,
		});

		await tx.smsMessage.create({
			data: {
				shopId,
				customerId: order.customerId,
				toPhone: order.customer.phone,
				kind: 'ORDER_UPDATE',
				body: buildOrderUpdateSms({
					shopName,
					totalPesewas: order.total,
					decision: 'declined',
					reason,
				}),
				status: 'QUEUED',
				sendAfter: now,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'ORDER_DECLINED',
				targetId: order.id,
				metadata: {
					customerId: order.customerId,
					reason: reason ?? null,
				},
			},
		});

		return { order: toOrderPublicView(updatedOrder) };
	});
}
