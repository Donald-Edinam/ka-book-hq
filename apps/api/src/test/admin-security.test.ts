import { Router } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ERROR_CODES, type AdminRoleKey } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { requireAdmin } from '@/middleware/adminAuth';
import { adminWorkRouter } from '@/routes/admin';
import { ADMIN_SESSION_COOKIE_NAME } from '@/services/adminAuth';
import { apiRequest } from '@/test/helpers';

const ADMIN_COOKIE = `${ADMIN_SESSION_COOKIE_NAME}=security-gate-token`;

interface ExpressLayer {
	route?: {
		path: string;
		methods: Record<string, boolean>;
		stack: Array<{ handle: ((...args: unknown[]) => unknown) & { __requiredPermission?: string } }>;
	};
	name?: string;
	regexp?: { source?: string };
	handle?: { stack?: ExpressLayer[] };
}

function collectAdminWorkRoutes(
	router: { stack?: ExpressLayer[] },
	prefix = '',
): Array<{
	method: string;
	path: string;
	hasRequireAdmin: boolean;
	permission: string | undefined;
}> {
	const results: Array<{
		method: string;
		path: string;
		hasRequireAdmin: boolean;
		permission: string | undefined;
	}> = [];

	for (const layer of router.stack ?? []) {
		if (layer.route) {
			const methods = Object.keys(layer.route.methods).filter(
				(m) => layer.route!.methods[m],
			);
			const handles = layer.route.stack.map((s) => s.handle);
			const hasRequireAdmin = handles.includes(
				requireAdmin as unknown as (typeof handles)[number],
			);
			const permHandle = handles.find((h) => Boolean(h.__requiredPermission));
			for (const method of methods) {
				results.push({
					method: method.toUpperCase(),
					path: `${prefix}${layer.route.path}`,
					hasRequireAdmin,
					permission: permHandle?.__requiredPermission,
				});
			}
		} else if (layer.handle?.stack) {
			const rawSource = layer.regexp?.source ?? '';
			const subPrefix = rawSource
				.replace('^\\/', '/')
				.replace('\\/?(?=\\/|$)', '')
				.replace(/\\\//g, '/')
				.replace(/\(\?:\\\/\)\?\$/, '')
				.replace(/\$$/, '');
			const cleanPrefix =
				subPrefix && subPrefix !== '^' && !subPrefix.includes('(')
					? `${prefix}${subPrefix}`
					: prefix;
			results.push(...collectAdminWorkRoutes(layer.handle, cleanPrefix));
		}
	}

	return results;
}

function findUnguardedAdminRoutes(router: { stack?: ExpressLayer[] }) {
	const routes = collectAdminWorkRoutes(router);
	return routes.filter((r) => !r.hasRequireAdmin || !r.permission);
}

function mockAdminSession(roleKey: AdminRoleKey, mfaAt: Date = new Date()) {
	const now = new Date();
	vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValueOnce({
		id: 'asess_sec',
		adminUserId: 'adm_sec',
		tokenHash: 'hash',
		mfaAt,
		expiresAt: new Date(now.getTime() + 10 * 60 * 60 * 1000),
		revokedAt: null,
		adminUser: {
			id: 'adm_sec',
			email: `${roleKey}@kabook.app`,
			name: `Staff ${roleKey}`,
			roleKey,
			status: 'active',
		},
	} as never);
}

describe('M49 Admin Security Gate (Router Lint, Masking Scan & Step-Up)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		delete process.env.PAYSTACK_SECRET_KEY;
	});

	it('router-table lint gate passes on adminWorkRouter and catches unguarded routes', () => {
		const routes = collectAdminWorkRoutes(
			adminWorkRouter as unknown as { stack?: ExpressLayer[] },
		);
		expect(routes.length).toBeGreaterThanOrEqual(29);

		const unguarded = findUnguardedAdminRoutes(
			adminWorkRouter as unknown as { stack?: ExpressLayer[] },
		);
		expect(unguarded).toEqual([]);

		// Intentionally unguarded router must be caught
		const leakyRouter = Router();
		leakyRouter.get('/leaky', (_req, res) => res.json({ ok: true }));
		const leakyFindings = findUnguardedAdminRoutes(
			leakyRouter as unknown as { stack?: ExpressLayer[] },
		);
		expect(leakyFindings).toHaveLength(1);
		expect(leakyFindings[0]?.path).toBe('/leaky');
	});

	it('phone masking & secret leak scan finds zero unmasked phones or secrets for read_only, payments, and finance', async () => {
		const rawPhone1 = '+233241230199';
		const rawPhone2 = '+233559876543';
		const rawSecret = 'sk_test_leakcheck9999';
		process.env.PAYSTACK_SECRET_KEY = rawSecret;

		const leakPattern = /\+233\d{9}|0[25]\d{8}|sk_test_leakcheck9999/;
		const now = new Date();

		for (const roleKey of ['read_only', 'payments', 'finance'] as const) {
			// 1. /admin/shops
			mockAdminSession(roleKey);
			vi.spyOn(prisma.shop, 'findMany').mockResolvedValueOnce([
				{
					id: 'shop_1',
					name: 'Shop 1',
					area: 'Madina',
					kind: 'Provision',
					status: 'ACTIVE',
					flagged: false,
					creditTermsDays: 30,
					dailySmsCap: 100,
					createdAt: now,
					owners: [{ phone: rawPhone1 }],
					_count: { customers: 1, entries: 1 },
				},
			] as never);
			const shopsRes = await apiRequest()
				.get('/api/v1/admin/shops')
				.set('Cookie', ADMIN_COOKIE);
			expect(shopsRes.status).toBe(200);
			expect(JSON.stringify(shopsRes.body)).not.toMatch(leakPattern);

			// 2. /admin/customers
			mockAdminSession(roleKey);
			vi.spyOn(prisma.customer, 'findMany').mockResolvedValueOnce([
				{
					id: 'cust_1',
					shopId: 'shop_1',
					name: 'Kwame',
					phone: rawPhone2,
					creditLimit: 10000,
					archivedAt: null,
					createdAt: now,
					shop: { id: 'shop_1', name: 'Shop 1', status: 'ACTIVE' },
					entries: [],
				},
			] as never);
			vi.spyOn(prisma.auditEvent, 'create').mockResolvedValueOnce({} as never);
			const custRes = await apiRequest()
				.get('/api/v1/admin/customers?reason=Leak+scan+check')
				.set('Cookie', ADMIN_COOKIE);
			expect(custRes.status).toBe(200);
			expect(JSON.stringify(custRes.body)).not.toMatch(leakPattern);

			// 3. /admin/transactions
			mockAdminSession(roleKey);
			vi.spyOn(prisma.ledgerEntry, 'findMany').mockResolvedValueOnce([
				{
					id: 'e_1',
					shopId: 'shop_1',
					customerId: 'cust_1',
					type: 'CREDIT',
					amount: 1000,
					note: 'Credit',
					source: 'OWNER',
					reversesId: null,
					createdAt: now,
					shop: { id: 'shop_1', name: 'Shop 1' },
					customer: { id: 'cust_1', name: 'Kwame', phone: rawPhone2 },
				},
			] as never);
			const txRes = await apiRequest()
				.get('/api/v1/admin/transactions')
				.set('Cookie', ADMIN_COOKIE);
			expect(txRes.status).toBe(200);
			expect(JSON.stringify(txRes.body)).not.toMatch(leakPattern);

			// 4. /admin/payments
			mockAdminSession(roleKey);
			vi.spyOn(prisma.payment, 'findMany').mockResolvedValueOnce([
				{
					id: 'pay_1',
					shopId: 'shop_1',
					customerId: 'cust_1',
					amount: 1000,
					provider: 'mock',
					providerRef: 'ref_1',
					status: 'SUCCESS',
					ledgerEntryId: 'e_2',
					createdAt: now,
					updatedAt: now,
					shop: { id: 'shop_1', name: 'Shop 1' },
					customer: { id: 'cust_1', name: 'Kwame', phone: rawPhone2 },
				},
			] as never);
			const payRes = await apiRequest()
				.get('/api/v1/admin/payments')
				.set('Cookie', ADMIN_COOKIE);
			expect(payRes.status).toBe(200);
			expect(JSON.stringify(payRes.body)).not.toMatch(leakPattern);

			// 5. /admin/sms
			mockAdminSession(roleKey);
			vi.spyOn(prisma.smsMessage, 'findMany').mockResolvedValueOnce([
				{
					id: 'sms_1',
					shopId: 'shop_1',
					customerId: 'cust_1',
					toPhone: rawPhone2,
					kind: 'REMINDER',
					status: 'SENT',
					attempts: 1,
					lastError: null,
					sendAfter: now,
					sentAt: now,
					deliveredAt: null,
					createdAt: now,
					shop: { id: 'shop_1', name: 'Shop 1' },
				},
			] as never);
			const smsRes = await apiRequest()
				.get('/api/v1/admin/sms')
				.set('Cookie', ADMIN_COOKIE);
			expect(smsRes.status).toBe(200);
			expect(JSON.stringify(smsRes.body)).not.toMatch(leakPattern);

			// 6. /admin/settings
			mockAdminSession(roleKey);
			const setRes = await apiRequest()
				.get('/api/v1/admin/settings')
				.set('Cookie', ADMIN_COOKIE);
			expect(setRes.status).toBe(200);
			expect(JSON.stringify(setRes.body)).not.toMatch(leakPattern);
		}
	});

	it('enforces 401 STEP_UP_REQUIRED when mfaAt is older than 15 minutes on all sensitive routes', async () => {
		const staleMfa = new Date(Date.now() - 20 * 60 * 1000);
		const stepUpRoutes: Array<{
			method: 'post' | 'patch';
			path: string;
			body: Record<string, unknown>;
		}> = [
			{
				method: 'post',
				path: '/api/v1/admin/shops/shop_1/pause',
				body: { reason: 'Stale MFA check' },
			},
			{
				method: 'post',
				path: '/api/v1/admin/team/invites',
				body: { email: 'ama@kabook.app', roleKey: 'support' },
			},
			{
				method: 'patch',
				path: '/api/v1/admin/team/adm_2/role',
				body: { roleKey: 'risk' },
			},
			{
				method: 'post',
				path: '/api/v1/admin/team/adm_2/disable',
				body: { reason: 'Leaving' },
			},
			{
				method: 'patch',
				path: '/api/v1/admin/settings/security',
				body: { sessionTtlHours: 8 },
			},
			{
				method: 'post',
				path: '/api/v1/admin/exports',
				body: { kind: 'audit' },
			},
			{
				method: 'post',
				path: '/api/v1/admin/privacy-requests/pr_1/complete',
				body: { reason: 'Verified deletion' },
			},
		];

		for (const route of stepUpRoutes) {
			mockAdminSession('admin', staleMfa);
			const res = await apiRequest()
				[route.method](route.path)
				.set('Cookie', ADMIN_COOKIE)
				.send(route.body);
			expect(res.status).toBe(401);
			expect(res.body.error.code).toBe(ERROR_CODES.STEP_UP_REQUIRED);
		}
	});
});
