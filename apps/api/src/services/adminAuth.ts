import crypto from 'node:crypto';
import { Algorithm, verify as verifyArgon2, hash as hashArgon2 } from '@node-rs/argon2';
import type { CookieOptions, Request, Response } from 'express';
import {
	ERROR_CODES,
	getRolePermissions,
	type AdminRoleKey,
} from '@ka-book/shared';
import config from '@/config/environment';
import prisma from '@/db/prisma';
import {
	buildTotpOtpAuthUrl,
	decryptMfaSecret,
	encryptMfaSecret,
	generateBackupCodes,
	generateTotpCode,
	generateTotpSecret,
	hashBackupCode,
	issueWebAuthnChallenge,
	verifyTotpCode,
	verifyWebAuthnAssertionSignature,
	verifyWebAuthnChallenge,
} from '@/services/adminMfa';
import ApiError from '@/utils/ApiError';
import logger from '@/utils/logger';

export const ADMIN_SESSION_COOKIE_NAME = 'kb_admin';
export const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours non-sliding
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

function logDevAdminTotpCode(
	email: string,
	factors: Array<{ type: string; encryptedSecret?: string | null }>,
	nowMs: number,
): void {
	if (config.isProduction) return;
	const totp = factors.find((f) => f.type === 'totp' && f.encryptedSecret);
	if (!totp?.encryptedSecret) return;
	try {
		const secret = decryptMfaSecret(totp.encryptedSecret);
		const code = generateTotpCode(secret, nowMs);
		logger.info({ email, code }, '[DEV ADMIN 2FA] Current TOTP code');
		console.info(`[DEV ADMIN 2FA] ${email} TOTP code: ${code}`);
	} catch {
		// Ignore decryption errors in dev helper
	}
}

export function generateAdminSessionToken(): string {
	return crypto.randomBytes(32).toString('base64url');
}

export function hashAdminToken(rawToken: string): string {
	return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function buildAdminCookieOptions(expiresAt: Date): CookieOptions {
	const crossSite = process.env.COOKIE_SAMESITE?.toLowerCase() === 'none';
	return {
		httpOnly: true,
		secure: config.isProduction || crossSite,
		sameSite: crossSite ? 'none' : 'strict',
		path: '/',
		expires: expiresAt,
	};
}

export function setAdminSessionCookie(
	res: Response,
	rawToken: string,
	expiresAt: Date,
): void {
	res.cookie(
		ADMIN_SESSION_COOKIE_NAME,
		rawToken,
		buildAdminCookieOptions(expiresAt),
	);
}

export function clearAdminSessionCookie(res: Response): void {
	const opts = buildAdminCookieOptions(new Date(0));
	res.clearCookie(ADMIN_SESSION_COOKIE_NAME, {
		httpOnly: opts.httpOnly,
		secure: opts.secure,
		sameSite: opts.sameSite,
		path: opts.path,
	});
}

export function readAdminSessionToken(req: Request): string | null {
	const fromCookie = req.cookies?.[ADMIN_SESSION_COOKIE_NAME];
	if (typeof fromCookie === 'string' && fromCookie.length > 0) {
		return fromCookie;
	}
	return null;
}

async function recordFailedAttempt(adminUserId: string, currentFails: number, now: Date) {
	const nextFails = currentFails + 1;
	const shouldLock = nextFails >= MAX_FAILED_ATTEMPTS;
	const lockedUntil = shouldLock ? new Date(now.getTime() + LOCKOUT_MS) : null;

	await prisma.adminUser.update({
		where: { id: adminUserId },
		data: {
			failedLogins: nextFails,
			lockedUntil,
		},
	});

	if (shouldLock) {
		await prisma.auditEvent.create({
			data: {
				shopId: null,
				actor: adminUserId,
				actorType: 'admin',
				action: 'ADMIN_LOCKED_OUT',
				targetId: adminUserId,
				sensitive: true,
				metadata: { failedLogins: nextFails },
			},
		});
		throw new ApiError(
			429,
			ERROR_CODES.RATE_LIMITED,
			'Too many failed attempts. Account is locked for 15 minutes.',
		);
	}
}

export async function loginAdminWithPassword(params: {
	email: string;
	password: string;
	ip?: string;
	userAgent?: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const email = params.email.trim().toLowerCase();

	if (!email.endsWith('@kabook.app')) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Invalid credentials.',
		);
	}

	const user = await prisma.adminUser.findUnique({
		where: { email },
		select: {
			id: true,
			email: true,
			name: true,
			roleKey: true,
			passwordHash: true,
			status: true,
			failedLogins: true,
			lockedUntil: true,
			mfaFactors: {
				select: { id: true, type: true, label: true, encryptedSecret: true },
			},
		},
	});

	if (!user || user.status === 'disabled' || !user.passwordHash) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Invalid email or password.',
		);
	}

	if (user.lockedUntil && user.lockedUntil > now) {
		throw new ApiError(
			429,
			ERROR_CODES.RATE_LIMITED,
			'Account is temporarily locked. Try again in 15 minutes.',
		);
	}

	const valid = await verifyArgon2(user.passwordHash, params.password);
	if (!valid) {
		await recordFailedAttempt(user.id, user.failedLogins, now);
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Invalid email or password.',
		);
	}

	const rawToken = generateAdminSessionToken();
	const tokenHash = hashAdminToken(rawToken);
	const expiresAt = new Date(now.getTime() + ADMIN_SESSION_TTL_MS);

	const session = await prisma.$transaction(async (tx) => {
		await tx.adminUser.update({
			where: { id: user.id },
			data: { failedLogins: 0, lockedUntil: null },
		});

		const createdSession = await tx.adminSession.create({
			data: {
				adminUserId: user.id,
				tokenHash,
				ip: params.ip ?? null,
				userAgent: params.userAgent ?? null,
				mfaAt: null,
				expiresAt,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: user.id,
				actorType: 'admin',
				action: 'ADMIN_PASSWORD_VERIFIED',
				targetId: user.id,
				ip: params.ip ?? null,
			},
		});

		return createdSession;
	});

	logDevAdminTotpCode(user.email, user.mfaFactors, now.getTime());

	return {
		rawToken,
		expiresAt,
		sessionId: session.id,
		user: {
			id: user.id,
			email: user.email,
			name: user.name,
			roleKey: user.roleKey as AdminRoleKey,
			status: user.status,
			mfaRequired: true,
			enrolledFactors: user.mfaFactors.map(({ id, type, label }) => ({
				id,
				type,
				label,
			})),
		},
	};
}

export function buildGoogleOidcAuthorizeUrl(state: string): string {
	const clientId = process.env.ADMIN_GOOGLE_CLIENT_ID?.trim();
	const redirectUri =
		process.env.ADMIN_GOOGLE_REDIRECT_URI?.trim() ||
		'http://localhost:4000/api/v1/admin/auth/google/callback';

	if (!clientId) {
		// Dev/test adapter URL when Google OIDC client ID is not configured
		return `/api/v1/admin/auth/google/callback?state=${encodeURIComponent(state)}&hd=kabook.app`;
	}

	const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
	url.searchParams.set('client_id', clientId);
	url.searchParams.set('redirect_uri', redirectUri);
	url.searchParams.set('response_type', 'code');
	url.searchParams.set('scope', 'openid email profile');
	url.searchParams.set('hd', 'kabook.app');
	url.searchParams.set('prompt', 'select_account');
	url.searchParams.set('state', state);
	return url.toString();
}

export async function loginAdminWithGoogleProfile(params: {
	email: string;
	hd?: string;
	ip?: string;
	userAgent?: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const email = params.email.trim().toLowerCase();

	if (!email.endsWith('@kabook.app') || (params.hd && params.hd !== 'kabook.app')) {
		throw new ApiError(
			403,
			ERROR_CODES.FORBIDDEN,
			'Only @kabook.app Google Workspace accounts are permitted.',
		);
	}

	const user = await prisma.adminUser.findUnique({
		where: { email },
		select: {
			id: true,
			email: true,
			name: true,
			roleKey: true,
			status: true,
			lockedUntil: true,
			mfaFactors: {
				select: { id: true, type: true, label: true, encryptedSecret: true },
			},
		},
	});

	if (!user || user.status === 'disabled') {
		throw new ApiError(
			403,
			ERROR_CODES.FORBIDDEN,
			'No active admin account found for this @kabook.app email.',
		);
	}

	if (user.lockedUntil && user.lockedUntil > now) {
		throw new ApiError(
			429,
			ERROR_CODES.RATE_LIMITED,
			'Account is temporarily locked. Try again in 15 minutes.',
		);
	}

	const rawToken = generateAdminSessionToken();
	const tokenHash = hashAdminToken(rawToken);
	const expiresAt = new Date(now.getTime() + ADMIN_SESSION_TTL_MS);

	await prisma.$transaction(async (tx) => {
		await tx.adminSession.create({
			data: {
				adminUserId: user.id,
				tokenHash,
				ip: params.ip ?? null,
				userAgent: params.userAgent ?? null,
				mfaAt: null,
				expiresAt,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: user.id,
				actorType: 'admin',
				action: 'ADMIN_GOOGLE_OIDC_VERIFIED',
				targetId: user.id,
				ip: params.ip ?? null,
			},
		});
	});

	logDevAdminTotpCode(user.email, user.mfaFactors, now.getTime());

	return {
		rawToken,
		expiresAt,
		user: {
			id: user.id,
			email: user.email,
			name: user.name,
			roleKey: user.roleKey as AdminRoleKey,
			status: user.status,
			mfaRequired: true,
			enrolledFactors: user.mfaFactors.map(({ id, type, label }) => ({
				id,
				type,
				label,
			})),
		},
	};
}

async function loadPendingAdminSession(rawToken: string | null, now: Date) {
	if (!rawToken) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Admin sign-in required.',
		);
	}

	const tokenHash = hashAdminToken(rawToken);
	const session = await prisma.adminSession.findUnique({
		where: { tokenHash },
		include: {
			adminUser: {
				include: {
					mfaFactors: true,
				},
			},
		},
	});

	if (
		!session ||
		session.revokedAt !== null ||
		session.expiresAt <= now ||
		session.adminUser.status === 'disabled'
	) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Admin session is invalid or expired.',
		);
	}

	if (
		session.adminUser.lockedUntil &&
		session.adminUser.lockedUntil > now
	) {
		throw new ApiError(
			429,
			ERROR_CODES.RATE_LIMITED,
			'Account is temporarily locked. Try again in 15 minutes.',
		);
	}

	return session;
}

export async function verifyAdminTotpStep(params: {
	rawToken: string | null;
	code: string;
	trustDevice?: boolean;
	ip?: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const session = await loadPendingAdminSession(params.rawToken, now);
	const totpFactors = session.adminUser.mfaFactors.filter(
		(f) => f.type === 'totp' && f.encryptedSecret,
	);

	if (totpFactors.length === 0) {
		throw new ApiError(
			400,
			ERROR_CODES.VALIDATION_ERROR,
			'No authenticator factor enrolled on this account.',
		);
	}

	const matched = totpFactors.find((factor) => {
		const secret = decryptMfaSecret(factor.encryptedSecret!);
		return verifyTotpCode(secret, params.code, now.getTime());
	});

	if (!matched) {
		await recordFailedAttempt(
			session.adminUser.id,
			session.adminUser.failedLogins,
			now,
		);
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Invalid authenticator code.',
		);
	}

	// Trust-this-computer only stays within the existing 12h non-sliding window
	const trustedUntil = params.trustDevice ? session.expiresAt : null;

	await prisma.$transaction(async (tx) => {
		await tx.adminSession.update({
			where: { id: session.id },
			data: { mfaAt: now, trustedUntil },
		});
		await tx.adminMfaFactor.update({
			where: { id: matched.id },
			data: { lastUsedAt: now },
		});
		await tx.adminUser.update({
			where: { id: session.adminUser.id },
			data: {
				failedLogins: 0,
				lockedUntil: null,
				lastActiveAt: now,
			},
		});
		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: session.adminUser.id,
				actorType: 'admin',
				action: 'ADMIN_MFA_TOTP_VERIFIED',
				targetId: session.adminUser.id,
				ip: params.ip ?? null,
			},
		});
	});

	return buildAdminMeResponse(session.adminUser, now);
}

export async function verifyAdminBackupCodeStep(params: {
	rawToken: string | null;
	code: string;
	trustDevice?: boolean;
	ip?: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const session = await loadPendingAdminSession(params.rawToken, now);
	const codeHash = hashBackupCode(params.code);

	const backupCode = await prisma.adminBackupCode.findFirst({
		where: {
			adminUserId: session.adminUser.id,
			codeHash,
			usedAt: null,
		},
	});

	if (!backupCode) {
		await recordFailedAttempt(
			session.adminUser.id,
			session.adminUser.failedLogins,
			now,
		);
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Invalid or already used backup code.',
		);
	}

	const trustedUntil = params.trustDevice ? session.expiresAt : null;

	await prisma.$transaction(async (tx) => {
		const updated = await tx.adminBackupCode.updateMany({
			where: { id: backupCode.id, usedAt: null },
			data: { usedAt: now },
		});
		if (updated.count !== 1) {
			throw new ApiError(
				401,
				ERROR_CODES.UNAUTHORIZED,
				'Backup code already used.',
			);
		}
		await tx.adminSession.update({
			where: { id: session.id },
			data: { mfaAt: now, trustedUntil },
		});
		await tx.adminUser.update({
			where: { id: session.adminUser.id },
			data: {
				failedLogins: 0,
				lockedUntil: null,
				lastActiveAt: now,
			},
		});
		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: session.adminUser.id,
				actorType: 'admin',
				action: 'ADMIN_MFA_BACKUP_CODE_USED',
				targetId: session.adminUser.id,
				sensitive: true,
				ip: params.ip ?? null,
			},
		});
	});

	return buildAdminMeResponse(session.adminUser, now);
}

export async function getAdminWebAuthnOptions(params: {
	rawToken: string | null;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const session = await loadPendingAdminSession(params.rawToken, now);
	const keys = session.adminUser.mfaFactors.filter(
		(f) => f.type === 'webauthn' && f.credentialId,
	);

	const challenge = issueWebAuthnChallenge({
		sessionId: session.id,
		adminUserId: session.adminUser.id,
		nowMs: now.getTime(),
	});

	return {
		challenge,
		timeout: 60_000,
		rpId: process.env.ADMIN_WEBAUTHN_RP_ID?.trim() || 'localhost',
		allowCredentials: keys.map((k) => ({
			id: k.credentialId!,
			type: 'public-key' as const,
		})),
	};
}

export async function verifyAdminWebAuthnStep(params: {
	rawToken: string | null;
	credentialId: string;
	challenge: string;
	clientDataJSON: string;
	authenticatorData: string;
	signature: string;
	trustDevice?: boolean;
	ip?: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const session = await loadPendingAdminSession(params.rawToken, now);

	if (
		!verifyWebAuthnChallenge(
			params.challenge,
			session.id,
			session.adminUser.id,
			now.getTime(),
		)
	) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'WebAuthn challenge expired or invalid.',
		);
	}

	const factor = session.adminUser.mfaFactors.find(
		(f) => f.type === 'webauthn' && f.credentialId === params.credentialId,
	);

	if (!factor || !factor.publicKey) {
		await recordFailedAttempt(
			session.adminUser.id,
			session.adminUser.failedLogins,
			now,
		);
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Unknown security key.',
		);
	}

	const validSig = verifyWebAuthnAssertionSignature({
		publicKeyPemOrB64: factor.publicKey,
		authenticatorDataB64: params.authenticatorData,
		clientDataJsonB64: params.clientDataJSON,
		signatureB64: params.signature,
		expectedChallenge: params.challenge,
	});

	if (!validSig) {
		await recordFailedAttempt(
			session.adminUser.id,
			session.adminUser.failedLogins,
			now,
		);
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Security key verification failed.',
		);
	}

	const trustedUntil = params.trustDevice ? session.expiresAt : null;

	await prisma.$transaction(async (tx) => {
		await tx.adminSession.update({
			where: { id: session.id },
			data: { mfaAt: now, trustedUntil },
		});
		await tx.adminMfaFactor.update({
			where: { id: factor.id },
			data: { lastUsedAt: now, counter: { increment: 1 } },
		});
		await tx.adminUser.update({
			where: { id: session.adminUser.id },
			data: {
				failedLogins: 0,
				lockedUntil: null,
				lastActiveAt: now,
			},
		});
		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: session.adminUser.id,
				actorType: 'admin',
				action: 'ADMIN_MFA_WEBAUTHN_VERIFIED',
				targetId: session.adminUser.id,
				ip: params.ip ?? null,
			},
		});
	});

	return buildAdminMeResponse(session.adminUser, now);
}

export async function acceptAdminInvite(params: {
	inviteToken: string;
	name: string;
	password?: string;
	ip?: string;
	userAgent?: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const tokenHash = hashAdminToken(params.inviteToken);

	const invite = await prisma.adminInvite.findUnique({
		where: { tokenHash },
	});

	if (!invite || invite.acceptedAt !== null || invite.expiresAt <= now) {
		throw new ApiError(
			404,
			ERROR_CODES.NOT_FOUND,
			'Invite link is invalid or expired.',
		);
	}

	const passwordHash = params.password
		? await hashArgon2(params.password, { algorithm: Algorithm.Argon2id })
		: null;

	const rawToken = generateAdminSessionToken();
	const sessionTokenHash = hashAdminToken(rawToken);
	const expiresAt = new Date(now.getTime() + ADMIN_SESSION_TTL_MS);

	const user = await prisma.$transaction(async (tx) => {
		await tx.adminInvite.update({
			where: { id: invite.id },
			data: { acceptedAt: now },
		});

		const adminUser = await tx.adminUser.upsert({
			where: { email: invite.email },
			update: {
				name: params.name,
				roleKey: invite.roleKey,
				passwordHash,
				status: 'invited',
			},
			create: {
				email: invite.email,
				name: params.name,
				roleKey: invite.roleKey,
				passwordHash,
				status: 'invited',
				createdBy: invite.invitedById,
			},
		});

		await tx.adminSession.create({
			data: {
				adminUserId: adminUser.id,
				tokenHash: sessionTokenHash,
				ip: params.ip ?? null,
				userAgent: params.userAgent ?? null,
				mfaAt: null,
				expiresAt,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: adminUser.id,
				actorType: 'admin',
				action: 'ADMIN_INVITE_ACCEPTED',
				targetId: adminUser.id,
				ip: params.ip ?? null,
				metadata: { inviteId: invite.id, roleKey: invite.roleKey },
			},
		});

		return adminUser;
	});

	return {
		rawToken,
		expiresAt,
		user: {
			id: user.id,
			email: user.email,
			name: user.name,
			roleKey: user.roleKey as AdminRoleKey,
			status: user.status,
			mfaEnrollmentRequired: true,
		},
	};
}

export async function enrollAdminTotp(params: {
	rawToken: string | null;
	label?: string;
	secret?: string;
	code?: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const session = await loadPendingAdminSession(params.rawToken, now);

	// Step A: If secret/code omitted, generate a fresh secret + otpauthUrl for QR setup
	if (!params.secret || !params.code) {
		const secret = generateTotpSecret();
		return {
			setupRequired: true,
			secret,
			otpauthUrl: buildTotpOtpAuthUrl(session.adminUser.email, secret),
		};
	}

	if (!verifyTotpCode(params.secret, params.code, now.getTime())) {
		throw new ApiError(
			400,
			ERROR_CODES.VALIDATION_ERROR,
			'Authenticator code did not match. Check your device clock and try again.',
		);
	}

	const encryptedSecret = encryptMfaSecret(params.secret);
	const isFirstFactor = session.adminUser.mfaFactors.length === 0;
	const plainBackupCodes = isFirstFactor ? generateBackupCodes(10) : [];

	const factor = await prisma.$transaction(async (tx) => {
		const created = await tx.adminMfaFactor.create({
			data: {
				adminUserId: session.adminUser.id,
				type: 'totp',
				encryptedSecret,
				label: params.label?.trim() || 'Authenticator app',
				lastUsedAt: now,
			},
			select: { id: true, type: true, label: true, createdAt: true },
		});

		if (plainBackupCodes.length > 0) {
			await tx.adminBackupCode.createMany({
				data: plainBackupCodes.map((c) => ({
					adminUserId: session.adminUser.id,
					codeHash: hashBackupCode(c),
				})),
			});
		}

		if (session.adminUser.status === 'invited') {
			await tx.adminUser.update({
				where: { id: session.adminUser.id },
				data: { status: 'active', lastActiveAt: now },
			});
		}

		await tx.adminSession.update({
			where: { id: session.id },
			data: { mfaAt: now },
		});

		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: session.adminUser.id,
				actorType: 'admin',
				action: 'ADMIN_MFA_TOTP_ENROLLED',
				targetId: created.id,
				sensitive: true,
			},
		});

		return created;
	});

	return {
		factor,
		backupCodes: plainBackupCodes.length > 0 ? plainBackupCodes : undefined,
	};
}

export async function enrollAdminWebAuthn(params: {
	rawToken: string | null;
	label?: string;
	credentialId: string;
	publicKey: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const session = await loadPendingAdminSession(params.rawToken, now);
	const isFirstFactor = session.adminUser.mfaFactors.length === 0;
	const plainBackupCodes = isFirstFactor ? generateBackupCodes(10) : [];

	const factor = await prisma.$transaction(async (tx) => {
		const created = await tx.adminMfaFactor.create({
			data: {
				adminUserId: session.adminUser.id,
				type: 'webauthn',
				credentialId: params.credentialId,
				publicKey: params.publicKey,
				label: params.label?.trim() || 'Security key',
				lastUsedAt: now,
			},
			select: { id: true, type: true, label: true, createdAt: true },
		});

		if (plainBackupCodes.length > 0) {
			await tx.adminBackupCode.createMany({
				data: plainBackupCodes.map((c) => ({
					adminUserId: session.adminUser.id,
					codeHash: hashBackupCode(c),
				})),
			});
		}

		if (session.adminUser.status === 'invited') {
			await tx.adminUser.update({
				where: { id: session.adminUser.id },
				data: { status: 'active', lastActiveAt: now },
			});
		}

		await tx.adminSession.update({
			where: { id: session.id },
			data: { mfaAt: now },
		});

		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: session.adminUser.id,
				actorType: 'admin',
				action: 'ADMIN_MFA_WEBAUTHN_ENROLLED',
				targetId: created.id,
				sensitive: true,
			},
		});

		return created;
	});

	return {
		factor,
		backupCodes: plainBackupCodes.length > 0 ? plainBackupCodes : undefined,
	};
}

export async function removeAdminMfaFactor(params: {
	rawToken: string | null;
	factorId: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const session = await loadPendingAdminSession(params.rawToken, now);

	if (!session.mfaAt) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Complete two-step verification first.',
		);
	}

	const target = session.adminUser.mfaFactors.find(
		(f) => f.id === params.factorId,
	);
	if (!target) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'MFA factor not found.');
	}

	if (session.adminUser.mfaFactors.length <= 1) {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'You must keep at least one active MFA factor.',
		);
	}

	await prisma.$transaction(async (tx) => {
		await tx.adminMfaFactor.delete({ where: { id: target.id } });
		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: session.adminUser.id,
				actorType: 'admin',
				action: 'ADMIN_MFA_FACTOR_REMOVED',
				targetId: target.id,
				sensitive: true,
			},
		});
	});

	return { removed: true };
}

function buildAdminMeResponse(
	adminUser: {
		id: string;
		email: string;
		name: string;
		roleKey: string;
		status: string;
		mfaFactors: Array<{ id: string; type: string; label: string; lastUsedAt: Date | null }>;
	},
	mfaAt: Date | null,
) {
	const roleKey = adminUser.roleKey as AdminRoleKey;
	return {
		admin: {
			id: adminUser.id,
			email: adminUser.email,
			name: adminUser.name,
			roleKey,
			status: adminUser.status,
			permissions: [...getRolePermissions(roleKey)],
			mfaCompleted: mfaAt !== null,
			mfaAt: mfaAt?.toISOString() ?? null,
			mfaFactors: adminUser.mfaFactors.map((f) => ({
				id: f.id,
				type: f.type,
				label: f.label,
				lastUsedAt: f.lastUsedAt?.toISOString() ?? null,
			})),
		},
	};
}

export async function getAdminMe(rawToken: string | null, now: Date = new Date()) {
	const session = await loadPendingAdminSession(rawToken, now);
	return buildAdminMeResponse(session.adminUser, session.mfaAt);
}

export async function logoutAdminSession(rawToken: string | null) {
	if (!rawToken) return;
	const tokenHash = hashAdminToken(rawToken);
	const res = await prisma.adminSession.updateMany({
		where: { tokenHash, revokedAt: null },
		data: { revokedAt: new Date() },
	});
	logger.info({ revokedCount: res.count }, 'Admin session logged out');
}
