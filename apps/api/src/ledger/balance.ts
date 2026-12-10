import { assertIntegerPesewas, type LedgerEntryType } from '@ka-book/shared';

export interface LedgerBalanceEntry {
	/** Signed integer pesewas: + for CREDIT, - for PAYMENT, opposite for REVERSAL. */
	amount: number;
}

export interface LedgerAgingEntry {
	id: string;
	type: LedgerEntryType;
	/** Signed integer pesewas. */
	amount: number;
	createdAt: Date | string;
	reversesId?: string | null;
}

/**
 * Converts a positive pesewa amount into its signed ledger representation.
 * CREDIT => +amount; PAYMENT_CASH / PAYMENT_MOMO => -amount.
 * Use toReversalAmount() for REVERSAL entries.
 */
export function toSignedAmount(
	type: Exclude<LedgerEntryType, 'REVERSAL'>,
	positivePesewas: number,
): number {
	assertIntegerPesewas(positivePesewas, 'amountPesewas');
	if (positivePesewas <= 0) {
		throw new RangeError('Ledger entry amount must be greater than zero');
	}

	return type === 'CREDIT' ? positivePesewas : -positivePesewas;
}

/**
 * Returns the exact opposite signed amount for reversing an existing ledger entry.
 */
export function toReversalAmount(originalSignedPesewas: number): number {
	assertIntegerPesewas(originalSignedPesewas, 'originalSignedPesewas');
	if (originalSignedPesewas === 0) {
		throw new RangeError('Cannot reverse a zero-amount ledger entry');
	}
	return -originalSignedPesewas;
}

/**
 * Computes net customer balance in integer pesewas: SUM(amount).
 * Positive => customer owes shop; 0 => settled; negative => credit surplus.
 */
export function computeBalance(entries: readonly LedgerBalanceEntry[]): number {
	let total = 0;
	for (const entry of entries) {
		assertIntegerPesewas(entry.amount, 'entry.amount');
		total += entry.amount;
	}
	return assertIntegerPesewas(total, 'balance');
}

function toDate(value: Date | string): Date {
	return value instanceof Date ? value : new Date(value);
}

/**
 * Finds the createdAt date of the oldest still-unpaid CREDIT entry using FIFO settlement.
 *
 * Rules:
 * 1. Reversed entries cancel out their target (reversesId) before aging, so a reversed
 *    old credit never causes a false overdue status and a reversed payment cannot settle debt.
 * 2. Active credits are ordered oldest-first by createdAt (then id for determinism).
 * 3. Total active payments reduce credits strictly FIFO from oldest to newest.
 * 4. Returns null when balance <= 0 or all active credits are fully settled.
 */
export function findOldestUnpaidCreditDate(
	entries: readonly LedgerAgingEntry[],
): Date | null {
	const reversedIds = new Set<string>();
	for (const entry of entries) {
		if (entry.type === 'REVERSAL' && entry.reversesId) {
			reversedIds.add(entry.reversesId);
		}
	}

	const activeCredits: Array<{ id: string; amount: number; createdAt: Date }> = [];
	let totalActivePayments = 0;

	for (const entry of entries) {
		assertIntegerPesewas(entry.amount, 'entry.amount');
		if (entry.type === 'REVERSAL') {
			continue;
		}
		if (reversedIds.has(entry.id)) {
			continue;
		}

		if (entry.type === 'CREDIT' && entry.amount > 0) {
			activeCredits.push({
				id: entry.id,
				amount: entry.amount,
				createdAt: toDate(entry.createdAt),
			});
		} else if (
			(entry.type === 'PAYMENT_CASH' || entry.type === 'PAYMENT_MOMO') &&
			entry.amount < 0
		) {
			totalActivePayments += Math.abs(entry.amount);
		}
	}

	if (activeCredits.length === 0) {
		return null;
	}

	activeCredits.sort((a, b) => {
		const diff = a.createdAt.getTime() - b.createdAt.getTime();
		return diff !== 0 ? diff : a.id.localeCompare(b.id);
	});

	let remainingPayments = totalActivePayments;
	for (const credit of activeCredits) {
		if (remainingPayments >= credit.amount) {
			remainingPayments -= credit.amount;
			continue;
		}
		return credit.createdAt;
	}

	return null;
}
