import { assertIntegerPesewas, type CustomerStatus } from '@ka-book/shared';

export const MS_PER_DAY = 86_400_000;
export const DEFAULT_CREDIT_TERMS_DAYS = 30;
export const DUE_SOON_WINDOW_DAYS = 14;

export const CUSTOMER_STATUS_SORT_ORDER: Record<CustomerStatus, number> = {
	overdue: 0,
	due_soon: 1,
	current: 2,
	paid: 3,
};

export interface ClassifyCustomerStatusInput {
	balancePesewas: number;
	oldestUnpaidAt: Date | null;
	creditTermsDays?: number;
	now?: Date;
}

/**
 * Classifies a customer's credit standing:
 * - paid: balance <= 0 (or no unpaid credits)
 * - overdue: balance > 0 and oldest unpaid credit is older than creditTermsDays (default 30d)
 * - due_soon: balance > 0 and due within 14 days (inclusive)
 * - current: balance > 0 and due in more than 14 days
 */
export function classifyCustomerStatus({
	balancePesewas,
	oldestUnpaidAt,
	creditTermsDays = DEFAULT_CREDIT_TERMS_DAYS,
	now = new Date(),
}: ClassifyCustomerStatusInput): CustomerStatus {
	assertIntegerPesewas(balancePesewas, 'balancePesewas');

	if (!Number.isInteger(creditTermsDays) || creditTermsDays < 1) {
		throw new RangeError('creditTermsDays must be a positive integer');
	}

	if (balancePesewas <= 0 || !oldestUnpaidAt) {
		return 'paid';
	}

	const dueAtMs = oldestUnpaidAt.getTime() + creditTermsDays * MS_PER_DAY;
	const nowMs = now.getTime();

	if (nowMs > dueAtMs) {
		return 'overdue';
	}

	const dueSoonStartsAtMs = dueAtMs - DUE_SOON_WINDOW_DAYS * MS_PER_DAY;
	if (nowMs >= dueSoonStartsAtMs) {
		return 'due_soon';
	}

	return 'current';
}

/**
 * Computes remaining available credit in integer pesewas before hitting the shop's credit limit.
 * Returns null when no credit limit is set, and clamps at 0 when the customer is at/over limit.
 */
export function computeCreditLeft(
	creditLimitPesewas: number | null | undefined,
	balancePesewas: number,
): number | null {
	assertIntegerPesewas(balancePesewas, 'balancePesewas');
	if (creditLimitPesewas === null || creditLimitPesewas === undefined) {
		return null;
	}
	assertIntegerPesewas(creditLimitPesewas, 'creditLimitPesewas');
	if (creditLimitPesewas < 0) {
		throw new RangeError('creditLimitPesewas cannot be negative');
	}

	const owedPesewas = Math.max(0, balancePesewas);
	return Math.max(0, creditLimitPesewas - owedPesewas);
}
