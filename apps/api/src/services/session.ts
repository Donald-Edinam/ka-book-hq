import crypto from 'node:crypto';
import type { CookieOptions, Request, Response } from 'express';
import type { Prisma } from '@prisma/client';
import { ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import config from '@/config/environment';
import ApiError from '@/utils/ApiError';

export const SESSION_COOKIE_NAME = 'kabook_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30-day sliding window
export const PIN_UNLOCK_TTL_MS = 15 * 60 * 1000; // 15-minute background PIN window

export function generateSessionToken(): string {
	return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(rawToken: string): string {
	return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function buildSessionCookieOptions(expiresAt: Date): CookieOptions {
	const crossSite = process.env.COOKIE_SAMESITE?.toLowerCase() === 'none';
	return {
		httpOnly: true,
		secure: config.isProduction || crossSite,
		sameSite: crossSite ? 'none' : 'lax',
		path: '/',
		expires: expiresAt,
	};
}

export function setSessionCookie(
	res: Response,
	rawToken: string,
	expiresAt: Date,
): void {
	res.cookie(SESSION_COOKIE_NAME, rawToken, buildSessionCookieOptions(expiresAt));
}

export function clearSessionCookie(res: Response): void {
	const opts = buildSessionCookieOptions(new Date(0));
	res.clearCookie(SESSION_COOKIE_NAME, {
		httpOnly: opts.httpOnly,
		secure: opts.secure,
		sameSite: opts.sameSite,
		path: opts.path,
	});
}

export interface CreateOwnerSessionParams {
	ownerId: string;
	userAgent?: string | null;
	pinUnlockedAt?: Date | null;
	now?: Date;
	tx?: Prisma.TransactionClient;
}

export async function createOwnerSession({
	ownerId,
	userAgent = null,
	pinUnlockedAt = null,
	now = new Date(),
	tx,
}: CreateOwnerSessionParams) {
	const client = tx ?? prisma;
	const rawToken = generateSessionToken();
	const tokenHash = hashSessionToken(rawToken);
	const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

	const session = await client.session.create({
		data: {
			ownerId,
			tokenHash,
			pinUnlockedAt,
			expiresAt,
			userAgent: userAgent ? userAgent.slice(0, 255) : null,
		},
	});

	return { rawToken, session };
}

export function readOwnerSessionToken(req: Request): string | null {
	const fromCookie = req.cookies?.[SESSION_COOKIE_NAME];
	if (typeof fromCookie === 'string' && fromCookie.length >= 16) {
		return fromCookie;
	}
	const authHeader = req.get('authorization')?.trim();
	if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
		const bearer = authHeader.slice(7).trim();
		if (bearer.length >= 16) {
			return bearer;
		}
	}
	return null;
}

/**
 * Loads an active, non-revoked, unexpired Session + Owner from the request cookie
 * or mobile Authorization: Bearer <opaque-token> header.
 * Throws 401 UNAUTHORIZED if missing, invalid, revoked, or expired.
 */
export async function loadActiveSessionFromCookie(
	req: Request,
	now: Date = new Date(),
) {
	const rawToken = readOwnerSessionToken(req);
	if (!rawToken) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Please sign in to continue.',
		);
	}

	const tokenHash = hashSessionToken(rawToken);
	const session = await prisma.session.findUnique({
		where: { tokenHash },
		include: {
			owner: {
				include: { shop: true },
			},
		},
	});

	if (
		!session ||
		session.revokedAt !== null ||
		session.expiresAt.getTime() <= now.getTime()
	) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Your session has expired. Please sign in again.',
		);
	}

	return session;
}
