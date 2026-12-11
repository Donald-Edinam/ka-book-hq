import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { SESSION_COOKIE_NAME } from '@/services/session';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=entries-route-test-session-token`;
const CLIENT_UUID_1 = '550e8400-e29b-41d4-a716-446655440001';
const CLIENT_UUID_2 = '550e8400-e29b-41d4-a716-446655440002';

function mockUnlockedOwner(shopId = 'shop_1') {
	const now = new Date();
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_entries',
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

describe('/api/v1/customers/:id/entries (Supertest)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('POST /entries creates positive CREDIT and enqueues CREDIT_RECEIPT SMS in same transaction', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date();
		const entryCreate = vi.fn().mockImplementation(async ({ data }) => ({
			id: 'entry_1',
			...data,
			reversedBy: null,
			createdAt: now,
		}));
		const smsCreate = vi.fn().mockResolvedValue({ id: 'sms_1' });

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: {
					findUnique: vi.fn().mockResolvedValue(null),
					create: entryCreate,
					aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 12500 } }),
				},
				customer: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'c_1',
						phone: '+233240000001',
						archivedAt: null,
						anonymisedAt: null,
					}),
				},
				smsMessage: { create: smsCreate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/customers/c_1/entries')
			.set('Cookie', VALID_COOKIE)
			.send({
				type: 'CREDIT',
				amountPesewas: 12500,
				note: 'Bag of rice',
				clientId: CLIENT_UUID_1,
			});

		expect(res.status).toBe(201);
		expect(res.body.entry.amount).toBe(12500);
		expect(res.body.balancePesewas).toBe(12500);
		expect(entryCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					type: 'CREDIT',
					amount: 12500,
					clientId: CLIENT_UUID_1,
				}),
			}),
		);
		expect(smsCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					kind: 'CREDIT_RECEIPT',
					toPhone: '+233240000001',
					status: 'QUEUED',
				}),
			}),
		);
		expect(smsCreate.mock.calls[0]?.[0]?.data?.body.length).toBeLessThanOrEqual(
			160,
		);
	});

	it('POST /entries creates negative PAYMENT_CASH and accepts Idempotency-Key header', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date();
		const entryCreate = vi.fn().mockImplementation(async ({ data }) => ({
			id: 'entry_2',
			...data,
			reversedBy: null,
			createdAt: now,
		}));
		const smsCreate = vi.fn().mockResolvedValue({ id: 'sms_2' });

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: {
					findUnique: vi.fn().mockResolvedValue(null),
					create: entryCreate,
					aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 7500 } }),
				},
				customer: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'c_1',
						phone: '+233240000001',
						archivedAt: null,
						anonymisedAt: null,
					}),
				},
				smsMessage: { create: smsCreate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/customers/c_1/entries')
			.set('Cookie', VALID_COOKIE)
			.set('Idempotency-Key', CLIENT_UUID_2)
			.send({
				type: 'PAYMENT_CASH',
				amountPesewas: 5000,
			});

		expect(res.status).toBe(201);
		expect(res.body.entry.amount).toBe(-5000);
		expect(res.body.balancePesewas).toBe(7500);
		expect(smsCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({ kind: 'PAYMENT_RECEIPT' }),
			}),
		);
	});

	it('replays existing entry with 200 and zero duplicate SMS when same clientId is sent twice', async () => {
		mockUnlockedOwner('shop_1');
		const existingEntry = {
			id: 'entry_1',
			shopId: 'shop_1',
			customerId: 'c_1',
			type: 'CREDIT',
			amount: 12500,
			note: 'Bag of rice',
			items: null,
			clientId: CLIENT_UUID_1,
			source: 'OWNER',
			createdBy: 'owner_1',
			reversesId: null,
			reversedBy: null,
			createdAt: new Date(),
		};

		const entryCreate = vi.fn();
		const smsCreate = vi.fn();

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: {
					findUnique: vi.fn().mockResolvedValue(existingEntry),
					create: entryCreate,
					aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 12500 } }),
				},
				smsMessage: { create: smsCreate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/customers/c_1/entries')
			.set('Cookie', VALID_COOKIE)
			.send({
				type: 'CREDIT',
				amountPesewas: 12500,
				clientId: CLIENT_UUID_1,
			});

		expect(res.status).toBe(200);
		expect(res.body.entry.id).toBe('entry_1');
		expect(entryCreate).not.toHaveBeenCalled();
		expect(smsCreate).not.toHaveBeenCalled();
	});

	it('rejects PAYMENT_MOMO and REVERSAL types on owner entry route with 400 VALIDATION_ERROR', async () => {
		mockUnlockedOwner('shop_1');

		const resMomo = await apiRequest()
			.post('/api/v1/customers/c_1/entries')
			.set('Cookie', VALID_COOKIE)
			.send({
				type: 'PAYMENT_MOMO',
				amountPesewas: 5000,
				clientId: CLIENT_UUID_1,
			});
		expect(resMomo.status).toBe(400);
		expect(apiErrorResponseSchema.parse(resMomo.body).error.code).toBe(
			ERROR_CODES.VALIDATION_ERROR,
		);

		mockUnlockedOwner('shop_1');
		const resRev = await apiRequest()
			.post('/api/v1/customers/c_1/entries')
			.set('Cookie', VALID_COOKIE)
			.send({
				type: 'REVERSAL',
				amountPesewas: 5000,
				clientId: CLIENT_UUID_1,
			});
		expect(resRev.status).toBe(400);
		expect(apiErrorResponseSchema.parse(resRev.body).error.code).toBe(
			ERROR_CODES.VALIDATION_ERROR,
		);
	});

	it('rejects writing entries to an archived customer with 409 CUSTOMER_ARCHIVED', async () => {
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: { findUnique: vi.fn().mockResolvedValue(null) },
				customer: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'c_arch',
						phone: '+233240000099',
						archivedAt: new Date(),
						anonymisedAt: null,
					}),
				},
			});
		});

		const res = await apiRequest()
			.post('/api/v1/customers/c_arch/entries')
			.set('Cookie', VALID_COOKIE)
			.send({
				type: 'CREDIT',
				amountPesewas: 2000,
				clientId: CLIENT_UUID_1,
			});

		expect(res.status).toBe(409);
		expect(apiErrorResponseSchema.parse(res.body).error.code).toBe(
			ERROR_CODES.CUSTOMER_ARCHIVED,
		);
	});

	it('GET /entries lists newest-first history scoped to shopId and 404s cross-shop customer', async () => {
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce({
			id: 'c_1',
		} as never);
		const findMany = vi
			.spyOn(prisma.ledgerEntry, 'findMany')
			.mockResolvedValueOnce([
				{ id: 'e_new', amount: -2000, type: 'PAYMENT_CASH' },
				{ id: 'e_old', amount: 5000, type: 'CREDIT' },
			] as never);

		const res = await apiRequest()
			.get('/api/v1/customers/c_1/entries')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.entries.map((e: { id: string }) => e.id)).toEqual([
			'e_new',
			'e_old',
		]);
		expect(findMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { shopId: 'shop_1', customerId: 'c_1' },
			}),
		);

		// Cross-shop customer => 404
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce(null);
		const res404 = await apiRequest()
			.get('/api/v1/customers/c_other_shop/entries')
			.set('Cookie', VALID_COOKIE);
		expect(res404.status).toBe(404);
	});
});
