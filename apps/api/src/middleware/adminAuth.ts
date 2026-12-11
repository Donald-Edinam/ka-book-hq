import type { NextFunction, Request, RequestHandler, Response } from 'express';
import {
	adminReasonSchema,
	ERROR_CODES,
	getRolePermissions,
	type AdminRoleKey,
	type Permission,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import {
	hashAdminToken,
	readAdminSessionToken,
} from '@/services/adminAuth';
import ApiError from '@/utils/ApiError';

export type PermissionProtectedHandler = RequestHandler & {
	__requiredPermission?: Permission;
};

export async function requireAdmin(
	req: Request,
	_res: Response,
	next: NextFunction,
): Promise<void> {
	const rawToken = readAdminSessionToken(req);
	if (!rawToken) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Admin authentication required.',
		);
	}

	const now = new Date();
	const tokenHash = hashAdminToken(rawToken);
	const session = await prisma.adminSession.findUnique({
		where: { tokenHash },
		include: {
			adminUser: true,
		},
	});

	if (
		!session ||
		session.revokedAt !== null ||
		session.expiresAt <= now ||
		session.adminUser.status !== 'active'
	) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Admin session is invalid, disabled, or expired.',
		);
	}

	if (!session.mfaAt) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Complete two-step verification before accessing admin resources.',
		);
	}

	const role = session.adminUser.roleKey as AdminRoleKey;
	req.admin = {
		id: session.adminUser.id,
		email: session.adminUser.email,
		name: session.adminUser.name,
		role,
		perms: getRolePermissions(role),
		mfaAt: session.mfaAt,
		sessionId: session.id,
	};

	next();
}

export function can(permission: Permission): PermissionProtectedHandler {
	const handler: PermissionProtectedHandler = (
		req: Request,
		_res: Response,
		next: NextFunction,
	) => {
		if (!req.admin || !req.admin.perms.includes(permission)) {
			return next(
				new ApiError(
					403,
					ERROR_CODES.FORBIDDEN,
					'You do not have permission to perform this action.',
				),
			);
		}
		return next();
	};
	handler.__requiredPermission = permission;
	return handler;
}

export function stepUp(minutes: number = 15): RequestHandler {
	return (req: Request, _res: Response, next: NextFunction) => {
		if (!req.admin) {
			return next(
				new ApiError(
					401,
					ERROR_CODES.UNAUTHORIZED,
					'Admin authentication required.',
				),
			);
		}

		const ageMs = Date.now() - req.admin.mfaAt.getTime();
		if (ageMs > minutes * 60 * 1000) {
			return next(
				new ApiError(
					401,
					ERROR_CODES.STEP_UP_REQUIRED,
					'Please re-verify your two-step code to continue.',
				),
			);
		}

		return next();
	};
}

export const needsReason: RequestHandler = (
	req: Request,
	_res: Response,
	next: NextFunction,
) => {
	const rawReason =
		req.method.toUpperCase() === 'GET' ? req.query?.reason : req.body?.reason;

	const parsed = adminReasonSchema.safeParse(rawReason);
	if (!parsed.success) {
		return next(
			new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				parsed.error.issues[0]?.message ??
					'A reason (5–300 characters) is required for this action.',
			),
		);
	}

	req.adminReason = parsed.data;
	return next();
};
