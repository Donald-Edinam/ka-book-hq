import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	ERROR_CODES,
	hasPermission,
	ROLE_KEYS,
	type AdminRoleKey,
	type Permission,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import { ADMIN_SESSION_COOKIE_NAME } from '@/services/adminAuth';
import { apiRequest } from '@/test/helpers';

const ADMIN_COOKIE = `${ADMIN_SESSION_COOKIE_NAME}=matrix-gate-session-token`;

interface AdminWorkEndpointSpec {
	method: 'get' | 'post' | 'patch' | 'delete';
	path: string;
	permission: Permission;
	body?: Record<string, unknown>;
}

const ADMIN_WORK_ENDPOINTS: readonly AdminWorkEndpointSpec[] = [
	// Overview (1)
	{ method: 'get', path: '/api/v1/admin/overview', permission: 'overview.read' },

	// Shops (7)
	{ method: 'get', path: '/api/v1/admin/shops', permission: 'shops.read' },
	{ method: 'get', path: '/api/v1/admin/shops/shop_1', permission: 'shops.read' },
	{
		method: 'post',
		path: '/api/v1/admin/shops/shop_1/pause',
		permission: 'shops.pause',
		body: { reason: 'Routine fraud review check' },
	},
	{
		method: 'post',
		path: '/api/v1/admin/shops/shop_1/unpause',
		permission: 'shops.pause',
		body: { reason: 'Cleared after owner verification' },
	},
	{
		method: 'post',
		path: '/api/v1/admin/shops/shop_1/flag',
		permission: 'shops.pause',
		body: { reason: 'Flagged for high chargeback rate' },
	},
	{
		method: 'delete',
		path: '/api/v1/admin/shops/shop_1/flag',
		permission: 'shops.pause',
		body: { reason: 'False positive cleared' },
	},
	{
		method: 'post',
		path: '/api/v1/admin/shops/shop_1/sign-out-owner',
		permission: 'shops.reset_owner_sessions',
		body: { reason: 'Owner reported lost phone' },
	},

	// Customers (3)
	{
		method: 'get',
		path: '/api/v1/admin/customers?phone=0241230199&reason=Customer+called+support',
		permission: 'customers.read',
	},
	{
		method: 'get',
		path: '/api/v1/admin/customers/cust_1',
		permission: 'customers.read',
	},
	{
		method: 'post',
		path: '/api/v1/admin/customers/cust_1/phone',
		permission: 'customers.read_phone',
		body: { reason: 'Calling customer about MoMo receipt' },
	},

	// Transactions (1)
	{
		method: 'get',
		path: '/api/v1/admin/transactions',
		permission: 'ledger.read',
	},

	// Payments (3)
	{
		method: 'get',
		path: '/api/v1/admin/payments',
		permission: 'payments.read',
	},
	{
		method: 'post',
		path: '/api/v1/admin/payments/recheck',
		permission: 'payments.recheck',
	},
	{
		method: 'post',
		path: '/api/v1/admin/payments/pay_1/settle',
		permission: 'payments.recheck',
	},

	// SMS (3)
	{ method: 'get', path: '/api/v1/admin/sms', permission: 'sms.read' },
	{ method: 'get', path: '/api/v1/admin/sms/summary', permission: 'sms.read' },
	{
		method: 'post',
		path: '/api/v1/admin/sms/sms_1/retry',
		permission: 'sms.retry',
	},

	// Team & Audit (6)
	{ method: 'get', path: '/api/v1/admin/team', permission: 'team.read' },
	{
		method: 'post',
		path: '/api/v1/admin/team/invites',
		permission: 'team.manage',
		body: { email: 'newstaff@kabook.app', roleKey: 'support' },
	},
	{
		method: 'post',
		path: '/api/v1/admin/team/invites/inv_1/resend',
		permission: 'team.manage',
	},
	{
		method: 'patch',
		path: '/api/v1/admin/team/adm_other/role',
		permission: 'team.manage',
		body: { roleKey: 'risk', reason: 'Role rotation' },
	},
	{
		method: 'post',
		path: '/api/v1/admin/team/adm_other/disable',
		permission: 'team.manage',
		body: { reason: 'Offboarded' },
	},
	{ method: 'get', path: '/api/v1/admin/audit', permission: 'audit.read' },

	// Settings, Exports & Privacy (5)
	{ method: 'get', path: '/api/v1/admin/settings', permission: 'settings.read' },
	{
		method: 'patch',
		path: '/api/v1/admin/settings/security',
		permission: 'settings.security.manage',
		body: { sessionTtlHours: 12 },
	},
	{
		method: 'post',
		path: '/api/v1/admin/exports',
		permission: 'data.export',
		body: { kind: 'transactions' },
	},
	{
		method: 'get',
		path: '/api/v1/admin/privacy-requests',
		permission: 'settings.read',
	},
	{
		method: 'post',
		path: '/api/v1/admin/privacy-requests/pr_1/complete',
		permission: 'privacy_requests.manage',
		body: { reason: 'Verified deletion under Act 843' },
	},
];

function mockAdminSession(roleKey: AdminRoleKey) {
	const now = new Date();
	vi.spyOn(prisma.adminSession, 'findUnique').mockResolvedValue({
		id: 'asess_matrix',
		adminUserId: 'adm_actor',
		tokenHash: 'hash',
		mfaAt: now,
		expiresAt: new Date(now.getTime() + 10 * 60 * 60 * 1000),
		revokedAt: null,
		adminUser: {
			id: 'adm_actor',
			email: `${roleKey}@kabook.app`,
			name: `Staff ${roleKey}`,
			roleKey,
			status: 'active',
		},
	} as never);
}

function stubPrismaForMatrix() {
	const now = new Date();
	vi.spyOn(prisma.shop, 'count').mockResolvedValue(1);
	vi.spyOn(prisma.shop, 'findMany').mockResolvedValue([] as never);
	vi.spyOn(prisma.shop, 'findUnique').mockResolvedValue({
		id: 'shop_1',
		name: 'Shop 1',
		area: 'Madina',
		kind: 'Provision',
		status: 'ACTIVE',
		statusReason: null,
		statusChangedBy: null,
		statusChangedAt: null,
		flagged: false,
		language: 'en',
		creditTermsDays: 30,
		dailySmsCap: 100,
		closedAt: null,
		createdAt: now,
		owners: [],
		_count: { customers: 0, entries: 0, orders: 0, payments: 0, smsMessages: 0 },
	} as never);
	vi.spyOn(prisma.ledgerEntry, 'aggregate').mockResolvedValue({
		_sum: { amount: 0 },
	} as never);
	vi.spyOn(prisma.ledgerEntry, 'findMany').mockResolvedValue([] as never);
	vi.spyOn(prisma.payment, 'aggregate').mockResolvedValue({
		_sum: { amount: 0 },
		_count: { _all: 0 },
	} as never);
	vi.spyOn(prisma.payment, 'findMany').mockResolvedValue([] as never);
	vi.spyOn(prisma.payment, 'findUnique').mockResolvedValue({
		id: 'pay_1',
		shopId: 'shop_1',
		providerRef: 'mock_ref',
		status: 'SUCCESS',
	} as never);
	vi.spyOn(prisma.smsMessage, 'count').mockResolvedValue(0);
	vi.spyOn(prisma.smsMessage, 'findMany').mockResolvedValue([] as never);
	vi.spyOn(prisma.smsMessage, 'findUnique').mockResolvedValue({
		id: 'sms_1',
		shopId: 'shop_1',
		status: 'FAILED',
	} as never);
	vi.spyOn(prisma.customer, 'findMany').mockResolvedValue([] as never);
	vi.spyOn(prisma.customer, 'findUnique').mockResolvedValue({
		id: 'cust_1',
		shopId: 'shop_1',
		name: 'Kwame',
		phone: '+233241230199',
		creditLimit: 10000,
		archivedAt: null,
		anonymisedAt: null,
		lastReminderAt: null,
		createdAt: now,
		shop: { id: 'shop_1', name: 'Shop 1', status: 'ACTIVE' },
		entries: [],
		_count: { orders: 0, payments: 0, smsMessages: 0 },
	} as never);
	vi.spyOn(prisma.adminUser, 'findMany').mockResolvedValue([] as never);
	vi.spyOn(prisma.adminUser, 'findUnique').mockResolvedValue({
		id: 'adm_other',
		email: 'other@kabook.app',
		name: 'Other',
		roleKey: 'support',
		status: 'active',
	} as never);
	vi.spyOn(prisma.adminInvite, 'findMany').mockResolvedValue([] as never);
	vi.spyOn(prisma.adminInvite, 'findUnique').mockResolvedValue({
		id: 'inv_1',
		email: 'inv@kabook.app',
		roleKey: 'support',
		acceptedAt: null,
	} as never);
	vi.spyOn(prisma.adminRole, 'findMany').mockResolvedValue([] as never);
	vi.spyOn(prisma.auditEvent, 'findMany').mockResolvedValue([] as never);
	vi.spyOn(prisma.auditEvent, 'create').mockResolvedValue({} as never);
	vi.spyOn(prisma.privacyRequest, 'findMany').mockResolvedValue([] as never);
	vi.spyOn(prisma.privacyRequest, 'findUnique').mockResolvedValue({
		id: 'pr_1',
		kind: 'export',
		subjectType: 'customer',
		subjectId: 'cust_1',
		shopId: 'shop_1',
		receivedVia: 'email',
		status: 'open',
		notes: null,
	} as never);
	vi.spyOn(prisma, '$transaction').mockImplementation(async (fn) => {
		return fn({
			shop: { update: vi.fn().mockResolvedValue({ id: 'shop_1', status: 'PAUSED', flagged: true }) },
			session: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
			smsMessage: { update: vi.fn().mockResolvedValue({ id: 'sms_1', status: 'QUEUED' }) },
			adminInvite: {
				create: vi.fn().mockResolvedValue({ id: 'inv_1', email: 'newstaff@kabook.app', roleKey: 'support', expiresAt: now, createdAt: now }),
				update: vi.fn().mockResolvedValue({ id: 'inv_1', email: 'inv@kabook.app', roleKey: 'support', expiresAt: now, createdAt: now }),
			},
			adminUser: { update: vi.fn().mockResolvedValue({ id: 'adm_other', roleKey: 'risk', status: 'disabled' }) },
			adminSession: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
			privacyRequest: { update: vi.fn().mockResolvedValue({ id: 'pr_1', status: 'completed' }) },
			customer: { update: vi.fn().mockResolvedValue({}) },
			auditEvent: { create: vi.fn().mockResolvedValue({}) },
		} as never);
	});
}

describe('M49 Automated RBAC Route × Role Matrix (29 work endpoints × 6 roles = 174 cases)', () => {
	beforeEach(() => {
		stubPrismaForMatrix();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	let caseIdx = 0;
	for (const endpoint of ADMIN_WORK_ENDPOINTS) {
		for (const roleKey of ROLE_KEYS) {
			caseIdx += 1;
			const ip = `10.99.${Math.floor(caseIdx / 250)}.${caseIdx % 250}`;
			const allowed = hasPermission(roleKey, endpoint.permission);
			it(`${endpoint.method.toUpperCase()} ${endpoint.path} as ${roleKey} -> ${allowed ? 'ALLOW (!=403)' : '403 FORBIDDEN'}`, async () => {
				mockAdminSession(roleKey);
				const req = apiRequest()
					[endpoint.method](endpoint.path)
					.set('X-Forwarded-For', ip)
					.set('Cookie', ADMIN_COOKIE);
				const res = endpoint.body ? await req.send(endpoint.body) : await req;

				if (allowed) {
					expect(res.status).not.toBe(401);
					expect(res.status).not.toBe(403);
					expect(res.status).toBeLessThan(500);
				} else {
					expect(res.status).toBe(403);
					expect(res.body.error.code).toBe(ERROR_CODES.FORBIDDEN);
				}
			});
		}
	}
});
