import { afterEach, describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { ADMIN_SESSION_COOKIE_NAME } from '@/services/adminAuth';
import { apiRequest } from '@/test/helpers';

const ADMIN_COOKIE = `${ADMIN_SESSION_COOKIE_NAME}=admin-team-test-token`;

function mockAdminSession(
	roleKey: 'admin' | 'support' | 'read_only' = 'admin',
	overrides?: { id?: string; mfaAt?: Date },
) {
	const now = new Date();
	vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce({
		id: 'asess_team',
		adminUserId: overrides?.id ?? 'adm_1',
		tokenHash: 'hash',
		mfaAt: overrides?.mfaAt ?? now,
		expiresAt: new Date(now.getTime() + 10 * 60 * 60 * 1000),
		revokedAt: null,
		adminUser: {
			id: overrides?.id ?? 'adm_1',
			email: `${roleKey}@kabook.app`,
			name: `Staff ${roleKey}`,
			roleKey,
			status: 'active',
		},
	} as never);
}

describe('M46 Admin Team & Roles + Audit Log APIs', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('GET /admin/team returns members, pending invites, and roles for team.read', async () => {
		mockAdminSession('read_only');
		const now = new Date();
		vi.spyOn(prisma.adminUser, 'findMany').mockResolvedValueOnce([
			{
				id: 'adm_1',
				email: 'donald@kabook.app',
				name: 'Donald',
				roleKey: 'admin',
				status: 'active',
				lastActiveAt: now,
				createdAt: now,
				mfaFactors: [{ id: 'f_1', type: 'totp' }],
			},
		] as never);
		vi.spyOn(prisma.adminInvite, 'findMany').mockResolvedValueOnce([] as never);
		vi.spyOn(prisma.adminRole, 'findMany').mockResolvedValueOnce([
			{
				key: 'admin',
				name: 'Admin',
				description: 'Everything',
				permissions: [{ permission: 'team.manage' }],
			},
		] as never);

		const res = await apiRequest()
			.get('/api/v1/admin/team')
			.set('Cookie', ADMIN_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.members).toHaveLength(1);
		expect(res.body.roles.length).toBe(6);
	});

	it('POST /admin/team/invites enforces team.manage, stepUp(15), @kabook.app, and writes sensitive AuditEvent', async () => {
		// 1. Support lacks team.manage -> 403
		mockAdminSession('support');
		const res403 = await apiRequest()
			.post('/api/v1/admin/team/invites')
			.set('Cookie', ADMIN_COOKIE)
			.send({ email: 'ama@kabook.app', roleKey: 'support' });
		expect(res403.status).toBe(403);

		// 2. Stale mfaAt -> 401 STEP_UP_REQUIRED
		mockAdminSession('admin', {
			mfaAt: new Date(Date.now() - 20 * 60 * 1000),
		});
		const resStepUp = await apiRequest()
			.post('/api/v1/admin/team/invites')
			.set('Cookie', ADMIN_COOKIE)
			.send({ email: 'ama@kabook.app', roleKey: 'support' });
		expect(resStepUp.status).toBe(401);
		expect(resStepUp.body.error.code).toBe(ERROR_CODES.STEP_UP_REQUIRED);

		// 3. Valid invite -> 201 + sensitive AuditEvent
		mockAdminSession('admin');
		vi.spyOn(prisma.adminUser, 'findUnique').mockResolvedValueOnce(null);
		const txAuditCreate = vi.fn().mockResolvedValue({});
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				adminInvite: {
					create: vi.fn().mockResolvedValue({
						id: 'inv_1',
						email: 'ama@kabook.app',
						roleKey: 'support',
						expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
						createdAt: new Date(),
					}),
				},
				auditEvent: { create: txAuditCreate },
			} as never);
		});

		const res201 = await apiRequest()
			.post('/api/v1/admin/team/invites')
			.set('Cookie', ADMIN_COOKIE)
			.send({ email: 'ama@kabook.app', roleKey: 'support' });

		expect(res201.status).toBe(201);
		expect(res201.body.invite.email).toBe('ama@kabook.app');
		expect(typeof res201.body.inviteToken).toBe('string');
		expect(txAuditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					actorType: 'admin',
					action: 'ADMIN_TEAM_INVITE_CREATED',
					sensitive: true,
				}),
			}),
		);
	});

	it('PATCH /admin/team/:id/role forbids self-change and demoting last active admin (409 LAST_ADMIN)', async () => {
		// 1. Self role change -> 403
		mockAdminSession('admin', { id: 'adm_1' });
		const selfRes = await apiRequest()
			.patch('/api/v1/admin/team/adm_1/role')
			.set('Cookie', ADMIN_COOKIE)
			.send({ roleKey: 'support' });
		expect(selfRes.status).toBe(403);

		// 2. Demoting last active admin -> 409 LAST_ADMIN
		mockAdminSession('admin', { id: 'adm_1' });
		vi.spyOn(prisma.adminUser, 'findUnique').mockResolvedValueOnce({
			id: 'adm_2',
			email: 'other@kabook.app',
			name: 'Other Admin',
			roleKey: 'admin',
			status: 'active',
		} as never);
		vi.spyOn(prisma.adminUser, 'count').mockResolvedValueOnce(1);

		const lastAdminRes = await apiRequest()
			.patch('/api/v1/admin/team/adm_2/role')
			.set('Cookie', ADMIN_COOKIE)
			.send({ roleKey: 'read_only' });
		expect(lastAdminRes.status).toBe(409);
		expect(lastAdminRes.body.error.code).toBe(ERROR_CODES.LAST_ADMIN);

		// 3. Valid role change logs before/after role in AuditEvent
		mockAdminSession('admin', { id: 'adm_1' });
		vi.spyOn(prisma.adminUser, 'findUnique').mockResolvedValueOnce({
			id: 'adm_2',
			email: 'other@kabook.app',
			name: 'Other Admin',
			roleKey: 'support',
			status: 'active',
		} as never);
		const txAuditCreate = vi.fn().mockResolvedValue({});
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				adminUser: {
					update: vi.fn().mockResolvedValue({
						id: 'adm_2',
						email: 'other@kabook.app',
						name: 'Other Admin',
						roleKey: 'risk',
						status: 'active',
					}),
				},
				auditEvent: { create: txAuditCreate },
			} as never);
		});

		const okRes = await apiRequest()
			.patch('/api/v1/admin/team/adm_2/role')
			.set('Cookie', ADMIN_COOKIE)
			.send({ roleKey: 'risk', reason: 'Moving to risk operations' });
		expect(okRes.status).toBe(200);
		expect(okRes.body.member.roleKey).toBe('risk');
		expect(txAuditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					action: 'ADMIN_ROLE_CHANGED',
					sensitive: true,
					metadata: expect.objectContaining({
						beforeRole: 'support',
						afterRole: 'risk',
					}),
				}),
			}),
		);
	});

	it('POST /admin/team/:id/disable revokes all active sessions in the same transaction', async () => {
		mockAdminSession('admin', { id: 'adm_1' });
		vi.spyOn(prisma.adminUser, 'findUnique').mockResolvedValueOnce({
			id: 'adm_3',
			email: 'kofi@kabook.app',
			name: 'Kofi',
			roleKey: 'support',
			status: 'active',
		} as never);

		const txSessionUpdateMany = vi.fn().mockResolvedValue({ count: 2 });
		const txAuditCreate = vi.fn().mockResolvedValue({});
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				adminUser: {
					update: vi.fn().mockResolvedValue({
						id: 'adm_3',
						email: 'kofi@kabook.app',
						name: 'Kofi',
						roleKey: 'support',
						status: 'disabled',
					}),
				},
				adminSession: { updateMany: txSessionUpdateMany },
				auditEvent: { create: txAuditCreate },
			} as never);
		});

		const res = await apiRequest()
			.post('/api/v1/admin/team/adm_3/disable')
			.set('Cookie', ADMIN_COOKIE)
			.send({ reason: 'Left the support team' });

		expect(res.status).toBe(200);
		expect(res.body.member.status).toBe('disabled');
		expect(txSessionUpdateMany).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { adminUserId: 'adm_3', revokedAt: null },
				data: { revokedAt: expect.any(Date) },
			}),
		);
		expect(txAuditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					action: 'ADMIN_USER_DISABLED',
					sensitive: true,
				}),
			}),
		);
	});

	it('GET /admin/audit enforces audit.read and supports filters', async () => {
		// 1. support lacks audit.read -> 403
		mockAdminSession('support');
		const res403 = await apiRequest()
			.get('/api/v1/admin/audit')
			.set('Cookie', ADMIN_COOKIE);
		expect(res403.status).toBe(403);

		// 2. read_only has audit.read -> 200
		mockAdminSession('read_only');
		const findSpy = vi
			.spyOn(prisma.auditEvent, 'findMany')
			.mockResolvedValueOnce([
				{
					id: 'aud_1',
					shopId: null,
					actor: 'adm_1',
					actorType: 'admin',
					action: 'ADMIN_ROLE_CHANGED',
					targetId: 'adm_2',
					reason: 'Role rotation',
					sensitive: true,
					ip: '127.0.0.1',
					metadata: { beforeRole: 'support', afterRole: 'risk' },
					at: new Date('2026-12-11T12:00:00.000Z'),
				},
			] as never);

		const res200 = await apiRequest()
			.get('/api/v1/admin/audit?who=adm_1&area=ROLE&sensitive=true&limit=10')
			.set('Cookie', ADMIN_COOKIE);

		expect(res200.status).toBe(200);
		expect(res200.body.items).toHaveLength(1);
		expect(findSpy).toHaveBeenCalledWith(
			expect.objectContaining({
				where: expect.objectContaining({
					actor: 'adm_1',
					sensitive: true,
				}),
			}),
		);
	});
});
