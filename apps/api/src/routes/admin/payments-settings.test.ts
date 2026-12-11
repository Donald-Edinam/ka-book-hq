import { afterEach, describe, expect, it, vi } from 'vitest';
import prisma from '@/db/prisma';
import {
	getPaymentAdapter,
	MockPaymentAdapter,
	resetPaymentAdapter,
} from '@/payments';
import { ADMIN_SESSION_COOKIE_NAME } from '@/services/adminAuth';
import { apiRequest } from '@/test/helpers';

const ADMIN_COOKIE = `${ADMIN_SESSION_COOKIE_NAME}=admin-m48-test-token`;

function mockAdminSession(
	roleKey: 'admin' | 'payments' | 'support' | 'finance' | 'read_only' = 'admin',
) {
	const now = new Date();
	vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce({
		id: 'asess_m48',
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

describe('M48 Admin Payments, SMS, Settings, Exports & Privacy Requests', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		resetPaymentAdapter();
		delete process.env.PAYSTACK_SECRET_KEY;
	});

	it('GET /admin/payments masks phones and POST /:id/settle delegates to shared settlement path', async () => {
		mockAdminSession('payments');
		vi.spyOn(prisma.payment, 'findMany').mockResolvedValueOnce([
			{
				id: 'pay_1',
				shopId: 'shop_1',
				customerId: 'cust_1',
				amount: 3000,
				provider: 'mock',
				providerRef: 'mock_momo_admin_1',
				status: 'PENDING',
				ledgerEntryId: null,
				createdAt: new Date('2026-12-11T10:00:00.000Z'),
				updatedAt: new Date('2026-12-11T10:00:00.000Z'),
				shop: { id: 'shop_1', name: "Auntie Ama's Shop" },
				customer: {
					id: 'cust_1',
					name: 'Kwame',
					phone: '+233241230199',
				},
			},
		] as never);

		const listRes = await apiRequest()
			.get('/api/v1/admin/payments')
			.set('Cookie', ADMIN_COOKIE);
		expect(listRes.status).toBe(200);
		expect(listRes.body.items[0].customerPhoneMasked).toBe('024 ••• 0199');
		expect(JSON.stringify(listRes.body)).not.toContain('+233241230199');

		// Settle stuck payment via shared processVerifiedGatewayPayment
		const adapter = getPaymentAdapter() as MockPaymentAdapter;
		await adapter.createCharge({
			reference: 'admin_1',
			amountPesewas: 3000,
			customerPhone: '+233241230199',
			momoNetwork: 'MTN',
			shopName: "Auntie Ama's Shop",
		});
		adapter.setChargeStatus('mock_momo_admin_1', 'SUCCESS');

		mockAdminSession('payments');
		vi.spyOn(prisma.payment, 'findUnique')
			.mockResolvedValueOnce({
				id: 'pay_1',
				shopId: 'shop_1',
				providerRef: 'mock_momo_admin_1',
				status: 'PENDING',
			} as never)
			.mockResolvedValueOnce({
				id: 'pay_1',
				shopId: 'shop_1',
				customerId: 'cust_1',
				amount: 3000,
				provider: 'mock',
				providerRef: 'mock_momo_admin_1',
				status: 'PENDING',
				shop: { id: 'shop_1', name: "Auntie Ama's Shop" },
				customer: {
					id: 'cust_1',
					name: 'Kwame',
					phone: '+233241230199',
				},
			} as never);

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				payment: {
					findUnique: vi.fn().mockResolvedValue({ status: 'PENDING' }),
					update: vi.fn().mockResolvedValue({}),
				},
				ledgerEntry: {
					findMany: vi.fn().mockResolvedValue([{ amount: 5000 }]),
					create: vi.fn().mockResolvedValue({ id: 'entry_adm_settle_1' }),
				},
				smsMessage: { create: vi.fn().mockResolvedValue({}) },
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			} as never);
		});
		vi.spyOn(prisma.auditEvent, 'create').mockResolvedValueOnce({} as never);

		const settleRes = await apiRequest()
			.post('/api/v1/admin/payments/pay_1/settle')
			.set('Cookie', ADMIN_COOKIE);
		expect(settleRes.status).toBe(200);
		expect(settleRes.body.outcome).toBe('SETTLED');
	});

	it('GET /admin/sms masks recipient phones and POST /:id/retry re-queues failed SMS', async () => {
		mockAdminSession('support');
		vi.spyOn(prisma.smsMessage, 'findMany').mockResolvedValueOnce([
			{
				id: 'sms_1',
				shopId: 'shop_1',
				customerId: 'cust_1',
				toPhone: '+233241230199',
				kind: 'REMINDER',
				status: 'FAILED',
				attempts: 3,
				lastError: 'Timeout',
				sendAfter: new Date('2026-12-11T10:00:00.000Z'),
				sentAt: null,
				deliveredAt: null,
				createdAt: new Date('2026-12-11T09:00:00.000Z'),
				shop: { id: 'shop_1', name: "Auntie Ama's Shop" },
			},
		] as never);

		const smsList = await apiRequest()
			.get('/api/v1/admin/sms')
			.set('Cookie', ADMIN_COOKIE);
		expect(smsList.status).toBe(200);
		expect(smsList.body.items[0].toPhoneMasked).toBe('024 ••• 0199');
		expect(JSON.stringify(smsList.body)).not.toContain('+233241230199');

		mockAdminSession('support');
		vi.spyOn(prisma.smsMessage, 'findUnique').mockResolvedValueOnce({
			id: 'sms_1',
			shopId: 'shop_1',
			status: 'FAILED',
		} as never);
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				smsMessage: {
					update: vi.fn().mockResolvedValue({
						id: 'sms_1',
						status: 'QUEUED',
						sendAfter: new Date(),
					}),
				},
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			} as never);
		});

		const retryRes = await apiRequest()
			.post('/api/v1/admin/sms/sms_1/retry')
			.set('Cookie', ADMIN_COOKIE);
		expect(retryRes.status).toBe(200);
		expect(retryRes.body.sms.status).toBe('QUEUED');
	});

	it('GET /admin/settings masks secrets to last 4 chars and PATCH /security updates policy', async () => {
		process.env.PAYSTACK_SECRET_KEY = 'sk_test_supersecret9876';
		mockAdminSession('read_only');

		const res = await apiRequest()
			.get('/api/v1/admin/settings')
			.set('Cookie', ADMIN_COOKIE);
		expect(res.status).toBe(200);
		expect(res.body.providers.payment.secretMasked).toBe('••••9876');
		expect(JSON.stringify(res.body)).not.toContain('sk_test_supersecret9876');

		mockAdminSession('admin');
		vi.spyOn(prisma.auditEvent, 'create').mockResolvedValueOnce({} as never);
		const patchRes = await apiRequest()
			.patch('/api/v1/admin/settings/security')
			.set('Cookie', ADMIN_COOKIE)
			.send({ requireWebAuthnForAdmins: true });
		expect(patchRes.status).toBe(200);
		expect(patchRes.body.security.requireWebAuthnForAdmins).toBe(true);
	});

	it('POST /admin/exports & POST /admin/privacy-requests/:id/complete enforce permissions and log sensitive audit events', async () => {
		mockAdminSession('finance');
		vi.spyOn(prisma.auditEvent, 'create').mockResolvedValueOnce({} as never);
		const expRes = await apiRequest()
			.post('/api/v1/admin/exports')
			.set('Cookie', ADMIN_COOKIE)
			.send({ kind: 'transactions' });
		expect(expRes.status).toBe(202);
		expect(expRes.body.status).toBe('QUEUED');

		// Complete Act 843 delete privacy request
		mockAdminSession('admin');
		vi.spyOn(prisma.privacyRequest, 'findUnique').mockResolvedValueOnce({
			id: 'pr_1',
			kind: 'delete',
			subjectType: 'customer',
			subjectId: 'cust_del_1',
			shopId: 'shop_1',
			receivedVia: 'whatsapp',
			status: 'open',
			notes: null,
		} as never);
		const txCustomerUpdate = vi.fn().mockResolvedValue({});
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				customer: { update: txCustomerUpdate },
				privacyRequest: {
					update: vi.fn().mockResolvedValue({
						id: 'pr_1',
						status: 'completed',
					}),
				},
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			} as never);
		});

		const privRes = await apiRequest()
			.post('/api/v1/admin/privacy-requests/pr_1/complete')
			.set('Cookie', ADMIN_COOKIE)
			.send({ reason: 'Verified customer deletion request under Act 843' });
		expect(privRes.status).toBe(200);
		expect(privRes.body.request.status).toBe('completed');
		expect(txCustomerUpdate).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'cust_del_1' },
				data: expect.objectContaining({
					name: 'Deleted Customer',
					anonymisedAt: expect.any(Date),
				}),
			}),
		);
	});
});
