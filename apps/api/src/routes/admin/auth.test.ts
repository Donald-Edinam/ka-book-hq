import crypto from 'node:crypto';
import { Algorithm, hash as hashArgon2 } from '@node-rs/argon2';
import { afterEach, describe, expect, it, vi } from 'vitest';
import prisma from '@/db/prisma';
import {
	ADMIN_SESSION_COOKIE_NAME,
	hashAdminToken,
} from '@/services/adminAuth';
import {
	encryptMfaSecret,
	generateTotpCode,
	generateTotpSecret,
	hashBackupCode,
} from '@/services/adminMfa';
import { apiRequest } from '@/test/helpers';

const RAW_ADMIN_TOKEN = 'admin-session-test-token-12345';
const ADMIN_COOKIE = `${ADMIN_SESSION_COOKIE_NAME}=${RAW_ADMIN_TOKEN}`;

describe('M44 Admin Sign-In, Mandatory Two-Step MFA & kb_admin Sessions', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('POST /admin/auth/password rejects non-@kabook.app emails, locks on 5th wrong try, and sets kb_admin cookie on success', async () => {
		const nonDomain = await apiRequest()
			.post('/api/v1/admin/auth/password')
			.send({ email: 'user@gmail.com', password: 'some-long-password-123' });
		expect(nonDomain.status).toBe(400);

		const passwordHash = await hashArgon2('correct-horse-battery-staple', {
			algorithm: Algorithm.Argon2id,
		});

		// 5th consecutive failed password -> 429 lockout
		vi.spyOn(prisma.adminUser, 'findUnique').mockResolvedValueOnce({
			id: 'adm_1',
			email: 'donald@kabook.app',
			name: 'Donald',
			roleKey: 'admin',
			passwordHash,
			status: 'active',
			failedLogins: 4,
			lockedUntil: null,
			mfaFactors: [{ id: 'f_1', type: 'totp', label: 'Phone' }],
		} as never);
		const userUpdateSpy = vi
			.spyOn(prisma.adminUser, 'update')
			.mockResolvedValueOnce({} as never);
		vi.spyOn(prisma.auditEvent, 'create').mockResolvedValueOnce({} as never);

		const lockedRes = await apiRequest()
			.post('/api/v1/admin/auth/password')
			.send({ email: 'donald@kabook.app', password: 'wrong-password-123' });
		expect(lockedRes.status).toBe(429);
		expect(userUpdateSpy).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					failedLogins: 5,
					lockedUntil: expect.any(Date),
				}),
			}),
		);

		// Valid password -> 200 with HttpOnly SameSite=Strict kb_admin cookie
		vi.spyOn(prisma.adminUser, 'findUnique').mockResolvedValueOnce({
			id: 'adm_1',
			email: 'donald@kabook.app',
			name: 'Donald',
			roleKey: 'admin',
			passwordHash,
			status: 'active',
			failedLogins: 0,
			lockedUntil: null,
			mfaFactors: [{ id: 'f_1', type: 'totp', label: 'Phone' }],
		} as never);
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				adminUser: { update: vi.fn().mockResolvedValue({}) },
				adminSession: {
					create: vi.fn().mockResolvedValue({ id: 'asess_1' }),
				},
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			} as never);
		});

		const okRes = await apiRequest()
			.post('/api/v1/admin/auth/password')
			.send({
				email: 'donald@kabook.app',
				password: 'correct-horse-battery-staple',
			});

		expect(okRes.status).toBe(200);
		expect(okRes.body.user.mfaRequired).toBe(true);
		const setCookie = okRes.headers['set-cookie']?.[0] ?? '';
		expect(setCookie).toContain(`${ADMIN_SESSION_COOKIE_NAME}=`);
		expect(setCookie).toContain('HttpOnly');
		expect(setCookie).toContain('SameSite=Strict');
	});

	it('GET /admin/auth/google & callback enforce @kabook.app domain', async () => {
		const startRes = await apiRequest().get('/api/v1/admin/auth/google');
		expect(startRes.status).toBe(200);
		expect(startRes.body.authorizeUrl).toContain('hd=kabook.app');

		const badDomain = await apiRequest().get(
			'/api/v1/admin/auth/google/callback?email=outsider@gmail.com&hd=gmail.com',
		);
		expect(badDomain.status).toBe(403);
	});

	it('POST /admin/auth/totp verifies 6-digit TOTP and completes two-step MFA', async () => {
		const secret = generateTotpSecret();
		const encryptedSecret = encryptMfaSecret(secret);
		const validCode = generateTotpCode(secret);
		const now = new Date();

		vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce({
			id: 'asess_1',
			adminUserId: 'adm_1',
			tokenHash: hashAdminToken(RAW_ADMIN_TOKEN),
			mfaAt: null,
			expiresAt: new Date(now.getTime() + 10 * 60 * 60 * 1000),
			revokedAt: null,
			adminUser: {
				id: 'adm_1',
				email: 'donald@kabook.app',
				name: 'Donald',
				roleKey: 'admin',
				status: 'active',
				failedLogins: 0,
				lockedUntil: null,
				mfaFactors: [
					{
						id: 'f_totp',
						type: 'totp',
						label: 'Authenticator',
						encryptedSecret,
						lastUsedAt: null,
					},
				],
			},
		} as never);

		const txSessionUpdate = vi.fn().mockResolvedValue({});
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				adminSession: { update: txSessionUpdate },
				adminMfaFactor: { update: vi.fn().mockResolvedValue({}) },
				adminUser: { update: vi.fn().mockResolvedValue({}) },
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			} as never);
		});

		const res = await apiRequest()
			.post('/api/v1/admin/auth/totp')
			.set('Cookie', ADMIN_COOKIE)
			.send({ code: validCode, trustDevice: true });

		expect(res.status).toBe(200);
		expect(res.body.admin.mfaCompleted).toBe(true);
		expect(res.body.admin.permissions).toContain('team.manage');
		expect(txSessionUpdate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					mfaAt: expect.any(Date),
					trustedUntil: expect.any(Date),
				}),
			}),
		);
	});

	it('POST /admin/auth/backup-code works once and fails on replay', async () => {
		const now = new Date();
		const mockSession = {
			id: 'asess_1',
			adminUserId: 'adm_1',
			tokenHash: hashAdminToken(RAW_ADMIN_TOKEN),
			mfaAt: null,
			expiresAt: new Date(now.getTime() + 10 * 60 * 60 * 1000),
			revokedAt: null,
			adminUser: {
				id: 'adm_1',
				email: 'donald@kabook.app',
				name: 'Donald',
				roleKey: 'support',
				status: 'active',
				failedLogins: 0,
				lockedUntil: null,
				mfaFactors: [],
			},
		};

		// First use -> 200
		vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce(
			mockSession as never,
		);
		vi.spyOn(prisma.adminBackupCode, 'findFirst').mockResolvedValueOnce({
			id: 'bc_1',
			adminUserId: 'adm_1',
			codeHash: hashBackupCode('ABCD-1234'),
			usedAt: null,
		} as never);
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				adminBackupCode: {
					updateMany: vi.fn().mockResolvedValue({ count: 1 }),
				},
				adminSession: { update: vi.fn().mockResolvedValue({}) },
				adminUser: { update: vi.fn().mockResolvedValue({}) },
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			} as never);
		});

		const firstRes = await apiRequest()
			.post('/api/v1/admin/auth/backup-code')
			.set('Cookie', ADMIN_COOKIE)
			.send({ code: 'ABCD-1234' });
		expect(firstRes.status).toBe(200);
		expect(firstRes.body.admin.mfaCompleted).toBe(true);

		// Replay -> 401
		vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce(
			mockSession as never,
		);
		vi.spyOn(prisma.adminBackupCode, 'findFirst').mockResolvedValueOnce(null);
		vi.spyOn(prisma.adminUser, 'update').mockResolvedValueOnce({} as never);

		const replayRes = await apiRequest()
			.post('/api/v1/admin/auth/backup-code')
			.set('Cookie', ADMIN_COOKIE)
			.send({ code: 'ABCD-1234' });
		expect(replayRes.status).toBe(401);
	});

	it('accepts invite, enrolls first TOTP factor to activate user, and blocks deleting last MFA factor', async () => {
		const now = new Date();
		const inviteToken = 'invite-raw-token-xyz';
		vi.spyOn(prisma.adminInvite, 'findUnique').mockResolvedValueOnce({
			id: 'inv_1',
			email: 'ama@kabook.app',
			roleKey: 'support',
			tokenHash: hashAdminToken(inviteToken),
			invitedById: 'adm_1',
			expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
			acceptedAt: null,
		} as never);
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				adminInvite: { update: vi.fn().mockResolvedValue({}) },
				adminUser: {
					upsert: vi.fn().mockResolvedValue({
						id: 'adm_ama',
						email: 'ama@kabook.app',
						name: 'Ama Support',
						roleKey: 'support',
						status: 'invited',
					}),
				},
				adminSession: { create: vi.fn().mockResolvedValue({}) },
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			} as never);
		});

		const acceptRes = await apiRequest()
			.post(`/api/v1/admin/invites/${inviteToken}/accept`)
			.send({ name: 'Ama Support', password: 'ama-super-secure-password' });
		expect(acceptRes.status).toBe(200);
		expect(acceptRes.body.user.mfaEnrollmentRequired).toBe(true);

		// Enroll TOTP -> activates user + returns 10 backup codes
		const secret = generateTotpSecret();
		const code = generateTotpCode(secret);
		vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce({
			id: 'asess_ama',
			adminUserId: 'adm_ama',
			mfaAt: null,
			expiresAt: new Date(now.getTime() + 12 * 60 * 60 * 1000),
			revokedAt: null,
			adminUser: {
				id: 'adm_ama',
				email: 'ama@kabook.app',
				name: 'Ama Support',
				roleKey: 'support',
				status: 'invited',
				lockedUntil: null,
				mfaFactors: [],
			},
		} as never);
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				adminMfaFactor: {
					create: vi.fn().mockResolvedValue({
						id: 'f_ama_1',
						type: 'totp',
						label: 'Authenticator app',
						createdAt: now,
					}),
				},
				adminBackupCode: { createMany: vi.fn().mockResolvedValue({ count: 10 }) },
				adminUser: { update: vi.fn().mockResolvedValue({}) },
				adminSession: { update: vi.fn().mockResolvedValue({}) },
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			} as never);
		});

		const enrollRes = await apiRequest()
			.post('/api/v1/admin/me/mfa/totp')
			.set('Cookie', ADMIN_COOKIE)
			.send({ secret, code });
		expect(enrollRes.status).toBe(200);
		expect(enrollRes.body.backupCodes).toHaveLength(10);

		// Cannot delete last MFA factor -> 409
		vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce({
			id: 'asess_ama',
			adminUserId: 'adm_ama',
			mfaAt: now,
			expiresAt: new Date(now.getTime() + 12 * 60 * 60 * 1000),
			revokedAt: null,
			adminUser: {
				id: 'adm_ama',
				email: 'ama@kabook.app',
				name: 'Ama Support',
				roleKey: 'support',
				status: 'active',
				lockedUntil: null,
				mfaFactors: [{ id: 'f_ama_1', type: 'totp', label: 'Authenticator app' }],
			},
		} as never);

		const delRes = await apiRequest()
			.delete('/api/v1/admin/me/mfa/f_ama_1')
			.set('Cookie', ADMIN_COOKIE);
		expect(delRes.status).toBe(409);
	});

	it('POST /admin/auth/webauthn/options & verify validate ECDSA security key assertion', async () => {
		const now = new Date();
		const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
			namedCurve: 'prime256v1',
		});
		const pubDerB64 = publicKey
			.export({ format: 'der', type: 'spki' })
			.toString('base64url');

		const mockSession = {
			id: 'asess_wa',
			adminUserId: 'adm_1',
			mfaAt: null,
			expiresAt: new Date(now.getTime() + 12 * 60 * 60 * 1000),
			revokedAt: null,
			adminUser: {
				id: 'adm_1',
				email: 'donald@kabook.app',
				name: 'Donald',
				roleKey: 'admin',
				status: 'active',
				failedLogins: 0,
				lockedUntil: null,
				mfaFactors: [
					{
						id: 'f_wa',
						type: 'webauthn',
						credentialId: 'cred_yubikey_1',
						publicKey: pubDerB64,
						label: 'YubiKey',
						lastUsedAt: null,
					},
				],
			},
		};

		vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce(
			mockSession as never,
		);
		const optRes = await apiRequest()
			.post('/api/v1/admin/auth/webauthn/options')
			.set('Cookie', ADMIN_COOKIE);
		expect(optRes.status).toBe(200);
		const challenge = optRes.body.challenge as string;

		const clientDataJSON = Buffer.from(
			JSON.stringify({ type: 'webauthn.get', challenge }),
			'utf8',
		).toString('base64url');
		const authenticatorData = Buffer.alloc(37, 1).toString('base64url');
		const payload = Buffer.concat([
			Buffer.from(authenticatorData, 'base64url'),
			crypto
				.createHash('sha256')
				.update(Buffer.from(clientDataJSON, 'base64url'))
				.digest(),
		]);
		const signature = crypto
			.sign('sha256', payload, privateKey)
			.toString('base64url');

		vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce(
			mockSession as never,
		);
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (fn) => {
			return fn({
				adminSession: { update: vi.fn().mockResolvedValue({}) },
				adminMfaFactor: { update: vi.fn().mockResolvedValue({}) },
				adminUser: { update: vi.fn().mockResolvedValue({}) },
				auditEvent: { create: vi.fn().mockResolvedValue({}) },
			} as never);
		});

		const verifyRes = await apiRequest()
			.post('/api/v1/admin/auth/webauthn/verify')
			.set('Cookie', ADMIN_COOKIE)
			.send({
				credentialId: 'cred_yubikey_1',
				challenge,
				clientDataJSON,
				authenticatorData,
				signature,
			});

		expect(verifyRes.status).toBe(200);
		expect(verifyRes.body.admin.mfaCompleted).toBe(true);
	});
});
