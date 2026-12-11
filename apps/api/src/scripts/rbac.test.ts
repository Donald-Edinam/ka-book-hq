import { describe, expect, it } from 'vitest';
import {
	ACTIVE_PERMISSIONS,
	adminEmailSchema,
	hasPermission,
	PERMISSIONS,
	RESERVED_PERMISSIONS,
	ROLE_KEYS,
	ROLES,
} from '@ka-book/shared';
import { parseCreateAdminArgs } from '@/scripts/createAdmin';

describe('M43 Shared RBAC & admin:create CLI', () => {
	it('defines 18 active + 5 reserved = 23 permissions and 6 roles', () => {
		expect(ACTIVE_PERMISSIONS).toHaveLength(18);
		expect(RESERVED_PERMISSIONS).toHaveLength(5);
		expect(PERMISSIONS).toHaveLength(23);
		expect(ROLE_KEYS).toEqual([
			'admin',
			'support',
			'payments',
			'risk',
			'finance',
			'read_only',
		]);
	});

	it('matches the permission matrix in docs/11-admin-and-rbac.md', () => {
		// admin has all 23 permissions
		for (const p of PERMISSIONS) {
			expect(hasPermission('admin', p)).toBe(true);
		}

		// support: read_phone, sms.retry, reset_owner_sessions, no pause/team.manage
		expect(hasPermission('support', 'customers.read_phone')).toBe(true);
		expect(hasPermission('support', 'sms.retry')).toBe(true);
		expect(hasPermission('support', 'shops.reset_owner_sessions')).toBe(true);
		expect(hasPermission('support', 'shops.pause')).toBe(false);
		expect(hasPermission('support', 'team.manage')).toBe(false);

		// payments: payments.recheck, no sms.retry, no shops.pause
		expect(hasPermission('payments', 'payments.recheck')).toBe(true);
		expect(hasPermission('payments', 'sms.retry')).toBe(false);
		expect(hasPermission('payments', 'shops.pause')).toBe(false);

		// risk: shops.pause, customers.read_phone, audit.read, reset_owner_sessions
		expect(hasPermission('risk', 'shops.pause')).toBe(true);
		expect(hasPermission('risk', 'customers.read_phone')).toBe(true);
		expect(hasPermission('risk', 'audit.read')).toBe(true);
		expect(hasPermission('risk', 'data.export')).toBe(false);

		// finance: data.export, audit.read, no customers.read_phone
		expect(hasPermission('finance', 'data.export')).toBe(true);
		expect(hasPermission('finance', 'audit.read')).toBe(true);
		expect(hasPermission('finance', 'customers.read_phone')).toBe(false);

		// read_only: 8 read permissions only
		expect(ROLES.read_only.permissions).toEqual([
			'overview.read',
			'shops.read',
			'customers.read',
			'ledger.read',
			'payments.read',
			'sms.read',
			'audit.read',
			'team.read',
			'settings.read',
		]);
		expect(hasPermission('read_only', 'customers.read_phone')).toBe(false);
		expect(hasPermission('read_only', 'team.manage')).toBe(false);
	});

	it('rejects non-@kabook.app emails in adminEmailSchema and admin:create CLI', () => {
		expect(adminEmailSchema.safeParse('ama@kabook.app').success).toBe(true);
		expect(adminEmailSchema.safeParse('AMA@KABOOK.APP').data).toBe(
			'ama@kabook.app',
		);
		expect(adminEmailSchema.safeParse('ama@gmail.com').success).toBe(false);

		expect(() =>
			parseCreateAdminArgs([
				'--email',
				'hacker@gmail.com',
				'--name',
				'Hacker',
				'--password',
				'very-strong-password-123',
			]),
		).toThrow();

		const parsed = parseCreateAdminArgs([
			'--email',
			'donald@kabook.app',
			'--name',
			'Donald Edinam',
			'--password',
			'super-secure-passphrase-2026',
			'--role',
			'admin',
		]);
		expect(parsed.email).toBe('donald@kabook.app');
		expect(parsed.roleKey).toBe('admin');
	});
});
