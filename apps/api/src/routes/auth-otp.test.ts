import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import logger from '@/utils/logger';
import { apiRequest } from '@/test/helpers';
import {
	buildOtpSmsBody,
	hashOtp,
	maskPhone,
	OTP_MAX_PER_PHONE_PER_HOUR,
	verifyOtpHash,
} from '@/services/otp';

describe('OTP crypto & redaction helpers', () => {
	it('verifies matching OTP hashes and rejects wrong code or phone', () => {
		const hash = hashOtp('+233241234567', '482910');
		expect(hash).not.toContain('482910');
		expect(verifyOtpHash('+233241234567', '482910', hash)).toBe(true);
		expect(verifyOtpHash('+233241234567', '482911', hash)).toBe(false);
		expect(verifyOtpHash('+233241234568', '482910', hash)).toBe(false);
	});

	it('masks phones to last 4 digits and keeps OTP SMS under 160 chars', () => {
		expect(maskPhone('+233241234567')).toBe('****4567');
		expect(buildOtpSmsBody('123456').length).toBeLessThanOrEqual(160);
	});
});

describe('POST /api/v1/auth/otp & /otp/call (Supertest)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('normalizes phone, stores hashed OTP, invalidates prior codes, queues SMS, and redacts logs', async () => {
		const updateMany = vi.fn().mockResolvedValue({ count: 1 });
		const createOtp = vi.fn().mockResolvedValue({ id: 'otp_1' });
		const createSms = vi.fn().mockResolvedValue({ id: 'sms_1' });
		const infoSpy = vi.spyOn(logger, 'info');

		vi.spyOn(prisma.otpCode, 'count').mockResolvedValueOnce(0);
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				otpCode: { updateMany, create: createOtp },
				smsMessage: { create: createSms },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/auth/otp')
			.send({ phone: '024 123 4567' });

		expect(res.status).toBe(200);
		expect(res.body).toEqual({
			sent: true,
			channel: 'sms',
			expiresInSeconds: 600,
		});

		expect(updateMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { phone: '+233241234567', consumedAt: null },
			}),
		);

		const createdOtp = createOtp.mock.calls[0]?.[0]?.data as {
			phone: string;
			codeHash: string;
			attempts: number;
		};
		expect(createdOtp.phone).toBe('+233241234567');
		expect(createdOtp.codeHash).toMatch(/^[a-f0-9]{64}$/);
		expect(createdOtp.attempts).toBe(0);

		const createdSms = createSms.mock.calls[0]?.[0]?.data as {
			toPhone: string;
			kind: string;
			body: string;
		};
		expect(createdSms.toPhone).toBe('+233241234567');
		expect(createdSms.kind).toBe('OTP');
		const rawCodeMatch = /(\d{6})/.exec(createdSms.body);
		expect(rawCodeMatch).not.toBeNull();
		const rawCode = rawCodeMatch![1];
		expect(verifyOtpHash('+233241234567', rawCode, createdOtp.codeHash)).toBe(
			true,
		);

		// Ensure logger NEVER emits full phone number or raw 6-digit OTP
		const loggedStrings = infoSpy.mock.calls
			.map((args) => args.map(String).join(' '))
			.join('\n');
		expect(loggedStrings).not.toContain('+233241234567');
		expect(loggedStrings).not.toContain('0241234567');
		expect(loggedStrings).not.toContain(rawCode);
		expect(loggedStrings).toContain('****4567');
	});

	it('supports POST /api/v1/auth/otp/call', async () => {
		vi.spyOn(prisma.otpCode, 'count').mockResolvedValueOnce(1);
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				otpCode: {
					updateMany: vi.fn().mockResolvedValue({ count: 0 }),
					create: vi.fn().mockResolvedValue({ id: 'otp_2' }),
				},
				smsMessage: { create: vi.fn().mockResolvedValue({ id: 'sms_2' }) },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/auth/otp/call')
			.send({ phone: '+233551234567' });

		expect(res.status).toBe(200);
		expect(res.body).toEqual({
			sent: true,
			channel: 'call',
			expiresInSeconds: 600,
		});
	});

	it('returns 429 RATE_LIMITED on the 6th OTP request for the same phone in 1 hour', async () => {
		vi.spyOn(prisma.otpCode, 'count').mockResolvedValueOnce(
			OTP_MAX_PER_PHONE_PER_HOUR,
		);

		const res = await apiRequest()
			.post('/api/v1/auth/otp')
			.send({ phone: '0241234567' });

		expect(res.status).toBe(429);
		const parsed = apiErrorResponseSchema.parse(res.body);
		expect(parsed.error.code).toBe(ERROR_CODES.RATE_LIMITED);
	});

	it('returns 400 VALIDATION_ERROR for an invalid phone number', async () => {
		const res = await apiRequest()
			.post('/api/v1/auth/otp')
			.send({ phone: '12345' });

		expect(res.status).toBe(400);
		const parsed = apiErrorResponseSchema.parse(res.body);
		expect(parsed.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
	});
});
