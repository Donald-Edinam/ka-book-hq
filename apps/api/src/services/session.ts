import crypto from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import type { Prisma } from '@prisma/client';
import prisma from '@/db/prisma';
import config from '@/config/environment';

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
