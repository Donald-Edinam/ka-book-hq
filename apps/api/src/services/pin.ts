import { Algorithm, hash, verify } from '@node-rs/argon2';
import { ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import ApiError from '@/utils/ApiError';
import { consumeOtp } from '@/services/otp';
import { createOwnerSession, SESSION_TTL_MS } from '@/services/session';

export const PIN_LOCK_THRESHOLD = 5;
export const PIN_REVOKE_THRESHOLD = 10;
export const PIN_LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes

const ARGON2_OPTIONS = {
	algorithm: Algorithm.Argon2id,
	memoryCost: 19456, // 19 MiB (OWASP minimum recommendation for Argon2id)
	timeCost: 2,
	parallelism: 1,
};

export async function hashPin(pin: string): Promise<string> {
	return hash(pin, ARGON2_OPTIONS);
}

export async function verifyPinHash(
	pinHash: string,
	pin: string,
): Promise<boolean> {
	try {
		return await verify(pinHash, pin, ARGON2_OPTIONS);
	} catch {
		return false;
	}
}

export interface SetInitialPinParams {
	ownerId: string;
	shopId: string;
	sessionId: string;
	pin: string;
	existingPinHash: string | null;
	now?: Date;
}

export async function setInitialPin({
	ownerId,
	shopId,
	sessionId,
	pin,
	existingPinHash,
	now = new Date(),
}: SetInitialPinParams): Promise<{ pinSet: true }> {
	if (existingPinHash) {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'A PIN is already set. Use "Forgot PIN" with an SMS code to change it.',
		);
	}

	const pinHash = await hashPin(pin);

	await prisma.$transaction(async (tx) => {
		await tx.owner.update({
			where: { id: ownerId },
			data: {
				pinHash,
				pinFailedAttempts: 0,
				pinLockedUntil: null,
				lastSeenAt: now,
			},
		});

		await tx.session.update({
			where: { id: sessionId },
			data: {
				pinUnlockedAt: now,
				expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: ownerId,
				action: 'PIN_SET',
				targetId: ownerId,
			},
		});
	});

	return { pinSet: true };
}

export interface UnlockSessionWithPinParams {
	owner: {
		id: string;
		shopId: string;
		pinHash: string | null;
		pinFailedAttempts: number;
		pinLockedUntil: Date | null;
	};
	sessionId: string;
	pin: string;
	now?: Date;
}

export interface UnlockSessionResult {
	unlocked: true;
	expiresAt: Date;
}

export class PinRevokedSessionsError extends ApiError {
	constructor() {
		super(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Too many wrong PIN attempts. Please sign in again with a new SMS code.',
		);
		this.name = 'PinRevokedSessionsError';
	}
}

export async function unlockSessionWithPin({
	owner,
	sessionId,
	pin,
	now = new Date(),
}: UnlockSessionWithPinParams): Promise<UnlockSessionResult> {
	if (!owner.pinHash) {
		throw new ApiError(
			400,
			ERROR_CODES.VALIDATION_ERROR,
			'Please set your 4-digit PIN first.',
		);
	}

	if (owner.pinLockedUntil && owner.pinLockedUntil.getTime() > now.getTime()) {
		const remainingMinutes = Math.max(
			1,
			Math.ceil((owner.pinLockedUntil.getTime() - now.getTime()) / 60_000),
		);
		throw new ApiError(
			429,
			ERROR_CODES.PIN_LOCKED,
			`Too many wrong PIN attempts. Try again in ${remainingMinutes} minute${remainingMinutes === 1 ? '' : 's'} or reset your PIN with an SMS code.`,
		);
	}

	const isValid = await verifyPinHash(owner.pinHash, pin);

	if (isValid) {
		const nextExpiresAt = new Date(now.getTime() + SESSION_TTL_MS);

		await prisma.$transaction(async (tx) => {
			await tx.owner.update({
				where: { id: owner.id },
				data: {
					pinFailedAttempts: 0,
					pinLockedUntil: null,
					lastSeenAt: now,
				},
			});

			await tx.session.update({
				where: { id: sessionId },
				data: {
					pinUnlockedAt: now,
					expiresAt: nextExpiresAt,
				},
			});
		});

		return { unlocked: true, expiresAt: nextExpiresAt };
	}

	const nextAttempts = owner.pinFailedAttempts + 1;

	if (nextAttempts >= PIN_REVOKE_THRESHOLD) {
		await prisma.$transaction(async (tx) => {
			await tx.owner.update({
				where: { id: owner.id },
				data: {
					pinFailedAttempts: nextAttempts,
					pinLockedUntil: null,
				},
			});

			await tx.session.updateMany({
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
					action: 'PIN_MAX_ATTEMPTS_SESSIONS_REVOKED',
					targetId: owner.id,
				},
			});
		});

		throw new PinRevokedSessionsError();
	}

	if (nextAttempts === PIN_LOCK_THRESHOLD) {
		const lockedUntil = new Date(now.getTime() + PIN_LOCK_DURATION_MS);
		await prisma.owner.update({
			where: { id: owner.id },
			data: {
				pinFailedAttempts: nextAttempts,
				pinLockedUntil: lockedUntil,
			},
		});

		throw new ApiError(
			429,
			ERROR_CODES.PIN_LOCKED,
			'Too many wrong PIN attempts. Try again in 15 minutes or reset your PIN with an SMS code.',
		);
	}

	await prisma.owner.update({
		where: { id: owner.id },
		data: {
			pinFailedAttempts: nextAttempts,
			pinLockedUntil: null,
		},
	});

	throw new ApiError(
		401,
		ERROR_CODES.UNAUTHORIZED,
		'Incorrect PIN. Please try again.',
	);
}

export interface ResetPinWithOtpParams {
	phone: string;
	code: string;
	newPin: string;
	userAgent?: string | null;
	now?: Date;
}

export async function resetPinWithOtp({
	phone,
	code,
	newPin,
	userAgent = null,
	now = new Date(),
}: ResetPinWithOtpParams) {
	await consumeOtp({ phone, code, now });

	const owner = await prisma.owner.findUnique({
		where: { phone },
		include: { shop: true },
	});

	if (!owner) {
		throw new ApiError(
			404,
			ERROR_CODES.NOT_FOUND,
			'No account found for this phone number.',
		);
	}

	const pinHash = await hashPin(newPin);

	const { rawToken, session } = await prisma.$transaction(async (tx) => {
		await tx.owner.update({
			where: { id: owner.id },
			data: {
				pinHash,
				pinFailedAttempts: 0,
				pinLockedUntil: null,
				lastSeenAt: now,
			},
		});

		await tx.session.updateMany({
			where: {
				ownerId: owner.id,
				revokedAt: null,
			},
			data: {
				revokedAt: now,
			},
		});

		const created = await createOwnerSession({
			ownerId: owner.id,
			userAgent,
			pinUnlockedAt: now,
			now,
			tx,
		});

		await tx.auditEvent.create({
			data: {
				shopId: owner.shopId,
				actor: owner.id,
				action: 'PIN_RESET',
				targetId: owner.id,
			},
		});

		return created;
	});

	return {
		rawToken,
		session,
		owner,
	};
}
