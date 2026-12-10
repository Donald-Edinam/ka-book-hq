import rateLimit from 'express-rate-limit';
import { ERROR_CODES } from '@ka-book/shared';

function rateLimitMessage(message: string) {
	return {
		error: {
			code: ERROR_CODES.RATE_LIMITED,
			message,
		},
	};
}

export const apiRateLimiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	max: 100,
	standardHeaders: true,
	legacyHeaders: false,
	message: rateLimitMessage('Too many requests. Please slow down and try again.'),
});

export const authRateLimiter = rateLimit({
	windowMs: 15 * 60 * 1000,
	max: 20,
	standardHeaders: true,
	legacyHeaders: false,
	message: rateLimitMessage('Too many auth attempts. Please wait and try again.'),
});

/** 20 OTP requests per IP per hour (paired with 5 per phone per hour in otp service). */
export const otpIpRateLimiter = rateLimit({
	windowMs: 60 * 60 * 1000,
	max: 20,
	standardHeaders: true,
	legacyHeaders: false,
	message: rateLimitMessage(
		'Too many code requests from this network. Please wait an hour and try again.',
	),
});
