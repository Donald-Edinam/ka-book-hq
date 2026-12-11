import { NextFunction, Request, Response } from 'express';
import { ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import ApiError from '@/utils/ApiError';
import {
	loadActiveSessionFromCookie,
	PIN_UNLOCK_TTL_MS,
	SESSION_TTL_MS,
} from '@/services/session';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function isPinFresh(pinUnlockedAt: Date | null, now: Date): boolean {
	if (!pinUnlockedAt) {
		return false;
	}
	return now.getTime() - pinUnlockedAt.getTime() <= PIN_UNLOCK_TTL_MS;
}

/**
 * Authenticates an active, unexpired session cookie and attaches req.owner + req.sessionId.
 * Allows locked sessions (used by /auth/me, /auth/logout, /auth/logout-all).
 */
export const requireSession = async (
	req: Request,
	_res: Response,
	next: NextFunction,
) => {
	const now = new Date();
	const session = await loadActiveSessionFromCookie(req, now);

	if (session.owner.shop.closedAt || session.owner.shop.status === 'CLOSED') {
		throw new ApiError(
			403,
			ERROR_CODES.FORBIDDEN,
			'This shop account has been closed.',
		);
	}

	const hasPin = Boolean(session.owner.pinHash);
	const pinUnlocked = !hasPin || isPinFresh(session.pinUnlockedAt, now);

	// Slide the 30-day session expiry window once per day of activity
	const remainingMs = session.expiresAt.getTime() - now.getTime();
	if (SESSION_TTL_MS - remainingMs > ONE_DAY_MS) {
		await prisma.session.update({
			where: { id: session.id },
			data: { expiresAt: new Date(now.getTime() + SESSION_TTL_MS) },
		});
	}

	req.sessionId = session.id;
	req.owner = {
		id: session.owner.id,
		shopId: session.owner.shopId,
		phone: session.owner.phone,
		hasPin,
		pinUnlocked,
		shop: {
			id: session.owner.shop.id,
			name: session.owner.shop.name,
			area: session.owner.shop.area,
			kind: session.owner.shop.kind,
			momoNumber: session.owner.shop.momoNumber,
			momoNetwork: session.owner.shop.momoNetwork,
			language: session.owner.shop.language,
			voiceGuide: session.owner.shop.voiceGuide,
			creditTermsDays: session.owner.shop.creditTermsDays,
			status: session.owner.shop.status ?? 'ACTIVE',
		},
	};

	next();
};

/**
 * Full owner authentication: requires an active session AND a fresh (<= 15 min) PIN unlock
 * whenever the owner has a PIN configured.
 */
export const requireOwner = async (
	req: Request,
	res: Response,
	next: NextFunction,
) => {
	await requireSession(req, res, () => {});

	if (!req.owner) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Please sign in to continue.',
		);
	}

	if (req.owner.hasPin && !req.owner.pinUnlocked) {
		throw new ApiError(
			401,
			ERROR_CODES.PIN_REQUIRED,
			'Please enter your 4-digit PIN to unlock.',
		);
	}

	// Keep active owner usage smoothly unlocked within the 15-minute sliding window
	if (req.sessionId && req.owner.hasPin) {
		await prisma.session.update({
			where: { id: req.sessionId },
			data: { pinUnlockedAt: new Date() },
		});
	}

	next();
};

/** Alias preserved for existing route stubs. */
export const requireAuth = requireOwner;
