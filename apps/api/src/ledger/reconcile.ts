import type { LedgerEntryType, PrismaClient } from '@prisma/client';
import { computeBalance } from '@/ledger/balance';

export interface ReconcileEntryRecord {
	id: string;
	shopId: string;
	customerId: string;
	type: LedgerEntryType;
	amount: number;
	reversesId: string | null;
}

export interface ReconciliationIssue {
	kind: 'SIGN_INVARIANT' | 'REVERSAL_INVARIANT' | 'BALANCE_DRIFT';
	shopId: string;
	customerId: string;
	entryId?: string;
	details: string;
}

export interface ReconciliationResult {
	ok: boolean;
	customersChecked: number;
	entriesChecked: number;
	issues: ReconciliationIssue[];
}

/**
 * Verifies every append-only ledger invariant across a set of entries:
 * - CREDIT must be strictly positive (> 0)
 * - PAYMENT_CASH and PAYMENT_MOMO must be strictly negative (< 0)
 * - REVERSAL must reference a valid non-REVERSAL target in the same shop/customer
 *   and carry the exact opposite integer pesewa amount (-target.amount).
 */
export function checkLedgerInvariants(
	entries: readonly ReconcileEntryRecord[],
): ReconciliationIssue[] {
	const issues: ReconciliationIssue[] = [];
	const byId = new Map<string, ReconcileEntryRecord>();
	for (const entry of entries) {
		byId.set(entry.id, entry);
	}

	for (const entry of entries) {
		if (!Number.isSafeInteger(entry.amount) || entry.amount === 0) {
			issues.push({
				kind: 'SIGN_INVARIANT',
				shopId: entry.shopId,
				customerId: entry.customerId,
				entryId: entry.id,
				details: `Entry amount must be a non-zero integer; found ${entry.amount}`,
			});
			continue;
		}

		if (entry.type === 'CREDIT' && entry.amount <= 0) {
			issues.push({
				kind: 'SIGN_INVARIANT',
				shopId: entry.shopId,
				customerId: entry.customerId,
				entryId: entry.id,
				details: `CREDIT entry must be positive; found ${entry.amount}`,
			});
		} else if (
			(entry.type === 'PAYMENT_CASH' || entry.type === 'PAYMENT_MOMO') &&
			entry.amount >= 0
		) {
			issues.push({
				kind: 'SIGN_INVARIANT',
				shopId: entry.shopId,
				customerId: entry.customerId,
				entryId: entry.id,
				details: `${entry.type} entry must be negative; found ${entry.amount}`,
			});
		} else if (entry.type === 'REVERSAL') {
			if (!entry.reversesId) {
				issues.push({
					kind: 'REVERSAL_INVARIANT',
					shopId: entry.shopId,
					customerId: entry.customerId,
					entryId: entry.id,
					details: 'REVERSAL entry is missing reversesId',
				});
				continue;
			}
			const target = byId.get(entry.reversesId);
			if (!target) {
				issues.push({
					kind: 'REVERSAL_INVARIANT',
					shopId: entry.shopId,
					customerId: entry.customerId,
					entryId: entry.id,
					details: `REVERSAL target ${entry.reversesId} not found`,
				});
				continue;
			}
			if (target.type === 'REVERSAL') {
				issues.push({
					kind: 'REVERSAL_INVARIANT',
					shopId: entry.shopId,
					customerId: entry.customerId,
					entryId: entry.id,
					details: `REVERSAL cannot target another REVERSAL (${target.id})`,
				});
			}
			if (
				target.shopId !== entry.shopId ||
				target.customerId !== entry.customerId
			) {
				issues.push({
					kind: 'REVERSAL_INVARIANT',
					shopId: entry.shopId,
					customerId: entry.customerId,
					entryId: entry.id,
					details: `REVERSAL target ${target.id} belongs to a different shop or customer`,
				});
			}
			if (entry.amount !== -target.amount) {
				issues.push({
					kind: 'REVERSAL_INVARIANT',
					shopId: entry.shopId,
					customerId: entry.customerId,
					entryId: entry.id,
					details: `REVERSAL amount ${entry.amount} does not negate target ${target.id} (${target.amount})`,
				});
			}
		}
	}

	return issues;
}

export interface ReconcileDbClient {
	customer: {
		findMany: (args: {
			select: { id: true; shopId: true };
		}) => Promise<Array<{ id: string; shopId: string }>>;
	};
	ledgerEntry: {
		findMany: (args: {
			select: {
				id: true;
				shopId: true;
				customerId: true;
				type: true;
				amount: true;
				reversesId: true;
			};
		}) => Promise<ReconcileEntryRecord[]>;
		groupBy: (args: {
			by: ['customerId'];
			_sum: { amount: true };
		}) => Promise<Array<{ customerId: string; _sum: { amount: number | null } }>>;
	};
}

/**
 * Reconciles every customer's SQL SUM(amount) against the domain computeBalance()
 * and validates all sign/reversal invariants across the ledger.
 */
export async function reconcileBalances(
	db: Pick<PrismaClient, 'customer' | 'ledgerEntry'> | ReconcileDbClient,
): Promise<ReconciliationResult> {
	const client = db as ReconcileDbClient;

	const [customers, entries, sqlSums] = await Promise.all([
		client.customer.findMany({ select: { id: true, shopId: true } }),
		client.ledgerEntry.findMany({
			select: {
				id: true,
				shopId: true,
				customerId: true,
				type: true,
				amount: true,
				reversesId: true,
			},
		}),
		client.ledgerEntry.groupBy({
			by: ['customerId'],
			_sum: { amount: true },
		}),
	]);

	const issues = checkLedgerInvariants(entries);

	const sqlSumByCustomer = new Map<string, number>();
	for (const row of sqlSums) {
		sqlSumByCustomer.set(row.customerId, row._sum.amount ?? 0);
	}

	const entriesByCustomer = new Map<string, ReconcileEntryRecord[]>();
	for (const entry of entries) {
		const list = entriesByCustomer.get(entry.customerId) ?? [];
		list.push(entry);
		entriesByCustomer.set(entry.customerId, list);
	}

	for (const customer of customers) {
		const customerEntries = entriesByCustomer.get(customer.id) ?? [];
		const computed = computeBalance(customerEntries);
		const sqlSum = sqlSumByCustomer.get(customer.id) ?? 0;

		if (computed !== sqlSum) {
			issues.push({
				kind: 'BALANCE_DRIFT',
				shopId: customer.shopId,
				customerId: customer.id,
				details: `Computed balance (${computed}) !== SQL SUM(amount) (${sqlSum})`,
			});
		}
	}

	return {
		ok: issues.length === 0,
		customersChecked: customers.length,
		entriesChecked: entries.length,
		issues,
	};
}

async function runCli() {
	const { prisma } = await import('@/db/prisma');
	try {
		const result = await reconcileBalances(prisma);
		if (!result.ok) {
			console.error(
				`Reconciliation FAILED: ${result.issues.length} issue(s) across ${result.customersChecked} customers (${result.entriesChecked} entries):`,
			);
			for (const issue of result.issues) {
				console.error(
					`  [${issue.kind}] shop=${issue.shopId} customer=${issue.customerId}${issue.entryId ? ` entry=${issue.entryId}` : ''}: ${issue.details}`,
				);
			}
			process.exitCode = 1;
			return;
		}

		console.log(
			`Reconciliation OK: ${result.customersChecked} customers, ${result.entriesChecked} ledger entries, 0 drift.`,
		);
	} finally {
		await prisma.$disconnect();
	}
}

if (require.main === module) {
	void runCli();
}
