import { ERROR_CODES, type BulkRemindInput } from '@ka-book/shared';
import prisma from '@/db/prisma';
import ApiError from '@/utils/ApiError';
import {
	classifyCustomerStatus,
	computeBalance,
	findOldestUnpaidCreditDate,
} from '@/ledger';
import { computeReminderSendAfter, reminderTemplate } from '@/sms/templates';

export const REMINDER_COOLDOWN_MS = 24 * 60 * 60 * 1000;

function getGmtDayStart(now: Date): Date {
	return new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0),
	);
}

function isOnReminderCooldown(lastReminderAt: Date | null, now: Date): boolean {
	if (!lastReminderAt) return false;
	return now.getTime() - lastReminderAt.getTime() < REMINDER_COOLDOWN_MS;
}

export async function sendCustomerReminder(params: {
	shopId: string;
	shopName: string;
	dailySmsCap?: number;
	customerId: string;
	actorId: string;
	now?: Date;
}) {
	const {
		shopId,
		shopName,
		customerId,
		actorId,
		now = new Date(),
	} = params;
	const dailySmsCap =
		params.dailySmsCap ??
		(
			await prisma.shop.findUnique({
				where: { id: shopId },
				select: { dailySmsCap: true },
			})
		)?.dailySmsCap ??
		100;

	const customer = await prisma.customer.findFirst({
		where: { id: customerId, shopId },
		select: {
			id: true,
			name: true,
			phone: true,
			lastReminderAt: true,
			archivedAt: true,
			anonymisedAt: true,
			entries: {
				select: { amount: true },
			},
		},
	});

	if (!customer) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Customer not found.');
	}

	if (customer.archivedAt || customer.anonymisedAt) {
		throw new ApiError(
			409,
			ERROR_CODES.CUSTOMER_ARCHIVED,
			'Cannot send a reminder to an archived customer.',
		);
	}

	const balancePesewas = computeBalance(customer.entries);
	if (balancePesewas <= 0) {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'This customer does not owe a balance.',
		);
	}

	if (isOnReminderCooldown(customer.lastReminderAt, now)) {
		throw new ApiError(
			429,
			ERROR_CODES.REMINDER_COOLDOWN,
			'You can only remind the same customer once every 24 hours.',
		);
	}

	const dayStart = getGmtDayStart(now);
	const sentToday = await prisma.smsMessage.count({
		where: {
			shopId,
			createdAt: { gte: dayStart, lte: now },
		},
	});

	if (sentToday >= dailySmsCap) {
		throw new ApiError(
			429,
			ERROR_CODES.SMS_DAILY_CAP_REACHED,
			'Daily SMS limit reached for your shop. Try again tomorrow.',
		);
	}

	const sendAfter = computeReminderSendAfter(now);
	const body = reminderTemplate({
		shopName,
		balancePesewas,
	});

	const sms = await prisma.$transaction(async (tx) => {
		const createdSms = await tx.smsMessage.create({
			data: {
				shopId,
				customerId: customer.id,
				toPhone: customer.phone,
				kind: 'REMINDER',
				body,
				status: 'QUEUED',
				sendAfter,
			},
			select: {
				id: true,
				shopId: true,
				customerId: true,
				kind: true,
				body: true,
				status: true,
				sendAfter: true,
				createdAt: true,
			},
		});

		await tx.customer.update({
			where: { id: customer.id },
			data: { lastReminderAt: now },
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'REMINDER_QUEUED',
				targetId: customer.id,
				metadata: {
					smsId: createdSms.id,
					balancePesewas,
					sendAfter: sendAfter.toISOString(),
				},
			},
		});

		return createdSms;
	});

	return {
		sms: {
			...sms,
			sendAfter: sms.sendAfter.toISOString(),
			createdAt: sms.createdAt.toISOString(),
		},
		delayedByQuietHours: sendAfter.getTime() > now.getTime(),
	};
}

export async function sendBulkReminders(params: {
	shopId: string;
	shopName: string;
	creditTermsDays: number;
	dailySmsCap?: number;
	actorId: string;
	input: BulkRemindInput;
	now?: Date;
}) {
	const {
		shopId,
		shopName,
		creditTermsDays,
		actorId,
		input,
		now = new Date(),
	} = params;
	const dailySmsCap =
		params.dailySmsCap ??
		(
			await prisma.shop.findUnique({
				where: { id: shopId },
				select: { dailySmsCap: true },
			})
		)?.dailySmsCap ??
		100;

	const dayStart = getGmtDayStart(now);
	const [candidates, sentToday] = await Promise.all([
		prisma.customer.findMany({
			where: {
				shopId,
				archivedAt: null,
				anonymisedAt: null,
				...(input.customerIds && input.customerIds.length > 0
					? { id: { in: input.customerIds } }
					: {}),
			},
			select: {
				id: true,
				name: true,
				phone: true,
				lastReminderAt: true,
				entries: {
					select: {
						id: true,
						type: true,
						amount: true,
						reversesId: true,
						createdAt: true,
					},
					orderBy: { createdAt: 'asc' },
				},
			},
		}),
		prisma.smsMessage.count({
			where: {
				shopId,
				createdAt: { gte: dayStart, lte: now },
			},
		}),
	]);

	const eligible: Array<{
		id: string;
		name: string;
		phone: string;
		balancePesewas: number;
		body: string;
	}> = [];
	let skippedCooldownCount = 0;

	for (const customer of candidates) {
		const balancePesewas = computeBalance(customer.entries);
		if (balancePesewas <= 0) continue;

		// When customerIds is omitted, target overdue customers only
		if (!input.customerIds) {
			const oldestUnpaidAt = findOldestUnpaidCreditDate(customer.entries);
			const status = classifyCustomerStatus({
				balancePesewas,
				oldestUnpaidAt,
				creditTermsDays,
				now,
			});
			if (status !== 'overdue') continue;
		}

		if (isOnReminderCooldown(customer.lastReminderAt, now)) {
			skippedCooldownCount += 1;
			continue;
		}

		eligible.push({
			id: customer.id,
			name: customer.name,
			phone: customer.phone,
			balancePesewas,
			body: reminderTemplate({ shopName, balancePesewas }),
		});
	}

	const remainingCap = Math.max(0, dailySmsCap - sentToday);
	const toSend = eligible.slice(0, remainingCap);
	const skippedCapCount = Math.max(0, eligible.length - toSend.length);
	const sendAfter = computeReminderSendAfter(now);
	const delayedByQuietHours = sendAfter.getTime() > now.getTime();

	if (input.preview) {
		return {
			preview: true,
			willSendCount: toSend.length,
			skippedCooldownCount,
			skippedCapCount,
			sendAfter: sendAfter.toISOString(),
			delayedByQuietHours,
			sampleMessages: toSend.slice(0, 5).map((item) => ({
				customerId: item.id,
				customerName: item.name,
				balancePesewas: item.balancePesewas,
				body: item.body,
			})),
		};
	}

	if (toSend.length === 0) {
		return {
			preview: false,
			queuedCount: 0,
			skippedCooldownCount,
			skippedCapCount,
			sendAfter: sendAfter.toISOString(),
			delayedByQuietHours,
		};
	}

	await prisma.$transaction(async (tx) => {
		for (const item of toSend) {
			await tx.smsMessage.create({
				data: {
					shopId,
					customerId: item.id,
					toPhone: item.phone,
					kind: 'REMINDER',
					body: item.body,
					status: 'QUEUED',
					sendAfter,
				},
			});

			await tx.customer.update({
				where: { id: item.id },
				data: { lastReminderAt: now },
			});
		}

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'BULK_REMINDERS_QUEUED',
				metadata: {
					queuedCount: toSend.length,
					skippedCooldownCount,
					skippedCapCount,
					sendAfter: sendAfter.toISOString(),
				},
			},
		});
	});

	return {
		preview: false,
		queuedCount: toSend.length,
		skippedCooldownCount,
		skippedCapCount,
		sendAfter: sendAfter.toISOString(),
		delayedByQuietHours,
	};
}

export async function listShopSmsMessages(params: {
	shopId: string;
	customerId?: string;
	cursor?: string;
	limit?: number;
}) {
	const limit = params.limit ?? 30;
	const rows = await prisma.smsMessage.findMany({
		where: {
			shopId: params.shopId,
			...(params.customerId ? { customerId: params.customerId } : {}),
		},
		select: {
			id: true,
			shopId: true,
			customerId: true,
			toPhone: true,
			kind: true,
			body: true,
			status: true,
			attempts: true,
			lastError: true,
			sendAfter: true,
			sentAt: true,
			deliveredAt: true,
			createdAt: true,
		},
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		take: limit + 1,
		...(params.cursor ? { cursor: { id: params.cursor }, skip: 1 } : {}),
	});

	const hasMore = rows.length > limit;
	const sliced = hasMore ? rows.slice(0, limit) : rows;
	const nextCursor =
		hasMore && sliced.length > 0 ? sliced[sliced.length - 1].id : null;

	return {
		messages: sliced.map((m) => ({
			...m,
			sendAfter: m.sendAfter.toISOString(),
			sentAt: m.sentAt ? m.sentAt.toISOString() : null,
			deliveredAt: m.deliveredAt ? m.deliveredAt.toISOString() : null,
			createdAt: m.createdAt.toISOString(),
		})),
		nextCursor,
	};
}

export async function retryShopSmsMessage(params: {
	shopId: string;
	smsId: string;
	actorId: string;
	now?: Date;
}) {
	const { shopId, smsId, actorId, now = new Date() } = params;

	const existing = await prisma.smsMessage.findFirst({
		where: { id: smsId, shopId },
		select: { id: true, status: true },
	});

	if (!existing) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'SMS message not found.');
	}

	if (existing.status !== 'FAILED' && existing.status !== 'UNDELIVERED') {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'Only failed or undelivered SMS messages can be retried.',
		);
	}

	const updated = await prisma.$transaction(async (tx) => {
		const row = await tx.smsMessage.update({
			where: { id: existing.id },
			data: {
				status: 'QUEUED',
				attempts: 0,
				lastError: null,
				sendAfter: now,
			},
			select: {
				id: true,
				shopId: true,
				customerId: true,
				kind: true,
				status: true,
				attempts: true,
				sendAfter: true,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'SMS_RETRIED',
				targetId: existing.id,
			},
		});

		return row;
	});

	return {
		sms: {
			...updated,
			sendAfter: updated.sendAfter.toISOString(),
		},
	};
}
