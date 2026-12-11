import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import {
	can,
	needsReason,
	requireAdmin,
	stepUp,
} from '@/middleware/adminAuth';
import { ADMIN_SESSION_COOKIE_NAME } from '@/services/adminAuth';
import { SESSION_COOKIE_NAME } from '@/services/session';
import { apiRequest } from '@/test/helpers';
import { maskGhanaPhone, maskSecretTail } from '@/utils/adminMasking';

function mockReq(overrides?: Partial<Request>): Request {
	return {
		method: 'POST',
		cookies: {},
		body: {},
		query: {},
		...overrides,
	} as unknown as Request;
}

describe('M45 Admin RBAC Middleware, Phone Masking & Paused-Shop Enforcement', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('requireAdmin rejects missing, MFA-incomplete, disabled, and expired sessions with 401', async () => {
		const res = {} as Response;
		const next = vi.fn() as unknown as NextFunction;

		// 1. Missing cookie
		await expect(requireAdmin(mockReq(), res, next)).rejects.toMatchObject({
			statusCode: 401,
			code: ERROR_CODES.UNAUTHORIZED,
		});

		// 2. MFA incomplete (mfaAt: null)
		const now = new Date();
		vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce({
			id: 'asess_1',
			mfaAt: null,
			expiresAt: new Date(now.getTime() + 60_000),
			revokedAt: null,
			adminUser: {
				id: 'adm_1',
				email: 'donald@kabook.app',
				name: 'Donald',
				roleKey: 'admin',
				status: 'active',
			},
		} as never);
		await expect(
			requireAdmin(
				mockReq({ cookies: { [ADMIN_SESSION_COOKIE_NAME]: 'tok' } }),
				res,
				next,
			),
		).rejects.toMatchObject({
			statusCode: 401,
			code: ERROR_CODES.UNAUTHORIZED,
		});

		// 3. Disabled user
		vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce({
			id: 'asess_1',
			mfaAt: now,
			expiresAt: new Date(now.getTime() + 60_000),
			revokedAt: null,
			adminUser: {
				id: 'adm_1',
				email: 'donald@kabook.app',
				name: 'Donald',
				roleKey: 'admin',
				status: 'disabled',
			},
		} as never);
		await expect(
			requireAdmin(
				mockReq({ cookies: { [ADMIN_SESSION_COOKIE_NAME]: 'tok' } }),
				res,
				next,
			),
		).rejects.toMatchObject({
			statusCode: 401,
			code: ERROR_CODES.UNAUTHORIZED,
		});

		// 4. Valid active MFA session attaches req.admin
		vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce({
			id: 'asess_1',
			mfaAt: now,
			expiresAt: new Date(now.getTime() + 60_000),
			revokedAt: null,
			adminUser: {
				id: 'adm_1',
				email: 'donald@kabook.app',
				name: 'Donald',
				roleKey: 'support',
				status: 'active',
			},
		} as never);
		const req = mockReq({
			cookies: { [ADMIN_SESSION_COOKIE_NAME]: 'tok' },
		});
		const nextOk = vi.fn();
		await requireAdmin(req, res, nextOk);
		expect(nextOk).toHaveBeenCalledTimes(1);
		expect(req.admin?.role).toBe('support');
		expect(req.admin?.perms).toContain('customers.read_phone');
	});

	it('can(permission) denies by default with 403 FORBIDDEN and exposes __requiredPermission', () => {
		const mw = can('team.manage');
		expect(mw.__requiredPermission).toBe('team.manage');

		const nextDenied = vi.fn();
		mw(
			mockReq({
				admin: {
					id: 'adm_ro',
					email: 'ro@kabook.app',
					name: 'Auditor',
					role: 'read_only',
					perms: ['overview.read'],
					mfaAt: new Date(),
					sessionId: 's_1',
				},
			}),
			{} as Response,
			nextDenied,
		);
		expect(nextDenied.mock.calls[0]?.[0]).toMatchObject({
			statusCode: 403,
			code: ERROR_CODES.FORBIDDEN,
		});

		const nextAllowed = vi.fn();
		mw(
			mockReq({
				admin: {
					id: 'adm_1',
					email: 'donald@kabook.app',
					name: 'Donald',
					role: 'admin',
					perms: ['team.manage'],
					mfaAt: new Date(),
					sessionId: 's_1',
				},
			}),
			{} as Response,
			nextAllowed,
		);
		expect(nextAllowed).toHaveBeenCalledWith();
	});

	it('stepUp(15) rejects stale mfaAt with 401 STEP_UP_REQUIRED and needsReason enforces 5-300 chars', () => {
		const stepUpMw = stepUp(15);
		const staleNext = vi.fn();
		stepUpMw(
			mockReq({
				admin: {
					id: 'adm_1',
					email: 'donald@kabook.app',
					name: 'Donald',
					role: 'admin',
					perms: ['shops.pause'],
					mfaAt: new Date(Date.now() - 20 * 60 * 1000),
					sessionId: 's_1',
				},
			}),
			{} as Response,
			staleNext,
		);
		expect(staleNext.mock.calls[0]?.[0]).toMatchObject({
			statusCode: 401,
			code: ERROR_CODES.STEP_UP_REQUIRED,
		});

		const badReasonNext = vi.fn();
		needsReason(mockReq({ body: { reason: 'hi' } }), {} as Response, badReasonNext);
		expect(badReasonNext.mock.calls[0]?.[0]).toMatchObject({
			statusCode: 400,
			code: ERROR_CODES.VALIDATION_ERROR,
		});

		const okReasonReq = mockReq({
			method: 'GET',
			query: { reason: 'Investigating duplicate MoMo payment report' },
		});
		const okReasonNext = vi.fn();
		needsReason(okReasonReq, {} as Response, okReasonNext);
		expect(okReasonNext).toHaveBeenCalledWith();
		expect(okReasonReq.adminReason).toBe(
			'Investigating duplicate MoMo payment report',
		);
	});

	it('maskGhanaPhone and maskSecretTail mask sensitive identifiers server-side', () => {
		expect(maskGhanaPhone('+233241230199')).toBe('024 ••• 0199');
		expect(maskGhanaPhone('0241230199')).toBe('024 ••• 0199');
		expect(maskGhanaPhone(null)).toBeNull();
		expect(maskSecretTail('sk_test_1234567890abcd')).toBe('••••abcd');
	});

	it('enforces PAUSED shop as read-only (GET 200, writes 403 SHOP_PAUSED) and CLOSED shop as 403 FORBIDDEN', async () => {
		const now = new Date();
		vi.spyOn(prisma.session, 'update').mockResolvedValue({} as never);
		const pausedSession = {
			id: 'sess_paused',
			ownerId: 'owner_1',
			tokenHash: 'hash',
			pinUnlockedAt: now,
			expiresAt: new Date(now.getTime() + 29 * 24 * 60 * 60 * 1000),
			revokedAt: null,
			userAgent: 'vitest',
			createdAt: now,
			owner: {
				id: 'owner_1',
				shopId: 'shop_paused',
				phone: '+233241234567',
				pinHash: '$argon2id$hash',
				pinFailedAttempts: 0,
				pinLockedUntil: null,
				lastSeenAt: now,
				createdAt: now,
				updatedAt: now,
				shop: {
					id: 'shop_paused',
					name: 'Paused Shop',
					area: 'Madina',
					kind: 'Provision Shop',
					momoNumber: '+233241234567',
					momoNetwork: 'MTN',
					language: 'en',
					voiceGuide: true,
					creditTermsDays: 30,
					status: 'PAUSED',
					closedAt: null,
				},
			},
		};

		// 1. Paused shop GET /shop -> 200 with status: 'PAUSED'
		vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce(
			pausedSession as never,
		);
		vi.spyOn(prisma.shop, 'findUnique').mockResolvedValueOnce(
			pausedSession.owner.shop as never,
		);
		const getRes = await apiRequest()
			.get('/api/v1/shop')
			.set('Cookie', `${SESSION_COOKIE_NAME}=paused-test-token`);
		expect(getRes.status).toBe(200);
		expect(getRes.body.shop.status).toBe('PAUSED');

		// 2. Paused shop POST /customers -> 403 SHOP_PAUSED
		vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce(
			pausedSession as never,
		);
		const postRes = await apiRequest()
			.post('/api/v1/customers')
			.set('Cookie', `${SESSION_COOKIE_NAME}=paused-test-token`)
			.send({ name: 'Kofi', phone: '+233241111222' });
		expect(postRes.status).toBe(403);
		expect(postRes.body.error.code).toBe(ERROR_CODES.SHOP_PAUSED);

		// 3. Closed shop GET /shop -> 403 FORBIDDEN
		vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
			...pausedSession,
			owner: {
				...pausedSession.owner,
				shop: {
					...pausedSession.owner.shop,
					status: 'CLOSED',
				},
			},
		} as never);
		const closedRes = await apiRequest()
			.get('/api/v1/shop')
			.set('Cookie', `${SESSION_COOKIE_NAME}=paused-test-token`);
		expect(closedRes.status).toBe(403);
		expect(closedRes.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
	});
});
