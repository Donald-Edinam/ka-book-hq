import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { SESSION_COOKIE_NAME } from '@/services/session';
import { computeOrderLinesTotal } from '@/services/orders';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=orders-route-test-session-token`;

function mockUnlockedOwner(shopId = 'shop_1') {
	const now = new Date();
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_ord',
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

const SAMPLE_LINES = [
	{
		productId: 'prod_1',
		name: 'Perfumed Rice (5kg)',
		unitPricePesewas: 12500,
		quantity: 2,
		lineTotalPesewas: 25000,
	},
	{
		productId: 'prod_2',
		name: 'Cooking Oil (1L)',
		unitPricePesewas: 3500,
		quantity: 1,
		lineTotalPesewas: 3500,
	},
];

describe('/api/v1/orders (M32 Supertest & Snapshot Rules)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('computeOrderLinesTotal validates integer snapshot line arithmetic strictly', () => {
		expect(computeOrderLinesTotal(SAMPLE_LINES)).toBe(28500);
		expect(() =>
			computeOrderLinesTotal([
				{
					productId: 'prod_1',
					name: 'Tampered',
					unitPricePesewas: 5000,
					quantity: 2,
					lineTotalPesewas: 9999,
				},
			]),
		).toThrow(/does not match/);
	});

	it('GET /orders filters by status and GET /orders/:id includes live customer credit left', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date('2026-12-11T10:00:00.000Z');
		const findMany = vi
			.spyOn(prisma.order, 'findMany')
			.mockResolvedValueOnce([
				{
					id: 'ord_1',
					shopId: 'shop_1',
					customerId: 'c_1',
					status: 'NEW',
					lines: SAMPLE_LINES,
					total: 28500,
					declineReason: null,
					decidedAt: null,
					ledgerEntryId: null,
					createdAt: now,
					updatedAt: now,
					customer: {
						id: 'c_1',
						name: 'Kofi Mechanic',
						phone: '+233245550001',
						creditLimit: 50000,
					},
				},
			] as never);

		const resList = await apiRequest()
			.get('/api/v1/orders?status=new')
			.set('Cookie', VALID_COOKIE);

		expect(resList.status).toBe(200);
		expect(resList.body.orders).toHaveLength(1);
		expect(resList.body.orders[0].totalPesewas).toBe(28500);
		expect(findMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { shopId: 'shop_1', status: 'NEW' },
			}),
		);

		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.order, 'findFirst').mockResolvedValueOnce({
			id: 'ord_1',
			shopId: 'shop_1',
			customerId: 'c_1',
			status: 'NEW',
			lines: SAMPLE_LINES,
			total: 28500,
			declineReason: null,
			decidedAt: null,
			ledgerEntryId: null,
			createdAt: now,
			updatedAt: now,
			customer: {
				id: 'c_1',
				name: 'Kofi Mechanic',
				phone: '+233245550001',
				creditLimit: 50000,
			},
		} as never);
		vi.spyOn(prisma.ledgerEntry, 'aggregate').mockResolvedValueOnce({
			_sum: { amount: 15000 },
		} as never);

		const resDetail = await apiRequest()
			.get('/api/v1/orders/ord_1')
			.set('Cookie', VALID_COOKIE);

		expect(resDetail.status).toBe(200);
		expect(resDetail.body.customerBalancePesewas).toBe(15000);
		expect(resDetail.body.customerCreditLeftPesewas).toBe(35000);
	});

	it('POST /orders/:id/accept writes CREDIT ledger entry (source: ORDER) and ORDER_UPDATE SMS in one transaction', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date('2026-12-11T10:05:00.000Z');
		const entryCreate = vi.fn().mockImplementation(async ({ data }) => ({
			id: 'entry_ord_1',
			...data,
			createdAt: now,
		}));
		const smsCreate = vi.fn().mockResolvedValue({ id: 'sms_ord_1' });
		const auditCreate = vi.fn().mockResolvedValue({ id: 'audit_ord_1' });

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				order: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'ord_1',
						shopId: 'shop_1',
						customerId: 'c_1',
						status: 'NEW',
						lines: SAMPLE_LINES,
						total: 28500,
						customer: {
							id: 'c_1',
							name: 'Kofi Mechanic',
							phone: '+233245550001',
							creditLimit: 50000,
							archivedAt: null,
							anonymisedAt: null,
						},
					}),
					updateMany: vi.fn().mockResolvedValue({ count: 1 }),
					update: vi.fn().mockResolvedValue({
						id: 'ord_1',
						shopId: 'shop_1',
						customerId: 'c_1',
						status: 'ACCEPTED',
						lines: SAMPLE_LINES,
						total: 28500,
						declineReason: null,
						decidedAt: now,
						ledgerEntryId: 'entry_ord_1',
						createdAt: now,
						updatedAt: now,
						customer: {
							id: 'c_1',
							name: 'Kofi Mechanic',
							phone: '+233245550001',
							creditLimit: 50000,
						},
					}),
				},
				ledgerEntry: {
					create: entryCreate,
					aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 43500 } }),
				},
				smsMessage: { create: smsCreate },
				auditEvent: { create: auditCreate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/orders/ord_1/accept')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.order.status).toBe('ACCEPTED');
		expect(res.body.order.ledgerEntryId).toBe('entry_ord_1');
		expect(res.body.balancePesewas).toBe(43500);
		expect(entryCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					type: 'CREDIT',
					amount: 28500,
					source: 'ORDER',
				}),
			}),
		);
		expect(smsCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					kind: 'ORDER_UPDATE',
					status: 'QUEUED',
				}),
			}),
		);
		expect(smsCreate.mock.calls[0]?.[0]?.data?.body.length).toBeLessThanOrEqual(
			160,
		);
	});

	it('rejects accepting an already-decided order with 409 ORDER_ALREADY_DECIDED and mismatched total with 409 CONFLICT', async () => {
		mockUnlockedOwner('shop_1');
		const entryCreate = vi.fn();

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				order: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'ord_done',
						shopId: 'shop_1',
						customerId: 'c_1',
						status: 'ACCEPTED',
						lines: SAMPLE_LINES,
						total: 28500,
						customer: {
							id: 'c_1',
							name: 'Kofi',
							phone: '+233245550001',
							creditLimit: null,
							archivedAt: null,
							anonymisedAt: null,
						},
					}),
				},
				ledgerEntry: { create: entryCreate },
			});
		});

		const resAlready = await apiRequest()
			.post('/api/v1/orders/ord_done/accept')
			.set('Cookie', VALID_COOKIE);
		expect(resAlready.status).toBe(409);
		expect(apiErrorResponseSchema.parse(resAlready.body).error.code).toBe(
			ERROR_CODES.ORDER_ALREADY_DECIDED,
		);
		expect(entryCreate).not.toHaveBeenCalled();

		// Mismatched total vs snapshot lines -> 409 CONFLICT, 0 ledger writes
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				order: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'ord_tampered',
						shopId: 'shop_1',
						customerId: 'c_1',
						status: 'NEW',
						lines: SAMPLE_LINES,
						total: 1000, // lines actually sum to 28500!
						customer: {
							id: 'c_1',
							name: 'Kofi',
							phone: '+233245550001',
							creditLimit: null,
							archivedAt: null,
							anonymisedAt: null,
						},
					}),
				},
				ledgerEntry: { create: entryCreate },
			});
		});

		const resMismatch = await apiRequest()
			.post('/api/v1/orders/ord_tampered/accept')
			.set('Cookie', VALID_COOKIE);
		expect(resMismatch.status).toBe(409);
		expect(apiErrorResponseSchema.parse(resMismatch.body).error.code).toBe(
			ERROR_CODES.CONFLICT,
		);
		expect(entryCreate).not.toHaveBeenCalled();
	});

	it('POST /orders/:id/decline marks DECLINED, queues ORDER_UPDATE SMS, and NEVER touches LedgerEntry', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date('2026-12-11T10:10:00.000Z');
		const entryCreate = vi.fn();
		const smsCreate = vi.fn().mockResolvedValue({ id: 'sms_dec' });

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				order: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'ord_2',
						shopId: 'shop_1',
						customerId: 'c_1',
						status: 'NEW',
						total: 12500,
						customer: { phone: '+233245550001' },
					}),
					updateMany: vi.fn().mockResolvedValue({ count: 1 }),
					findUniqueOrThrow: vi.fn().mockResolvedValue({
						id: 'ord_2',
						shopId: 'shop_1',
						customerId: 'c_1',
						status: 'DECLINED',
						lines: SAMPLE_LINES,
						total: 12500,
						declineReason: 'Out of stock today',
						decidedAt: now,
						ledgerEntryId: null,
						createdAt: now,
						updatedAt: now,
						customer: {
							id: 'c_1',
							name: 'Kofi',
							phone: '+233245550001',
							creditLimit: null,
						},
					}),
				},
				ledgerEntry: { create: entryCreate },
				smsMessage: { create: smsCreate },
				auditEvent: { create: vi.fn().mockResolvedValue({ id: 'audit_dec' }) },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/orders/ord_2/decline')
			.set('Cookie', VALID_COOKIE)
			.send({ reason: 'Out of stock today' });

		expect(res.status).toBe(200);
		expect(res.body.order.status).toBe('DECLINED');
		expect(res.body.order.declineReason).toBe('Out of stock today');
		expect(entryCreate).not.toHaveBeenCalled();
		expect(smsCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({ kind: 'ORDER_UPDATE' }),
			}),
		);
	});
});
