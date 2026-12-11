import crypto from 'node:crypto';
import { Router } from 'express';
import {
	adminBackupCodeVerifySchema,
	adminEnrollTotpSchema,
	adminEnrollWebAuthnSchema,
	adminInviteAcceptSchema,
	adminPasswordLoginSchema,
	adminTotpVerifySchema,
	adminWebAuthnVerifySchema,
	ERROR_CODES,
	type AdminBackupCodeVerifyInput,
	type AdminEnrollTotpInput,
	type AdminEnrollWebAuthnInput,
	type AdminInviteAcceptInput,
	type AdminPasswordLoginInput,
	type AdminTotpVerifyInput,
	type AdminWebAuthnVerifyInput,
} from '@ka-book/shared';
import { authRateLimiter } from '@/middleware/rateLimit';
import { validate } from '@/middleware/validate';
import {
	acceptAdminInvite,
	buildGoogleOidcAuthorizeUrl,
	clearAdminSessionCookie,
	enrollAdminTotp,
	enrollAdminWebAuthn,
	getAdminMe,
	getAdminWebAuthnOptions,
	loginAdminWithGoogleProfile,
	loginAdminWithPassword,
	logoutAdminSession,
	readAdminSessionToken,
	removeAdminMfaFactor,
	setAdminSessionCookie,
	verifyAdminBackupCodeStep,
	verifyAdminTotpStep,
	verifyAdminWebAuthnStep,
} from '@/services/adminAuth';
import ApiError from '@/utils/ApiError';

const router = Router();

router.get('/auth/google', authRateLimiter, (_req, res) => {
	const state = crypto.randomBytes(16).toString('base64url');
	const authorizeUrl = buildGoogleOidcAuthorizeUrl(state);
	res.status(200).json({ authorizeUrl, state });
});

router.get('/auth/google/callback', authRateLimiter, async (req, res) => {
	const email =
		typeof req.query.email === 'string'
			? req.query.email
			: typeof req.query.mockEmail === 'string'
				? req.query.mockEmail
				: '';
	const hd = typeof req.query.hd === 'string' ? req.query.hd : undefined;

	if (!email) {
		throw new ApiError(
			400,
			ERROR_CODES.VALIDATION_ERROR,
			'Google Workspace email is required in OIDC callback.',
		);
	}

	const result = await loginAdminWithGoogleProfile({
		email,
		hd,
		ip: req.ip,
		userAgent: req.get('user-agent'),
	});

	setAdminSessionCookie(res, result.rawToken, result.expiresAt);
	res.status(200).json({ user: result.user });
});

router.post(
	'/auth/password',
	authRateLimiter,
	validate({ body: adminPasswordLoginSchema }),
	async (req, res) => {
		const body = req.validated!.body as AdminPasswordLoginInput;
		const result = await loginAdminWithPassword({
			email: body.email,
			password: body.password,
			ip: req.ip,
			userAgent: req.get('user-agent'),
		});

		setAdminSessionCookie(res, result.rawToken, result.expiresAt);
		res.status(200).json({ user: result.user });
	},
);

router.post(
	'/auth/totp',
	authRateLimiter,
	validate({ body: adminTotpVerifySchema }),
	async (req, res) => {
		const body = req.validated!.body as AdminTotpVerifyInput;
		const result = await verifyAdminTotpStep({
			rawToken: readAdminSessionToken(req),
			code: body.code,
			trustDevice: body.trustDevice,
			ip: req.ip,
		});
		res.status(200).json(result);
	},
);

router.post('/auth/webauthn/options', authRateLimiter, async (req, res) => {
	const options = await getAdminWebAuthnOptions({
		rawToken: readAdminSessionToken(req),
	});
	res.status(200).json(options);
});

router.post(
	'/auth/webauthn/verify',
	authRateLimiter,
	validate({ body: adminWebAuthnVerifySchema }),
	async (req, res) => {
		const body = req.validated!.body as AdminWebAuthnVerifyInput;
		const result = await verifyAdminWebAuthnStep({
			rawToken: readAdminSessionToken(req),
			credentialId: body.credentialId,
			challenge: body.challenge,
			clientDataJSON: body.clientDataJSON,
			authenticatorData: body.authenticatorData,
			signature: body.signature,
			trustDevice: body.trustDevice,
			ip: req.ip,
		});
		res.status(200).json(result);
	},
);

router.post(
	'/auth/backup-code',
	authRateLimiter,
	validate({ body: adminBackupCodeVerifySchema }),
	async (req, res) => {
		const body = req.validated!.body as AdminBackupCodeVerifyInput;
		const result = await verifyAdminBackupCodeStep({
			rawToken: readAdminSessionToken(req),
			code: body.code,
			trustDevice: body.trustDevice,
			ip: req.ip,
		});
		res.status(200).json(result);
	},
);

router.post(
	'/invites/:token/accept',
	authRateLimiter,
	validate({ body: adminInviteAcceptSchema }),
	async (req, res) => {
		const body = req.validated!.body as AdminInviteAcceptInput;
		const result = await acceptAdminInvite({
			inviteToken: String(req.params.token),
			name: body.name,
			password: body.password,
			ip: req.ip,
			userAgent: req.get('user-agent'),
		});

		setAdminSessionCookie(res, result.rawToken, result.expiresAt);
		res.status(200).json({ user: result.user });
	},
);

router.post(
	'/me/mfa/totp',
	validate({ body: adminEnrollTotpSchema }),
	async (req, res) => {
		const body = req.validated!.body as AdminEnrollTotpInput;
		const result = await enrollAdminTotp({
			rawToken: readAdminSessionToken(req),
			label: body.label,
			secret: body.secret,
			code: body.code,
		});
		res.status(200).json(result);
	},
);

router.post(
	'/me/mfa/webauthn',
	validate({ body: adminEnrollWebAuthnSchema }),
	async (req, res) => {
		const body = req.validated!.body as AdminEnrollWebAuthnInput;
		const result = await enrollAdminWebAuthn({
			rawToken: readAdminSessionToken(req),
			label: body.label,
			credentialId: body.credentialId,
			publicKey: body.publicKey,
		});
		res.status(200).json(result);
	},
);

router.delete('/me/mfa/:id', async (req, res) => {
	const result = await removeAdminMfaFactor({
		rawToken: readAdminSessionToken(req),
		factorId: String(req.params.id),
	});
	res.status(200).json(result);
});

router.get('/me', async (req, res) => {
	const result = await getAdminMe(readAdminSessionToken(req));
	res.status(200).json(result);
});

router.post('/auth/logout', async (req, res) => {
	await logoutAdminSession(readAdminSessionToken(req));
	clearAdminSessionCookie(res);
	res.status(200).json({ ok: true });
});

export default router;
