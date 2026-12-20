import crypto from 'node:crypto';
import { ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import config from '@/config/environment';
import ApiError from '@/utils/ApiError';
import logger from '@/utils/logger';

export const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_TTL_SECONDS = 600;
export const OTP_MAX_PER_PHONE_PER_HOUR = 5;
export const OTP_MAX_ATTEMPTS = 5;

const ONE_HOUR_MS = 60 * 60 * 1000;

export type OtpChannel = 'sms' | 'call';

function getOtpSecret(): string {
	const secret = process.env.OTP_SECRET;
	if (secret && secret.length >= 16) {
		return secret;
	}
	if (config.isProduction) {
		throw new Error('OTP_SECRET must be set (>= 16 chars) in production');
	}
	return 'ka-book-dev-otp-secret-do-not-use-in-prod';
}

/**
 * Masks an E.164 phone number for logs so only the last 4 digits appear.
 */
export function maskPhone(phone: string): string {
	const last4 = phone.slice(-4);
	return `****${last4}`;
}

export function generateOtpCode(): string {
	return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function hashOtp(phone: string, code: string): string {
	return crypto
		.createHmac('sha256', getOtpSecret())
		.update(`${phone}:${code}`)
		.digest('hex');
}

export function verifyOtpHash(
	phone: string,
	code: string,
	expectedHash: string,
): boolean {
	const actual = Buffer.from(hashOtp(phone, code), 'hex');
	const expected = Buffer.from(expectedHash, 'hex');
	if (actual.length !== expected.length) {
		return false;
	}
	return crypto.timingSafeEqual(actual, expected);
}

export function buildOtpSmsBody(code: string): string {
	return `Your Ka Book code is ${code}. It expires in 10 minutes. Do not share it.`;
}

export interface RequestOtpParams {
	phone: string;
	channel: OtpChannel;
	now?: Date;
}

export interface RequestOtpResult {
	sent: true;
	channel: OtpChannel;
	expiresInSeconds: number;
}

export async function requestOtp({
	phone,
	channel,
	now = new Date(),
}: RequestOtpParams): Promise<RequestOtpResult> {
	const oneHourAgo = new Date(now.getTime() - ONE_HOUR_MS);
	const recentCount = await prisma.otpCode.count({
		where: {
			phone,
			createdAt: { gte: oneHourAgo },
		},
	});

	const maxPerPhonePerHour = config.isDevelopment
		? 100
		: OTP_MAX_PER_PHONE_PER_HOUR;

	if (recentCount >= maxPerPhonePerHour) {
		throw new ApiError(
			429,
			ERROR_CODES.RATE_LIMITED,
			'Too many code requests for this phone number. Please wait an hour and try again.',
		);
	}

	const code = generateOtpCode();
	const codeHash = hashOtp(phone, code);
	const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

	await prisma.$transaction(async (tx) => {
		// Invalidate any previously issued active OTP codes for this phone
		await tx.otpCode.updateMany({
			where: {
				phone,
				consumedAt: null,
			},
			data: {
				consumedAt: now,
			},
		});

		await tx.otpCode.create({
			data: {
				phone,
				codeHash,
				expiresAt,
				attempts: 0,
			},
		});

		// Enqueue transactional OTP delivery (never delayed by quiet hours)
		await tx.smsMessage.create({
			data: {
				toPhone: phone,
				kind: 'OTP',
				body: buildOtpSmsBody(code),
				status: 'QUEUED',
				sendAfter: now,
			},
		});
	});

	logger.info(`OTP requested for ${maskPhone(phone)} via ${channel}`);
	if (!config.isProduction && process.env.NODE_ENV !== 'test') {
		logger.info(`[DEV/SANDBOX OTP] ${maskPhone(phone)} -> ${code}`);
	}

	return {
		sent: true,
		channel,
		expiresInSeconds: OTP_TTL_SECONDS,
	};
}

export interface ConsumeOtpParams {
	phone: string;
	code: string;
	now?: Date;
}

/**
 * Verifies and consumes the latest unconsumed OTP code for a phone number.
 * Enforces 10-minute expiration and max 5 tries (5th failed guess permanently invalidates the OTP).
 */
export async function consumeOtp({
	phone,
	code,
	now = new Date(),
}: ConsumeOtpParams): Promise<void> {
	const otp = await prisma.otpCode.findFirst({
		where: {
			phone,
			consumedAt: null,
		},
		orderBy: { createdAt: 'desc' },
	});

	if (!otp) {
		throw new ApiError(
			400,
			ERROR_CODES.INVALID_OTP,
			'Code is invalid or has already been used. Request a new code.',
		);
	}

	if (otp.expiresAt.getTime() <= now.getTime()) {
		await prisma.otpCode.update({
			where: { id: otp.id },
			data: { consumedAt: now },
		});
		throw new ApiError(
			400,
			ERROR_CODES.OTP_EXPIRED,
			'This code has expired. Request a new code.',
		);
	}

	if (otp.attempts >= OTP_MAX_ATTEMPTS) {
		await prisma.otpCode.update({
			where: { id: otp.id },
			data: { consumedAt: now },
		});
		throw new ApiError(
			429,
			ERROR_CODES.RATE_LIMITED,
			'Too many wrong attempts. Request a new code.',
		);
	}

	const isValid = verifyOtpHash(phone, code, otp.codeHash);
	if (!isValid) {
		const nextAttempts = otp.attempts + 1;
		const exhausted = nextAttempts >= OTP_MAX_ATTEMPTS;

		await prisma.otpCode.update({
			where: { id: otp.id },
			data: {
				attempts: nextAttempts,
				...(exhausted && { consumedAt: now }),
			},
		});

		if (exhausted) {
			throw new ApiError(
				429,
				ERROR_CODES.RATE_LIMITED,
				'Too many wrong attempts. Request a new code.',
			);
		}

		throw new ApiError(
			400,
			ERROR_CODES.INVALID_OTP,
			'Incorrect code. Please check the SMS and try again.',
		);
	}

	await prisma.otpCode.update({
		where: { id: otp.id },
		data: { consumedAt: now },
	});
}
