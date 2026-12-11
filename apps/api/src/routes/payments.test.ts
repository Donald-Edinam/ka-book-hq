import { afterEach, describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { runPaymentReconciliation } from '@/jobs/reconciliation';
import {
	getPaymentAdapter,
	MOCK_PAYMENT_SIGNATURE_HEADER,
	MockPaymentAdapter,
	resetPaymentAdapter,
	signMockPaymentWebhook,
} from '@/payments';
import { initiateCustomerMomoPayment } from '@/services/payments';
import { SESSION_COOKIE_NAME } from '@/services/session';
import { apiRequest } from '@/test/helpers';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=payments-route-test-session`;

function mockUnlockedOwner(shopId = 'shop_1') {
	const now = new Date();
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_pay',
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

describe('M35 MoMo Payments, Signed Webhook & Reconciliation', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		resetPaymentAdapter();
	});

	it('initiateCustomerMomoPayment validates bounds (100 <= amount <= balance) and creates PENDING payment without touching ledger', async () => {
		// 1. Below minimum
		await expect(
			initiateCustomerMomoPayment({
				shopId: 'shop_1',
				customerId: 'cust_1',
				amountPesewas: 50,
			}),
		).rejects.toMatchObject({
			statusCode: 400,
			code: ERROR_CODES.VALIDATION_ERROR,
		});

		// 2. Exceeds balance
		vi.spyOn(prisma.shop, 'findUnique').mockResolvedValueOnce({
			id: 'shop_1',
			name: "Auntie Ama's Shop",
			closedAt: null,
		} as never);
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce({
			id: 'cust_1',
			name: 'Kwame Mensah',
			phone: '+233241111111',
			entries: [{ amount: 3000 }],
		} as never);

		await expect(
			initiateCustomerMomoPayment({
				shopId: 'shop_1',
				customerId: 'cust_1',
				amountPesewas: 5000,
			}),
		).rejects.toMatchObject({
			statusCode: 409,
			code: ERROR_CODES.CONFLICT,
		});

		// 3. Valid charge creates PENDING payment
		vi.spyOn(prisma.shop, 'findUnique').mockResolvedValueOnce({
			id: 'shop_1',
			name: "Auntie Ama's Shop",
			closedAt: null,
		} as never);
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce({
			id: 'cust_1',
			name: 'Kwame Mensah',
			phone: '+233241111111',
			entries: [{ amount: 5000 }],
		} as never);
		const createPaymentSpy = vi
			.spyOn(prisma.payment, 'create')
			.mockResolvedValueOnce({
				id: 'pay_1',
				shopId: 'shop_1',
				customerId: 'cust_1',
				amount: 2500,
				provider: 'mock',
				providerRef: 'kabook_temp_1',
				status: 'PENDING',
			} as never);
		const updatePaymentSpy = vi
			.spyOn(prisma.payment, 'update')
			.mockResolvedValueOnce({
				id: 'pay_1',
				shopId: 'shop_1',
				customerId: 'cust_1',
				amount: 2500,
				provider: 'mock',
				providerRef: 'mock_momo_kabook_temp_1',
				status: 'PENDING',
				createdAt: new Date(),
			} as never);
		const ledgerCreateSpy = vi.spyOn(prisma.ledgerEntry, 'create');

		const res = await initiateCustomerMomoPayment({
			shopId: 'shop_1',
			customerId: 'cust_1',
			amountPesewas: 2500,
		});

		expect(res.payment.status).toBe('PENDING');
		expect(res.payment.amount).toBe(2500);
		expect(res.instructions).toContain('MoMo PIN');
		expect(createPaymentSpy).toHaveBeenCalledTimes(1);
		expect(updatePaymentSpy).toHaveBeenCalledTimes(1);
		expect(ledgerCreateSpy).not.toHaveBeenCalled();
	});

	it('POST /webhooks/payments rejects invalid signature with 401', async () => {
		const rawBody = JSON.stringify({
			providerRef: 'mock_momo_ref_1',
			status: 'SUCCESS',
			amountPesewas: 2500,
			currency: 'GHS',
		});

		const res = await apiRequest()
			.post('/api/v1/webhooks/payments')
			.set('Content-Type', 'application/json')
			.set(MOCK_PAYMENT_SIGNATURE_HEADER, 'bad-signature')
			.send(rawBody);

		expect(res.status).toBe(401);
	});

	it('POST /webhooks/payments settles SUCCESS payment atomically (PAYMENT_MOMO + PAYMENT_RECEIPT SMS) and is idempotent on duplicate', async () => {
		const rawBody = JSON.stringify({
			providerRef: 'mock_momo_ref_1',
			status: 'SUCCESS',
			amountPesewas: 2500,
			currency: 'GHS',
		});
		const signature = signMockPaymentWebhook(rawBody);

		vi.spyOn(prisma.payment, 'findUnique').mockResolvedValueOnce({
			id: 'pay_1',
			shopId: 'shop_1',
			customerId: 'cust_1',
			amount: 2500,
			provider: 'mock',
			providerRef: 'mock_momo_ref_1',
			status: 'PENDING',
			shop: { id: 'shop_1', name: "Auntie Ama's Shop" },
			customer: {
				id: 'cust_1',
				name: 'Kwame Mensah',
				phone: '+233241111111',
			},
		} as never);

		const txPaymentUpdate = vi.fn().mockResolvedValue({});
		const txLedgerCreate = vi.fn().mockResolvedValue({ id: 'entry_momo_1' });
		const txSmsCreate = vi.fn().mockResolvedValue({ id: 'sms_receipt_1' });
		const txAuditCreate = vi.fn().mockResolvedValue({});

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				payment: {
					findUnique: vi.fn().mockResolvedValue({ status: 'PENDING' }),
					update: txPaymentUpdate,
				},
				ledgerEntry: {
					findMany: vi.fn().mockResolvedValue([{ amount: 5000 }]),
					create: txLedgerCreate,
				},
				smsMessage: {
					create: txSmsCreate,
				},
				auditEvent: {
					create: txAuditCreate,
				},
			} as never);
		});

		const res = await apiRequest()
			.post('/api/v1/webhooks/payments')
			.set('Content-Type', 'application/json')
			.set(MOCK_PAYMENT_SIGNATURE_HEADER, signature)
			.send(rawBody);

		expect(res.status).toBe(200);
		expect(res.body).toEqual({
			received: true,
			outcome: 'SETTLED',
			paymentId: 'pay_1',
		});

		expect(txLedgerCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					shopId: 'shop_1',
					customerId: 'cust_1',
					type: 'PAYMENT_MOMO',
					amount: -2500,
					source: 'MOMO_WEBHOOK',
					clientId: 'momo:pay_1',
				}),
			}),
		);
		expect(txPaymentUpdate).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'pay_1' },
				data: expect.objectContaining({
					status: 'SUCCESS',
					ledgerEntryId: 'entry_momo_1',
				}),
			}),
		);
		expect(txSmsCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					shopId: 'shop_1',
					customerId: 'cust_1',
					kind: 'PAYMENT_RECEIPT',
					status: 'QUEUED',
				}),
			}),
		);
		expect(txAuditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					action: 'PAYMENT_MOMO_SETTLED',
					targetId: 'pay_1',
				}),
			}),
		);

		// Duplicate webhook returns 200 ALREADY_SETTLED without touching ledger
		vi.spyOn(prisma.payment, 'findUnique').mockResolvedValueOnce({
			id: 'pay_1',
			shopId: 'shop_1',
			customerId: 'cust_1',
			amount: 2500,
			provider: 'mock',
			providerRef: 'mock_momo_ref_1',
			status: 'SUCCESS',
			shop: { id: 'shop_1', name: "Auntie Ama's Shop" },
			customer: {
				id: 'cust_1',
				name: 'Kwame Mensah',
				phone: '+233241111111',
			},
		} as never);
		const txSpy = vi.spyOn(prisma, '$transaction');

		const dupRes = await apiRequest()
			.post('/api/v1/webhooks/payments')
			.set('Content-Type', 'application/json')
			.set(MOCK_PAYMENT_SIGNATURE_HEADER, signature)
			.send(rawBody);

		expect(dupRes.status).toBe(200);
		expect(dupRes.body).toEqual({
			received: true,
			outcome: 'ALREADY_SETTLED',
			paymentId: 'pay_1',
		});
		expect(txSpy).not.toHaveBeenCalled();
	});

	it('POST /webhooks/payments marks REVIEW_REQUIRED and skips ledger on amount mismatch', async () => {
		const rawBody = JSON.stringify({
			providerRef: 'mock_momo_ref_tampered',
			status: 'SUCCESS',
			amountPesewas: 100,
			currency: 'GHS',
		});
		const signature = signMockPaymentWebhook(rawBody);

		vi.spyOn(prisma.payment, 'findUnique').mockResolvedValueOnce({
			id: 'pay_tamper',
			shopId: 'shop_1',
			customerId: 'cust_1',
			amount: 2500,
			provider: 'mock',
			providerRef: 'mock_momo_ref_tampered',
			status: 'PENDING',
			shop: { id: 'shop_1', name: "Auntie Ama's Shop" },
			customer: {
				id: 'cust_1',
				name: 'Kwame Mensah',
				phone: '+233241111111',
			},
		} as never);

		const txPaymentUpdate = vi.fn().mockResolvedValue({});
		const txLedgerCreate = vi.fn();
		const txAuditCreate = vi.fn().mockResolvedValue({});

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				payment: { update: txPaymentUpdate },
				ledgerEntry: { create: txLedgerCreate },
				auditEvent: { create: txAuditCreate },
			} as never);
		});

		const res = await apiRequest()
			.post('/api/v1/webhooks/payments')
			.set('Content-Type', 'application/json')
			.set(MOCK_PAYMENT_SIGNATURE_HEADER, signature)
			.send(rawBody);

		expect(res.status).toBe(200);
		expect(res.body).toEqual({
			received: true,
			outcome: 'REVIEW_REQUIRED',
			paymentId: 'pay_tamper',
		});
		expect(txPaymentUpdate).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'pay_tamper' },
				data: expect.objectContaining({ status: 'REVIEW_REQUIRED' }),
			}),
		);
		expect(txLedgerCreate).not.toHaveBeenCalled();
		expect(txAuditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					action: 'PAYMENT_AMOUNT_MISMATCH',
				}),
			}),
		);
	});

	it('GET /payments requires auth and lists shop payments', async () => {
		const unauth = await apiRequest().get('/api/v1/payments');
		expect(unauth.status).toBe(401);

		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.payment, 'findMany').mockResolvedValueOnce([
			{
				id: 'pay_1',
				shopId: 'shop_1',
				customerId: 'cust_1',
				amount: 2500,
				provider: 'mock',
				providerRef: 'mock_momo_ref_1',
				status: 'SUCCESS',
				ledgerEntryId: 'entry_1',
				createdAt: new Date(),
				updatedAt: new Date(),
				customer: {
					id: 'cust_1',
					name: 'Kwame Mensah',
					phone: '+233241111111',
				},
			},
		] as never);

		const res = await apiRequest()
			.get('/api/v1/payments?status=SUCCESS&limit=10')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.items).toHaveLength(1);
		expect(res.body.items[0].id).toBe('pay_1');
		expect(res.body.nextCursor).toBeNull();
	});

	it('runPaymentReconciliation checks PENDING payments older than 30m and settles confirmed ones', async () => {
		const now = new Date('2026-12-11T12:00:00.000Z');
		const adapter = getPaymentAdapter() as MockPaymentAdapter;
		await adapter.createCharge({
			reference: 'reconcile_1',
			amountPesewas: 1500,
			customerPhone: '+233241111111',
			momoNetwork: 'MTN',
			shopName: "Auntie Ama's Shop",
		});
		adapter.setChargeStatus('mock_momo_reconcile_1', 'SUCCESS');

		vi.spyOn(prisma.payment, 'findMany').mockResolvedValueOnce([
			{
				id: 'pay_stale_1',
				providerRef: 'mock_momo_reconcile_1',
			},
		] as never);

		vi.spyOn(prisma.payment, 'findUnique').mockResolvedValueOnce({
			id: 'pay_stale_1',
			shopId: 'shop_1',
			customerId: 'cust_1',
			amount: 1500,
			provider: 'mock',
			providerRef: 'mock_momo_reconcile_1',
			status: 'PENDING',
			shop: { id: 'shop_1', name: "Auntie Ama's Shop" },
			customer: {
				id: 'cust_1',
				name: 'Kwame Mensah',
				phone: '+233241111111',
			},
		} as never);

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				payment: {
					findUnique: vi.fn().mockResolvedValue({ status: 'PENDING' }),
					update: vi.fn().mockResolvedValue({}),
				},
				ledgerEntry: {
					findMany: vi.fn().mockResolvedValue([{ amount: 3000 }]),
					create: vi.fn().mockResolvedValue({ id: 'entry_rec_1' }),
				},
				smsMessage: { create: vi.fn().mockResolvedValue({}) },
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			} as never);
		});

		const summary = await runPaymentReconciliation({ now });

		expect(summary).toEqual({
			checked: 1,
			settled: 1,
			failed: 0,
			expired: 0,
			reviewRequired: 0,
			stillPending: 0,
			errors: 0,
		});
	});
});
