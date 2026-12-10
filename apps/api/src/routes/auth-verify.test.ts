import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { hashOtp } from '@/services/otp';
import { SESSION_COOKIE_NAME } from '@/services/session';

describe('POST /api/v1/auth/verify (Supertest)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('provisions Shop + Owner on first sign-up and sets an HttpOnly session cookie', async () => {
		const phone = '+233241234567';
		const code = '123456';
		const now = new Date();

		vi.spyOn(prisma.otpCode, 'findFirst').mockResolvedValueOnce({
			id: 'otp_1',
			phone,
			codeHash: hashOtp(phone, code),
			expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
			attempts: 0,
			consumedAt: null,
			createdAt: now,
		});
		const otpUpdate = vi
			.spyOn(prisma.otpCode, 'update')
			.mockResolvedValueOnce({} as never);

		const shopCreate = vi.fn().mockResolvedValue({
			id: 'shop_new',
			name: '',
			language: 'en',
			voiceGuide: true,
		});
		const ownerCreate = vi.fn().mockResolvedValue({
			id: 'owner_new',
			shopId: 'shop_new',
			phone,
			pinHash: null,
		});
		const sessionCreate = vi.fn().mockImplementation(async ({ data }) => ({
			id: 'sess_1',
			...data,
		}));

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				owner: {
					findUnique: vi.fn().mockResolvedValue(null),
					create: ownerCreate,
				},
				shop: { create: shopCreate },
				session: { create: sessionCreate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/auth/verify')
			.send({ phone: '024 123 4567', code });

		expect(res.status).toBe(200);
		expect(res.body).toEqual({
			isNewOwner: true,
			needsPinSetup: true,
			owner: { id: 'owner_new', phone, shopId: 'shop_new' },
			shop: { id: 'shop_new', name: '', language: 'en', voiceGuide: true },
		});

		expect(otpUpdate).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { id: 'otp_1' },
				data: expect.objectContaining({ consumedAt: expect.any(Date) }),
			}),
		);
		expect(shopCreate).toHaveBeenCalledTimes(1);
		expect(ownerCreate).toHaveBeenCalledTimes(1);
		expect(sessionCreate).toHaveBeenCalledTimes(1);

		const setCookie = res.headers['set-cookie'];
		expect(setCookie).toBeDefined();
		const cookieStr = Array.isArray(setCookie) ? setCookie.join('; ') : setCookie;
		expect(cookieStr).toContain(`${SESSION_COOKIE_NAME}=`);
		expect(cookieStr).toContain('HttpOnly');
		expect(cookieStr).toContain('SameSite=Lax');
	});

	it('reuses existing Shop + Owner for a returning owner', async () => {
		const phone = '+233551234567';
		const code = '654321';
		const now = new Date();

		vi.spyOn(prisma.otpCode, 'findFirst').mockResolvedValueOnce({
			id: 'otp_2',
			phone,
			codeHash: hashOtp(phone, code),
			expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
			attempts: 0,
			consumedAt: null,
			createdAt: now,
		});
		vi.spyOn(prisma.otpCode, 'update').mockResolvedValueOnce({} as never);

		const existingShop = {
			id: 'shop_existing',
			name: "Auntie Ama's Shop",
			language: 'tw',
			voiceGuide: false,
		};
		const existingOwner = {
			id: 'owner_existing',
			shopId: 'shop_existing',
			phone,
			pinHash: '$argon2id$hashedpin',
			shop: existingShop,
		};

		const shopCreate = vi.fn();
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				owner: {
					findUnique: vi.fn().mockResolvedValue(existingOwner),
					update: vi.fn().mockResolvedValue(existingOwner),
				},
				shop: { create: shopCreate },
				session: {
					create: vi.fn().mockImplementation(async ({ data }) => ({
						id: 'sess_2',
						...data,
					})),
				},
			});
		});

		const res = await apiRequest()
			.post('/api/v1/auth/verify')
			.send({ phone, code });

		expect(res.status).toBe(200);
		expect(shopCreate).not.toHaveBeenCalled();
		expect(res.body).toEqual({
			isNewOwner: false,
			needsPinSetup: false,
			owner: { id: 'owner_existing', phone, shopId: 'shop_existing' },
			shop: existingShop,
		});
	});

	it('rejects expired OTP codes with 400 OTP_EXPIRED', async () => {
		const phone = '+233241234567';
		const past = new Date(Date.now() - 60_000);

		vi.spyOn(prisma.otpCode, 'findFirst').mockResolvedValueOnce({
			id: 'otp_exp',
			phone,
			codeHash: hashOtp(phone, '111111'),
			expiresAt: past,
			attempts: 0,
			consumedAt: null,
			createdAt: new Date(past.getTime() - 600_000),
		});
		vi.spyOn(prisma.otpCode, 'update').mockResolvedValueOnce({} as never);

		const res = await apiRequest()
			.post('/api/v1/auth/verify')
			.send({ phone, code: '111111' });

		expect(res.status).toBe(400);
		expect(apiErrorResponseSchema.parse(res.body).error.code).toBe(
			ERROR_CODES.OTP_EXPIRED,
		);
	});

	it('increments attempts on wrong OTP and permanently invalidates on the 5th failed guess', async () => {
		const phone = '+233241234567';
		const future = new Date(Date.now() + 300_000);

		// 4th attempt (index 3 -> 4): returns 400 INVALID_OTP, not consumed yet
		vi.spyOn(prisma.otpCode, 'findFirst').mockResolvedValueOnce({
			id: 'otp_tries',
			phone,
			codeHash: hashOtp(phone, '999999'),
			expiresAt: future,
			attempts: 3,
			consumedAt: null,
			createdAt: new Date(),
		});
		const update4 = vi
			.spyOn(prisma.otpCode, 'update')
			.mockResolvedValueOnce({} as never);

		const res4 = await apiRequest()
			.post('/api/v1/auth/verify')
			.send({ phone, code: '000000' });

		expect(res4.status).toBe(400);
		expect(apiErrorResponseSchema.parse(res4.body).error.code).toBe(
			ERROR_CODES.INVALID_OTP,
		);
		expect(update4).toHaveBeenCalledWith({
			where: { id: 'otp_tries' },
			data: { attempts: 4 },
		});

		// 5th attempt (index 4 -> 5): sets consumedAt and returns 429 RATE_LIMITED
		vi.spyOn(prisma.otpCode, 'findFirst').mockResolvedValueOnce({
			id: 'otp_tries',
			phone,
			codeHash: hashOtp(phone, '999999'),
			expiresAt: future,
			attempts: 4,
			consumedAt: null,
			createdAt: new Date(),
		});
		const update5 = vi
			.spyOn(prisma.otpCode, 'update')
			.mockResolvedValueOnce({} as never);

		const res5 = await apiRequest()
			.post('/api/v1/auth/verify')
			.send({ phone, code: '000000' });

		expect(res5.status).toBe(429);
		expect(apiErrorResponseSchema.parse(res5.body).error.code).toBe(
			ERROR_CODES.RATE_LIMITED,
		);
		expect(update5).toHaveBeenCalledWith({
			where: { id: 'otp_tries' },
			data: { attempts: 5, consumedAt: expect.any(Date) },
		});
	});
});
