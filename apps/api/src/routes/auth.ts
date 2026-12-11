import { Router } from 'express';
import {
	otpRequestSchema,
	otpVerifySchema,
	resetPinSchema,
	setPinSchema,
	unlockPinSchema,
	type OtpRequestInput,
	type OtpVerifyInput,
	type ResetPinInput,
	type SetPinInput,
	type UnlockPinInput,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import { requireSession } from '@/middleware/auth';
import { authRateLimiter, otpIpRateLimiter } from '@/middleware/rateLimit';
import { validate } from '@/middleware/validate';
import { consumeOtp, requestOtp } from '@/services/otp';
import {
	clearSessionCookie,
	createOwnerSession,
	loadActiveSessionFromCookie,
	setSessionCookie,
} from '@/services/session';
import {
	PinRevokedSessionsError,
	resetPinWithOtp,
	setInitialPin,
	unlockSessionWithPin,
} from '@/services/pin';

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
		const isMobileClient =
			req.get('x-client-type')?.toLowerCase() === 'mobile';

		res.status(200).json({
			isNewOwner,
			needsPinSetup: !owner.pinHash,
			...(isMobileClient ? { sessionToken: rawToken } : {}),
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

router.post(
	'/pin',
	authRateLimiter,
	validate({ body: setPinSchema }),
	async (req, res) => {
		const session = await loadActiveSessionFromCookie(req);
		const { pin } = req.validated?.body as SetPinInput;

		const result = await setInitialPin({
			ownerId: session.owner.id,
			shopId: session.owner.shopId,
			sessionId: session.id,
			pin,
			existingPinHash: session.owner.pinHash,
		});

		res.status(200).json(result);
	},
);

router.post(
	'/pin/unlock',
	authRateLimiter,
	validate({ body: unlockPinSchema }),
	async (req, res) => {
		const session = await loadActiveSessionFromCookie(req);
		const { pin } = req.validated?.body as UnlockPinInput;

		try {
			const result = await unlockSessionWithPin({
				owner: session.owner,
				sessionId: session.id,
				pin,
			});

			res.status(200).json({ unlocked: result.unlocked });
		} catch (err) {
			if (err instanceof PinRevokedSessionsError) {
				clearSessionCookie(res);
			}
			throw err;
		}
	},
);

router.post(
	'/pin/reset',
	authRateLimiter,
	validate({ body: resetPinSchema }),
	async (req, res) => {
		const { phone, code, newPin } = req.validated?.body as ResetPinInput;
		const userAgent = req.get('user-agent') ?? null;

		const { rawToken, session } = await resetPinWithOtp({
			phone,
			code,
			newPin,
			userAgent,
		});

		setSessionCookie(res, rawToken, session.expiresAt);

		res.status(200).json({ pinReset: true });
	},
);

router.get('/me', requireSession, (req, res) => {
	const owner = req.owner!;
	res.status(200).json({
		owner: {
			id: owner.id,
			phone: owner.phone,
			shopId: owner.shopId,
			hasPin: owner.hasPin,
			pinUnlocked: owner.pinUnlocked,
		},
		shop: owner.shop,
		plan: {
			tier: 'free',
			multiStaff: false,
			livePayments: false,
		},
	});
});

router.post('/logout', requireSession, async (req, res) => {
	await prisma.session.update({
		where: { id: req.sessionId! },
		data: { revokedAt: new Date() },
	});

	clearSessionCookie(res);
	res.status(200).json({ loggedOut: true });
});

router.post('/logout-all', requireSession, async (req, res) => {
	const owner = req.owner!;
	const now = new Date();

	const revokedCount = await prisma.$transaction(async (tx) => {
		const result = await tx.session.updateMany({
			where: {
				ownerId: owner.id,
				revokedAt: null,
			},
			data: {
				revokedAt: now,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId: owner.shopId,
				actor: owner.id,
				action: 'LOGOUT_ALL',
				targetId: owner.id,
			},
		});

		return result.count;
	});

	clearSessionCookie(res);
	res.status(200).json({ loggedOutAll: true, revokedCount });
});

export default router;
