import { describe, expect, it } from 'vitest';
import {
	checkLedgerInvariants,
	reconcileBalances,
	type ReconcileDbClient,
	type ReconcileEntryRecord,
} from '@/ledger/reconcile';

function makeMockDb(params: {
	customers: Array<{ id: string; shopId: string }>;
	entries: ReconcileEntryRecord[];
	sqlSums: Array<{ customerId: string; _sum: { amount: number | null } }>;
}): ReconcileDbClient {
	return {
		customer: {
			findMany: async () => params.customers,
		},
		ledgerEntry: {
			findMany: async () => params.entries,
			groupBy: async () => params.sqlSums,
		},
	};
}

describe('ledger reconciliation & invariants', () => {
	it('passes with zero issues on valid credits, payments, and reversals', async () => {
		const entries: ReconcileEntryRecord[] = [
			{
				id: 'e1',
				shopId: 'shop-1',
				customerId: 'cust-1',
				type: 'CREDIT',
				amount: 10000,
				reversesId: null,
			},
			{
				id: 'e2',
				shopId: 'shop-1',
				customerId: 'cust-1',
				type: 'REVERSAL',
				amount: -10000,
				reversesId: 'e1',
			},
			{
				id: 'e3',
				shopId: 'shop-1',
				customerId: 'cust-1',
				type: 'CREDIT',
				amount: 5000,
				reversesId: null,
			},
			{
				id: 'e4',
				shopId: 'shop-1',
				customerId: 'cust-1',
				type: 'PAYMENT_MOMO',
				amount: -2000,
				reversesId: null,
			},
		];

		const db = makeMockDb({
			customers: [
				{ id: 'cust-1', shopId: 'shop-1' },
				{ id: 'cust-2', shopId: 'shop-1' },
			],
			entries,
			sqlSums: [{ customerId: 'cust-1', _sum: { amount: 3000 } }],
		});

		const result = await reconcileBalances(db);
		expect(result.ok).toBe(true);
		expect(result.customersChecked).toBe(2);
		expect(result.entriesChecked).toBe(4);
		expect(result.issues).toEqual([]);
	});

	it('flags BALANCE_DRIFT when SQL sum diverges from computed balance', async () => {
		const entries: ReconcileEntryRecord[] = [
			{
				id: 'e1',
				shopId: 'shop-1',
				customerId: 'cust-1',
				type: 'CREDIT',
				amount: 5000,
				reversesId: null,
			},
		];

		const db = makeMockDb({
			customers: [{ id: 'cust-1', shopId: 'shop-1' }],
			entries,
			sqlSums: [{ customerId: 'cust-1', _sum: { amount: 4500 } }],
		});

		const result = await reconcileBalances(db);
		expect(result.ok).toBe(false);
		expect(result.issues).toHaveLength(1);
		expect(result.issues[0].kind).toBe('BALANCE_DRIFT');
	});

	it('flags SIGN_INVARIANT violations for wrong-signed credits or payments', () => {
		const issues = checkLedgerInvariants([
			{
				id: 'bad-credit',
				shopId: 'shop-1',
				customerId: 'cust-1',
				type: 'CREDIT',
				amount: -500,
				reversesId: null,
			},
			{
				id: 'bad-payment',
				shopId: 'shop-1',
				customerId: 'cust-1',
				type: 'PAYMENT_CASH',
				amount: 500,
				reversesId: null,
			},
		]);

		expect(issues).toHaveLength(2);
		expect(issues.every((i) => i.kind === 'SIGN_INVARIANT')).toBe(true);
	});

	it('flags REVERSAL_INVARIANT violations for missing target or wrong amount', () => {
		const issues = checkLedgerInvariants([
			{
				id: 'e1',
				shopId: 'shop-1',
				customerId: 'cust-1',
				type: 'CREDIT',
				amount: 5000,
				reversesId: null,
			},
			{
				id: 'bad-rev-amt',
				shopId: 'shop-1',
				customerId: 'cust-1',
				type: 'REVERSAL',
				amount: -4000,
				reversesId: 'e1',
			},
			{
				id: 'bad-rev-missing',
				shopId: 'shop-1',
				customerId: 'cust-1',
				type: 'REVERSAL',
				amount: -1000,
				reversesId: 'non-existent',
			},
		]);

		expect(issues).toHaveLength(2);
		expect(issues.every((i) => i.kind === 'REVERSAL_INVARIANT')).toBe(true);
	});
});
