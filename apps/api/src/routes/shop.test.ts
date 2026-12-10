import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { SESSION_COOKIE_NAME } from '@/services/session';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=shop-route-test-session-token-placeholder`;

function mockUnlockedOwner(shopId = 'shop_1') {
	const now = new Date();
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_shop',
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

describe('/api/v1/shop routes (Supertest)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('GET /shop returns shop profile scoped strictly to session shopId', async () => {
		mockUnlockedOwner('shop_madina');
		const findUnique = vi.spyOn(prisma.shop, 'findUnique').mockResolvedValueOnce({
			id: 'shop_madina',
			name: "Auntie Ama's Provision Shop",
			area: 'Madina',
			kind: 'Provision Shop',
			momoNumber: '+233241234567',
			momoNetwork: 'MTN',
			language: 'en',
			voiceGuide: true,
			creditTermsDays: 30,
			dailySmsCap: 100,
			createdAt: new Date(),
			updatedAt: new Date(),
		} as never);

		const res = await apiRequest()
			.get('/api/v1/shop')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.shop.id).toBe('shop_madina');
		expect(findUnique).toHaveBeenCalledWith(
			expect.objectContaining({ where: { id: 'shop_madina' } }),
		);
	});

	it('PATCH /shop updates settings and writes a SHOP_UPDATED AuditEvent', async () => {
		mockUnlockedOwner('shop_1');

		const shopUpdate = vi.fn().mockResolvedValue({
			id: 'shop_1',
			name: 'Ama Provisions',
			area: 'Madina Market',
			kind: 'Provision Shop',
			momoNumber: '+233241234567',
			momoNetwork: 'MTN',
			language: 'tw',
			voiceGuide: false,
			creditTermsDays: 14,
			dailySmsCap: 100,
		});
		const auditCreate = vi.fn().mockResolvedValue({});

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				shop: { update: shopUpdate },
				auditEvent: { create: auditCreate },
			});
		});

		const res = await apiRequest()
			.patch('/api/v1/shop')
			.set('Cookie', VALID_COOKIE)
			.send({
				name: 'Ama Provisions',
				language: 'tw',
				voiceGuide: false,
				creditTermsDays: 14,
			});

		expect(res.status).toBe(200);
		expect(res.body.shop.language).toBe('tw');
		expect(res.body.shop.creditTermsDays).toBe(14);
		expect(shopUpdate).toHaveBeenCalledWith(
			expect.objectContaining({ where: { id: 'shop_1' } }),
		);
		expect(auditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					shopId: 'shop_1',
					actor: 'owner_1',
					action: 'SHOP_UPDATED',
				}),
			}),
		);
	});

	it('PATCH /shop rejects invalid creditTermsDays outside 1..365', async () => {
		mockUnlockedOwner('shop_1');

		const res = await apiRequest()
			.patch('/api/v1/shop')
			.set('Cookie', VALID_COOKIE)
			.send({ creditTermsDays: 0 });

		expect(res.status).toBe(400);
		expect(apiErrorResponseSchema.parse(res.body).error.code).toBe(
			ERROR_CODES.VALIDATION_ERROR,
		);
	});

	it('PUT /shop/momo normalizes Ghana phone, saves network, and logs AuditEvent', async () => {
		mockUnlockedOwner('shop_1');

		const shopUpdate = vi.fn().mockResolvedValue({
			id: 'shop_1',
			name: "Auntie Ama's Shop",
			momoNumber: '+233249876543',
			momoNetwork: 'TELECEL',
		});
		const auditCreate = vi.fn().mockResolvedValue({});

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				shop: { update: shopUpdate },
				auditEvent: { create: auditCreate },
			});
		});

		const res = await apiRequest()
			.put('/api/v1/shop/momo')
			.set('Cookie', VALID_COOKIE)
			.send({ momoNumber: '024 987 6543', momoNetwork: 'TELECEL' });

		expect(res.status).toBe(200);
		expect(shopUpdate).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'shop_1' },
				data: { momoNumber: '+233249876543', momoNetwork: 'TELECEL' },
			}),
		);
		expect(auditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					action: 'SHOP_MOMO_UPDATED',
					metadata: { momoNetwork: 'TELECEL', momoLast4: '6543' },
				}),
			}),
		);
	});

	it('POST /shop/momo/name-check resolves MoMo account name for confirmation', async () => {
		mockUnlockedOwner('shop_1');

		const res = await apiRequest()
			.post('/api/v1/shop/momo/name-check')
			.set('Cookie', VALID_COOKIE)
			.send({ momoNumber: '055 111 2233', momoNetwork: 'MTN' });

		expect(res.status).toBe(200);
		expect(res.body).toEqual({
			verified: true,
			accountName: 'Ka Book Merchant (MTN 2233)',
			momoNumber: '+233551112233',
			momoNetwork: 'MTN',
			source: 'mock',
		});
	});
});
