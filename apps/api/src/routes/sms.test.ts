import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { SESSION_COOKIE_NAME } from '@/services/session';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=sms-route-test-session-token`;

function mockUnlockedOwner(shopId = 'shop_1') {
	const now = new Date();
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_sms',
		ownerId: 'owner_1',
		tokenHash: 'hash',
		pinUnlockedAt: now,
		expiresAt: new Date(now.getTime() + 29 * 24 * 60 * 60 * 1000),
		revokedAt: null,
		userAgent: 'vitest',
		createdAt: now,
		owner: {
			id: 'owner_1',
			shopId,
			phone: '+233241234567',
			pinHash: '$argon2id$hash',
			pinFailedAttempts: 0,
			pinLockedUntil: null,
			lastSeenAt: now,
			createdAt: now,
			updatedAt: now,
			shop: {
				id: shopId,
				name: "Auntie Ama's Shop",
				area: 'Madina',
				kind: 'Provision Shop',
				momoNumber: '+233241234567',
				momoNetwork: 'MTN',
				language: 'en',
				voiceGuide: true,
				creditTermsDays: 30,
				closedAt: null,
			},
		},
	} as never);
	vi.spyOn(prisma.session, 'update').mockResolvedValue({} as never);
}

describe('/api/v1/customers/:id/remind, /reminders/bulk & /sms (M33)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('POST /customers/:id/remind queues REMINDER SMS and rejects a second reminder within 24h with 429 REMINDER_COOLDOWN', async () => {
		const now = new Date();

		// 1. First reminder succeeds
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.shop, 'findUnique').mockResolvedValueOnce({
			dailySmsCap: 100,
		} as never);
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce({
			id: 'c_1',
			name: 'Kofi Mechanic',
			phone: '+233245550001',
			lastReminderAt: null,
			archivedAt: null,
			anonymisedAt: null,
			entries: [{ amount: 15000 }],
		} as never);
		vi.spyOn(prisma.smsMessage, 'count').mockResolvedValueOnce(2);

		const smsCreate = vi.fn().mockResolvedValue({
			id: 'sms_rem_1',
			shopId: 'shop_1',
			customerId: 'c_1',
			kind: 'REMINDER',
			body: "Auntie Ama's Shop: a friendly reminder, you owe GH₵150.00.",
			status: 'QUEUED',
			sendAfter: now,
			createdAt: now,
		});
		const custUpdate = vi.fn().mockResolvedValue({ id: 'c_1' });

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				smsMessage: { create: smsCreate },
				customer: { update: custUpdate },
				auditEvent: { create: vi.fn().mockResolvedValue({ id: 'audit_1' }) },
			});
		});

		const res1 = await apiRequest()
			.post('/api/v1/customers/c_1/remind')
			.set('Cookie', VALID_COOKIE);

		expect(res1.status).toBe(201);
		expect(res1.body.sms.kind).toBe('REMINDER');
		expect(res1.body.sms.body.length).toBeLessThanOrEqual(160);
		expect(custUpdate).toHaveBeenCalledWith(
			expect.objectContaining({ where: { id: 'c_1' } }),
		);

		// 2. Second reminder within 24 hours -> 429 REMINDER_COOLDOWN
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.shop, 'findUnique').mockResolvedValueOnce({
			dailySmsCap: 100,
		} as never);
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce({
			id: 'c_1',
			name: 'Kofi Mechanic',
			phone: '+233245550001',
			lastReminderAt: new Date(Date.now() - 2 * 60 * 60 * 1000), // 2 hours ago
			archivedAt: null,
			anonymisedAt: null,
			entries: [{ amount: 15000 }],
		} as never);

		const res2 = await apiRequest()
			.post('/api/v1/customers/c_1/remind')
			.set('Cookie', VALID_COOKIE);

		expect(res2.status).toBe(429);
		expect(apiErrorResponseSchema.parse(res2.body).error.code).toBe(
			ERROR_CODES.REMINDER_COOLDOWN,
		);
	});

	it('POST /reminders/bulk supports preview mode and skips customers on 24h cooldown', async () => {
		mockUnlockedOwner('shop_1');
		const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
		const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);

		vi.spyOn(prisma.shop, 'findUnique').mockResolvedValueOnce({
			dailySmsCap: 100,
		} as never);
		vi.spyOn(prisma.customer, 'findMany').mockResolvedValueOnce([
			{
				id: 'c_eligible',
				name: 'Kofi Overdue',
				phone: '+233245550001',
				lastReminderAt: null,
				entries: [
					{
						id: 'e_1',
						type: 'CREDIT',
						amount: 10000,
						reversesId: null,
						createdAt: fortyDaysAgo,
					},
				],
			},
			{
				id: 'c_cooldown',
				name: 'Ama Cooldown',
				phone: '+233245550002',
				lastReminderAt: twoHoursAgo,
				entries: [
					{
						id: 'e_2',
						type: 'CREDIT',
						amount: 8000,
						reversesId: null,
						createdAt: fortyDaysAgo,
					},
				],
			},
		] as never);
		vi.spyOn(prisma.smsMessage, 'count').mockResolvedValueOnce(0);

		const resPreview = await apiRequest()
			.post('/api/v1/reminders/bulk')
			.set('Cookie', VALID_COOKIE)
			.send({ preview: true });

		expect(resPreview.status).toBe(200);
		expect(resPreview.body.preview).toBe(true);
		expect(resPreview.body.willSendCount).toBe(1);
		expect(resPreview.body.skippedCooldownCount).toBe(1);
		expect(resPreview.body.sampleMessages[0].customerId).toBe('c_eligible');
	});

	it('GET /sms lists delivery history and POST /sms/:id/retry requeues FAILED SMS', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date('2026-12-11T12:00:00.000Z');
		vi.spyOn(prisma.smsMessage, 'findMany').mockResolvedValueOnce([
			{
				id: 'sms_1',
				shopId: 'shop_1',
				customerId: 'c_1',
				toPhone: '+233245550001',
				kind: 'REMINDER',
				body: 'Reminder',
				status: 'FAILED',
				attempts: 3,
				lastError: 'Gateway timeout',
				sendAfter: now,
				sentAt: null,
				deliveredAt: null,
				createdAt: now,
			},
		] as never);

		const resList = await apiRequest()
			.get('/api/v1/sms?customerId=c_1')
			.set('Cookie', VALID_COOKIE);
		expect(resList.status).toBe(200);
		expect(resList.body.messages).toHaveLength(1);
		expect(resList.body.messages[0].status).toBe('FAILED');

		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.smsMessage, 'findFirst').mockResolvedValueOnce({
			id: 'sms_1',
			status: 'FAILED',
		} as never);
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				smsMessage: {
					update: vi.fn().mockResolvedValue({
						id: 'sms_1',
						shopId: 'shop_1',
						customerId: 'c_1',
						kind: 'REMINDER',
						status: 'QUEUED',
						attempts: 0,
						sendAfter: now,
					}),
				},
				auditEvent: { create: vi.fn().mockResolvedValue({ id: 'audit_r' }) },
			});
		});

		const resRetry = await apiRequest()
			.post('/api/v1/sms/sms_1/retry')
			.set('Cookie', VALID_COOKIE);
		expect(resRetry.status).toBe(200);
		expect(resRetry.body.sms.status).toBe('QUEUED');
		expect(resRetry.body.sms.attempts).toBe(0);
	});
});
