import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { SESSION_COOKIE_NAME } from '@/services/session';
import { hashPortalToken } from '@/utils/portalToken';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=customers-privacy-test-session-token`;

function mockUnlockedOwner(shopId = 'shop_1') {
	const now = new Date();
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_priv',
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

describe('Customer archive, restore, portal-link reset & Act 843 deletion', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('POST /customers/:id/archive rejects non-zero balance unless confirmWithBalance is true', async () => {
		const now = new Date();
		mockUnlockedOwner('shop_1');

		const customerWithBalance = {
			id: 'c_1',
			shopId: 'shop_1',
			name: 'Kofi',
			phone: '+233240000001',
			creditLimit: null,
			lastReminderAt: null,
			archivedAt: null,
			createdAt: now,
			updatedAt: now,
			entries: [
				{
					id: 'e1',
					type: 'CREDIT',
					amount: 5000,
					reversesId: null,
					createdAt: now,
				},
			],
		};

		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce(
			customerWithBalance as never,
		);

		const blocked = await apiRequest()
			.post('/api/v1/customers/c_1/archive')
			.set('Cookie', VALID_COOKIE)
			.send({});

		expect(blocked.status).toBe(409);
		expect(apiErrorResponseSchema.parse(blocked.body).error.code).toBe(
			ERROR_CODES.CUSTOMER_HAS_BALANCE,
		);

		// With explicit confirmation => succeeds
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce(
			customerWithBalance as never,
		);
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				customer: {
					update: vi.fn().mockResolvedValue({
						...customerWithBalance,
						archivedAt: now,
					}),
				},
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			});
		});

		const confirmed = await apiRequest()
			.post('/api/v1/customers/c_1/archive')
			.set('Cookie', VALID_COOKIE)
			.send({ confirmWithBalance: true });

		expect(confirmed.status).toBe(200);
		expect(confirmed.body.customer.archivedAt).not.toBeNull();
	});

	it('POST /customers/:id/restore restores archived customer but blocks anonymised customer', async () => {
		const now = new Date();
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce({
			id: 'c_1',
			anonymisedAt: null,
		} as never);
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				customer: {
					update: vi.fn().mockResolvedValue({
						id: 'c_1',
						shopId: 'shop_1',
						name: 'Kofi',
						phone: '+233240000001',
						creditLimit: null,
						lastReminderAt: null,
						archivedAt: null,
						createdAt: now,
						updatedAt: now,
						entries: [],
					}),
				},
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			});
		});

		const okRes = await apiRequest()
			.post('/api/v1/customers/c_1/restore')
			.set('Cookie', VALID_COOKIE);
		expect(okRes.status).toBe(200);
		expect(okRes.body.customer.archivedAt).toBeNull();

		// Anonymised customer cannot be restored
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce({
			id: 'c_del',
			anonymisedAt: now,
		} as never);
		const conflictRes = await apiRequest()
			.post('/api/v1/customers/c_del/restore')
			.set('Cookie', VALID_COOKIE);
		expect(conflictRes.status).toBe(409);
		expect(apiErrorResponseSchema.parse(conflictRes.body).error.code).toBe(
			ERROR_CODES.CONFLICT,
		);
	});

	it('POST /customers/:id/portal-link rotates hashed 32-byte token and clears lockouts', async () => {
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce({
			id: 'c_1',
			anonymisedAt: null,
		} as never);

		const custUpdate = vi.fn().mockResolvedValue({});
		const auditCreate = vi.fn().mockResolvedValue({});
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				customer: { update: custUpdate },
				auditEvent: { create: auditCreate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/customers/c_1/portal-link')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(typeof res.body.portalToken).toBe('string');
		expect(res.body.portalToken.length).toBeGreaterThanOrEqual(40);
		expect(res.body.portalPath).toBe(`/p/${res.body.portalToken}`);

		const savedData = custUpdate.mock.calls[0]?.[0]?.data as {
			portalTokenHash: string;
			portalFailedChecks: number;
			portalLockedUntil: null;
		};
		expect(savedData.portalTokenHash).toBe(hashPortalToken(res.body.portalToken));
		expect(savedData.portalFailedChecks).toBe(0);
		expect(savedData.portalLockedUntil).toBeNull();
	});

	it('DELETE /customers/:id/personal-data anonymises PII without deleting ledger entries', async () => {
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce({
			id: 'c_act843',
			archivedAt: null,
		} as never);

		const custUpdate = vi.fn().mockResolvedValue({});
		const auditCreate = vi.fn().mockResolvedValue({});
		const ledgerDelete = vi.fn();
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				customer: { update: custUpdate },
				auditEvent: { create: auditCreate },
				ledgerEntry: { deleteMany: ledgerDelete },
			});
		});

		const res = await apiRequest()
			.delete('/api/v1/customers/c_act843/personal-data')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body).toEqual({ deleted: true, customerId: 'c_act843' });
		expect(custUpdate).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'c_act843' },
				data: expect.objectContaining({
					name: 'Deleted customer',
					phone: 'deleted:c_act843',
					anonymisedAt: expect.any(Date),
				}),
			}),
		);
		expect(ledgerDelete).not.toHaveBeenCalled();
		expect(auditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					action: 'CUSTOMER_PERSONAL_DATA_DELETED',
					targetId: 'c_act843',
				}),
			}),
		);
	});
});
