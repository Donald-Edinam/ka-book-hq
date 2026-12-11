import {
	ERROR_CODES,
	type ErrorCode,
	type SyncMutation,
	type SyncRequestInput,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import ApiError from '@/utils/ApiError';
import {
	createShopCustomer,
	enrichCustomerWithBalance,
	updateShopCustomer,
	type CustomerSummary,
} from '@/services/customers';
import { createOwnerLedgerEntry } from '@/services/ledger';

export interface SyncCursorState {
	customerTs: string;
	customerId: string;
	entryTs: string;
	entryId: string;
}

export interface SyncAcceptedItem {
	clientId: string;
	entity: SyncMutation['entity'];
	action: SyncMutation['action'];
	serverId: string;
	idempotentReplay: boolean;
}

export interface SyncRejectedItem {
	clientId: string;
	entity: SyncMutation['entity'];
	action: SyncMutation['action'];
	code: ErrorCode;
	message: string;
}

export interface SyncPullEntry {
	id: string;
	shopId: string;
	customerId: string;
	type: string;
	amount: number;
	note: string | null;
	items: unknown;
	clientId: string;
	source: string;
	createdBy: string | null;
	reversesId: string | null;
	reversedBy: { id: string; createdAt: Date } | null;
	createdAt: Date;
}

export interface SyncResponsePayload {
	accepted: SyncAcceptedItem[];
	rejected: SyncRejectedItem[];
	changes: {
		customers: CustomerSummary[];
		entries: SyncPullEntry[];
	};
	nextCursor: string;
	syncedAt: string;
}

const CUSTOMER_PULL_SELECT = {
	id: true,
	shopId: true,
	name: true,
	phone: true,
	creditLimit: true,
	lastReminderAt: true,
	archivedAt: true,
	createdAt: true,
	updatedAt: true,
	entries: {
		select: {
			id: true,
			type: true,
			amount: true,
			reversesId: true,
			createdAt: true,
		},
		orderBy: { createdAt: 'asc' as const },
	},
} as const;

const ENTRY_PULL_SELECT = {
	id: true,
	shopId: true,
	customerId: true,
	type: true,
	amount: true,
	note: true,
	items: true,
	clientId: true,
	source: true,
	createdBy: true,
	reversesId: true,
	reversedBy: {
		select: {
			id: true,
			createdAt: true,
		},
	},
	createdAt: true,
} as const;

export function encodeSyncCursor(state: SyncCursorState): string {
	return Buffer.from(JSON.stringify(state), 'utf8').toString('base64url');
}

export function decodeSyncCursor(raw: string): SyncCursorState {
	try {
		const decoded = Buffer.from(raw, 'base64url').toString('utf8');
		const parsed = JSON.parse(decoded) as Partial<SyncCursorState>;

		if (
			typeof parsed.customerTs !== 'string' ||
			typeof parsed.customerId !== 'string' ||
			typeof parsed.entryTs !== 'string' ||
			typeof parsed.entryId !== 'string' ||
			Number.isNaN(Date.parse(parsed.customerTs)) ||
			Number.isNaN(Date.parse(parsed.entryTs))
		) {
			throw new Error('Malformed cursor fields');
		}

		return {
			customerTs: parsed.customerTs,
			customerId: parsed.customerId,
			entryTs: parsed.entryTs,
			entryId: parsed.entryId,
		};
	} catch {
		throw new ApiError(
			400,
			ERROR_CODES.VALIDATION_ERROR,
			'Invalid sync cursor.',
		);
	}
}

export async function processOfflineSync(params: {
	shopId: string;
	shopName: string;
	actorId: string;
	creditTermsDays: number;
	input: SyncRequestInput;
	now?: Date;
}): Promise<SyncResponsePayload> {
	const {
		shopId,
		shopName,
		actorId,
		creditTermsDays,
		input,
		now = new Date(),
	} = params;

	const previousCursor = input.cursor ? decodeSyncCursor(input.cursor) : null;

	// Process offline mutations in client chronological order (stable on ties)
	const orderedMutations = input.mutations
		.map((mutation, index) => ({
			mutation,
			index,
			ts: Date.parse(mutation.createdAt),
		}))
		.sort((a, b) => (a.ts !== b.ts ? a.ts - b.ts : a.index - b.index))
		.map((item) => item.mutation);

	const accepted: SyncAcceptedItem[] = [];
	const rejected: SyncRejectedItem[] = [];
	const clientCustomerIdMap = new Map<string, string>();

	for (const mutation of orderedMutations) {
		try {
			if (mutation.entity === 'entry' && mutation.action === 'create') {
				const resolvedCustomerId =
					clientCustomerIdMap.get(mutation.payload.customerId) ??
					mutation.payload.customerId;

				const result = await createOwnerLedgerEntry({
					shopId,
					shopName,
					customerId: resolvedCustomerId,
					actorId,
					source: 'SYNC',
					now,
					input: {
						type: mutation.payload.type,
						amountPesewas: mutation.payload.amountPesewas,
						note: mutation.payload.note,
						items: mutation.payload.items,
						clientId: mutation.clientId,
					},
				});

				accepted.push({
					clientId: mutation.clientId,
					entity: 'entry',
					action: 'create',
					serverId: result.entry.id,
					idempotentReplay: result.idempotentReplay,
				});
			} else if (
				mutation.entity === 'customer' &&
				mutation.action === 'create'
			) {
				if (!mutation.payload.name || !mutation.payload.phone) {
					throw new ApiError(
						400,
						ERROR_CODES.VALIDATION_ERROR,
						'Customer name and phone are required.',
					);
				}

				const result = await createShopCustomer({
					shopId,
					actorId,
					creditTermsDays,
					input: {
						name: mutation.payload.name,
						phone: mutation.payload.phone,
						creditLimit: mutation.payload.creditLimit ?? null,
					},
				});

				clientCustomerIdMap.set(mutation.clientId, result.customer.id);
				if (mutation.payload.id) {
					clientCustomerIdMap.set(mutation.payload.id, result.customer.id);
				}

				accepted.push({
					clientId: mutation.clientId,
					entity: 'customer',
					action: 'create',
					serverId: result.customer.id,
					idempotentReplay: false,
				});
			} else if (
				mutation.entity === 'customer' &&
				mutation.action === 'update'
			) {
				const rawId = mutation.payload.id;
				const resolvedId = rawId
					? (clientCustomerIdMap.get(rawId) ?? rawId)
					: null;

				if (!resolvedId) {
					throw new ApiError(
						400,
						ERROR_CODES.VALIDATION_ERROR,
						'Customer id is required for update.',
					);
				}

				const updates: {
					name?: string;
					phone?: string;
					creditLimit?: number | null;
				} = {};
				if (mutation.payload.name !== undefined) {
					updates.name = mutation.payload.name;
				}
				if (mutation.payload.phone !== undefined) {
					updates.phone = mutation.payload.phone;
				}
				if (mutation.payload.creditLimit !== undefined) {
					updates.creditLimit = mutation.payload.creditLimit;
				}

				if (Object.keys(updates).length === 0) {
					throw new ApiError(
						400,
						ERROR_CODES.VALIDATION_ERROR,
						'At least one customer field must be provided for update.',
					);
				}

				const result = await updateShopCustomer({
					shopId,
					customerId: resolvedId,
					actorId,
					creditTermsDays,
					updates,
				});

				accepted.push({
					clientId: mutation.clientId,
					entity: 'customer',
					action: 'update',
					serverId: result.customer.id,
					idempotentReplay: false,
				});
			}
		} catch (err) {
			if (err instanceof ApiError) {
				rejected.push({
					clientId: mutation.clientId,
					entity: mutation.entity,
					action: mutation.action,
					code: err.code,
					message: err.message,
				});
				continue;
			}
			throw err;
		}
	}

	// Pull server-side changes strictly after previousCursor using monotonic (serverTimestamp, id) tie-breaker
	const customerCursorDate = previousCursor
		? new Date(previousCursor.customerTs)
		: null;
	const entryCursorDate = previousCursor
		? new Date(previousCursor.entryTs)
		: null;

	const [rawCustomers, pulledEntries] = await Promise.all([
		prisma.customer.findMany({
			where: {
				shopId,
				...(previousCursor && customerCursorDate
					? {
							OR: [
								{ updatedAt: { gt: customerCursorDate } },
								{
									updatedAt: customerCursorDate,
									id: { gt: previousCursor.customerId },
								},
							],
						}
					: {}),
			},
			select: CUSTOMER_PULL_SELECT,
			orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
		}),
		prisma.ledgerEntry.findMany({
			where: {
				shopId,
				...(previousCursor && entryCursorDate
					? {
							OR: [
								{ createdAt: { gt: entryCursorDate } },
								{
									createdAt: entryCursorDate,
									id: { gt: previousCursor.entryId },
								},
							],
						}
					: {}),
			},
			select: ENTRY_PULL_SELECT,
			orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
		}),
	]);

	const pulledCustomers = rawCustomers.map((c) =>
		enrichCustomerWithBalance(c, c.entries, creditTermsDays, now),
	);

	const lastCustomer =
		rawCustomers.length > 0 ? rawCustomers[rawCustomers.length - 1] : null;
	const lastEntry =
		pulledEntries.length > 0 ? pulledEntries[pulledEntries.length - 1] : null;

	const nextCursorState: SyncCursorState = {
		customerTs: lastCustomer
			? lastCustomer.updatedAt.toISOString()
			: (previousCursor?.customerTs ?? now.toISOString()),
		customerId: lastCustomer
			? lastCustomer.id
			: (previousCursor?.customerId ?? ''),
		entryTs: lastEntry
			? lastEntry.createdAt.toISOString()
			: (previousCursor?.entryTs ?? now.toISOString()),
		entryId: lastEntry ? lastEntry.id : (previousCursor?.entryId ?? ''),
	};

	return {
		accepted,
		rejected,
		changes: {
			customers: pulledCustomers,
			entries: pulledEntries,
		},
		nextCursor: encodeSyncCursor(nextCursorState),
		syncedAt: now.toISOString(),
	};
}
