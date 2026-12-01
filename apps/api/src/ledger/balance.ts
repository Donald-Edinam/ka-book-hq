export type EntryDirection = 'CREDIT' | 'PAYMENT';

export interface BalanceEntry {
	direction: EntryDirection;
	/** Amount in minor currency units (e.g. pesewas for GHS). */
	amountMinor: number;
}

/**
 * Computes net customer balance in minor units.
 * Positive = customer owes shop; negative = customer has credit surplus.
 */
export function computeCustomerBalance(entries: readonly BalanceEntry[]): number {
	return entries.reduce((total, entry) => {
		return entry.direction === 'CREDIT'
			? total + entry.amountMinor
			: total - entry.amountMinor;
	}, 0);
}
