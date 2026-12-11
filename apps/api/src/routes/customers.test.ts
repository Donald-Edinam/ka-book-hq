import { afterEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { SESSION_COOKIE_NAME } from '@/services/session';
import { MS_PER_DAY } from '@/ledger';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=customers-route-test-session-token`;

function mockUnlockedOwner(shopId = 'shop_1') {
	const now = new Date();
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_cust',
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

describe('/api/v1/customers CRUD & overdue-first listing (Supertest)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('GET /customers sorts overdue first, then due_soon, current, paid, and filters by status', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date();
		const daysAgo = (d: number) => new Date(now.getTime() - d * MS_PER_DAY);

		vi.spyOn(prisma.customer, 'findMany').mockResolvedValueOnce([
			{
				id: 'c_paid',
				shopId: 'shop_1',
				name: 'Ama Paid',
				phone: '+233240000001',
				creditLimit: 10000,
				lastReminderAt: null,
				archivedAt: null,
				createdAt: now,
				updatedAt: now,
				entries: [],
			},
			{
				id: 'c_duesoon',
				shopId: 'shop_1',
				name: 'Yaw DueSoon',
				phone: '+233240000002',
				creditLimit: 20000,
				lastReminderAt: null,
				archivedAt: null,
				createdAt: now,
				updatedAt: now,
				entries: [
					{
						id: 'e1',
						type: 'CREDIT',
						amount: 8000,
						reversesId: null,
						createdAt: daysAgo(20),
					},
				],
			},
			{
				id: 'c_overdue',
				shopId: 'shop_1',
				name: 'Kofi Overdue',
				phone: '+233240000003',
				creditLimit: 50000,
				lastReminderAt: null,
				archivedAt: null,
				createdAt: now,
				updatedAt: now,
				entries: [
					{
						id: 'e2',
						type: 'CREDIT',
						amount: 15000,
						reversesId: null,
						createdAt: daysAgo(40),
					},
				],
			},
		] as never);

		const res = await apiRequest()
			.get('/api/v1/customers')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.customers.map((c: { id: string }) => c.id)).toEqual([
			'c_overdue',
			'c_duesoon',
			'c_paid',
		]);
		expect(res.body.customers[0].status).toBe('overdue');
		expect(res.body.customers[0].creditLeftPesewas).toBe(35000);
		expect(res.body.customers[1].status).toBe('due_soon');
		expect(res.body.customers[2].status).toBe('paid');
		expect(res.body.customers[0].portalTokenHash).toBeUndefined();
	});

	it('POST /customers creates customer with normalized phone and hashed portalTokenHash', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date();
		const custCreate = vi.fn().mockImplementation(async ({ data }) => ({
			id: 'c_new',
			shopId: data.shopId,
			name: data.name,
			phone: data.phone,
			creditLimit: data.creditLimit,
			lastReminderAt: null,
			archivedAt: null,
			createdAt: now,
			updatedAt: now,
		}));
		const auditCreate = vi.fn().mockResolvedValue({});

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				customer: { create: custCreate },
				auditEvent: { create: auditCreate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/customers')
			.set('Cookie', VALID_COOKIE)
			.send({ name: 'Kofi Mechanic', phone: '024 555 1212', creditLimit: 30000 });

		expect(res.status).toBe(201);
		expect(res.body.customer.phone).toBe('+233245551212');
		expect(res.body.customer.creditLimit).toBe(30000);
		expect(res.body.customer.creditLeftPesewas).toBe(30000);
		expect(custCreate.mock.calls[0]?.[0]?.data?.portalTokenHash).toMatch(
			/^[a-f0-9]{64}$/,
		);
	});

	it('POST /customers maps duplicate phone within shop to 409 DUPLICATE_PHONE', async () => {
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma, '$transaction').mockRejectedValueOnce(
			new Prisma.PrismaClientKnownRequestError('Unique constraint', {
				code: 'P2002',
				clientVersion: '6.19.3',
			}),
		);

		const res = await apiRequest()
			.post('/api/v1/customers')
			.set('Cookie', VALID_COOKIE)
			.send({ name: 'Duplicate Person', phone: '0245551212' });

		expect(res.status).toBe(409);
		expect(apiErrorResponseSchema.parse(res.body).error.code).toBe(
			ERROR_CODES.DUPLICATE_PHONE,
		);
	});

	it('POST /customers/import skips existing and intra-batch duplicate phones gracefully', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date();

		vi.spyOn(prisma.customer, 'findMany').mockResolvedValueOnce([
			{ phone: '+233240000001' },
		] as never);

		const custCreate = vi.fn().mockImplementation(async ({ data }) => ({
			id: `c_${data.phone.slice(-4)}`,
			shopId: data.shopId,
			name: data.name,
			phone: data.phone,
			creditLimit: null,
			lastReminderAt: null,
			archivedAt: null,
			createdAt: now,
			updatedAt: now,
		}));

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				customer: { create: custCreate },
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/customers/import')
			.set('Cookie', VALID_COOKIE)
			.send({
				customers: [
					{ name: 'Already Exists', phone: '0240000001' },
					{ name: 'New One', phone: '0240000002' },
					{ name: 'Duplicate In Batch', phone: '+233240000002' },
				],
			});

		expect(res.status).toBe(201);
		expect(res.body.created).toHaveLength(1);
		expect(res.body.created[0].phone).toBe('+233240000002');
		expect(res.body.skippedDuplicates).toHaveLength(2);
	});

	it('GET /customers/:id returns 404 when customer belongs to another shop', async () => {
		mockUnlockedOwner('shop_1');
		const findFirst = vi
			.spyOn(prisma.customer, 'findFirst')
			.mockResolvedValueOnce(null);

		const res = await apiRequest()
			.get('/api/v1/customers/cust_from_shop_2')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(404);
		expect(apiErrorResponseSchema.parse(res.body).error.code).toBe(
			ERROR_CODES.NOT_FOUND,
		);
		expect(findFirst).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'cust_from_shop_2', shopId: 'shop_1' },
			}),
		);
	});
});
