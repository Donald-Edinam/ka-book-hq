import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { SESSION_COOKIE_NAME } from '@/services/session';
import { decodeSyncCursor } from '@/services/sync';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=sync-route-test-session-token`;
const UUID_1 = '550e8400-e29b-41d4-a716-446655440101';
const UUID_2 = '550e8400-e29b-41d4-a716-446655440102';
const UUID_3 = '550e8400-e29b-41d4-a716-446655440103';
const UUID_4 = '550e8400-e29b-41d4-a716-446655440104';

function mockUnlockedOwner(shopId = 'shop_1') {
	const now = new Date();
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_sync',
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

describe('POST /api/v1/sync (Supertest)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('pushes 3 offline credits twice -> creates exactly 3 ledger entries and 3 SMS receipts total', async () => {
		const storedEntries = new Map<string, Record<string, unknown>>();
		const smsOutbox: Array<Record<string, unknown>> = [];
		let seq = 0;

		const setupTransactionMock = () => {
			vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: unknown) => {
				const fn = cb as (tx: unknown) => Promise<unknown>;
				return fn({
					ledgerEntry: {
						findUnique: vi.fn().mockImplementation(async ({ where }) => {
							const key = `${where.shopId_clientId.shopId}:${where.shopId_clientId.clientId}`;
							return storedEntries.get(key) ?? null;
						}),
						create: vi.fn().mockImplementation(async ({ data }) => {
							seq += 1;
							const row = {
								id: `srv_entry_${seq}`,
								...data,
								reversedBy: null,
								createdAt: new Date(`2026-12-11T10:00:0${seq}.000Z`),
							};
							storedEntries.set(`${data.shopId}:${data.clientId}`, row);
							return row;
						}),
						aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 15000 } }),
					},
					customer: {
						findFirst: vi.fn().mockResolvedValue({
							id: 'c_1',
							phone: '+233240000001',
							archivedAt: null,
							anonymisedAt: null,
						}),
					},
					smsMessage: {
						create: vi.fn().mockImplementation(async ({ data }) => {
							smsOutbox.push(data);
							return { id: `sms_${smsOutbox.length}` };
						}),
					},
				});
			});
			vi.spyOn(prisma.customer, 'findMany').mockResolvedValue([] as never);
			vi.spyOn(prisma.ledgerEntry, 'findMany').mockResolvedValue(
				Array.from(storedEntries.values()) as never,
			);
		};

		const mutations = [
			{
				clientId: UUID_3,
				entity: 'entry',
				action: 'create',
				createdAt: '2026-12-11T09:03:00.000Z',
				payload: { customerId: 'c_1', type: 'CREDIT', amountPesewas: 3000 },
			},
			{
				clientId: UUID_1,
				entity: 'entry',
				action: 'create',
				createdAt: '2026-12-11T09:01:00.000Z',
				payload: { customerId: 'c_1', type: 'CREDIT', amountPesewas: 1000 },
			},
			{
				clientId: UUID_2,
				entity: 'entry',
				action: 'create',
				createdAt: '2026-12-11T09:02:00.000Z',
				payload: { customerId: 'c_1', type: 'CREDIT', amountPesewas: 2000 },
			},
		];

		// First push
		mockUnlockedOwner('shop_1');
		setupTransactionMock();
		const res1 = await apiRequest()
			.post('/api/v1/sync')
			.set('Cookie', VALID_COOKIE)
			.send({ mutations });

		expect(res1.status).toBe(200);
		expect(res1.body.rejected).toEqual([]);
		// Sorted chronologically: UUID_1 -> UUID_2 -> UUID_3
		expect(
			res1.body.accepted.map((a: { clientId: string }) => a.clientId),
		).toEqual([UUID_1, UUID_2, UUID_3]);
		expect(
			res1.body.accepted.every(
				(a: { idempotentReplay: boolean }) => !a.idempotentReplay,
			),
		).toBe(true);
		expect(storedEntries.size).toBe(3);
		expect(smsOutbox.length).toBe(3);

		// Second push (exact retry of all 3 offline credits)
		mockUnlockedOwner('shop_1');
		const res2 = await apiRequest()
			.post('/api/v1/sync')
			.set('Cookie', VALID_COOKIE)
			.send({ mutations });

		expect(res2.status).toBe(200);
		expect(res2.body.rejected).toEqual([]);
		expect(res2.body.accepted).toHaveLength(3);
		expect(
			res2.body.accepted.every(
				(a: { idempotentReplay: boolean }) => a.idempotentReplay,
			),
		).toBe(true);
		// Still only 3 ledger entries and 3 SMS receipts total!
		expect(storedEntries.size).toBe(3);
		expect(smsOutbox.length).toBe(3);
	});

	it('places an archived-customer mutation in rejected while valid mutations in the same batch succeed', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date();

		vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				ledgerEntry: {
					findUnique: vi.fn().mockResolvedValue(null),
					create: vi.fn().mockImplementation(async ({ data }) => ({
						id: 'srv_ok_entry',
						...data,
						reversedBy: null,
						createdAt: now,
					})),
					aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 5000 } }),
				},
				customer: {
					findFirst: vi.fn().mockImplementation(async ({ where }) => {
						if (where.id === 'c_archived') {
							return {
								id: 'c_archived',
								phone: '+233240000099',
								archivedAt: new Date('2026-12-01T00:00:00.000Z'),
								anonymisedAt: null,
							};
						}
						return {
							id: 'c_active',
							phone: '+233240000001',
							archivedAt: null,
							anonymisedAt: null,
						};
					}),
				},
				smsMessage: { create: vi.fn().mockResolvedValue({ id: 'sms_1' }) },
			});
		});
		vi.spyOn(prisma.customer, 'findMany').mockResolvedValueOnce([] as never);
		vi.spyOn(prisma.ledgerEntry, 'findMany').mockResolvedValueOnce([] as never);

		const res = await apiRequest()
			.post('/api/v1/sync')
			.set('Cookie', VALID_COOKIE)
			.send({
				mutations: [
					{
						clientId: UUID_1,
						entity: 'entry',
						action: 'create',
						createdAt: '2026-12-11T09:00:00.000Z',
						payload: {
							customerId: 'c_archived',
							type: 'CREDIT',
							amountPesewas: 4000,
						},
					},
					{
						clientId: UUID_2,
						entity: 'entry',
						action: 'create',
						createdAt: '2026-12-11T09:01:00.000Z',
						payload: {
							customerId: 'c_active',
							type: 'PAYMENT_CASH',
							amountPesewas: 5000,
						},
					},
				],
			});

		expect(res.status).toBe(200);
		expect(res.body.accepted).toEqual([
			expect.objectContaining({
				clientId: UUID_2,
				entity: 'entry',
				serverId: 'srv_ok_entry',
			}),
		]);
		expect(res.body.rejected).toEqual([
			expect.objectContaining({
				clientId: UUID_1,
				entity: 'entry',
				code: ERROR_CODES.CUSTOMER_ARCHIVED,
			}),
		]);
	});

	it('resolves offline-created customer clientId for subsequent entry in same batch and supports LWW customer update', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date('2026-12-11T10:15:00.000Z');
		const auditCreate = vi.fn().mockResolvedValue({ id: 'audit_1' });
		const entryCreate = vi.fn().mockImplementation(async ({ data }) => ({
			id: 'srv_entry_new_cust',
			...data,
			reversedBy: null,
			createdAt: now,
		}));

		// 1st tx: createShopCustomer, 2nd tx: createOwnerLedgerEntry, 3rd tx: updateShopCustomer
		let txCall = 0;
		vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: unknown) => {
			txCall += 1;
			const fn = cb as (tx: unknown) => Promise<unknown>;
			if (txCall === 1) {
				return fn({
					customer: {
						create: vi.fn().mockResolvedValue({
							id: 'srv_cust_1',
							shopId: 'shop_1',
							name: 'Kofi Offline',
							phone: '+233245550001',
							creditLimit: null,
							lastReminderAt: null,
							archivedAt: null,
							createdAt: now,
							updatedAt: now,
						}),
					},
					auditEvent: { create: auditCreate },
				});
			}
			if (txCall === 2) {
				return fn({
					ledgerEntry: {
						findUnique: vi.fn().mockResolvedValue(null),
						create: entryCreate,
						aggregate: vi.fn().mockResolvedValue({ _sum: { amount: 2500 } }),
					},
					customer: {
						findFirst: vi.fn().mockResolvedValue({
							id: 'srv_cust_1',
							phone: '+233245550001',
							archivedAt: null,
							anonymisedAt: null,
						}),
					},
					smsMessage: { create: vi.fn().mockResolvedValue({ id: 'sms_1' }) },
				});
			}
			return fn({
				customer: {
					update: vi.fn().mockResolvedValue({
						id: 'srv_cust_1',
						shopId: 'shop_1',
						name: 'Kofi Updated',
						phone: '+233245550001',
						creditLimit: 20000,
						lastReminderAt: null,
						archivedAt: null,
						createdAt: now,
						updatedAt: now,
						entries: [],
					}),
				},
				auditEvent: { create: auditCreate },
			});
		});
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce({
			id: 'srv_cust_1',
		} as never);
		vi.spyOn(prisma.customer, 'findMany').mockResolvedValueOnce([] as never);
		vi.spyOn(prisma.ledgerEntry, 'findMany').mockResolvedValueOnce([] as never);

		const res = await apiRequest()
			.post('/api/v1/sync')
			.set('Cookie', VALID_COOKIE)
			.send({
				mutations: [
					{
						clientId: UUID_1,
						entity: 'customer',
						action: 'create',
						createdAt: '2026-12-11T09:00:00.000Z',
						payload: {
							id: 'local_temp_cust',
							name: 'Kofi Offline',
							phone: '0245550001',
						},
					},
					{
						clientId: UUID_2,
						entity: 'entry',
						action: 'create',
						createdAt: '2026-12-11T09:01:00.000Z',
						payload: {
							customerId: 'local_temp_cust',
							type: 'CREDIT',
							amountPesewas: 2500,
						},
					},
					{
						clientId: UUID_4,
						entity: 'customer',
						action: 'update',
						createdAt: '2026-12-11T09:02:00.000Z',
						payload: {
							id: 'local_temp_cust',
							name: 'Kofi Updated',
							creditLimit: 20000,
						},
					},
				],
			});

		expect(res.status).toBe(200);
		expect(res.body.rejected).toEqual([]);
		expect(res.body.accepted).toHaveLength(3);
		expect(entryCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					customerId: 'srv_cust_1',
					source: 'SYNC',
				}),
			}),
		);
	});

	it('returns monotonic server nextCursor and filters subsequent pulls strictly after cursor', async () => {
		const tCust1 = new Date('2026-12-11T10:00:00.000Z');
		const tEntry1 = new Date('2026-12-11T10:05:00.000Z');

		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.customer, 'findMany').mockResolvedValueOnce([
			{
				id: 'c_1',
				shopId: 'shop_1',
				name: 'Ama',
				phone: '+233240000001',
				creditLimit: null,
				lastReminderAt: null,
				archivedAt: null,
				createdAt: tCust1,
				updatedAt: tCust1,
				entries: [],
			},
		] as never);
		vi.spyOn(prisma.ledgerEntry, 'findMany').mockResolvedValueOnce([
			{
				id: 'e_1',
				shopId: 'shop_1',
				customerId: 'c_1',
				type: 'CREDIT',
				amount: 5000,
				note: null,
				items: null,
				clientId: UUID_1,
				source: 'OWNER',
				createdBy: 'owner_1',
				reversesId: null,
				reversedBy: null,
				createdAt: tEntry1,
			},
		] as never);

		const res1 = await apiRequest()
			.post('/api/v1/sync')
			.set('Cookie', VALID_COOKIE)
			.send({ mutations: [] });

		expect(res1.status).toBe(200);
		expect(res1.body.changes.customers).toHaveLength(1);
		expect(res1.body.changes.entries).toHaveLength(1);

		const decoded = decodeSyncCursor(res1.body.nextCursor);
		expect(decoded).toEqual({
			customerTs: tCust1.toISOString(),
			customerId: 'c_1',
			entryTs: tEntry1.toISOString(),
			entryId: 'e_1',
		});

		// Subsequent pull with nextCursor passes (timestamp > ts OR (timestamp = ts AND id > id))
		mockUnlockedOwner('shop_1');
		const custPullSpy = vi
			.spyOn(prisma.customer, 'findMany')
			.mockResolvedValueOnce([] as never);
		const entryPullSpy = vi
			.spyOn(prisma.ledgerEntry, 'findMany')
			.mockResolvedValueOnce([] as never);

		const res2 = await apiRequest()
			.post('/api/v1/sync')
			.set('Cookie', VALID_COOKIE)
			.send({ cursor: res1.body.nextCursor, mutations: [] });

		expect(res2.status).toBe(200);
		expect(res2.body.changes).toEqual({ customers: [], entries: [] });
		expect(custPullSpy).toHaveBeenCalledWith(
			expect.objectContaining({
				where: {
					shopId: 'shop_1',
					OR: [
						{ updatedAt: { gt: tCust1 } },
						{ updatedAt: tCust1, id: { gt: 'c_1' } },
					],
				},
			}),
		);
		expect(entryPullSpy).toHaveBeenCalledWith(
			expect.objectContaining({
				where: {
					shopId: 'shop_1',
					OR: [
						{ createdAt: { gt: tEntry1 } },
						{ createdAt: tEntry1, id: { gt: 'e_1' } },
					],
				},
			}),
		);
	});

	it('rejects batches > 50 items and malformed cursors with 400 VALIDATION_ERROR', async () => {
		mockUnlockedOwner('shop_1');
		const tooMany = Array.from({ length: 51 }, (_, i) => ({
			clientId: `550e8400-e29b-41d4-a716-44665544${String(i).padStart(4, '0')}`,
			entity: 'entry',
			action: 'create',
			createdAt: '2026-12-11T09:00:00.000Z',
			payload: { customerId: 'c_1', type: 'CREDIT', amountPesewas: 100 },
		}));

		const resTooMany = await apiRequest()
			.post('/api/v1/sync')
			.set('Cookie', VALID_COOKIE)
			.send({ mutations: tooMany });

		expect(resTooMany.status).toBe(400);
		expect(apiErrorResponseSchema.parse(resTooMany.body).error.code).toBe(
			ERROR_CODES.VALIDATION_ERROR,
		);

		mockUnlockedOwner('shop_1');
		const resBadCursor = await apiRequest()
			.post('/api/v1/sync')
			.set('Cookie', VALID_COOKIE)
			.send({ cursor: 'not-a-valid-cursor!!!', mutations: [] });

		expect(resBadCursor.status).toBe(400);
		expect(apiErrorResponseSchema.parse(resBadCursor.body).error.code).toBe(
			ERROR_CODES.VALIDATION_ERROR,
		);
	});
});
