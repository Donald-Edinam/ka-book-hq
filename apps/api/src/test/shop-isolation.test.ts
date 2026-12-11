import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { hashOtp } from '@/services/otp';
import { SESSION_COOKIE_NAME } from '@/services/session';
import { escapeCsvText } from '@/services/exportCsv';

const OWNER_A_COOKIE = `${SESSION_COOKIE_NAME}=owner-a-session-token-for-isolation-tests`;

function mockOwnerASession(options: { shopClosedAt?: Date | null } = {}) {
	const now = new Date();
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_a',
		ownerId: 'owner_a',
		tokenHash: 'hash_a',
		pinUnlockedAt: now,
		expiresAt: new Date(now.getTime() + 29 * 24 * 60 * 60 * 1000),
		revokedAt: null,
		userAgent: 'vitest',
		createdAt: now,
		owner: {
			id: 'owner_a',
			shopId: 'shop_a',
			phone: '+233241000001',
			pinHash: '$argon2id$hash',
			pinFailedAttempts: 0,
			pinLockedUntil: null,
			lastSeenAt: now,
			createdAt: now,
			updatedAt: now,
			shop: {
				id: 'shop_a',
				name: 'Shop A',
				area: 'Madina',
				kind: 'Provision Shop',
				momoNumber: '+233241000001',
				momoNetwork: 'MTN',
				language: 'en',
				voiceGuide: true,
				creditTermsDays: 30,
				closedAt: options.shopClosedAt ?? null,
			},
		},
	} as never);
	vi.spyOn(prisma.session, 'update').mockResolvedValue({} as never);
}

describe('CSV export escaping & formula-injection protection', () => {
	it('neutralizes leading =, +, -, @ formula triggers and quotes commas/quotes', () => {
		expect(escapeCsvText('=CMD|" /C calc"!A0')).toBe('"\'=CMD|"" /C calc""!A0"');
		expect(escapeCsvText('+HYPERLINK("http://evil")')).toBe(
			'"\'+HYPERLINK(""http://evil"")"',
		);
		expect(escapeCsvText('-1+1')).toBe("'-1+1");
		expect(escapeCsvText('@SUM(A1:A10)')).toBe("'@SUM(A1:A10)");
		expect(escapeCsvText('Rice, Sugar')).toBe('"Rice, Sugar"');
		expect(escapeCsvText('Kofi Boateng')).toBe('Kofi Boateng');
	});
});

describe('GET /api/v1/shop/export & DELETE /api/v1/shop', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('exports CSV scoped strictly to session shopId with formula sanitization', async () => {
		mockOwnerASession();

		const findMany = vi
			.spyOn(prisma.ledgerEntry, 'findMany')
			.mockResolvedValueOnce([
				{
					id: 'entry_1',
					createdAt: new Date('2026-06-01T10:00:00.000Z'),
					type: 'CREDIT',
					amount: 12500,
					source: 'OWNER',
					note: '=SUM(A1:A2), rice',
					reversesId: null,
					customer: { name: 'Kofi, Mechanic', phone: '+233241234567' },
				},
			] as never);
		vi.spyOn(prisma.auditEvent, 'create').mockResolvedValueOnce({} as never);

		const res = await apiRequest()
			.get('/api/v1/shop/export?shopId=shop_b')
			.set('Cookie', OWNER_A_COOKIE);

		expect(res.status).toBe(200);
		expect(res.headers['content-type']).toContain('text/csv');
		expect(res.headers['content-disposition']).toContain('ka-book-export.csv');
		// Strictly queries shop_a despite spoofed ?shopId=shop_b
		expect(findMany).toHaveBeenCalledWith(
			expect.objectContaining({ where: { shopId: 'shop_a' } }),
		);
		expect(res.text).toContain('Date,Customer Name,Customer Phone,Entry Type');
		expect(res.text).toContain('"Kofi, Mechanic"');
		expect(res.text).toContain("'+233241234567");
		expect(res.text).toContain('"\'=SUM(A1:A2), rice"');
		expect(res.text).toContain('GH₵ 125.00');
	});

	it('DELETE /shop fails without a valid fresh OTP', async () => {
		mockOwnerASession();
		vi.spyOn(prisma.otpCode, 'findFirst').mockResolvedValueOnce(null);

		const res = await apiRequest()
			.delete('/api/v1/shop')
			.set('Cookie', OWNER_A_COOKIE)
			.send({ code: '123456' });

		expect(res.status).toBe(400);
		expect(apiErrorResponseSchema.parse(res.body).error.code).toBe(
			ERROR_CODES.INVALID_OTP,
		);
	});

	it('DELETE /shop closes only session shop, revokes all sessions, and clears cookie with valid OTP', async () => {
		mockOwnerASession();
		const phone = '+233241000001';
		const code = '909090';

		vi.spyOn(prisma.otpCode, 'findFirst').mockResolvedValueOnce({
			id: 'otp_close',
			phone,
			codeHash: hashOtp(phone, code),
			expiresAt: new Date(Date.now() + 300_000),
			attempts: 0,
			consumedAt: null,
			createdAt: new Date(),
		});
		vi.spyOn(prisma.otpCode, 'update').mockResolvedValueOnce({} as never);

		const shopUpdate = vi.fn().mockResolvedValue({});
		const revokeAll = vi.fn().mockResolvedValue({ count: 2 });
		const auditCreate = vi.fn().mockResolvedValue({});
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				shop: { update: shopUpdate },
				session: { updateMany: revokeAll },
				auditEvent: { create: auditCreate },
			});
		});

		const res = await apiRequest()
			.delete('/api/v1/shop')
			.set('Cookie', OWNER_A_COOKIE)
			.send({ code, shopId: 'shop_b' });

		expect(res.status).toBe(200);
		expect(res.body).toEqual({ closed: true });
		expect(shopUpdate).toHaveBeenCalledWith({
			where: { id: 'shop_a' },
			data: { closedAt: expect.any(Date) },
		});
		expect(revokeAll).toHaveBeenCalledWith({
			where: { ownerId: 'owner_a', revokedAt: null },
			data: { revokedAt: expect.any(Date) },
		});
		const setCookie = res.headers['set-cookie'];
		const cookieStr = Array.isArray(setCookie) ? setCookie.join('; ') : setCookie;
		expect(cookieStr).toContain(`${SESSION_COOKIE_NAME}=;`);
	});
});

describe('Cross-shop isolation invariants', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('ignores spoofed shopId in PATCH /shop body and mutates only session shop_a', async () => {
		mockOwnerASession();
		const shopUpdate = vi.fn().mockResolvedValue({ id: 'shop_a', name: 'Renamed' });
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				shop: { update: shopUpdate },
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			});
		});

		const res = await apiRequest()
			.patch('/api/v1/shop')
			.set('Cookie', OWNER_A_COOKIE)
			.send({ shopId: 'shop_b', name: 'Renamed' });

		expect(res.status).toBe(200);
		expect(shopUpdate).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'shop_a' },
				data: { name: 'Renamed' },
			}),
		);
	});

	it('blocks all access with 403 FORBIDDEN once a shop is closed', async () => {
		mockOwnerASession({ shopClosedAt: new Date() });

		const res = await apiRequest()
			.get('/api/v1/shop')
			.set('Cookie', OWNER_A_COOKIE);

		expect(res.status).toBe(403);
		expect(apiErrorResponseSchema.parse(res.body).error.code).toBe(
			ERROR_CODES.FORBIDDEN,
		);
	});

	it('isolates all R1 customer routes strictly to shop_a and returns 404 for shop_b customer IDs', async () => {
		// GET /customers scopes strictly to shop_a despite spoofed ?shopId=shop_b
		mockOwnerASession();
		const custListSpy = vi
			.spyOn(prisma.customer, 'findMany')
			.mockResolvedValueOnce([] as never);
		const resList = await apiRequest()
			.get('/api/v1/customers?shopId=shop_b')
			.set('Cookie', OWNER_A_COOKIE);
		expect(resList.status).toBe(200);
		expect(custListSpy).toHaveBeenCalledWith(
			expect.objectContaining({
				where: expect.objectContaining({ shopId: 'shop_a' }),
			}),
		);

		// Every single-customer R1 route returns 404 when customer belongs to shop_b
		const customerProbes: Array<() => Promise<{ status: number; body: unknown }>> = [
			() =>
				apiRequest()
					.get('/api/v1/customers/cust_shop_b')
					.set('Cookie', OWNER_A_COOKIE),
			() =>
				apiRequest()
					.patch('/api/v1/customers/cust_shop_b')
					.set('Cookie', OWNER_A_COOKIE)
					.send({ name: 'Hijacked' }),
			() =>
				apiRequest()
					.post('/api/v1/customers/cust_shop_b/archive')
					.set('Cookie', OWNER_A_COOKIE)
					.send({ confirmWithBalance: true }),
			() =>
				apiRequest()
					.post('/api/v1/customers/cust_shop_b/restore')
					.set('Cookie', OWNER_A_COOKIE),
			() =>
				apiRequest()
					.post('/api/v1/customers/cust_shop_b/portal-link')
					.set('Cookie', OWNER_A_COOKIE),
			() =>
				apiRequest()
					.delete('/api/v1/customers/cust_shop_b/personal-data')
					.set('Cookie', OWNER_A_COOKIE),
			() =>
				apiRequest()
					.get('/api/v1/customers/cust_shop_b/entries')
					.set('Cookie', OWNER_A_COOKIE),
		];

		for (const probe of customerProbes) {
			mockOwnerASession();
			const findFirstSpy = vi
				.spyOn(prisma.customer, 'findFirst')
				.mockResolvedValueOnce(null);
			const res = await probe();
			expect(res.status).toBe(404);
			expect(apiErrorResponseSchema.parse(res.body).error.code).toBe(
				ERROR_CODES.NOT_FOUND,
			);
			expect(findFirstSpy).toHaveBeenCalledWith(
				expect.objectContaining({
					where: { id: 'cust_shop_b', shopId: 'shop_a' },
				}),
			);
		}
	});

	it('isolates ledger entry writes, reversals, dashboard, notifications, and sync to shop_a', async () => {
		const clientUuid = '550e8400-e29b-41d4-a716-446655440999';

		// POST /customers/:id/entries -> 404 when customer belongs to shop_b
		mockOwnerASession();
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: { findUnique: vi.fn().mockResolvedValue(null) },
				customer: { findFirst: vi.fn().mockResolvedValue(null) },
			});
		});
		const resEntry = await apiRequest()
			.post('/api/v1/customers/cust_shop_b/entries')
			.set('Cookie', OWNER_A_COOKIE)
			.send({ type: 'CREDIT', amountPesewas: 5000, clientId: clientUuid });
		expect(resEntry.status).toBe(404);

		// POST /entries/:id/reverse -> 404 when entry belongs to shop_b
		mockOwnerASession();
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: { findFirst: vi.fn().mockResolvedValue(null) },
			});
		});
		const resRev = await apiRequest()
			.post('/api/v1/entries/entry_shop_b/reverse')
			.set('Cookie', OWNER_A_COOKIE)
			.send({ reason: 'Cross-shop reversal attempt' });
		expect(resRev.status).toBe(404);

		// GET /dashboard -> strictly shop_a
		mockOwnerASession();
		const dashCustSpy = vi
			.spyOn(prisma.customer, 'findMany')
			.mockResolvedValueOnce([] as never);
		const dashEntrySpy = vi
			.spyOn(prisma.ledgerEntry, 'findMany')
			.mockResolvedValueOnce([] as never);
		const resDash = await apiRequest()
			.get('/api/v1/dashboard?shopId=shop_b')
			.set('Cookie', OWNER_A_COOKIE);
		expect(resDash.status).toBe(200);
		expect(dashCustSpy).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { shopId: 'shop_a', archivedAt: null },
			}),
		);
		expect(dashEntrySpy).toHaveBeenCalledWith(
			expect.objectContaining({
				where: expect.objectContaining({ shopId: 'shop_a' }),
			}),
		);

		// GET /notifications & POST /notifications/read -> strictly shop_a
		mockOwnerASession();
		const orderSpy = vi
			.spyOn(prisma.order, 'findMany')
			.mockResolvedValueOnce([] as never);
		const paymentSpy = vi
			.spyOn(prisma.payment, 'findMany')
			.mockResolvedValueOnce([] as never);
		const smsSpy = vi
			.spyOn(prisma.smsMessage, 'findMany')
			.mockResolvedValueOnce([] as never);
		const auditListSpy = vi
			.spyOn(prisma.auditEvent, 'findMany')
			.mockResolvedValueOnce([] as never);
		const resNotif = await apiRequest()
			.get('/api/v1/notifications?shopId=shop_b')
			.set('Cookie', OWNER_A_COOKIE);
		expect(resNotif.status).toBe(200);
		expect(orderSpy).toHaveBeenCalledWith(
			expect.objectContaining({ where: expect.objectContaining({ shopId: 'shop_a' }) }),
		);
		expect(paymentSpy).toHaveBeenCalledWith(
			expect.objectContaining({ where: expect.objectContaining({ shopId: 'shop_a' }) }),
		);
		expect(smsSpy).toHaveBeenCalledWith(
			expect.objectContaining({ where: expect.objectContaining({ shopId: 'shop_a' }) }),
		);
		expect(auditListSpy).toHaveBeenCalledWith(
			expect.objectContaining({ where: expect.objectContaining({ shopId: 'shop_a' }) }),
		);

		mockOwnerASession();
		const auditCreateSpy = vi
			.spyOn(prisma.auditEvent, 'create')
			.mockResolvedValueOnce({ id: 'audit_read' } as never);
		const resNotifRead = await apiRequest()
			.post('/api/v1/notifications/read')
			.set('Cookie', OWNER_A_COOKIE)
			.send({ all: true, shopId: 'shop_b' });
		expect(resNotifRead.status).toBe(200);
		expect(auditCreateSpy).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({ shopId: 'shop_a' }),
			}),
		);

		// POST /sync -> cross-shop mutation rejected with NOT_FOUND, pull scoped strictly to shop_a
		mockOwnerASession();
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: { findUnique: vi.fn().mockResolvedValue(null) },
				customer: { findFirst: vi.fn().mockResolvedValue(null) },
			});
		});
		const syncCustPull = vi
			.spyOn(prisma.customer, 'findMany')
			.mockResolvedValueOnce([] as never);
		const syncEntryPull = vi
			.spyOn(prisma.ledgerEntry, 'findMany')
			.mockResolvedValueOnce([] as never);
		const resSync = await apiRequest()
			.post('/api/v1/sync')
			.set('Cookie', OWNER_A_COOKIE)
			.send({
				mutations: [
					{
						clientId: clientUuid,
						entity: 'entry',
						action: 'create',
						createdAt: '2026-12-11T10:00:00.000Z',
						payload: {
							customerId: 'cust_shop_b',
							type: 'CREDIT',
							amountPesewas: 2500,
						},
					},
				],
			});
		expect(resSync.status).toBe(200);
		expect(resSync.body.accepted).toEqual([]);
		expect(resSync.body.rejected).toEqual([
			expect.objectContaining({
				clientId: clientUuid,
				code: ERROR_CODES.NOT_FOUND,
			}),
		]);
		expect(syncCustPull).toHaveBeenCalledWith(
			expect.objectContaining({ where: { shopId: 'shop_a' } }),
		);
		expect(syncEntryPull).toHaveBeenCalledWith(
			expect.objectContaining({ where: { shopId: 'shop_a' } }),
		);
	});
});
