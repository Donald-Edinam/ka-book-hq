import { Router } from 'express';
import {
	otpRequestSchema,
	otpVerifySchema,
	type OtpRequestInput,
	type OtpVerifyInput,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import { authRateLimiter, otpIpRateLimiter } from '@/middleware/rateLimit';
import { validate } from '@/middleware/validate';
import { consumeOtp, requestOtp } from '@/services/otp';
import { createOwnerSession, setSessionCookie } from '@/services/session';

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

router.post(
	'/verify',
	authRateLimiter,
	validate({ body: otpVerifySchema }),
	async (req, res) => {
		const { phone, code } = req.validated?.body as OtpVerifyInput;
		const now = new Date();

		await consumeOtp({ phone, code, now });

		const userAgent = req.get('user-agent') ?? null;

		const { isNewOwner, owner, shop, rawToken, session } =
			await prisma.$transaction(async (tx) => {
				const existingOwner = await tx.owner.findUnique({
					where: { phone },
					include: { shop: true },
				});

				if (existingOwner) {
					const updatedOwner = await tx.owner.update({
						where: { id: existingOwner.id },
						data: { lastSeenAt: now },
					});

					const createdSession = await createOwnerSession({
						ownerId: updatedOwner.id,
						userAgent,
						pinUnlockedAt: now,
						now,
						tx,
					});

					return {
						isNewOwner: false,
						owner: updatedOwner,
						shop: existingOwner.shop,
						rawToken: createdSession.rawToken,
						session: createdSession.session,
					};
				}

				const createdShop = await tx.shop.create({
					data: {
						name: '',
						language: 'en',
						voiceGuide: true,
						creditTermsDays: 30,
					},
				});

				const createdOwner = await tx.owner.create({
					data: {
						shopId: createdShop.id,
						phone,
						lastSeenAt: now,
					},
				});

				const createdSession = await createOwnerSession({
					ownerId: createdOwner.id,
					userAgent,
					pinUnlockedAt: now,
					now,
					tx,
				});

				return {
					isNewOwner: true,
					owner: createdOwner,
					shop: createdShop,
					rawToken: createdSession.rawToken,
					session: createdSession.session,
				};
			});

		setSessionCookie(res, rawToken, session.expiresAt);

		res.status(200).json({
			isNewOwner,
			needsPinSetup: !owner.pinHash,
			owner: {
				id: owner.id,
				phone: owner.phone,
				shopId: owner.shopId,
			},
			shop: {
				id: shop.id,
				name: shop.name,
				language: shop.language,
				voiceGuide: shop.voiceGuide,
			},
		});
	},
);

export default router;
