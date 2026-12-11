import { randomUUID } from 'node:crypto';
import type { LedgerEntrySource, Prisma } from '@prisma/client';
import {
	ERROR_CODES,
	formatGhs,
	type CreateLedgerEntryInput,
	type ListEntriesQuery,
	type ReverseLedgerEntryInput,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import ApiError from '@/utils/ApiError';
import { toReversalAmount, toSignedAmount } from '@/ledger';

const ENTRY_PUBLIC_SELECT = {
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

function buildReceiptSmsBody(params: {
	shopName: string;
	type: 'CREDIT' | 'PAYMENT_CASH';
	amountPesewas: number;
	balancePesewas: number;
}): string {
	const shop = params.shopName.trim() || 'Ka Book';
	const amountStr = formatGhs(params.amountPesewas).replace('GH₵ ', 'GH₵');
	const balanceStr = formatGhs(Math.max(0, params.balancePesewas)).replace(
		'GH₵ ',
		'GH₵',
	);

	if (params.type === 'CREDIT') {
		return `${shop}: ${amountStr} added to your book. You now owe ${balanceStr}.`;
	}
	return `${shop}: thank you, ${amountStr} received. You now owe ${balanceStr}.`;
}

export async function listCustomerEntries(params: {
	shopId: string;
	customerId: string;
	query: ListEntriesQuery;
}) {
	const { shopId, customerId, query } = params;
	const limit = query.limit ?? 30;

	const customer = await prisma.customer.findFirst({
		where: { id: customerId, shopId },
		select: { id: true },
	});

	if (!customer) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Customer not found.');
	}

	const rows = await prisma.ledgerEntry.findMany({
		where: { shopId, customerId },
		select: ENTRY_PUBLIC_SELECT,
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		take: limit + 1,
		...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
	});

	const hasMore = rows.length > limit;
	const entries = hasMore ? rows.slice(0, limit) : rows;
	const nextCursor =
		hasMore && entries.length > 0 ? entries[entries.length - 1].id : null;

	return { entries, nextCursor };
}

export async function createOwnerLedgerEntry(params: {
	shopId: string;
	shopName: string;
	customerId: string;
	actorId: string;
	input: CreateLedgerEntryInput;
	source?: LedgerEntrySource;
	now?: Date;
}) {
	const {
		shopId,
		shopName,
		customerId,
		actorId,
		input,
		source = 'OWNER',
		now = new Date(),
	} = params;

	const signedAmount = toSignedAmount(input.type, input.amountPesewas);

	return prisma.$transaction(async (tx) => {
		// 1. Idempotency check on (shopId, clientId) — never double-credit or double-SMS
		const existing = await tx.ledgerEntry.findUnique({
			where: {
				shopId_clientId: { shopId, clientId: input.clientId },
			},
			select: ENTRY_PUBLIC_SELECT,
		});

		if (existing) {
			const agg = await tx.ledgerEntry.aggregate({
				where: { shopId, customerId: existing.customerId },
				_sum: { amount: true },
			});
			return {
				entry: existing,
				balancePesewas: agg._sum.amount ?? 0,
				idempotentReplay: true,
			};
		}

		// 2. Verify customer belongs to this shop and is active (not archived)
		const customer = await tx.customer.findFirst({
			where: { id: customerId, shopId },
			select: {
				id: true,
				phone: true,
				archivedAt: true,
				anonymisedAt: true,
			},
		});

		if (!customer) {
			throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Customer not found.');
		}

		if (customer.archivedAt || customer.anonymisedAt) {
			throw new ApiError(
				409,
				ERROR_CODES.CUSTOMER_ARCHIVED,
				'Cannot add ledger entries for an archived customer.',
			);
		}

		// 3. Append signed LedgerEntry (append-only)
		const entry = await tx.ledgerEntry.create({
			data: {
				shopId,
				customerId: customer.id,
				type: input.type,
				amount: signedAmount,
				note: input.note ?? null,
				items: (input.items ?? undefined) as Prisma.InputJsonValue | undefined,
				clientId: input.clientId,
				source,
				createdBy: actorId,
			},
			select: ENTRY_PUBLIC_SELECT,
		});

		// 4. Compute exact post-write SQL balance
		const agg = await tx.ledgerEntry.aggregate({
			where: { shopId, customerId: customer.id },
			_sum: { amount: true },
		});
		const balancePesewas = agg._sum.amount ?? signedAmount;

		// 5. Enqueue SMS receipt in the SAME transaction (transactional outbox; never delayed)
		await tx.smsMessage.create({
			data: {
				shopId,
				customerId: customer.id,
				toPhone: customer.phone,
				kind: input.type === 'CREDIT' ? 'CREDIT_RECEIPT' : 'PAYMENT_RECEIPT',
				body: buildReceiptSmsBody({
					shopName,
					type: input.type,
					amountPesewas: input.amountPesewas,
					balancePesewas,
				}),
				status: 'QUEUED',
				sendAfter: now,
			},
		});

		return {
			entry,
			balancePesewas,
			idempotentReplay: false,
		};
	});
}

function isUniqueConstraintError(err: unknown): boolean {
	return (
		typeof err === 'object' &&
		err !== null &&
		'code' in err &&
		(err as { code?: unknown }).code === 'P2002'
	);
}

export async function reverseOwnerLedgerEntry(params: {
	shopId: string;
	entryId: string;
	actorId: string;
	input: ReverseLedgerEntryInput;
}) {
	const { shopId, entryId, actorId, input } = params;

	return prisma.$transaction(async (tx) => {
		// 1. Optional idempotency replay if caller supplied clientId / Idempotency-Key
		if (input.clientId) {
			const existing = await tx.ledgerEntry.findUnique({
				where: {
					shopId_clientId: { shopId, clientId: input.clientId },
				},
				select: ENTRY_PUBLIC_SELECT,
			});

			if (existing) {
				if (existing.type !== 'REVERSAL' || existing.reversesId !== entryId) {
					throw new ApiError(
						409,
						ERROR_CODES.CONFLICT,
						'This idempotency key was already used for a different ledger entry.',
					);
				}

				const agg = await tx.ledgerEntry.aggregate({
					where: { shopId, customerId: existing.customerId },
					_sum: { amount: true },
				});
				return {
					entry: existing,
					reversedEntryId: existing.reversesId,
					balancePesewas: agg._sum.amount ?? 0,
					idempotentReplay: true,
				};
			}
		}

		// 2. Verify original entry exists within this shop
		const original = await tx.ledgerEntry.findFirst({
			where: { id: entryId, shopId },
			select: {
				id: true,
				shopId: true,
				customerId: true,
				type: true,
				amount: true,
				reversedBy: { select: { id: true } },
			},
		});

		if (!original) {
			throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Ledger entry not found.');
		}

		if (original.type === 'REVERSAL') {
			throw new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				'Cannot reverse a reversal entry.',
			);
		}

		if (original.type === 'PAYMENT_MOMO') {
			throw new ApiError(
				409,
				ERROR_CODES.CONFLICT,
				'Confirmed Mobile Money payments cannot be reversed manually.',
			);
		}

		if (original.reversedBy) {
			throw new ApiError(
				409,
				ERROR_CODES.ALREADY_REVERSED,
				'This entry has already been reversed.',
			);
		}

		// 3. Append opposite-signed REVERSAL entry without mutating original
		const reversalAmount = toReversalAmount(original.amount);
		let reversalEntry;
		try {
			reversalEntry = await tx.ledgerEntry.create({
				data: {
					shopId,
					customerId: original.customerId,
					type: 'REVERSAL',
					amount: reversalAmount,
					note: input.reason,
					clientId: input.clientId ?? randomUUID(),
					source: 'REVERSAL',
					createdBy: actorId,
					reversesId: original.id,
				},
				select: ENTRY_PUBLIC_SELECT,
			});
		} catch (err) {
			if (isUniqueConstraintError(err)) {
				throw new ApiError(
					409,
					ERROR_CODES.ALREADY_REVERSED,
					'This entry has already been reversed.',
				);
			}
			throw err;
		}

		// 4. Compute exact post-reversal SQL balance
		const agg = await tx.ledgerEntry.aggregate({
			where: { shopId, customerId: original.customerId },
			_sum: { amount: true },
		});
		const balancePesewas = agg._sum.amount ?? 0;

		// 5. Record immutable AuditEvent in the same transaction
		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'LEDGER_REVERSED',
				targetId: original.id,
				metadata: {
					reversalEntryId: reversalEntry.id,
					customerId: original.customerId,
					originalType: original.type,
					originalAmountPesewas: original.amount,
					reversalAmountPesewas: reversalAmount,
					reason: input.reason,
				},
			},
		});

		return {
			entry: reversalEntry,
			reversedEntryId: original.id,
			balancePesewas,
			idempotentReplay: false,
		};
	});
}
