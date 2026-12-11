import { randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import {
	ERROR_CODES,
	ROLE_KEYS,
	ROLES,
	type AdminRoleKey,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import { hashAdminToken } from '@/services/adminAuth';
import ApiError from '@/utils/ApiError';

const INVITE_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours

export async function listAdminTeam() {
	const [users, pendingInvites, roles] = await Promise.all([
		prisma.adminUser.findMany({
			orderBy: [{ createdAt: 'asc' }],
			select: {
				id: true,
				email: true,
				name: true,
				roleKey: true,
				status: true,
				lastActiveAt: true,
				createdAt: true,
				mfaFactors: {
					select: { id: true, type: true },
				},
			},
		}),
		prisma.adminInvite.findMany({
			where: { acceptedAt: null },
			orderBy: [{ createdAt: 'desc' }],
			select: {
				id: true,
				email: true,
				roleKey: true,
				expiresAt: true,
				createdAt: true,
				invitedBy: {
					select: { id: true, name: true, email: true },
				},
			},
		}),
		prisma.adminRole.findMany({
			include: {
				permissions: {
					select: { permission: true },
				},
			},
		}),
	]);

	const roleMap = new Map(
		roles.map((r) => [
			r.key,
			{
				key: r.key,
				name: r.name,
				description: r.description,
				permissions: r.permissions.map((p) => p.permission),
			},
		]),
	);

	const formattedRoles = ROLE_KEYS.map(
		(key) =>
			roleMap.get(key) ?? {
				key,
				name: ROLES[key].name,
				description: ROLES[key].description,
				permissions: [...ROLES[key].permissions],
			},
	);

	return {
		members: users.map((u) => ({
			id: u.id,
			email: u.email,
			name: u.name,
			roleKey: u.roleKey,
			status: u.status,
			mfaFactorCount: u.mfaFactors.length,
			lastActiveAt: u.lastActiveAt?.toISOString() ?? null,
			createdAt: u.createdAt.toISOString(),
		})),
		pendingInvites: pendingInvites.map((inv) => ({
			id: inv.id,
			email: inv.email,
			roleKey: inv.roleKey,
			expiresAt: inv.expiresAt.toISOString(),
			createdAt: inv.createdAt.toISOString(),
			invitedBy: inv.invitedBy,
		})),
		roles: formattedRoles,
	};
}

export async function createAdminInvite(params: {
	email: string;
	roleKey: AdminRoleKey;
	actorId: string;
	actorRole: AdminRoleKey;
	ip?: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const email = params.email.trim().toLowerCase();

	const existingActive = await prisma.adminUser.findUnique({
		where: { email },
		select: { id: true, status: true },
	});

	if (existingActive && existingActive.status === 'active') {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'An active admin user with this email already exists.',
		);
	}

	const rawToken = randomBytes(32).toString('base64url');
	const tokenHash = hashAdminToken(rawToken);
	const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);

	const invite = await prisma.$transaction(async (tx) => {
		const created = await tx.adminInvite.create({
			data: {
				email,
				roleKey: params.roleKey,
				tokenHash,
				invitedById: params.actorId,
				expiresAt,
			},
			select: {
				id: true,
				email: true,
				roleKey: true,
				expiresAt: true,
				createdAt: true,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: params.actorId,
				actorType: 'admin',
				action: 'ADMIN_TEAM_INVITE_CREATED',
				targetId: created.id,
				sensitive: true,
				ip: params.ip ?? null,
				metadata: {
					actorRole: params.actorRole,
					invitedEmail: email,
					roleKey: params.roleKey,
				},
			},
		});

		return created;
	});

	return {
		invite: {
			...invite,
			expiresAt: invite.expiresAt.toISOString(),
			createdAt: invite.createdAt.toISOString(),
		},
		inviteToken: rawToken,
	};
}

export async function resendAdminInvite(params: {
	inviteId: string;
	actorId: string;
	actorRole: AdminRoleKey;
	ip?: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();
	const existing = await prisma.adminInvite.findUnique({
		where: { id: params.inviteId },
		select: { id: true, email: true, roleKey: true, acceptedAt: true },
	});

	if (!existing || existing.acceptedAt !== null) {
		throw new ApiError(
			404,
			ERROR_CODES.NOT_FOUND,
			'Pending invite not found.',
		);
	}

	const rawToken = randomBytes(32).toString('base64url');
	const tokenHash = hashAdminToken(rawToken);
	const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);

	const updated = await prisma.$transaction(async (tx) => {
		const inv = await tx.adminInvite.update({
			where: { id: existing.id },
			data: { tokenHash, expiresAt },
			select: {
				id: true,
				email: true,
				roleKey: true,
				expiresAt: true,
				createdAt: true,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: params.actorId,
				actorType: 'admin',
				action: 'ADMIN_TEAM_INVITE_RESENT',
				targetId: inv.id,
				sensitive: true,
				ip: params.ip ?? null,
				metadata: {
					actorRole: params.actorRole,
					invitedEmail: inv.email,
				},
			},
		});

		return inv;
	});

	return {
		invite: {
			...updated,
			expiresAt: updated.expiresAt.toISOString(),
			createdAt: updated.createdAt.toISOString(),
		},
		inviteToken: rawToken,
	};
}

export async function changeAdminRole(params: {
	targetUserId: string;
	newRoleKey: AdminRoleKey;
	reason?: string;
	actorId: string;
	actorRole: AdminRoleKey;
	ip?: string;
}) {
	if (params.targetUserId === params.actorId) {
		throw new ApiError(
			403,
			ERROR_CODES.FORBIDDEN,
			'You cannot change your own role.',
		);
	}

	const target = await prisma.adminUser.findUnique({
		where: { id: params.targetUserId },
		select: { id: true, email: true, name: true, roleKey: true, status: true },
	});

	if (!target) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Admin user not found.');
	}

	if (
		target.roleKey === 'admin' &&
		target.status === 'active' &&
		params.newRoleKey !== 'admin'
	) {
		const activeAdminCount = await prisma.adminUser.count({
			where: { roleKey: 'admin', status: 'active' },
		});
		if (activeAdminCount <= 1) {
			throw new ApiError(
				409,
				ERROR_CODES.LAST_ADMIN,
				'Cannot demote the last active admin.',
			);
		}
	}

	const updated = await prisma.$transaction(async (tx) => {
		const user = await tx.adminUser.update({
			where: { id: target.id },
			data: { roleKey: params.newRoleKey },
			select: {
				id: true,
				email: true,
				name: true,
				roleKey: true,
				status: true,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: params.actorId,
				actorType: 'admin',
				action: 'ADMIN_ROLE_CHANGED',
				targetId: target.id,
				reason: params.reason ?? null,
				sensitive: true,
				ip: params.ip ?? null,
				metadata: {
					actorRole: params.actorRole,
					beforeRole: target.roleKey,
					afterRole: params.newRoleKey,
					targetEmail: target.email,
				},
			},
		});

		return user;
	});

	return { member: updated };
}

export async function disableAdminUser(params: {
	targetUserId: string;
	reason?: string;
	actorId: string;
	actorRole: AdminRoleKey;
	ip?: string;
	now?: Date;
}) {
	const now = params.now ?? new Date();

	if (params.targetUserId === params.actorId) {
		throw new ApiError(
			403,
			ERROR_CODES.FORBIDDEN,
			'You cannot disable your own account.',
		);
	}

	const target = await prisma.adminUser.findUnique({
		where: { id: params.targetUserId },
		select: { id: true, email: true, name: true, roleKey: true, status: true },
	});

	if (!target) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Admin user not found.');
	}

	if (target.roleKey === 'admin' && target.status === 'active') {
		const activeAdminCount = await prisma.adminUser.count({
			where: { roleKey: 'admin', status: 'active' },
		});
		if (activeAdminCount <= 1) {
			throw new ApiError(
				409,
				ERROR_CODES.LAST_ADMIN,
				'Cannot disable the last active admin.',
			);
		}
	}

	const updated = await prisma.$transaction(async (tx) => {
		const user = await tx.adminUser.update({
			where: { id: target.id },
			data: { status: 'disabled' },
			select: {
				id: true,
				email: true,
				name: true,
				roleKey: true,
				status: true,
			},
		});

		const revoked = await tx.adminSession.updateMany({
			where: { adminUserId: target.id, revokedAt: null },
			data: { revokedAt: now },
		});

		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: params.actorId,
				actorType: 'admin',
				action: 'ADMIN_USER_DISABLED',
				targetId: target.id,
				reason: params.reason ?? null,
				sensitive: true,
				ip: params.ip ?? null,
				metadata: {
					actorRole: params.actorRole,
					targetEmail: target.email,
					revokedSessionCount: revoked.count,
				},
			},
		});

		return user;
	});

	return { member: updated };
}

export async function listAuditEvents(params: {
	who?: string;
	area?: string;
	from?: string;
	to?: string;
	sensitive?: boolean;
	cursor?: string;
	limit?: number;
}) {
	const limit = Math.min(Math.max(params.limit ?? 30, 1), 100);
	const where: Prisma.AuditEventWhereInput = {};

	if (params.who) {
		where.actor = params.who;
	}
	if (params.area) {
		where.action = { contains: params.area.toUpperCase(), mode: 'insensitive' };
	}
	if (params.sensitive !== undefined) {
		where.sensitive = params.sensitive;
	}
	if (params.from || params.to) {
		where.at = {
			...(params.from ? { gte: new Date(params.from) } : {}),
			...(params.to ? { lte: new Date(params.to) } : {}),
		};
	}

	const rows = await prisma.auditEvent.findMany({
		where,
		orderBy: [{ at: 'desc' }, { id: 'desc' }],
		take: limit + 1,
		...(params.cursor
			? {
					cursor: { id: params.cursor },
					skip: 1,
				}
			: {}),
		select: {
			id: true,
			shopId: true,
			actor: true,
			actorType: true,
			action: true,
			targetId: true,
			reason: true,
			sensitive: true,
			ip: true,
			metadata: true,
			at: true,
		},
	});

	const hasMore = rows.length > limit;
	const items = (hasMore ? rows.slice(0, limit) : rows).map((r) => ({
		...r,
		at: r.at.toISOString(),
	}));
	const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

	return { items, nextCursor };
}
