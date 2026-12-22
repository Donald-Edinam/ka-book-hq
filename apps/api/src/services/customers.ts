import { Prisma } from '@prisma/client';
import {
	ERROR_CODES,
	smartFilter,
	type CreateCustomerInput,
	type CustomerStatus,
	type ListCustomersQuery,
	type UpdateCustomerInput,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import ApiError from '@/utils/ApiError';
import { generatePortalToken } from '@/utils/portalToken';
import {
	classifyCustomerStatus,
	computeBalance,
	computeCreditLeft,
	CUSTOMER_STATUS_SORT_ORDER,
	findOldestUnpaidCreditDate,
	type LedgerAgingEntry,
} from '@/ledger';

export interface CustomerRecordShape {
	id: string;
	shopId: string;
	name: string;
	phone: string;
	creditLimit: number | null;
	lastReminderAt: Date | null;
	archivedAt: Date | null;
	createdAt: Date;
	updatedAt: Date;
}

export interface CustomerSummary {
	id: string;
	shopId: string;
	name: string;
	phone: string;
	creditLimit: number | null;
	balancePesewas: number;
	oldestUnpaidAt: string | null;
	status: CustomerStatus;
	creditLeftPesewas: number | null;
	lastReminderAt: string | null;
	archivedAt: string | null;
	createdAt: string;
	updatedAt: string;
}

const CUSTOMER_PUBLIC_SELECT = {
	id: true,
	shopId: true,
	name: true,
	phone: true,
	creditLimit: true,
	lastReminderAt: true,
	archivedAt: true,
	createdAt: true,
	updatedAt: true,
} as const;

const LEDGER_SUMMARY_SELECT = {
	id: true,
	type: true,
	amount: true,
	reversesId: true,
	createdAt: true,
} as const;

export function enrichCustomerWithBalance(
	customer: CustomerRecordShape,
	entries: readonly LedgerAgingEntry[],
	creditTermsDays: number,
	now: Date = new Date(),
): CustomerSummary {
	const balancePesewas = computeBalance(entries);
	const oldestUnpaidAt = findOldestUnpaidCreditDate(entries);
	const status = classifyCustomerStatus({
		balancePesewas,
		oldestUnpaidAt,
		creditTermsDays,
		now,
	});
	const creditLeftPesewas = computeCreditLeft(
		customer.creditLimit,
		balancePesewas,
	);

	return {
		id: customer.id,
		shopId: customer.shopId,
		name: customer.name,
		phone: customer.phone,
		creditLimit: customer.creditLimit,
		balancePesewas,
		oldestUnpaidAt: oldestUnpaidAt ? oldestUnpaidAt.toISOString() : null,
		status,
		creditLeftPesewas,
		lastReminderAt: customer.lastReminderAt
			? customer.lastReminderAt.toISOString()
			: null,
		archivedAt: customer.archivedAt ? customer.archivedAt.toISOString() : null,
		createdAt: customer.createdAt.toISOString(),
		updatedAt: customer.updatedAt.toISOString(),
	};
}

export async function listShopCustomers(params: {
	shopId: string;
	creditTermsDays: number;
	query: ListCustomersQuery;
	now?: Date;
}): Promise<{ customers: CustomerSummary[]; nextCursor: string | null }> {
	const { shopId, creditTermsDays, query, now = new Date() } = params;
	const limit = query.limit ?? 50;

	const where: Prisma.CustomerWhereInput = {
		shopId,
		...(query.includeArchived ? {} : { archivedAt: null }),
	};

	const rawCustomers = await prisma.customer.findMany({
		where,
		select: {
			...CUSTOMER_PUBLIC_SELECT,
			entries: {
				select: LEDGER_SUMMARY_SELECT,
				orderBy: { createdAt: 'asc' },
			},
		},
	});

	let enriched = rawCustomers.map((c) =>
		enrichCustomerWithBalance(c, c.entries, creditTermsDays, now),
	);

	if (query.status) {
		enriched = enriched.filter((c) => c.status === query.status);
	}

	// Overdue first -> Due soon -> Current -> Paid; within status, highest balance then name
	enriched.sort((a, b) => {
		const statusDiff =
			CUSTOMER_STATUS_SORT_ORDER[a.status] - CUSTOMER_STATUS_SORT_ORDER[b.status];
		if (statusDiff !== 0) return statusDiff;
		if (b.balancePesewas !== a.balancePesewas) {
			return b.balancePesewas - a.balancePesewas;
		}
		return a.name.localeCompare(b.name);
	});

	if (query.q?.trim()) {
		enriched = smartFilter(enriched, query.q, (c) => ({
			primary: c.name,
			phones: [c.phone],
			secondary: [
				c.status.replace('_', ' '),
				c.status === 'paid' ? 'settled' : undefined,
				(c.balancePesewas / 100).toFixed(2),
			],
		}));
	}

	let startIndex = 0;
	if (query.cursor) {
		const cursorIdx = enriched.findIndex((c) => c.id === query.cursor);
		if (cursorIdx >= 0) {
			startIndex = cursorIdx + 1;
		}
	}

	const page = enriched.slice(startIndex, startIndex + limit);
	const hasMore = startIndex + limit < enriched.length;
	const nextCursor = hasMore && page.length > 0 ? page[page.length - 1].id : null;

	return { customers: page, nextCursor };
}

export async function createShopCustomer(params: {
	shopId: string;
	actorId: string;
	creditTermsDays: number;
	input: CreateCustomerInput;
}): Promise<{ customer: CustomerSummary }> {
	const { shopId, actorId, creditTermsDays, input } = params;
	const { tokenHash } = generatePortalToken();

	try {
		const created = await prisma.$transaction(async (tx) => {
			const customer = await tx.customer.create({
				data: {
					shopId,
					name: input.name,
					phone: input.phone,
					creditLimit: input.creditLimit ?? null,
					portalTokenHash: tokenHash,
				},
				select: CUSTOMER_PUBLIC_SELECT,
			});

			await tx.auditEvent.create({
				data: {
					shopId,
					actor: actorId,
					action: 'CUSTOMER_CREATED',
					targetId: customer.id,
				},
			});

			return customer;
		});

		return {
			customer: enrichCustomerWithBalance(created, [], creditTermsDays),
		};
	} catch (err) {
		if (
			err instanceof Prisma.PrismaClientKnownRequestError &&
			err.code === 'P2002'
		) {
			throw new ApiError(
				409,
				ERROR_CODES.DUPLICATE_PHONE,
				'A customer with this phone number is already in your book.',
			);
		}
		throw err;
	}
}

export async function importShopCustomers(params: {
	shopId: string;
	actorId: string;
	creditTermsDays: number;
	customers: CreateCustomerInput[];
}): Promise<{
	created: CustomerSummary[];
	skippedDuplicates: Array<{ name: string; phone: string }>;
}> {
	const { shopId, actorId, creditTermsDays, customers } = params;

	// Deduplicate incoming list by normalized phone first
	const uniqueByPhone = new Map<string, CreateCustomerInput>();
	const skippedDuplicates: Array<{ name: string; phone: string }> = [];

	for (const item of customers) {
		if (uniqueByPhone.has(item.phone)) {
			skippedDuplicates.push({ name: item.name, phone: item.phone });
		} else {
			uniqueByPhone.set(item.phone, item);
		}
	}

	const incomingPhones = Array.from(uniqueByPhone.keys());
	const existing = await prisma.customer.findMany({
		where: {
			shopId,
			phone: { in: incomingPhones },
		},
		select: { phone: true },
	});
	const existingPhones = new Set(existing.map((c) => c.phone));

	const toInsert: CreateCustomerInput[] = [];
	for (const item of uniqueByPhone.values()) {
		if (existingPhones.has(item.phone)) {
			skippedDuplicates.push({ name: item.name, phone: item.phone });
		} else {
			toInsert.push(item);
		}
	}

	if (toInsert.length === 0) {
		return { created: [], skippedDuplicates };
	}

	const createdRecords = await prisma.$transaction(async (tx) => {
		const results: CustomerRecordShape[] = [];
		for (const item of toInsert) {
			const { tokenHash } = generatePortalToken();
			const record = await tx.customer.create({
				data: {
					shopId,
					name: item.name,
					phone: item.phone,
					creditLimit: item.creditLimit ?? null,
					portalTokenHash: tokenHash,
				},
				select: CUSTOMER_PUBLIC_SELECT,
			});
			results.push(record);
		}

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'CUSTOMERS_IMPORTED',
				metadata: {
					createdCount: results.length,
					skippedCount: skippedDuplicates.length,
				},
			},
		});

		return results;
	});

	return {
		created: createdRecords.map((c) =>
			enrichCustomerWithBalance(c, [], creditTermsDays),
		),
		skippedDuplicates,
	};
}

export async function getShopCustomerDetail(params: {
	shopId: string;
	customerId: string;
	creditTermsDays: number;
}): Promise<{ customer: CustomerSummary }> {
	const { shopId, customerId, creditTermsDays } = params;

	const found = await prisma.customer.findFirst({
		where: { id: customerId, shopId },
		select: {
			...CUSTOMER_PUBLIC_SELECT,
			entries: {
				select: LEDGER_SUMMARY_SELECT,
				orderBy: { createdAt: 'asc' },
			},
		},
	});

	if (!found) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Customer not found.');
	}

	return {
		customer: enrichCustomerWithBalance(found, found.entries, creditTermsDays),
	};
}

export async function updateShopCustomer(params: {
	shopId: string;
	customerId: string;
	actorId: string;
	creditTermsDays: number;
	updates: UpdateCustomerInput;
}): Promise<{ customer: CustomerSummary }> {
	const { shopId, customerId, actorId, creditTermsDays, updates } = params;

	const existing = await prisma.customer.findFirst({
		where: { id: customerId, shopId },
		select: { id: true },
	});

	if (!existing) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Customer not found.');
	}

	try {
		const updated = await prisma.$transaction(async (tx) => {
			const record = await tx.customer.update({
				where: { id: existing.id },
				data: updates,
				select: {
					...CUSTOMER_PUBLIC_SELECT,
					entries: {
						select: LEDGER_SUMMARY_SELECT,
						orderBy: { createdAt: 'asc' },
					},
				},
			});

			await tx.auditEvent.create({
				data: {
					shopId,
					actor: actorId,
					action: 'CUSTOMER_UPDATED',
					targetId: existing.id,
					metadata: { fields: Object.keys(updates) },
				},
			});

			return record;
		});

		return {
			customer: enrichCustomerWithBalance(
				updated,
				updated.entries,
				creditTermsDays,
			),
		};
	} catch (err) {
		if (
			err instanceof Prisma.PrismaClientKnownRequestError &&
			err.code === 'P2002'
		) {
			throw new ApiError(
				409,
				ERROR_CODES.DUPLICATE_PHONE,
				'A customer with this phone number is already in your book.',
			);
		}
		throw err;
	}
}

export async function archiveShopCustomer(params: {
	shopId: string;
	customerId: string;
	actorId: string;
	creditTermsDays: number;
	confirmWithBalance?: boolean;
	now?: Date;
}): Promise<{ customer: CustomerSummary }> {
	const {
		shopId,
		customerId,
		actorId,
		creditTermsDays,
		confirmWithBalance = false,
		now = new Date(),
	} = params;

	const existing = await prisma.customer.findFirst({
		where: { id: customerId, shopId },
		select: {
			...CUSTOMER_PUBLIC_SELECT,
			entries: {
				select: LEDGER_SUMMARY_SELECT,
				orderBy: { createdAt: 'asc' },
			},
		},
	});

	if (!existing) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Customer not found.');
	}

	const balancePesewas = computeBalance(existing.entries);
	if (balancePesewas > 0 && !confirmWithBalance) {
		throw new ApiError(
			409,
			ERROR_CODES.CUSTOMER_HAS_BALANCE,
			'This customer still owes a balance. Confirm to archive anyway.',
		);
	}

	const updated = await prisma.$transaction(async (tx) => {
		const record = await tx.customer.update({
			where: { id: existing.id },
			data: { archivedAt: existing.archivedAt ?? now },
			select: CUSTOMER_PUBLIC_SELECT,
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'CUSTOMER_ARCHIVED',
				targetId: existing.id,
				metadata: { balancePesewas, confirmWithBalance },
			},
		});

		return record;
	});

	return {
		customer: enrichCustomerWithBalance(
			updated,
			existing.entries,
			creditTermsDays,
			now,
		),
	};
}

export async function restoreShopCustomer(params: {
	shopId: string;
	customerId: string;
	actorId: string;
	creditTermsDays: number;
}): Promise<{ customer: CustomerSummary }> {
	const { shopId, customerId, actorId, creditTermsDays } = params;

	const existing = await prisma.customer.findFirst({
		where: { id: customerId, shopId },
		select: {
			id: true,
			anonymisedAt: true,
		},
	});

	if (!existing) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Customer not found.');
	}

	if (existing.anonymisedAt) {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'Personal data for this customer was deleted and cannot be restored.',
		);
	}

	const updated = await prisma.$transaction(async (tx) => {
		const record = await tx.customer.update({
			where: { id: existing.id },
			data: { archivedAt: null },
			select: {
				...CUSTOMER_PUBLIC_SELECT,
				entries: {
					select: LEDGER_SUMMARY_SELECT,
					orderBy: { createdAt: 'asc' },
				},
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'CUSTOMER_RESTORED',
				targetId: existing.id,
			},
		});

		return record;
	});

	return {
		customer: enrichCustomerWithBalance(
			updated,
			updated.entries,
			creditTermsDays,
		),
	};
}

export async function resetCustomerPortalLink(params: {
	shopId: string;
	customerId: string;
	actorId: string;
}): Promise<{ portalToken: string; portalPath: string }> {
	const { shopId, customerId, actorId } = params;

	const existing = await prisma.customer.findFirst({
		where: { id: customerId, shopId },
		select: { id: true, anonymisedAt: true },
	});

	if (!existing) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Customer not found.');
	}

	if (existing.anonymisedAt) {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'Cannot create a portal link for a deleted customer.',
		);
	}

	const { rawToken, tokenHash } = generatePortalToken();

	await prisma.$transaction(async (tx) => {
		await tx.customer.update({
			where: { id: existing.id },
			data: {
				portalTokenHash: tokenHash,
				portalFailedChecks: 0,
				portalLockedUntil: null,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'PORTAL_LINK_RESET',
				targetId: existing.id,
			},
		});
	});

	return {
		portalToken: rawToken,
		portalPath: `/p/${rawToken}`,
	};
}

export async function deleteCustomerPersonalData(params: {
	shopId: string;
	customerId: string;
	actorId: string;
	now?: Date;
}): Promise<{ deleted: true; customerId: string }> {
	const { shopId, customerId, actorId, now = new Date() } = params;

	const existing = await prisma.customer.findFirst({
		where: { id: customerId, shopId },
		select: { id: true, archivedAt: true },
	});

	if (!existing) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Customer not found.');
	}

	// Rotate to a discarded random hash so no previous SMS link can ever resolve again
	const { tokenHash: discardedHash } = generatePortalToken();

	await prisma.$transaction(async (tx) => {
		await tx.customer.update({
			where: { id: existing.id },
			data: {
				name: 'Deleted customer',
				phone: `deleted:${existing.id}`,
				portalTokenHash: discardedHash,
				portalFailedChecks: 0,
				portalLockedUntil: null,
				archivedAt: existing.archivedAt ?? now,
				anonymisedAt: now,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'CUSTOMER_PERSONAL_DATA_DELETED',
				targetId: existing.id,
			},
		});
	});

	return { deleted: true, customerId: existing.id };
}
