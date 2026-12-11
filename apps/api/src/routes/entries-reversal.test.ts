import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { SESSION_COOKIE_NAME } from '@/services/session';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=reversal-route-test-session-token`;
const REVERSAL_CLIENT_UUID = '550e8400-e29b-41d4-a716-446655440099';

function mockUnlockedOwner(shopId = 'shop_1') {
	const now = new Date();
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_rev',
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

describe('POST /api/v1/entries/:id/reverse (Supertest)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('reverses a +5000 CREDIT by appending a -5000 REVERSAL and recording an AuditEvent without mutating original', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date();
		const entryCreate = vi.fn().mockImplementation(async ({ data }) => ({
			id: 'entry_rev_1',
			...data,
			items: null,
			reversedBy: null,
			createdAt: now,
		}));
		const entryUpdate = vi.fn();
		const entryDelete = vi.fn();
		const auditCreate = vi.fn().mockResolvedValue({ id: 'audit_1' });

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'entry_credit_1',
						shopId: 'shop_1',
						customerId: 'c_1',
						type: 'CREDIT',
						amount: 5000,
						reversedBy: null,
					}),
					create: entryCreate,
					update: entryUpdate,
					delete: entryDelete,
					aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 0 } }),
				},
				auditEvent: { create: auditCreate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/entries/entry_credit_1/reverse')
			.set('Cookie', VALID_COOKIE)
			.send({ reason: 'Wrong amount entered' });

		expect(res.status).toBe(201);
		expect(res.body.reversedEntryId).toBe('entry_credit_1');
		expect(res.body.balancePesewas).toBe(0);
		expect(res.body.entry.type).toBe('REVERSAL');
		expect(res.body.entry.amount).toBe(-5000);
		expect(res.body.entry.reversesId).toBe('entry_credit_1');
		expect(res.body.entry.source).toBe('REVERSAL');
		expect(res.body.entry.note).toBe('Wrong amount entered');

		// Append-only invariant: original row is NEVER updated or deleted
		expect(entryUpdate).not.toHaveBeenCalled();
		expect(entryDelete).not.toHaveBeenCalled();

		expect(auditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					shopId: 'shop_1',
					actor: 'owner_1',
					action: 'LEDGER_REVERSED',
					targetId: 'entry_credit_1',
					metadata: expect.objectContaining({
						reversalEntryId: 'entry_rev_1',
						originalAmountPesewas: 5000,
						reversalAmountPesewas: -5000,
						reason: 'Wrong amount entered',
					}),
				}),
			}),
		);
	});

	it('reverses a -3000 PAYMENT_CASH by appending a +3000 REVERSAL', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date();
		const entryCreate = vi.fn().mockImplementation(async ({ data }) => ({
			id: 'entry_rev_cash',
			...data,
			items: null,
			reversedBy: null,
			createdAt: now,
		}));

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'entry_cash_1',
						shopId: 'shop_1',
						customerId: 'c_1',
						type: 'PAYMENT_CASH',
						amount: -3000,
						reversedBy: null,
					}),
					create: entryCreate,
					aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 5000 } }),
				},
				auditEvent: { create: vi.fn().mockResolvedValue({ id: 'audit_2' }) },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/entries/entry_cash_1/reverse')
			.set('Cookie', VALID_COOKIE)
			.send({ reason: 'Recorded on wrong customer' });

		expect(res.status).toBe(201);
		expect(res.body.entry.amount).toBe(3000);
		expect(res.body.balancePesewas).toBe(5000);
	});

	it('returns 409 ALREADY_REVERSED when reversing an already-reversed entry', async () => {
		mockUnlockedOwner('shop_1');
		const entryCreate = vi.fn();

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'entry_credit_1',
						shopId: 'shop_1',
						customerId: 'c_1',
						type: 'CREDIT',
						amount: 5000,
						reversedBy: { id: 'entry_rev_1' },
					}),
					create: entryCreate,
				},
			});
		});

		const res = await apiRequest()
			.post('/api/v1/entries/entry_credit_1/reverse')
			.set('Cookie', VALID_COOKIE)
			.send({ reason: 'Duplicate attempt' });

		expect(res.status).toBe(409);
		expect(apiErrorResponseSchema.parse(res.body).error.code).toBe(
			ERROR_CODES.ALREADY_REVERSED,
		);
		expect(entryCreate).not.toHaveBeenCalled();
	});

	it('maps concurrent unique-constraint P2002 on reversesId to 409 ALREADY_REVERSED', async () => {
		mockUnlockedOwner('shop_1');

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'entry_credit_race',
						shopId: 'shop_1',
						customerId: 'c_1',
						type: 'CREDIT',
						amount: 5000,
						reversedBy: null,
					}),
					create: vi.fn().mockRejectedValue({ code: 'P2002' }),
				},
			});
		});

		const res = await apiRequest()
			.post('/api/v1/entries/entry_credit_race/reverse')
			.set('Cookie', VALID_COOKIE)
			.send({ reason: 'Concurrent reversal' });

		expect(res.status).toBe(409);
		expect(apiErrorResponseSchema.parse(res.body).error.code).toBe(
			ERROR_CODES.ALREADY_REVERSED,
		);
	});

	it('rejects reversing a REVERSAL entry (400) and a settled PAYMENT_MOMO entry (409)', async () => {
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'entry_rev_1',
						shopId: 'shop_1',
						customerId: 'c_1',
						type: 'REVERSAL',
						amount: -5000,
						reversedBy: null,
					}),
				},
			});
		});

		const resRev = await apiRequest()
			.post('/api/v1/entries/entry_rev_1/reverse')
			.set('Cookie', VALID_COOKIE)
			.send({ reason: 'Undo reversal' });
		expect(resRev.status).toBe(400);
		expect(apiErrorResponseSchema.parse(resRev.body).error.code).toBe(
			ERROR_CODES.VALIDATION_ERROR,
		);

		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: {
					findFirst: vi.fn().mockResolvedValue({
						id: 'entry_momo_1',
						shopId: 'shop_1',
						customerId: 'c_1',
						type: 'PAYMENT_MOMO',
						amount: -5000,
						reversedBy: null,
					}),
				},
			});
		});

		const resMomo = await apiRequest()
			.post('/api/v1/entries/entry_momo_1/reverse')
			.set('Cookie', VALID_COOKIE)
			.send({ reason: 'Try reverse settled MoMo' });
		expect(resMomo.status).toBe(409);
		expect(apiErrorResponseSchema.parse(resMomo.body).error.code).toBe(
			ERROR_CODES.CONFLICT,
		);
	});

	it('replays idempotent reversal with 200 when Idempotency-Key matches existing reversal', async () => {
		mockUnlockedOwner('shop_1');
		const existingReversal = {
			id: 'entry_rev_1',
			shopId: 'shop_1',
			customerId: 'c_1',
			type: 'REVERSAL',
			amount: -5000,
			note: 'Wrong amount',
			items: null,
			clientId: REVERSAL_CLIENT_UUID,
			source: 'REVERSAL',
			createdBy: 'owner_1',
			reversesId: 'entry_credit_1',
			reversedBy: null,
			createdAt: new Date(),
		};
		const entryCreate = vi.fn();
		const auditCreate = vi.fn();

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: {
					findUnique: vi.fn().mockResolvedValue(existingReversal),
					create: entryCreate,
					aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 0 } }),
				},
				auditEvent: { create: auditCreate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/entries/entry_credit_1/reverse')
			.set('Cookie', VALID_COOKIE)
			.set('Idempotency-Key', REVERSAL_CLIENT_UUID)
			.send({ reason: 'Wrong amount' });

		expect(res.status).toBe(200);
		expect(res.body.entry.id).toBe('entry_rev_1');
		expect(res.body.reversedEntryId).toBe('entry_credit_1');
		expect(entryCreate).not.toHaveBeenCalled();
		expect(auditCreate).not.toHaveBeenCalled();
	});

	it('rejects missing/too-short reason with 400 and cross-shop entryId with 404', async () => {
		mockUnlockedOwner('shop_1');
		const resBad = await apiRequest()
			.post('/api/v1/entries/entry_credit_1/reverse')
			.set('Cookie', VALID_COOKIE)
			.send({ reason: 'a' });
		expect(resBad.status).toBe(400);
		expect(apiErrorResponseSchema.parse(resBad.body).error.code).toBe(
			ERROR_CODES.VALIDATION_ERROR,
		);

		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: {
					findFirst: vi.fn().mockResolvedValue(null),
				},
			});
		});
		const res404 = await apiRequest()
			.post('/api/v1/entries/entry_other_shop/reverse')
			.set('Cookie', VALID_COOKIE)
			.send({ reason: 'Cross-shop probe' });
		expect(res404.status).toBe(404);
		expect(apiErrorResponseSchema.parse(res404.body).error.code).toBe(
			ERROR_CODES.NOT_FOUND,
		);
	});
});
