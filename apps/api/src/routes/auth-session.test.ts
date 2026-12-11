import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { SESSION_COOKIE_NAME } from '@/services/session';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=session-token-for-auth-me-and-logout-tests`;

function buildSessionRecord(overrides: {
	pinHash?: string | null;
	pinUnlockedAt?: Date | null;
	revokedAt?: Date | null;
	expiresAt?: Date;
	shopClosedAt?: Date | null;
} = {}) {
	const now = new Date();
	return {
		id: 'sess_100',
		ownerId: 'owner_100',
		tokenHash: 'hashed_token',
		pinUnlockedAt:
			'pinUnlockedAt' in overrides ? overrides.pinUnlockedAt : now,
		expiresAt:
			overrides.expiresAt ?? new Date(now.getTime() + 29 * 24 * 60 * 60 * 1000),
		revokedAt: overrides.revokedAt ?? null,
		userAgent: 'vitest',
		createdAt: now,
		owner: {
			id: 'owner_100',
			shopId: 'shop_100',
			phone: '+233241234567',
			pinHash: 'pinHash' in overrides ? overrides.pinHash : '$argon2id$hash',
			pinFailedAttempts: 0,
			pinLockedUntil: null,
			lastSeenAt: now,
			createdAt: now,
			updatedAt: now,
			shop: {
				id: 'shop_100',
				name: "Auntie Ama's Shop",
				area: 'Madina',
				kind: 'Provision Shop',
				momoNumber: '+233241234567',
				momoNetwork: 'MTN',
				language: 'en',
				voiceGuide: true,
				creditTermsDays: 30,
				closedAt: overrides.shopClosedAt ?? null,
			},
		},
	};
}

describe('GET /api/v1/auth/me, /logout, /logout-all & requireOwner/shopScope', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('GET /auth/me returns owner, shop summary, and plan flags for a valid session', async () => {
		vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce(
			buildSessionRecord() as never,
		);
		vi.spyOn(prisma.session, 'update').mockResolvedValueOnce({} as never);

		const res = await apiRequest()
			.get('/api/v1/auth/me')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body).toEqual({
			owner: {
				id: 'owner_100',
				phone: '+233241234567',
				shopId: 'shop_100',
				hasPin: true,
				pinUnlocked: true,
			},
			shop: {
				id: 'shop_100',
				name: "Auntie Ama's Shop",
				area: 'Madina',
				kind: 'Provision Shop',
				momoNumber: '+233241234567',
				momoNetwork: 'MTN',
				language: 'en',
				voiceGuide: true,
				creditTermsDays: 30,
				status: 'ACTIVE',
			},
			plan: {
				tier: 'free',
				multiStaff: false,
				livePayments: false,
			},
		});
	});

	it('GET /auth/me returns 401 UNAUTHORIZED without a cookie or on a revoked session', async () => {
		const resNoCookie = await apiRequest().get('/api/v1/auth/me');
		expect(resNoCookie.status).toBe(401);
		expect(apiErrorResponseSchema.parse(resNoCookie.body).error.code).toBe(
			ERROR_CODES.UNAUTHORIZED,
		);

		vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce(
			buildSessionRecord({ revokedAt: new Date() }) as never,
		);
		const resRevoked = await apiRequest()
			.get('/api/v1/auth/me')
			.set('Cookie', VALID_COOKIE);
		expect(resRevoked.status).toBe(401);
		expect(apiErrorResponseSchema.parse(resRevoked.body).error.code).toBe(
			ERROR_CODES.UNAUTHORIZED,
		);
	});

	it('POST /auth/logout revokes only the current session and clears cookie', async () => {
		vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce(
			buildSessionRecord() as never,
		);
		const sessionUpdate = vi
			.spyOn(prisma.session, 'update')
			.mockResolvedValue({} as never);

		const res = await apiRequest()
			.post('/api/v1/auth/logout')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body).toEqual({ loggedOut: true });
		expect(sessionUpdate).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'sess_100' },
				data: { revokedAt: expect.any(Date) },
			}),
		);
		const setCookie = res.headers['set-cookie'];
		const cookieStr = Array.isArray(setCookie) ? setCookie.join('; ') : setCookie;
		expect(cookieStr).toContain(`${SESSION_COOKIE_NAME}=;`);
	});

	it('POST /auth/logout-all revokes all active sessions across devices and clears cookie', async () => {
		vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce(
			buildSessionRecord() as never,
		);
		vi.spyOn(prisma.session, 'update').mockResolvedValueOnce({} as never);

		const revokeMany = vi.fn().mockResolvedValue({ count: 3 });
		const auditCreate = vi.fn().mockResolvedValue({});
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				session: { updateMany: revokeMany },
				auditEvent: { create: auditCreate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/auth/logout-all')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body).toEqual({ loggedOutAll: true, revokedCount: 3 });
		expect(revokeMany).toHaveBeenCalledWith({
			where: { ownerId: 'owner_100', revokedAt: null },
			data: { revokedAt: expect.any(Date) },
		});
		expect(auditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					shopId: 'shop_100',
					action: 'LOGOUT_ALL',
				}),
			}),
		);
	});

	it('requireOwner returns 401 PIN_REQUIRED when PIN unlock is older than 15 minutes', async () => {
		const twentyMinutesAgo = new Date(Date.now() - 20 * 60 * 1000);
		vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce(
			buildSessionRecord({ pinUnlockedAt: twentyMinutesAgo }) as never,
		);
		vi.spyOn(prisma.session, 'update').mockResolvedValueOnce({} as never);

		// /api/v1/shop uses requireAuth (= requireOwner) + requireShopScope (= shopScope)
		const res = await apiRequest()
			.get('/api/v1/shop')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(401);
		expect(apiErrorResponseSchema.parse(res.body).error.code).toBe(
			ERROR_CODES.PIN_REQUIRED,
		);
	});

	it('requireOwner allows unlocked session through to shop-scoped route', async () => {
		const record = buildSessionRecord({ pinUnlockedAt: new Date() });
		vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce(
			record as never,
		);
		vi.spyOn(prisma.session, 'update').mockResolvedValue({} as never);
		vi.spyOn(prisma.shop, 'findUnique').mockResolvedValueOnce(
			record.owner.shop as never,
		);

		const res = await apiRequest()
			.get('/api/v1/shop')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.shop.id).toBe('shop_100');
	});

	it('requireOwner also accepts Authorization: Bearer <opaque-token> for Expo mobile clients', async () => {
		const record = buildSessionRecord({ pinUnlockedAt: new Date() });
		vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce(
			record as never,
		);
		vi.spyOn(prisma.session, 'update').mockResolvedValue({} as never);
		vi.spyOn(prisma.shop, 'findUnique').mockResolvedValueOnce(
			record.owner.shop as never,
		);

		const res = await apiRequest()
			.get('/api/v1/shop')
			.set('Authorization', 'Bearer mobile-opaque-session-token-123456');

		expect(res.status).toBe(200);
		expect(res.body.shop.id).toBe('shop_100');
	});
});
