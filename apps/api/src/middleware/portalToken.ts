import { createHmac, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import ApiError from '@/utils/ApiError';
import { hashPortalToken } from '@/utils/portalToken';

const ACTION_PASS_TTL_MS = 15 * 60 * 1000;

function getPortalPassSecret(): string {
	const configured =
		process.env.PORTAL_PASS_SECRET?.trim() ||
		process.env.SESSION_SECRET?.trim();
	if (configured) return configured;
	if (process.env.NODE_ENV === 'production') {
		throw new ApiError(
			503,
			ERROR_CODES.INTERNAL_ERROR,
			'PORTAL_PASS_SECRET is not configured.',
		);
	}
	return 'ka-book-dev-portal-pass-secret';
}

function extractFirstName(fullName: string): string {
	const trimmed = fullName.trim();
	if (!trimmed) return 'Customer';
	return trimmed.split(/\s+/)[0] ?? trimmed;
}

/** 60 requests per minute per portal token (hashed key). */
export const portalRateLimiter = rateLimit({
	windowMs: 60 * 1000,
	max: 60,
	standardHeaders: true,
	legacyHeaders: false,
	keyGenerator: (req) => {
		const rawToken = String(req.params.token ?? '').trim();
		return rawToken ? hashPortalToken(rawToken) : 'portal-anonymous';
	},
	message: {
		error: {
			code: ERROR_CODES.RATE_LIMITED,
			message: 'Too many portal requests. Please wait a moment and try again.',
		},
	},
});

export async function requirePortalToken(
	req: Request,
	_res: Response,
	next: NextFunction,
): Promise<void> {
	const rawToken = String(req.params.token ?? '').trim();
	if (!rawToken) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Portal link not found.');
	}

	const portalTokenHash = hashPortalToken(rawToken);
	const customer = await prisma.customer.findUnique({
		where: { portalTokenHash },
		select: {
			id: true,
			shopId: true,
			name: true,
			phone: true,
			creditLimit: true,
			portalFailedChecks: true,
			portalLockedUntil: true,
			archivedAt: true,
			anonymisedAt: true,
			shop: {
				select: {
					id: true,
					name: true,
					area: true,
					kind: true,
					language: true,
					creditTermsDays: true,
					closedAt: true,
					owners: {
						take: 1,
						orderBy: { createdAt: 'asc' },
						select: { phone: true },
					},
				},
			},
		},
	});

	if (
		!customer ||
		customer.archivedAt !== null ||
		customer.anonymisedAt !== null ||
		customer.shop.closedAt !== null
	) {
		throw new ApiError(
			404,
			ERROR_CODES.NOT_FOUND,
			'Portal link not found or expired.',
		);
	}

	req.shopId = customer.shopId;
	req.portalCustomer = {
		id: customer.id,
		shopId: customer.shopId,
		firstName: extractFirstName(customer.name),
		phone: customer.phone,
		creditLimit: customer.creditLimit,
		portalFailedChecks: customer.portalFailedChecks,
		portalLockedUntil: customer.portalLockedUntil,
		shop: {
			id: customer.shop.id,
			name: customer.shop.name,
			area: customer.shop.area,
			kind: customer.shop.kind,
			language: customer.shop.language,
			creditTermsDays: customer.shop.creditTermsDays,
			supportPhone: customer.shop.owners[0]?.phone ?? null,
		},
	};

	next();
}

interface ActionPassPayload {
	sub: string;
	shopId: string;
	exp: number;
}

export function issuePortalActionPass(params: {
	customerId: string;
	shopId: string;
	now?: Date;
}): { actionPass: string; expiresAt: string } {
	const now = params.now ?? new Date();
	const exp = now.getTime() + ACTION_PASS_TTL_MS;
	const payload: ActionPassPayload = {
		sub: params.customerId,
		shopId: params.shopId,
		exp,
	};
	const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
		'base64url',
	);
	const sig = createHmac('sha256', getPortalPassSecret())
		.update(encoded)
		.digest('base64url');

	return {
		actionPass: `${encoded}.${sig}`,
		expiresAt: new Date(exp).toISOString(),
	};
}

export function verifyPortalActionPass(
	token: string,
	expectedCustomerId: string,
	expectedShopId: string,
	now: Date = new Date(),
): boolean {
	const parts = token.split('.');
	if (parts.length !== 2) return false;
	const [encoded, sig] = parts;
	if (!encoded || !sig) return false;

	const expectedSig = createHmac('sha256', getPortalPassSecret())
		.update(encoded)
		.digest('base64url');
	const sigBuf = Buffer.from(sig, 'utf8');
	const expectedBuf = Buffer.from(expectedSig, 'utf8');
	if (
		sigBuf.length !== expectedBuf.length ||
		!timingSafeEqual(sigBuf, expectedBuf)
	) {
		return false;
	}

	try {
		const decoded = JSON.parse(
			Buffer.from(encoded, 'base64url').toString('utf8'),
		) as Partial<ActionPassPayload>;

		return (
			decoded.sub === expectedCustomerId &&
			decoded.shopId === expectedShopId &&
			typeof decoded.exp === 'number' &&
			decoded.exp > now.getTime()
		);
	} catch {
		return false;
	}
}

export function requirePortalActionPass(
	req: Request,
	_res: Response,
	next: NextFunction,
): void {
	const customer = req.portalCustomer;
	if (!customer) {
		throw new ApiError(401, ERROR_CODES.UNAUTHORIZED, 'Portal token required.');
	}

	const headerPass = req.get('x-portal-pass')?.trim();
	const authHeader = req.get('authorization')?.trim();
	const bearerPass =
		authHeader && authHeader.toLowerCase().startsWith('bearer ')
			? authHeader.slice(7).trim()
			: undefined;
	const token = headerPass || bearerPass;

	if (
		!token ||
		!verifyPortalActionPass(token, customer.id, customer.shopId)
	) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Please verify the last 4 digits of your phone number to continue.',
		);
	}

	next();
}
