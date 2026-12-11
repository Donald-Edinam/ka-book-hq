import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { SESSION_COOKIE_NAME } from '@/services/session';
import { getGmtWeekStart } from '@/services/dashboard';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=dashboard-route-test-session-token`;
const DAY_MS = 24 * 60 * 60 * 1000;

function mockUnlockedOwner(shopId = 'shop_1', creditTermsDays = 30) {
	const now = new Date();
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_dash',
		ownerId: 'owner_1',
		tokenHash: 'hash',
		pinUnlockedAt: now,
		expiresAt: new Date(now.getTime() + 29 * DAY_MS),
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
				creditTermsDays,
				closedAt: null,
			},
		},
	} as never);
	vi.spyOn(prisma.session, 'update').mockResolvedValue({} as never);
}

describe('getGmtWeekStart', () => {
	it('computes Monday 00:00:00.000 UTC for both mid-week and Sunday dates', () => {
		// Friday 2026-12-11 -> Monday 2026-12-07
		expect(
			getGmtWeekStart(new Date('2026-12-11T15:30:00.000Z')).toISOString(),
		).toBe('2026-12-07T00:00:00.000Z');
		// Sunday 2026-12-13 -> Monday 2026-12-07
		expect(
			getGmtWeekStart(new Date('2026-12-13T23:59:59.000Z')).toISOString(),
		).toBe('2026-12-07T00:00:00.000Z');
		// Monday 2026-12-07 00:00 -> same Monday
		expect(
			getGmtWeekStart(new Date('2026-12-07T00:00:00.000Z')).toISOString(),
		).toBe('2026-12-07T00:00:00.000Z');
	});
});

describe('/api/v1/dashboard & /api/v1/notifications (Supertest)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('GET /dashboard sums positive active balances, excludes surplus netting, and nets paidThisWeek across cash/MoMo/reversals', async () => {
		mockUnlockedOwner('shop_1', 30);
		const now = new Date();
		const daysAgo = (d: number) => new Date(now.getTime() - d * DAY_MS);

		const customerFindMany = vi
			.spyOn(prisma.customer, 'findMany')
			.mockResolvedValueOnce([
				{
					id: 'c_overdue_big',
					shopId: 'shop_1',
					name: 'Kwame Overdue',
					phone: '+233240000001',
					creditLimit: 50000,
					lastReminderAt: null,
					archivedAt: null,
					createdAt: daysAgo(60),
					updatedAt: daysAgo(40),
					entries: [
						{
							id: 'e1',
							type: 'CREDIT',
							amount: 25000,
							reversesId: null,
							createdAt: daysAgo(40),
						},
					],
				},
				{
					id: 'c_overdue_small',
					shopId: 'shop_1',
					name: 'Abena Overdue',
					phone: '+233240000002',
					creditLimit: null,
					lastReminderAt: null,
					archivedAt: null,
					createdAt: daysAgo(50),
					updatedAt: daysAgo(35),
					entries: [
						{
							id: 'e2',
							type: 'CREDIT',
							amount: 10000,
							reversesId: null,
							createdAt: daysAgo(35),
						},
					],
				},
				{
					id: 'c_due_soon',
					shopId: 'shop_1',
					name: 'Yaw DueSoon',
					phone: '+233240000003',
					creditLimit: null,
					lastReminderAt: null,
					archivedAt: null,
					createdAt: daysAgo(25),
					updatedAt: daysAgo(20),
					entries: [
						{
							id: 'e3',
							type: 'CREDIT',
							amount: 12000,
							reversesId: null,
							createdAt: daysAgo(20), // due in 10 days -> due_soon
						},
					],
				},
				{
					id: 'c_surplus',
					shopId: 'shop_1',
					name: 'Esi Overpaid',
					phone: '+233240000004',
					creditLimit: null,
					lastReminderAt: null,
					archivedAt: null,
					createdAt: daysAgo(10),
					updatedAt: daysAgo(1),
					entries: [
						{
							id: 'e4',
							type: 'CREDIT',
							amount: 5000,
							reversesId: null,
							createdAt: daysAgo(5),
						},
						{
							id: 'e5',
							type: 'PAYMENT_CASH',
							amount: -8000, // -3000 surplus: MUST NOT reduce totalOwedPesewas
							reversesId: null,
							createdAt: daysAgo(1),
						},
					],
				},
			] as never);

		const entryFindMany = vi
			.spyOn(prisma.ledgerEntry, 'findMany')
			.mockResolvedValueOnce([
				{ type: 'PAYMENT_CASH', amount: -6000, reverses: null },
				{ type: 'PAYMENT_MOMO', amount: -9000, reverses: null },
				// Reversed cash payment: reduces weekly paid by 2000
				{
					type: 'REVERSAL',
					amount: 2000,
					reverses: { type: 'PAYMENT_CASH' },
				},
				// Reversed credit: MUST NOT inflate weekly paid
				{
					type: 'REVERSAL',
					amount: -4000,
					reverses: { type: 'CREDIT' },
				},
			] as never);

		const res = await apiRequest()
			.get('/api/v1/dashboard')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.dashboard).toMatchObject({
			totalOwedPesewas: 47000, // 25000 + 10000 + 12000 (surplus -3000 clamped to 0)
			overdueCount: 2,
			overdueTotalPesewas: 35000,
			dueSoonCount: 1,
			dueSoonTotalPesewas: 12000,
			paidThisWeekPesewas: 13000, // 6000 + 9000 - 2000 (credit reversal ignored)
			activeCustomerCount: 4,
		});
		expect(
			res.body.dashboard.overdueCustomers.map((c: { id: string }) => c.id),
		).toEqual(['c_overdue_big', 'c_overdue_small']);

		// Verify strict shopId scoping on both queries
		expect(customerFindMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { shopId: 'shop_1', archivedAt: null },
			}),
		);
		expect(entryFindMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: expect.objectContaining({ shopId: 'shop_1' }),
			}),
		);
	});

	it('GET /notifications aggregates NEW orders, MoMo payments, and failed SMS newest-first with read state', async () => {
		mockUnlockedOwner('shop_1');
		const t1 = new Date('2026-12-11T08:00:00.000Z');
		const t2 = new Date('2026-12-11T09:00:00.000Z');
		const t3 = new Date('2026-12-11T10:00:00.000Z');

		vi.spyOn(prisma.order, 'findMany').mockResolvedValueOnce([
			{
				id: 'ord_1',
				total: 7500,
				createdAt: t2,
				customerId: 'c_1',
				customer: { name: 'Kofi Mechanic' },
			},
		] as never);
		vi.spyOn(prisma.payment, 'findMany').mockResolvedValueOnce([
			{
				id: 'pay_1',
				amount: 12000,
				createdAt: t3,
				customerId: 'c_2',
				customer: { name: 'Ama Tailor' },
			},
		] as never);
		vi.spyOn(prisma.smsMessage, 'findMany').mockResolvedValueOnce([
			{
				id: 'sms_1',
				kind: 'CREDIT_RECEIPT',
				toPhone: '+233240000001',
				lastError: 'Provider timeout',
				createdAt: t1,
				customerId: 'c_1',
				customer: { name: 'Kofi Mechanic' },
			},
		] as never);
		// Mark sms:sms_1 as already read via AuditEvent
		vi.spyOn(prisma.auditEvent, 'findMany').mockResolvedValueOnce([
			{
				at: t2,
				metadata: { all: false, ids: ['sms:sms_1'] },
			},
		] as never);

		const res = await apiRequest()
			.get('/api/v1/notifications')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.unreadCount).toBe(2);
		expect(
			res.body.notifications.map((n: { id: string; read: boolean }) => ({
				id: n.id,
				read: n.read,
			})),
		).toEqual([
			{ id: 'payment:pay_1', read: false },
			{ id: 'order:ord_1', read: false },
			{ id: 'sms:sms_1', read: true },
		]);
	});

	it('GET /notifications marks all items up to readUpTo timestamp as read after all=true', async () => {
		mockUnlockedOwner('shop_1');
		const tOrder = new Date('2026-12-11T09:00:00.000Z');
		const tReadAll = new Date('2026-12-11T09:30:00.000Z');
		const tNewPayment = new Date('2026-12-11T10:00:00.000Z');

		vi.spyOn(prisma.order, 'findMany').mockResolvedValueOnce([
			{
				id: 'ord_old',
				total: 5000,
				createdAt: tOrder,
				customerId: 'c_1',
				customer: { name: 'Kofi' },
			},
		] as never);
		vi.spyOn(prisma.payment, 'findMany').mockResolvedValueOnce([
			{
				id: 'pay_new',
				amount: 3000,
				createdAt: tNewPayment,
				customerId: 'c_1',
				customer: { name: 'Kofi' },
			},
		] as never);
		vi.spyOn(prisma.smsMessage, 'findMany').mockResolvedValueOnce([] as never);
		vi.spyOn(prisma.auditEvent, 'findMany').mockResolvedValueOnce([
			{
				at: tReadAll,
				metadata: { all: true, ids: [], readUpTo: tReadAll.toISOString() },
			},
		] as never);

		const res = await apiRequest()
			.get('/api/v1/notifications')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.unreadCount).toBe(1);
		expect(res.body.notifications[0]).toMatchObject({
			id: 'payment:pay_new',
			read: false,
		});
		expect(res.body.notifications[1]).toMatchObject({
			id: 'order:ord_old',
			read: true,
		});
	});

	it('POST /notifications/read records read AuditEvent for specific IDs or all=true, and rejects empty payload', async () => {
		mockUnlockedOwner('shop_1');
		const auditCreate = vi
			.spyOn(prisma.auditEvent, 'create')
			.mockResolvedValue({ id: 'audit_read' } as never);

		const resIds = await apiRequest()
			.post('/api/v1/notifications/read')
			.set('Cookie', VALID_COOKIE)
			.send({ ids: ['order:ord_1', 'payment:pay_1'] });

		expect(resIds.status).toBe(200);
		expect(resIds.body.markedAll).toBe(false);
		expect(resIds.body.markedCount).toBe(2);
		expect(auditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					shopId: 'shop_1',
					actor: 'owner_1',
					action: 'NOTIFICATIONS_READ',
				}),
			}),
		);

		mockUnlockedOwner('shop_1');
		const resAll = await apiRequest()
			.post('/api/v1/notifications/read')
			.set('Cookie', VALID_COOKIE)
			.send({ all: true });
		expect(resAll.status).toBe(200);
		expect(resAll.body.markedAll).toBe(true);

		mockUnlockedOwner('shop_1');
		const resEmpty = await apiRequest()
			.post('/api/v1/notifications/read')
			.set('Cookie', VALID_COOKIE)
			.send({});
		expect(resEmpty.status).toBe(400);
		expect(apiErrorResponseSchema.parse(resEmpty.body).error.code).toBe(
			ERROR_CODES.VALIDATION_ERROR,
		);
	});
});
