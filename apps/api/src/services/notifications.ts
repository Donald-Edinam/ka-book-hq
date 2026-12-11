import {
	ERROR_CODES,
	formatGhs,
	type MarkNotificationsReadInput,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import ApiError from '@/utils/ApiError';

export type NotificationType = 'NEW_ORDER' | 'MOMO_PAYMENT' | 'FAILED_SMS';

export interface NotificationItem {
	id: string;
	type: NotificationType;
	title: string;
	body: string;
	customerId: string | null;
	customerName: string | null;
	targetId: string;
	amountPesewas: number | null;
	createdAt: string;
	read: boolean;
}

const NOTIFICATION_LOOKBACK_DAYS = 30;
const PER_SOURCE_LIMIT = 20;
const AUDIT_ACTION_READ = 'NOTIFICATIONS_READ';

function parseReadAuditEvents(
	events: Array<{ at: Date; metadata: unknown }>,
): { readAllBeforeMs: number | null; readIds: Set<string> } {
	let readAllBeforeMs: number | null = null;
	const readIds = new Set<string>();

	for (const ev of events) {
		const meta =
			ev.metadata && typeof ev.metadata === 'object'
				? (ev.metadata as Record<string, unknown>)
				: null;

		if (meta?.all === true) {
			const cutoffMs =
				typeof meta.readUpTo === 'string'
					? Date.parse(meta.readUpTo)
					: ev.at.getTime();
			if (!Number.isNaN(cutoffMs)) {
				readAllBeforeMs =
					readAllBeforeMs === null
						? cutoffMs
						: Math.max(readAllBeforeMs, cutoffMs);
			}
		}

		if (Array.isArray(meta?.ids)) {
			for (const id of meta.ids) {
				if (typeof id === 'string' && id.length > 0) {
					readIds.add(id);
				}
			}
		}
	}

	return { readAllBeforeMs, readIds };
}

export async function listShopNotifications(params: {
	shopId: string;
	now?: Date;
}): Promise<{ notifications: NotificationItem[]; unreadCount: number }> {
	const { shopId, now = new Date() } = params;
	const lookbackStart = new Date(
		now.getTime() - NOTIFICATION_LOOKBACK_DAYS * 24 * 60 * 60 * 1000,
	);

	const [newOrders, confirmedPayments, failedSms, readEvents] =
		await Promise.all([
			prisma.order.findMany({
				where: { shopId, status: 'NEW' },
				select: {
					id: true,
					total: true,
					createdAt: true,
					customerId: true,
					customer: { select: { name: true } },
				},
				orderBy: { createdAt: 'desc' },
				take: PER_SOURCE_LIMIT,
			}),
			prisma.payment.findMany({
				where: {
					shopId,
					status: 'SUCCESS',
					createdAt: { gte: lookbackStart },
				},
				select: {
					id: true,
					amount: true,
					createdAt: true,
					customerId: true,
					customer: { select: { name: true } },
				},
				orderBy: { createdAt: 'desc' },
				take: PER_SOURCE_LIMIT,
			}),
			prisma.smsMessage.findMany({
				where: {
					shopId,
					status: { in: ['FAILED', 'UNDELIVERED'] },
					createdAt: { gte: lookbackStart },
				},
				select: {
					id: true,
					kind: true,
					toPhone: true,
					lastError: true,
					createdAt: true,
					customerId: true,
					customer: { select: { name: true } },
				},
				orderBy: { createdAt: 'desc' },
				take: PER_SOURCE_LIMIT,
			}),
			prisma.auditEvent.findMany({
				where: {
					shopId,
					action: AUDIT_ACTION_READ,
					at: { gte: lookbackStart },
				},
				select: { at: true, metadata: true },
				orderBy: { at: 'desc' },
				take: 100,
			}),
		]);

	const { readAllBeforeMs, readIds } = parseReadAuditEvents(readEvents);

	const isRead = (id: string, createdAt: Date): boolean =>
		readIds.has(id) ||
		(readAllBeforeMs !== null && createdAt.getTime() <= readAllBeforeMs);

	const items: NotificationItem[] = [];

	for (const order of newOrders) {
		const id = `order:${order.id}`;
		const customerName = order.customer?.name ?? 'Customer';
		items.push({
			id,
			type: 'NEW_ORDER',
			title: `New order from ${customerName}`,
			body: `Credit order for ${formatGhs(order.total)} is waiting for your approval.`,
			customerId: order.customerId,
			customerName,
			targetId: order.id,
			amountPesewas: order.total,
			createdAt: order.createdAt.toISOString(),
			read: isRead(id, order.createdAt),
		});
	}

	for (const payment of confirmedPayments) {
		const id = `payment:${payment.id}`;
		const customerName = payment.customer?.name ?? 'Customer';
		items.push({
			id,
			type: 'MOMO_PAYMENT',
			title: `MoMo received from ${customerName}`,
			body: `${formatGhs(payment.amount)} confirmed and added to your book.`,
			customerId: payment.customerId,
			customerName,
			targetId: payment.id,
			amountPesewas: payment.amount,
			createdAt: payment.createdAt.toISOString(),
			read: isRead(id, payment.createdAt),
		});
	}

	for (const sms of failedSms) {
		const id = `sms:${sms.id}`;
		const customerName = sms.customer?.name ?? null;
		const recipient = customerName ?? sms.toPhone;
		items.push({
			id,
			type: 'FAILED_SMS',
			title: `SMS failed to ${recipient}`,
			body: sms.lastError
				? `${sms.kind} message could not be delivered (${sms.lastError}).`
				: `${sms.kind} message could not be delivered. Tap to retry.`,
			customerId: sms.customerId,
			customerName,
			targetId: sms.id,
			amountPesewas: null,
			createdAt: sms.createdAt.toISOString(),
			read: isRead(id, sms.createdAt),
		});
	}

	items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

	const unreadCount = items.filter((item) => !item.read).length;

	return { notifications: items, unreadCount };
}

export async function markShopNotificationsRead(params: {
	shopId: string;
	actorId: string;
	input: MarkNotificationsReadInput;
	now?: Date;
}): Promise<{ markedAll: boolean; markedCount: number; readAt: string }> {
	const { shopId, actorId, input, now = new Date() } = params;
	const uniqueIds = Array.from(new Set(input.ids ?? []));
	const markAll = Boolean(input.all);

	if (!markAll && uniqueIds.length === 0) {
		throw new ApiError(
			400,
			ERROR_CODES.VALIDATION_ERROR,
			'Provide at least one notification id or set all to true.',
		);
	}

	await prisma.auditEvent.create({
		data: {
			shopId,
			actor: actorId,
			action: AUDIT_ACTION_READ,
			metadata: {
				all: markAll,
				ids: uniqueIds,
				readUpTo: now.toISOString(),
			},
		},
	});

	return {
		markedAll: markAll,
		markedCount: uniqueIds.length,
		readAt: now.toISOString(),
	};
}
