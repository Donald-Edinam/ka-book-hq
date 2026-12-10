import { describe, expect, it } from 'vitest';
import {
	computeBalance,
	findOldestUnpaidCreditDate,
	toReversalAmount,
	toSignedAmount,
	type LedgerAgingEntry,
} from '@/ledger/balance';
import {
	classifyCustomerStatus,
	computeCreditLeft,
	MS_PER_DAY,
} from '@/ledger/status';

const BASE_NOW = new Date('2026-06-01T12:00:00.000Z');
const daysAgo = (days: number, offsetMs = 0): Date =>
	new Date(BASE_NOW.getTime() - days * MS_PER_DAY + offsetMs);

describe('ledger balance & signing rules', () => {
	it('signs CREDIT positive and payments negative', () => {
		expect(toSignedAmount('CREDIT', 5000)).toBe(5000);
		expect(toSignedAmount('PAYMENT_CASH', 2500)).toBe(-2500);
		expect(toSignedAmount('PAYMENT_MOMO', 1000)).toBe(-1000);
	});

	it('rejects zero, negative, or non-integer amounts', () => {
		expect(() => toSignedAmount('CREDIT', 0)).toThrow(RangeError);
		expect(() => toSignedAmount('CREDIT', -100)).toThrow(RangeError);
		expect(() => toSignedAmount('PAYMENT_CASH', 12.5)).toThrow(RangeError);
		expect(() => toReversalAmount(0)).toThrow(RangeError);
		expect(() => toReversalAmount(10.5)).toThrow(RangeError);
	});

	it('computes zero, partial, full settlement, and overpayment balances', () => {
		expect(computeBalance([])).toBe(0);
		expect(computeBalance([{ amount: 10000 }, { amount: -3500 }])).toBe(6500);
		expect(computeBalance([{ amount: 10000 }, { amount: -10000 }])).toBe(0);
		expect(computeBalance([{ amount: 10000 }, { amount: -12000 }])).toBe(-2000);
	});

	it('produces exact balance when an entry is reversed and replaced', () => {
		const wrongCredit = toSignedAmount('CREDIT', 50000);
		const reversal = toReversalAmount(wrongCredit);
		const correctedCredit = toSignedAmount('CREDIT', 5000);

		expect(
			computeBalance([
				{ amount: wrongCredit },
				{ amount: reversal },
				{ amount: correctedCredit },
			]),
		).toBe(5000);
	});
});

describe('FIFO aging & overdue/due-soon classification', () => {
	it('returns null oldest unpaid date when settled or empty', () => {
		expect(findOldestUnpaidCreditDate([])).toBeNull();

		const entries: LedgerAgingEntry[] = [
			{ id: 'c1', type: 'CREDIT', amount: 5000, createdAt: daysAgo(45) },
			{ id: 'p1', type: 'PAYMENT_CASH', amount: -5000, createdAt: daysAgo(10) },
		];
		expect(findOldestUnpaidCreditDate(entries)).toBeNull();
		expect(
			classifyCustomerStatus({
				balancePesewas: computeBalance(entries),
				oldestUnpaidAt: findOldestUnpaidCreditDate(entries),
				now: BASE_NOW,
			}),
		).toBe('paid');
	});

	it('uses FIFO settlement so a paid old credit does not mark a new credit overdue', () => {
		const recentDate = daysAgo(2);
		const entries: LedgerAgingEntry[] = [
			{ id: 'c1', type: 'CREDIT', amount: 5000, createdAt: daysAgo(45) },
			{ id: 'p1', type: 'PAYMENT_MOMO', amount: -5000, createdAt: daysAgo(20) },
			{ id: 'c2', type: 'CREDIT', amount: 3000, createdAt: recentDate },
		];

		const oldest = findOldestUnpaidCreditDate(entries);
		expect(oldest?.getTime()).toBe(recentDate.getTime());
		expect(
			classifyCustomerStatus({
				balancePesewas: computeBalance(entries),
				oldestUnpaidAt: oldest,
				now: BASE_NOW,
			}),
		).toBe('current');
	});

	it('keeps oldest credit date when only partially paid', () => {
		const oldDate = daysAgo(35);
		const entries: LedgerAgingEntry[] = [
			{ id: 'c1', type: 'CREDIT', amount: 5000, createdAt: oldDate },
			{ id: 'p1', type: 'PAYMENT_CASH', amount: -4900, createdAt: daysAgo(5) },
			{ id: 'c2', type: 'CREDIT', amount: 2000, createdAt: daysAgo(1) },
		];

		const oldest = findOldestUnpaidCreditDate(entries);
		expect(oldest?.getTime()).toBe(oldDate.getTime());
		expect(
			classifyCustomerStatus({
				balancePesewas: computeBalance(entries),
				oldestUnpaidAt: oldest,
				now: BASE_NOW,
			}),
		).toBe('overdue');
	});

	it('cancels reversed credits and reversed payments before FIFO aging', () => {
		const recentDate = daysAgo(3);
		const entries: LedgerAgingEntry[] = [
			{ id: 'c-old', type: 'CREDIT', amount: 10000, createdAt: daysAgo(60) },
			{
				id: 'rev-old',
				type: 'REVERSAL',
				amount: -10000,
				reversesId: 'c-old',
				createdAt: daysAgo(59),
			},
			{ id: 'c-new', type: 'CREDIT', amount: 4000, createdAt: recentDate },
		];

		expect(computeBalance(entries)).toBe(4000);
		expect(findOldestUnpaidCreditDate(entries)?.getTime()).toBe(
			recentDate.getTime(),
		);
		expect(
			classifyCustomerStatus({
				balancePesewas: computeBalance(entries),
				oldestUnpaidAt: findOldestUnpaidCreditDate(entries),
				now: BASE_NOW,
			}),
		).toBe('current');

		// Reversed payment must NOT settle an old credit
		const oldDate = daysAgo(40);
		const reversedPaymentEntries: LedgerAgingEntry[] = [
			{ id: 'c1', type: 'CREDIT', amount: 5000, createdAt: oldDate },
			{ id: 'p1', type: 'PAYMENT_CASH', amount: -5000, createdAt: daysAgo(10) },
			{
				id: 'rev-p1',
				type: 'REVERSAL',
				amount: 5000,
				reversesId: 'p1',
				createdAt: daysAgo(9),
			},
		];
		expect(computeBalance(reversedPaymentEntries)).toBe(5000);
		expect(findOldestUnpaidCreditDate(reversedPaymentEntries)?.getTime()).toBe(
			oldDate.getTime(),
		);
	});

	it('respects exact 14-day due_soon and 30-day overdue boundaries', () => {
		// 15 days remaining (15 days old on 30-day terms) => current
		expect(
			classifyCustomerStatus({
				balancePesewas: 1000,
				oldestUnpaidAt: daysAgo(15),
				creditTermsDays: 30,
				now: BASE_NOW,
			}),
		).toBe('current');

		// Exactly 14 days remaining (16 days old on 30-day terms) => due_soon
		expect(
			classifyCustomerStatus({
				balancePesewas: 1000,
				oldestUnpaidAt: daysAgo(16),
				creditTermsDays: 30,
				now: BASE_NOW,
			}),
		).toBe('due_soon');

		// Exactly 30 days old (due right now) => still due_soon, not overdue
		expect(
			classifyCustomerStatus({
				balancePesewas: 1000,
				oldestUnpaidAt: daysAgo(30),
				creditTermsDays: 30,
				now: BASE_NOW,
			}),
		).toBe('due_soon');

		// 30 days + 1ms old => overdue
		expect(
			classifyCustomerStatus({
				balancePesewas: 1000,
				oldestUnpaidAt: daysAgo(30, -1),
				creditTermsDays: 30,
				now: BASE_NOW,
			}),
		).toBe('overdue');
	});

	it('supports custom shop credit terms (e.g. 7 days and 60 days)', () => {
		// 7-day terms: 2 days old => due in 5 days (<= 14) => due_soon
		expect(
			classifyCustomerStatus({
				balancePesewas: 2000,
				oldestUnpaidAt: daysAgo(2),
				creditTermsDays: 7,
				now: BASE_NOW,
			}),
		).toBe('due_soon');

		// 7-day terms: 8 days old => overdue
		expect(
			classifyCustomerStatus({
				balancePesewas: 2000,
				oldestUnpaidAt: daysAgo(8),
				creditTermsDays: 7,
				now: BASE_NOW,
			}),
		).toBe('overdue');

		// 60-day terms: 40 days old => due in 20 days (> 14) => current
		expect(
			classifyCustomerStatus({
				balancePesewas: 2000,
				oldestUnpaidAt: daysAgo(40),
				creditTermsDays: 60,
				now: BASE_NOW,
			}),
		).toBe('current');
	});

	it('treats negative balance (surplus) as paid', () => {
		expect(
			classifyCustomerStatus({
				balancePesewas: -500,
				oldestUnpaidAt: daysAgo(45),
				now: BASE_NOW,
			}),
		).toBe('paid');
	});
});

describe('computeCreditLeft', () => {
	it('returns null when no credit limit is configured', () => {
		expect(computeCreditLeft(null, 5000)).toBeNull();
		expect(computeCreditLeft(undefined, 5000)).toBeNull();
	});

	it('computes remaining credit and clamps at 0 when over limit', () => {
		expect(computeCreditLeft(50000, 12500)).toBe(37500);
		expect(computeCreditLeft(50000, 50000)).toBe(0);
		expect(computeCreditLeft(50000, 65000)).toBe(0);
		// Credit surplus does not inflate credit limit above configured max
		expect(computeCreditLeft(50000, -2000)).toBe(50000);
	});
});
