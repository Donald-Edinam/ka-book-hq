import { afterEach, describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '@ka-book/shared';
import type { LedgerEntrySource, LedgerEntryType } from '@prisma/client';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { reconcileBalances, type ReconcileDbClient } from '@/ledger/reconcile';

interface ShopRow {
	id: string;
	name: string;
	area: string | null;
	kind: string | null;
	momoNumber: string | null;
	momoNetwork: 'MTN' | 'TELECEL' | 'AT' | null;
	language: 'en' | 'tw';
	voiceGuide: boolean;
	creditTermsDays: number;
	dailySmsCap: number;
	closedAt: Date | null;
	createdAt: Date;
	updatedAt: Date;
}

interface OwnerRow {
	id: string;
	shopId: string;
	phone: string;
	pinHash: string | null;
	pinFailedAttempts: number;
	pinLockedUntil: Date | null;
	lastSeenAt: Date | null;
	createdAt: Date;
	updatedAt: Date;
}

interface SessionRow {
	id: string;
	ownerId: string;
	tokenHash: string;
	pinUnlockedAt: Date | null;
	expiresAt: Date;
	revokedAt: Date | null;
	userAgent: string | null;
	createdAt: Date;
}

interface OtpRow {
	id: string;
	phone: string;
	codeHash: string;
	expiresAt: Date;
	attempts: number;
	consumedAt: Date | null;
	createdAt: Date;
}

interface CustomerRow {
	id: string;
	shopId: string;
	name: string;
	phone: string;
	creditLimit: number | null;
	portalTokenHash: string;
	portalFailedChecks: number;
	portalLockedUntil: Date | null;
	lastReminderAt: Date | null;
	archivedAt: Date | null;
	anonymisedAt: Date | null;
	createdAt: Date;
	updatedAt: Date;
}

interface LedgerEntryRow {
	id: string;
	shopId: string;
	customerId: string;
	type: LedgerEntryType;
	amount: number;
	note: string | null;
	items: unknown;
	clientId: string;
	source: LedgerEntrySource;
	createdBy: string | null;
	reversesId: string | null;
	createdAt: Date;
}

interface SmsRow {
	id: string;
	shopId: string | null;
	customerId: string | null;
	toPhone: string;
	kind: string;
	body: string;
	status: string;
	lastError: string | null;
	createdAt: Date;
}

interface AuditRow {
	id: string;
	shopId: string;
	actor: string;
	action: string;
	targetId: string | null;
	metadata: unknown;
	at: Date;
}

/**
 * Stateful in-memory Prisma double that executes the full R1 API flow end-to-end
 * through Express, middleware, real Argon2id PIN hashing, real HMAC OTPs, real
 * SHA-256 sessions, transactional ledger writes, sync cursors, and reconcileBalances().
 */
function createInMemoryR1Store() {
	let seq = 0;
	let clockMs = Date.now();
	const nextId = (prefix: string) => `${prefix}_${++seq}`;
	const nextNow = () => new Date((clockMs += 1000));

	const shops = new Map<string, ShopRow>();
	const owners = new Map<string, OwnerRow>();
	const sessions = new Map<string, SessionRow>();
	const otps: OtpRow[] = [];
	const customers = new Map<string, CustomerRow>();
	const entries = new Map<string, LedgerEntryRow>();
	const smsMessages: SmsRow[] = [];
	const auditEvents: AuditRow[] = [];

	// Seed a second isolated shop ("Shop B") so every cross-shop probe has real target rows
	const seedTime = new Date(clockMs - 45 * 24 * 60 * 60 * 1000);
	shops.set('shop_b', {
		id: 'shop_b',
		name: 'Shop B Provision',
		area: 'Makola',
		kind: 'Provision Shop',
		momoNumber: '+233249999999',
		momoNetwork: 'MTN',
		language: 'en',
		voiceGuide: true,
		creditTermsDays: 30,
		dailySmsCap: 100,
		closedAt: null,
		createdAt: seedTime,
		updatedAt: seedTime,
	});
	customers.set('cust_b_1', {
		id: 'cust_b_1',
		shopId: 'shop_b',
		name: 'Yaw ShopB',
		phone: '+233240009999',
		creditLimit: 50000,
		portalTokenHash: 'hash_shop_b_customer',
		portalFailedChecks: 0,
		portalLockedUntil: null,
		lastReminderAt: null,
		archivedAt: null,
		anonymisedAt: null,
		createdAt: seedTime,
		updatedAt: seedTime,
	});
	entries.set('entry_b_1', {
		id: 'entry_b_1',
		shopId: 'shop_b',
		customerId: 'cust_b_1',
		type: 'CREDIT',
		amount: 99000,
		note: 'Shop B private debt',
		items: null,
		clientId: '550e8400-e29b-41d4-a716-446655449999',
		source: 'OWNER',
		createdBy: 'owner_b',
		reversesId: null,
		createdAt: seedTime,
	});

	const attachEntryRelations = (row: LedgerEntryRow) => {
		const reversedBy =
			Array.from(entries.values()).find((e) => e.reversesId === row.id) ?? null;
		const reverses = row.reversesId ? (entries.get(row.reversesId) ?? null) : null;
		return {
			...row,
			reversedBy: reversedBy
				? { id: reversedBy.id, createdAt: reversedBy.createdAt }
				: null,
			reverses: reverses ? { type: reverses.type } : null,
		};
	};

	const txApi = {
		otpCode: {
			count: vi.fn().mockImplementation(async ({ where }) => {
				return otps.filter(
					(o) =>
						o.phone === where.phone &&
						(!where.createdAt?.gte || o.createdAt >= where.createdAt.gte),
				).length;
			}),
			updateMany: vi.fn().mockImplementation(async ({ where, data }) => {
				let count = 0;
				for (const o of otps) {
					if (
						o.phone === where.phone &&
						(where.consumedAt !== null || o.consumedAt === null)
					) {
						if (data.consumedAt !== undefined) o.consumedAt = data.consumedAt;
						count += 1;
					}
				}
				return { count };
			}),
			create: vi.fn().mockImplementation(async ({ data }) => {
				const row: OtpRow = {
					id: nextId('otp'),
					phone: data.phone,
					codeHash: data.codeHash,
					expiresAt: data.expiresAt,
					attempts: 0,
					consumedAt: null,
					createdAt: nextNow(),
				};
				otps.push(row);
				return row;
			}),
			findFirst: vi.fn().mockImplementation(async ({ where }) => {
				const matches = otps
					.filter(
						(o) =>
							o.phone === where.phone &&
							(where.consumedAt !== null || o.consumedAt === null),
					)
					.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
				return matches[0] ?? null;
			}),
			update: vi.fn().mockImplementation(async ({ where, data }) => {
				const found = otps.find((o) => o.id === where.id);
				if (!found) throw new Error('OTP not found');
				if (data.consumedAt !== undefined) found.consumedAt = data.consumedAt;
				if (data.attempts !== undefined) found.attempts = data.attempts;
				return found;
			}),
		},
		shop: {
			create: vi.fn().mockImplementation(async ({ data }) => {
				const now = nextNow();
				const row: ShopRow = {
					id: nextId('shop'),
					name: data.name ?? 'My Shop',
					area: data.area ?? null,
					kind: data.kind ?? null,
					momoNumber: data.momoNumber ?? null,
					momoNetwork: data.momoNetwork ?? null,
					language: data.language ?? 'en',
					voiceGuide: data.voiceGuide ?? true,
					creditTermsDays: data.creditTermsDays ?? 30,
					dailySmsCap: 100,
					closedAt: null,
					createdAt: now,
					updatedAt: now,
				};
				shops.set(row.id, row);
				return row;
			}),
			update: vi.fn().mockImplementation(async ({ where, data }) => {
				const existing = shops.get(where.id);
				if (!existing) throw new Error('Shop not found');
				Object.assign(existing, data, { updatedAt: nextNow() });
				return existing;
			}),
			findUnique: vi.fn().mockImplementation(async ({ where }) => {
				return shops.get(where.id) ?? null;
			}),
		},
		owner: {
			findUnique: vi.fn().mockImplementation(async ({ where }) => {
				const found =
					(where.id ? owners.get(where.id) : null) ??
					Array.from(owners.values()).find((o) => o.phone === where.phone) ??
					null;
				if (!found) return null;
				return { ...found, shop: shops.get(found.shopId) ?? null };
			}),
			create: vi.fn().mockImplementation(async ({ data }) => {
				const now = nextNow();
				const row: OwnerRow = {
					id: nextId('owner'),
					shopId: data.shopId,
					phone: data.phone,
					pinHash: data.pinHash ?? null,
					pinFailedAttempts: 0,
					pinLockedUntil: null,
					lastSeenAt: data.lastSeenAt ?? now,
					createdAt: now,
					updatedAt: now,
				};
				owners.set(row.id, row);
				return row;
			}),
			update: vi.fn().mockImplementation(async ({ where, data }) => {
				const existing = owners.get(where.id);
				if (!existing) throw new Error('Owner not found');
				Object.assign(existing, data, { updatedAt: nextNow() });
				return existing;
			}),
		},
		session: {
			create: vi.fn().mockImplementation(async ({ data }) => {
				const row: SessionRow = {
					id: nextId('sess'),
					ownerId: data.ownerId,
					tokenHash: data.tokenHash,
					pinUnlockedAt: data.pinUnlockedAt ?? null,
					expiresAt: data.expiresAt,
					revokedAt: null,
					userAgent: data.userAgent ?? null,
					createdAt: nextNow(),
				};
				sessions.set(row.id, row);
				return row;
			}),
			findUnique: vi.fn().mockImplementation(async ({ where }) => {
				const found =
					(where.id ? sessions.get(where.id) : null) ??
					Array.from(sessions.values()).find(
						(s) => s.tokenHash === where.tokenHash,
					) ??
					null;
				if (!found) return null;
				const owner = owners.get(found.ownerId)!;
				const shop = shops.get(owner.shopId)!;
				return { ...found, owner: { ...owner, shop } };
			}),
			update: vi.fn().mockImplementation(async ({ where, data }) => {
				const existing = sessions.get(where.id);
				if (!existing) throw new Error('Session not found');
				Object.assign(existing, data);
				return existing;
			}),
			updateMany: vi.fn().mockImplementation(async ({ where, data }) => {
				let count = 0;
				for (const s of sessions.values()) {
					if (s.ownerId === where.ownerId && s.revokedAt === null) {
						Object.assign(s, data);
						count += 1;
					}
				}
				return { count };
			}),
		},
		customer: {
			create: vi.fn().mockImplementation(async ({ data }) => {
				const now = nextNow();
				const row: CustomerRow = {
					id: nextId('cust'),
					shopId: data.shopId,
					name: data.name,
					phone: data.phone,
					creditLimit: data.creditLimit ?? null,
					portalTokenHash: data.portalTokenHash,
					portalFailedChecks: 0,
					portalLockedUntil: null,
					lastReminderAt: null,
					archivedAt: null,
					anonymisedAt: null,
					createdAt: now,
					updatedAt: now,
				};
				customers.set(row.id, row);
				return row;
			}),
			findFirst: vi.fn().mockImplementation(async ({ where }) => {
				const found =
					Array.from(customers.values()).find(
						(c) =>
							(!where.id || c.id === where.id) &&
							(!where.shopId || c.shopId === where.shopId),
					) ?? null;
				if (!found) return null;
				const custEntries = Array.from(entries.values())
					.filter((e) => e.customerId === found.id)
					.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
				return { ...found, entries: custEntries };
			}),
			findMany: vi.fn().mockImplementation(async ({ where = {} } = {}) => {
				let list = Array.from(customers.values());
				if (where.shopId) {
					list = list.filter((c) => c.shopId === where.shopId);
				}
				if (where.archivedAt === null) {
					list = list.filter((c) => c.archivedAt === null);
				}
				if (where.phone?.in) {
					const set = new Set(where.phone.in as string[]);
					list = list.filter((c) => set.has(c.phone));
				}
				if (Array.isArray(where.OR)) {
					const gtTs = where.OR[0]?.updatedAt?.gt as Date | undefined;
					const eqTs = where.OR[1]?.updatedAt as Date | undefined;
					const gtId = where.OR[1]?.id?.gt as string | undefined;
					if (gtTs && eqTs && gtId !== undefined) {
						list = list.filter(
							(c) =>
								c.updatedAt.getTime() > gtTs.getTime() ||
								(c.updatedAt.getTime() === eqTs.getTime() && c.id > gtId),
						);
					}
				}
				list.sort((a, b) => {
					const diff = a.updatedAt.getTime() - b.updatedAt.getTime();
					return diff !== 0 ? diff : a.id.localeCompare(b.id);
				});
				return list.map((c) => ({
					...c,
					entries: Array.from(entries.values())
						.filter((e) => e.customerId === c.id)
						.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
				}));
			}),
			update: vi.fn().mockImplementation(async ({ where, data }) => {
				const existing = customers.get(where.id);
				if (!existing) throw new Error('Customer not found');
				Object.assign(existing, data, { updatedAt: nextNow() });
				const custEntries = Array.from(entries.values())
					.filter((e) => e.customerId === existing.id)
					.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
				return { ...existing, entries: custEntries };
			}),
		},
		ledgerEntry: {
			findUnique: vi.fn().mockImplementation(async ({ where }) => {
				if (where.shopId_clientId) {
					const { shopId, clientId } = where.shopId_clientId;
					const found = Array.from(entries.values()).find(
						(e) => e.shopId === shopId && e.clientId === clientId,
					);
					return found ? attachEntryRelations(found) : null;
				}
				return null;
			}),
			findFirst: vi.fn().mockImplementation(async ({ where }) => {
				const found = Array.from(entries.values()).find(
					(e) =>
						(!where.id || e.id === where.id) &&
						(!where.shopId || e.shopId === where.shopId),
				);
				return found ? attachEntryRelations(found) : null;
			}),
			create: vi.fn().mockImplementation(async ({ data }) => {
				if (data.reversesId) {
					const dup = Array.from(entries.values()).find(
						(e) => e.reversesId === data.reversesId,
					);
					if (dup) {
						throw { code: 'P2002' };
					}
				}
				const row: LedgerEntryRow = {
					id: nextId('entry'),
					shopId: data.shopId,
					customerId: data.customerId,
					type: data.type,
					amount: data.amount,
					note: data.note ?? null,
					items: data.items ?? null,
					clientId: data.clientId,
					source: data.source ?? 'OWNER',
					createdBy: data.createdBy ?? null,
					reversesId: data.reversesId ?? null,
					createdAt: nextNow(),
				};
				entries.set(row.id, row);
				return attachEntryRelations(row);
			}),
			aggregate: vi.fn().mockImplementation(async ({ where }) => {
				let sum = 0;
				for (const e of entries.values()) {
					if (e.shopId === where.shopId && e.customerId === where.customerId) {
						sum += e.amount;
					}
				}
				return { _sum: { amount: sum } };
			}),
			findMany: vi.fn().mockImplementation(async ({ where = {} } = {}) => {
				let list = Array.from(entries.values());
				if (where.shopId) {
					list = list.filter((e) => e.shopId === where.shopId);
				}
				if (where.customerId) {
					list = list.filter((e) => e.customerId === where.customerId);
				}
				if (where.type?.in) {
					const types = new Set(where.type.in as string[]);
					list = list.filter((e) => types.has(e.type));
				}
				if (where.createdAt?.gte) {
					list = list.filter((e) => e.createdAt >= where.createdAt.gte);
				}
				if (Array.isArray(where.OR)) {
					const gtTs = where.OR[0]?.createdAt?.gt as Date | undefined;
					const eqTs = where.OR[1]?.createdAt as Date | undefined;
					const gtId = where.OR[1]?.id?.gt as string | undefined;
					if (gtTs && eqTs && gtId !== undefined) {
						list = list.filter(
							(e) =>
								e.createdAt.getTime() > gtTs.getTime() ||
								(e.createdAt.getTime() === eqTs.getTime() && e.id > gtId),
						);
					}
				}
				list.sort((a, b) => {
					const diff = a.createdAt.getTime() - b.createdAt.getTime();
					return diff !== 0 ? diff : a.id.localeCompare(b.id);
				});
				return list.map(attachEntryRelations);
			}),
			groupBy: vi.fn().mockImplementation(async () => {
				const totals = new Map<string, number>();
				for (const e of entries.values()) {
					totals.set(e.customerId, (totals.get(e.customerId) ?? 0) + e.amount);
				}
				return Array.from(totals.entries()).map(([customerId, sum]) => ({
					customerId,
					_sum: { amount: sum },
				}));
			}),
		},
		order: {
			findMany: vi.fn().mockResolvedValue([]),
		},
		payment: {
			findMany: vi.fn().mockResolvedValue([]),
		},
		smsMessage: {
			create: vi.fn().mockImplementation(async ({ data }) => {
				const row: SmsRow = {
					id: nextId('sms'),
					shopId: data.shopId ?? null,
					customerId: data.customerId ?? null,
					toPhone: data.toPhone,
					kind: data.kind,
					body: data.body,
					status: data.status ?? 'QUEUED',
					lastError: null,
					createdAt: nextNow(),
				};
				smsMessages.push(row);
				return row;
			}),
			findMany: vi.fn().mockResolvedValue([]),
		},
		auditEvent: {
			create: vi.fn().mockImplementation(async ({ data }) => {
				const row: AuditRow = {
					id: nextId('audit'),
					shopId: data.shopId,
					actor: data.actor,
					action: data.action,
					targetId: data.targetId ?? null,
					metadata: data.metadata ?? null,
					at: nextNow(),
				};
				auditEvents.push(row);
				return row;
			}),
			findMany: vi.fn().mockImplementation(async ({ where = {} } = {}) => {
				return auditEvents.filter(
					(ev) =>
						(!where.shopId || ev.shopId === where.shopId) &&
						(!where.action || ev.action === where.action),
				);
			}),
		},
	};

	const wireToPrisma = () => {
		vi.spyOn(prisma, '$transaction').mockImplementation(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn(txApi);
		});
		for (const [modelName, methods] of Object.entries(txApi)) {
			const targetModel = (
				prisma as unknown as Record<
					string,
					Record<string, (...args: never[]) => unknown>
				>
			)[modelName];
			for (const [methodName, impl] of Object.entries(methods)) {
				vi.spyOn(targetModel, methodName).mockImplementation(
					impl as (...args: never[]) => unknown,
				);
			}
		}
	};

	const reconcileClient: ReconcileDbClient = {
		customer: {
			findMany: async () =>
				Array.from(customers.values()).map((c) => ({
					id: c.id,
					shopId: c.shopId,
				})),
		},
		ledgerEntry: {
			findMany: async () =>
				Array.from(entries.values()).map((e) => ({
					id: e.id,
					shopId: e.shopId,
					customerId: e.customerId,
					type: e.type,
					amount: e.amount,
					reversesId: e.reversesId,
				})),
			groupBy: async () => {
				const totals = new Map<string, number>();
				for (const e of entries.values()) {
					totals.set(e.customerId, (totals.get(e.customerId) ?? 0) + e.amount);
				}
				return Array.from(totals.entries()).map(([customerId, sum]) => ({
					customerId,
					_sum: { amount: sum },
				}));
			},
		},
	};

	return {
		wireToPrisma,
		reconcileClient,
		shops,
		customers,
		entries,
		smsMessages,
		auditEvents,
	};
}

describe('R1 Backend Gate (M19): End-to-End Owner Journey + Isolation + Reconciliation', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('completes sign up -> PIN -> shop setup -> customers -> offline sync -> cash payment -> reversal + replacement -> dashboard -> cross-shop probe -> reconcile() with zero drift', async () => {
		const store = createInMemoryR1Store();
		store.wireToPrisma();

		const ownerPhone = '0241234567';

		// 1. Request OTP & capture code from transactional SMS outbox
		const otpRes = await apiRequest()
			.post('/api/v1/auth/otp')
			.send({ phone: ownerPhone });
		expect(otpRes.status).toBe(200);
		const otpSms = store.smsMessages.find((m) => m.kind === 'OTP');
		expect(otpSms).toBeDefined();
		const codeMatch = otpSms!.body.match(/\b(\d{6})\b/);
		expect(codeMatch).not.toBeNull();
		const otpCode = codeMatch![1];

		// 2. Verify OTP -> provisions Shop A + Owner + HttpOnly session cookie
		const verifyRes = await apiRequest()
			.post('/api/v1/auth/verify')
			.send({ phone: ownerPhone, code: otpCode });
		expect(verifyRes.status).toBe(200);
		expect(verifyRes.body.needsPinSetup).toBe(true);
		const setCookie = verifyRes.headers['set-cookie'];
		const cookieHeader = (Array.isArray(setCookie) ? setCookie[0] : setCookie).split(
			';',
		)[0];
		expect(cookieHeader).toContain('kabook_session=');

		// 3. Set 4-digit PIN (Argon2id) & unlock
		const pinSetRes = await apiRequest()
			.post('/api/v1/auth/pin')
			.set('Cookie', cookieHeader)
			.send({ pin: '4829' });
		expect(pinSetRes.status).toBe(200);

		const pinUnlockRes = await apiRequest()
			.post('/api/v1/auth/pin/unlock')
			.set('Cookie', cookieHeader)
			.send({ pin: '4829' });
		expect(pinUnlockRes.status).toBe(200);

		// 4. Configure shop profile & MoMo payout details
		const shopPatchRes = await apiRequest()
			.patch('/api/v1/shop')
			.set('Cookie', cookieHeader)
			.send({
				name: "Auntie Ama's Provision Shop",
				area: 'Madina',
				creditTermsDays: 30,
			});
		expect(shopPatchRes.status).toBe(200);
		expect(shopPatchRes.body.shop.name).toBe("Auntie Ama's Provision Shop");

		const momoRes = await apiRequest()
			.put('/api/v1/shop/momo')
			.set('Cookie', cookieHeader)
			.send({ momoNumber: '0241234567', momoNetwork: 'MTN' });
		expect(momoRes.status).toBe(200);

		// 5. Add 2 customers (direct create + bulk import)
		const cust1Res = await apiRequest()
			.post('/api/v1/customers')
			.set('Cookie', cookieHeader)
			.send({
				name: 'Kofi Mechanic',
				phone: '0245550001',
				creditLimit: 50000,
			});
		expect(cust1Res.status).toBe(201);
		const kofiId = cust1Res.body.customer.id as string;

		const importRes = await apiRequest()
			.post('/api/v1/customers/import')
			.set('Cookie', cookieHeader)
			.send({
				customers: [
					{ name: 'Ama Tailor', phone: '0245550002' },
					// Duplicate phone of Kofi -> skipped cleanly
					{ name: 'Kofi Duplicate', phone: '0245550001' },
				],
			});
		expect(importRes.status).toBe(201);
		expect(importRes.body.created).toHaveLength(1);
		expect(importRes.body.skippedDuplicates).toHaveLength(1);
		const amaId = importRes.body.created[0].id as string;

		// 6. Offline sync 3 credits TWICE (must create 3 entries & 3 receipt SMS total)
		const syncMutations = [
			{
				clientId: '550e8400-e29b-41d4-a716-446655440201',
				entity: 'entry',
				action: 'create',
				createdAt: '2026-12-11T09:00:00.000Z',
				payload: {
					customerId: kofiId,
					type: 'CREDIT',
					amountPesewas: 15000,
					note: 'Bag of rice',
				},
			},
			{
				clientId: '550e8400-e29b-41d4-a716-446655440202',
				entity: 'entry',
				action: 'create',
				createdAt: '2026-12-11T09:05:00.000Z',
				payload: {
					customerId: kofiId,
					type: 'CREDIT',
					amountPesewas: 10000, // Will be reversed (typo: meant 6000)
					note: 'Cooking oil (wrong price)',
				},
			},
			{
				clientId: '550e8400-e29b-41d4-a716-446655440203',
				entity: 'entry',
				action: 'create',
				createdAt: '2026-12-11T09:10:00.000Z',
				payload: {
					customerId: amaId,
					type: 'CREDIT',
					amountPesewas: 8000,
					note: 'Sugar and milk',
				},
			},
		];

		const sync1 = await apiRequest()
			.post('/api/v1/sync')
			.set('Cookie', cookieHeader)
			.send({ mutations: syncMutations });
		expect(sync1.status).toBe(200);
		expect(sync1.body.accepted).toHaveLength(3);
		expect(sync1.body.rejected).toEqual([]);
		const wrongCreditId = sync1.body.accepted[1].serverId as string;

		// Duplicate push of identical offline batch -> idempotent replay, 0 duplicate SMS
		const sync2 = await apiRequest()
			.post('/api/v1/sync')
			.set('Cookie', cookieHeader)
			.send({ cursor: sync1.body.nextCursor, mutations: syncMutations });
		expect(sync2.status).toBe(200);
		expect(
			sync2.body.accepted.every(
				(item: { idempotentReplay: boolean }) => item.idempotentReplay,
			),
		).toBe(true);
		expect(sync2.body.changes.entries).toHaveLength(0);

		const receiptCountAfterSync = store.smsMessages.filter(
			(m) => m.kind === 'CREDIT_RECEIPT',
		).length;
		expect(receiptCountAfterSync).toBe(3);

		// 7. Partial cash payment of 5000 pesewas from Kofi
		const cashRes = await apiRequest()
			.post(`/api/v1/customers/${kofiId}/entries`)
			.set('Cookie', cookieHeader)
			.send({
				type: 'PAYMENT_CASH',
				amountPesewas: 5000,
				note: 'Cash part payment',
				clientId: '550e8400-e29b-41d4-a716-446655440204',
			});
		expect(cashRes.status).toBe(201);
		expect(cashRes.body.entry.amount).toBe(-5000);
		expect(cashRes.body.balancePesewas).toBe(20000); // 15000 + 10000 - 5000

		// 8. Reversal of wrong 10000 credit + double-reversal guard + replacement 6000 credit
		const revRes = await apiRequest()
			.post(`/api/v1/entries/${wrongCreditId}/reverse`)
			.set('Cookie', cookieHeader)
			.send({ reason: 'Entered GH₵100 instead of GH₵60' });
		expect(revRes.status).toBe(201);
		expect(revRes.body.entry.amount).toBe(-10000);
		expect(revRes.body.balancePesewas).toBe(10000); // 15000 - 5000

		const doubleRevRes = await apiRequest()
			.post(`/api/v1/entries/${wrongCreditId}/reverse`)
			.set('Cookie', cookieHeader)
			.send({ reason: 'Should fail' });
		expect(doubleRevRes.status).toBe(409);
		expect(doubleRevRes.body.error.code).toBe(ERROR_CODES.ALREADY_REVERSED);

		const replacementRes = await apiRequest()
			.post(`/api/v1/customers/${kofiId}/entries`)
			.set('Cookie', cookieHeader)
			.send({
				type: 'CREDIT',
				amountPesewas: 6000,
				note: 'Cooking oil (corrected)',
				clientId: '550e8400-e29b-41d4-a716-446655440205',
			});
		expect(replacementRes.status).toBe(201);
		expect(replacementRes.body.balancePesewas).toBe(16000); // 15000 - 5000 + 6000

		// 9. Dashboard check: Kofi (16000) + Ama (8000) = 24000 (Shop B's 99000 excluded!)
		const dashRes = await apiRequest()
			.get('/api/v1/dashboard')
			.set('Cookie', cookieHeader);
		expect(dashRes.status).toBe(200);
		expect(dashRes.body.dashboard.totalOwedPesewas).toBe(24000);
		expect(dashRes.body.dashboard.paidThisWeekPesewas).toBe(5000);
		expect(dashRes.body.dashboard.activeCustomerCount).toBe(2);

		// 10. Cross-shop probe against Shop B's live rows -> 404 everywhere
		const probeCust = await apiRequest()
			.get('/api/v1/customers/cust_b_1')
			.set('Cookie', cookieHeader);
		expect(probeCust.status).toBe(404);

		const probeEntry = await apiRequest()
			.post('/api/v1/customers/cust_b_1/entries')
			.set('Cookie', cookieHeader)
			.send({
				type: 'CREDIT',
				amountPesewas: 1000,
				clientId: '550e8400-e29b-41d4-a716-446655440299',
			});
		expect(probeEntry.status).toBe(404);

		const probeRev = await apiRequest()
			.post('/api/v1/entries/entry_b_1/reverse')
			.set('Cookie', cookieHeader)
			.send({ reason: 'Unauthorized cross-shop probe' });
		expect(probeRev.status).toBe(404);

		// 11. Run reconcileBalances() across all customers & ledger entries (Shop A + Shop B)
		const recon = await reconcileBalances(store.reconcileClient);
		expect(recon.ok).toBe(true);
		expect(recon.issues).toEqual([]);
		expect(recon.customersChecked).toBe(3); // Kofi, Ama, Yaw (Shop B)
		// Shop B (1) + sync credits (3) + cash payment (1) + reversal (1) + replacement (1) = 7
		expect(recon.entriesChecked).toBe(7);
	});
});
