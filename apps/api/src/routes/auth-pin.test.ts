import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { hashOtp } from '@/services/otp';
import { hashPin, verifyPinHash } from '@/services/pin';
import { SESSION_COOKIE_NAME } from '@/services/session';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=test-session-token-32-bytes-placeholder`;

function mockActiveSession(ownerOverrides: Record<string, unknown> = {}) {
	const future = new Date(Date.now() + 24 * 60 * 60 * 1000);
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_1',
		ownerId: 'owner_1',
		tokenHash: 'hashed',
		pinUnlockedAt: null,
		expiresAt: future,
		revokedAt: null,
		userAgent: null,
		createdAt: new Date(),
		owner: {
			id: 'owner_1',
			shopId: 'shop_1',
			phone: '+233241234567',
			pinHash: null,
			pinFailedAttempts: 0,
			pinLockedUntil: null,
			lastSeenAt: new Date(),
			createdAt: new Date(),
			updatedAt: new Date(),
			shop: { id: 'shop_1', name: 'Test Shop' },
			...ownerOverrides,
		},
	} as never);
}

describe('Argon2id PIN hashing', () => {
	it('hashes a 4-digit PIN with Argon2id and verifies accurately', async () => {
		const hashed = await hashPin('4920');
		expect(hashed.startsWith('$argon2id$')).toBe(true);
		expect(hashed).not.toContain('4920');
		expect(await verifyPinHash(hashed, '4920')).toBe(true);
		expect(await verifyPinHash(hashed, '4921')).toBe(false);
	});
});

describe('POST /api/v1/auth/pin, /pin/unlock, /pin/reset (Supertest)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('sets initial PIN with Argon2id hash and rejects setting a second time', async () => {
		mockActiveSession({ pinHash: null });

		const ownerUpdate = vi.fn().mockResolvedValue({});
		const sessionUpdate = vi.fn().mockResolvedValue({});
		const auditCreate = vi.fn().mockResolvedValue({});
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				owner: { update: ownerUpdate },
				session: { update: sessionUpdate },
				auditEvent: { create: auditCreate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/auth/pin')
			.set('Cookie', VALID_COOKIE)
			.send({ pin: '1357' });

		expect(res.status).toBe(200);
		expect(res.body).toEqual({ pinSet: true });
		const savedPinHash = ownerUpdate.mock.calls[0]?.[0]?.data?.pinHash as string;
		expect(savedPinHash.startsWith('$argon2id$')).toBe(true);
		expect(await verifyPinHash(savedPinHash, '1357')).toBe(true);

		// Already set => 409 CONFLICT
		mockActiveSession({ pinHash: savedPinHash });
		const res2 = await apiRequest()
			.post('/api/v1/auth/pin')
			.set('Cookie', VALID_COOKIE)
			.send({ pin: '2468' });

		expect(res2.status).toBe(409);
		expect(apiErrorResponseSchema.parse(res2.body).error.code).toBe(
			ERROR_CODES.CONFLICT,
		);
	});

	it('unlocks session on correct PIN and resets failure counter to 0', async () => {
		const storedHash = await hashPin('2580');
		mockActiveSession({
			pinHash: storedHash,
			pinFailedAttempts: 3,
			pinLockedUntil: null,
		});

		const ownerUpdate = vi.fn().mockResolvedValue({});
		const sessionUpdate = vi.fn().mockResolvedValue({});
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				owner: { update: ownerUpdate },
				session: { update: sessionUpdate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/auth/pin/unlock')
			.set('Cookie', VALID_COOKIE)
			.send({ pin: '2580' });

		expect(res.status).toBe(200);
		expect(res.body).toEqual({ unlocked: true });
		expect(ownerUpdate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					pinFailedAttempts: 0,
					pinLockedUntil: null,
				}),
			}),
		);
	});

	it('locks PIN for 15 minutes on 5th wrong attempt and blocks during lockout window', async () => {
		const storedHash = await hashPin('2580');
		mockActiveSession({
			pinHash: storedHash,
			pinFailedAttempts: 4,
			pinLockedUntil: null,
		});
		const ownerUpdate = vi
			.spyOn(prisma.owner, 'update')
			.mockResolvedValueOnce({} as never);

		const res5 = await apiRequest()
			.post('/api/v1/auth/pin/unlock')
			.set('Cookie', VALID_COOKIE)
			.send({ pin: '0000' });

		expect(res5.status).toBe(429);
		expect(apiErrorResponseSchema.parse(res5.body).error.code).toBe(
			ERROR_CODES.PIN_LOCKED,
		);
		expect(ownerUpdate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					pinFailedAttempts: 5,
					pinLockedUntil: expect.any(Date),
				}),
			}),
		);

		// Attempting even the right PIN during active lockout stays locked
		mockActiveSession({
			pinHash: storedHash,
			pinFailedAttempts: 5,
			pinLockedUntil: new Date(Date.now() + 10 * 60 * 1000),
		});

		const resLocked = await apiRequest()
			.post('/api/v1/auth/pin/unlock')
			.set('Cookie', VALID_COOKIE)
			.send({ pin: '2580' });

		expect(resLocked.status).toBe(429);
		expect(apiErrorResponseSchema.parse(resLocked.body).error.code).toBe(
			ERROR_CODES.PIN_LOCKED,
		);
	});

	it('revokes all active sessions and clears cookie on 10th wrong PIN attempt', async () => {
		const storedHash = await hashPin('2580');
		mockActiveSession({
			pinHash: storedHash,
			pinFailedAttempts: 9,
			pinLockedUntil: null,
		});

		const ownerUpdate = vi.fn().mockResolvedValue({});
		const sessionRevoke = vi.fn().mockResolvedValue({ count: 2 });
		const auditCreate = vi.fn().mockResolvedValue({});
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				owner: { update: ownerUpdate },
				session: { updateMany: sessionRevoke },
				auditEvent: { create: auditCreate },
			});
		});

		const res10 = await apiRequest()
			.post('/api/v1/auth/pin/unlock')
			.set('Cookie', VALID_COOKIE)
			.send({ pin: '9999' });

		expect(res10.status).toBe(401);
		expect(apiErrorResponseSchema.parse(res10.body).error.code).toBe(
			ERROR_CODES.UNAUTHORIZED,
		);
		expect(sessionRevoke).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { ownerId: 'owner_1', revokedAt: null },
				data: { revokedAt: expect.any(Date) },
			}),
		);
		const setCookie = res10.headers['set-cookie'];
		const cookieStr = Array.isArray(setCookie) ? setCookie.join('; ') : setCookie;
		expect(cookieStr).toContain(`${SESSION_COOKIE_NAME}=;`);
	});

	it('resets PIN only with a valid fresh OTP and clears lockout counters', async () => {
		const phone = '+233241234567';
		const code = '777888';

		// Invalid OTP rejected
		vi.spyOn(prisma.otpCode, 'findFirst').mockResolvedValueOnce(null);
		const badRes = await apiRequest()
			.post('/api/v1/auth/pin/reset')
			.send({ phone, code: '000000', newPin: '6420' });
		expect(badRes.status).toBe(400);
		expect(apiErrorResponseSchema.parse(badRes.body).error.code).toBe(
			ERROR_CODES.INVALID_OTP,
		);

		// Valid OTP succeeds, resets hash + lockouts + sets fresh cookie
		vi.spyOn(prisma.otpCode, 'findFirst').mockResolvedValueOnce({
			id: 'otp_reset',
			phone,
			codeHash: hashOtp(phone, code),
			expiresAt: new Date(Date.now() + 5 * 60 * 1000),
			attempts: 0,
			consumedAt: null,
			createdAt: new Date(),
		});
		vi.spyOn(prisma.otpCode, 'update').mockResolvedValueOnce({} as never);
		vi.spyOn(prisma.owner, 'findUnique').mockResolvedValueOnce({
			id: 'owner_1',
			shopId: 'shop_1',
			phone,
			shop: { id: 'shop_1', name: 'Test Shop' },
		} as never);

		const ownerUpdate = vi.fn().mockResolvedValue({});
		const revokeAll = vi.fn().mockResolvedValue({ count: 1 });
		const createSession = vi.fn().mockImplementation(async ({ data }) => ({
			id: 'sess_new',
			...data,
		}));
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				owner: { update: ownerUpdate },
				session: { updateMany: revokeAll, create: createSession },
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			});
		});

		const okRes = await apiRequest()
			.post('/api/v1/auth/pin/reset')
			.send({ phone: '0241234567', code, newPin: '6420' });

		expect(okRes.status).toBe(200);
		expect(okRes.body).toEqual({ pinReset: true });
		expect(ownerUpdate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					pinFailedAttempts: 0,
					pinLockedUntil: null,
				}),
			}),
		);
		const setCookie = okRes.headers['set-cookie'];
		const cookieStr = Array.isArray(setCookie) ? setCookie.join('; ') : setCookie;
		expect(cookieStr).toContain(`${SESSION_COOKIE_NAME}=`);
		expect(cookieStr).toContain('HttpOnly');
	});
});
