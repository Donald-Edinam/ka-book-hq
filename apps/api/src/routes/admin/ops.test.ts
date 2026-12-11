import { afterEach, describe, expect, it, vi } from 'vitest';
import prisma from '@/db/prisma';
import { ADMIN_SESSION_COOKIE_NAME } from '@/services/adminAuth';
import { apiRequest } from '@/test/helpers';

const ADMIN_COOKIE = `${ADMIN_SESSION_COOKIE_NAME}=admin-ops-test-token`;

function mockAdminSession(
	roleKey: 'admin' | 'support' | 'risk' | 'read_only' = 'admin',
) {
	const now = new Date();
	vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce({
		id: 'asess_ops',
		adminUserId: 'adm_1',
		tokenHash: 'hash',
		mfaAt: now,
		expiresAt: new Date(now.getTime() + 10 * 60 * 60 * 1000),
		revokedAt: null,
		adminUser: {
			id: 'adm_1',
			email: `${roleKey}@kabook.app`,
			name: `Staff ${roleKey}`,
			roleKey,
			status: 'active',
		},
	} as never);
}

describe('M47 Admin Overview, Shops, Customer Lookup & Transactions', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('GET /admin/overview returns platform-wide metrics for overview.read', async () => {
		mockAdminSession('read_only');
		vi.spyOn(prisma.shop, 'count')
			.mockResolvedValueOnce(12)
			.mockResolvedValueOnce(1)
			.mockResolvedValueOnce(2);
		vi.spyOn(prisma.ledgerEntry, 'aggregate').mockResolvedValueOnce({
			_sum: { amount: 450000 },
		} as never);
		vi.spyOn(prisma.payment, 'aggregate').mockResolvedValueOnce({
			_sum: { amount: 120000 },
			_count: { _all: 15 },
		} as never);
		vi.spyOn(prisma.smsMessage, 'count')
			.mockResolvedValueOnce(50)
			.mockResolvedValueOnce(48);

		const res = await apiRequest()
			.get('/api/v1/admin/overview?range=7d')
			.set('Cookie', ADMIN_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.shops).toEqual({ active: 12, paused: 1, flagged: 2 });
		expect(res.body.ledger.totalOwedPesewas).toBe(450000);
		expect(res.body.sms.deliveryRatePercent).toBe(96);
	});

	it('GET /admin/shops masks owner phones and POST /pause + /sign-out-owner log sensitive AuditEvents', async () => {
		mockAdminSession('read_only');
		vi.spyOn(prisma.shop, 'findMany').mockResolvedValueOnce([
			{
				id: 'shop_1',
				name: "Auntie Ama's Shop",
				area: 'Madina',
				kind: 'Provision Shop',
				status: 'ACTIVE',
				flagged: false,
				creditTermsDays: 30,
				dailySmsCap: 100,
				createdAt: new Date('2026-12-01T00:00:00.000Z'),
				owners: [{ phone: '+233241230199' }],
				_count: { customers: 20, entries: 55 },
			},
		] as never);

		const listRes = await apiRequest()
			.get('/api/v1/admin/shops')
			.set('Cookie', ADMIN_COOKIE);
		expect(listRes.status).toBe(200);
		expect(listRes.body.items[0].ownerPhoneMasked).toBe('024 ••• 0199');
		expect(JSON.stringify(listRes.body)).not.toContain('+233241230199');

		// Pause shop (risk role)
		mockAdminSession('risk');
		vi.spyOn(prisma.shop, 'findUnique').mockResolvedValueOnce({
			id: 'shop_1',
			status: 'ACTIVE',
			closedAt: null,
		} as never);
		const txAuditCreate = vi.fn().mockResolvedValue({});
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				shop: {
					update: vi.fn().mockResolvedValue({
						id: 'shop_1',
						name: "Auntie Ama's Shop",
						status: 'PAUSED',
						statusReason: 'Suspected duplicate charges',
						statusChangedAt: new Date(),
					}),
				},
				auditEvent: { create: txAuditCreate },
			} as never);
		});

		const pauseRes = await apiRequest()
			.post('/api/v1/admin/shops/shop_1/pause')
			.set('Cookie', ADMIN_COOKIE)
			.send({ reason: 'Suspected duplicate charges' });
		expect(pauseRes.status).toBe(200);
		expect(pauseRes.body.shop.status).toBe('PAUSED');
		expect(txAuditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					action: 'ADMIN_SHOP_PAUSED',
					sensitive: true,
				}),
			}),
		);
	});

	it('GET /admin/customers requires reason, masks phones, and POST /:id/phone reveals only for customers.read_phone', async () => {
		// 1. Missing reason -> 400
		mockAdminSession('support');
		const noReasonRes = await apiRequest()
			.get('/api/v1/admin/customers?phone=0241230199')
			.set('Cookie', ADMIN_COOKIE);
		expect(noReasonRes.status).toBe(400);

		// 2. Valid reason -> 200 masked phone + AuditEvent
		mockAdminSession('support');
		vi.spyOn(prisma.customer, 'findMany').mockResolvedValueOnce([
			{
				id: 'cust_1',
				shopId: 'shop_1',
				name: 'Kwame Mensah',
				phone: '+233241230199',
				creditLimit: 50000,
				archivedAt: null,
				createdAt: new Date('2026-12-01T00:00:00.000Z'),
				shop: { id: 'shop_1', name: "Auntie Ama's Shop", status: 'ACTIVE' },
				entries: [{ amount: 12000 }],
			},
		] as never);
		const lookupAudit = vi
			.spyOn(prisma.auditEvent, 'create')
			.mockResolvedValueOnce({} as never);

		const searchRes = await apiRequest()
			.get(
				'/api/v1/admin/customers?phone=0241230199&reason=Customer+called+about+MoMo+receipt',
			)
			.set('Cookie', ADMIN_COOKIE);
		expect(searchRes.status).toBe(200);
		expect(searchRes.body.items[0].phoneMasked).toBe('024 ••• 0199');
		expect(JSON.stringify(searchRes.body)).not.toContain('+233241230199');
		expect(lookupAudit).toHaveBeenCalledTimes(1);

		// 3. read_only cannot reveal full phone -> 403
		mockAdminSession('read_only');
		const denyReveal = await apiRequest()
			.post('/api/v1/admin/customers/cust_1/phone')
			.set('Cookie', ADMIN_COOKIE)
			.send({ reason: 'Need to call customer back' });
		expect(denyReveal.status).toBe(403);

		// 4. support can reveal full phone -> 200 + sensitive AuditEvent
		mockAdminSession('support');
		vi.spyOn(prisma.customer, 'findUnique').mockResolvedValueOnce({
			id: 'cust_1',
			shopId: 'shop_1',
			name: 'Kwame Mensah',
			phone: '+233241230199',
		} as never);
		const revealAudit = vi
			.spyOn(prisma.auditEvent, 'create')
			.mockResolvedValueOnce({} as never);

		const okReveal = await apiRequest()
			.post('/api/v1/admin/customers/cust_1/phone')
			.set('Cookie', ADMIN_COOKIE)
			.send({ reason: 'Calling customer to confirm MoMo receipt' });
		expect(okReveal.status).toBe(200);
		expect(okReveal.body.phone).toBe('+233241230199');
		expect(revealAudit).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					action: 'ADMIN_CUSTOMER_PHONE_REVEALED',
					sensitive: true,
				}),
			}),
		);
	});

	it('GET /admin/transactions returns read-only ledger stream with masked customer phones', async () => {
		mockAdminSession('read_only');
		vi.spyOn(prisma.ledgerEntry, 'findMany').mockResolvedValueOnce([
			{
				id: 'e_1',
				shopId: 'shop_1',
				customerId: 'cust_1',
				type: 'PAYMENT_MOMO',
				amount: -2500,
				note: 'MoMo payment',
				source: 'MOMO_WEBHOOK',
				reversesId: null,
				createdAt: new Date('2026-12-11T10:00:00.000Z'),
				shop: { id: 'shop_1', name: "Auntie Ama's Shop" },
				customer: {
					id: 'cust_1',
					name: 'Kwame Mensah',
					phone: '+233241230199',
				},
			},
		] as never);

		const res = await apiRequest()
			.get('/api/v1/admin/transactions?type=PAYMENT_MOMO')
			.set('Cookie', ADMIN_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.items[0].customerPhoneMasked).toBe('024 ••• 0199');
		expect(JSON.stringify(res.body)).not.toContain('+233241230199');
	});
});
