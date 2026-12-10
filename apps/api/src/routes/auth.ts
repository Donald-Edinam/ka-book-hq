import { Router } from 'express';
import { otpRequestSchema, type OtpRequestInput } from '@ka-book/shared';
import { otpIpRateLimiter } from '@/middleware/rateLimit';
import { validate } from '@/middleware/validate';
import { requestOtp } from '@/services/otp';

const router = Router();

router.post(
	'/otp',
	otpIpRateLimiter,
	validate({ body: otpRequestSchema }),
	async (req, res) => {
		const { phone } = req.validated?.body as OtpRequestInput;
		const result = await requestOtp({ phone, channel: 'sms' });
		res.status(200).json(result);
	},
);

router.post(
	'/otp/call',
	otpIpRateLimiter,
	validate({ body: otpRequestSchema }),
	async (req, res) => {
		const { phone } = req.validated?.body as OtpRequestInput;
		const result = await requestOtp({ phone, channel: 'call' });
		res.status(200).json(result);
	},
);

router.post('/verify', (_req, res) => {
	res.status(501).json({
		error: { code: 'INTERNAL_ERROR', message: 'OTP verify not implemented yet.' },
	});
});

export default router;
