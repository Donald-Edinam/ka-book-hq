import { assertIntegerPesewas } from '@ka-book/shared';
import prisma from '@/db/prisma';
import {
	enrichCustomerWithBalance,
	type CustomerSummary,
} from '@/services/customers';

export interface DashboardRecentEntry {
	id: string;
	customerId: string;
	customerName: string;
	type: 'CREDIT' | 'PAYMENT_CASH' | 'PAYMENT_MOMO' | 'REVERSAL';
	amount: number;
	note: string | null;
	createdAt: string;
}

export interface OwnerDashboardSummary {
	totalOwedPesewas: number;
	overdueCount: number;
	overdueTotalPesewas: number;
	dueSoonCount: number;
	dueSoonTotalPesewas: number;
	paidThisWeekPesewas: number;
	activeCustomerCount: number;
	overdueCustomers: CustomerSummary[];
	recentEntries: DashboardRecentEntry[];
	weekStartAt: string;
	asOf: string;
}

const OVERDUE_PREVIEW_LIMIT = 5;

/**
 * Returns the start of the current Monday-to-Sunday week in GMT (UTC),
 * matching Ghana's Africa/Accra timezone (UTC+0 year-round, no DST).
 */
export function getGmtWeekStart(now: Date = new Date()): Date {
	const utcDay = now.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
	const daysSinceMonday = (utcDay + 6) % 7;
	return new Date(
		Date.UTC(
			now.getUTCFullYear(),
			now.getUTCMonth(),
			now.getUTCDate() - daysSinceMonday,
			0,
			0,
			0,
			0,
		),
	);
}

export async function getOwnerDashboard(params: {
	shopId: string;
	creditTermsDays: number;
	now?: Date;
}): Promise<OwnerDashboardSummary> {
	const { shopId, creditTermsDays, now = new Date() } = params;
	const weekStart = getGmtWeekStart(now);

	const [rawCustomers, weeklyEntries, latestEntries] = await Promise.all([
		prisma.customer.findMany({
			where: { shopId, archivedAt: null },
			select: {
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
					orderBy: { createdAt: 'asc' },
				},
			},
		}),
		prisma.ledgerEntry.findMany({
			where: {
				shopId,
				createdAt: { gte: weekStart, lte: now },
				type: { in: ['PAYMENT_CASH', 'PAYMENT_MOMO', 'REVERSAL'] },
			},
			select: {
				type: true,
				amount: true,
				reverses: {
					select: { type: true },
				},
			},
		}),
		prisma.ledgerEntry.findMany({
			where: { shopId },
			orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
			take: 3,
			select: {
				id: true,
				customerId: true,
				type: true,
				amount: true,
				note: true,
				createdAt: true,
				customer: { select: { name: true } },
			},
		}),
	]);

	let totalOwedPesewas = 0;
	let overdueCount = 0;
	let overdueTotalPesewas = 0;
	let dueSoonCount = 0;
	let dueSoonTotalPesewas = 0;
	const overdueCustomers: CustomerSummary[] = [];

	for (const customer of rawCustomers) {
		const summary = enrichCustomerWithBalance(
			customer,
			customer.entries,
			creditTermsDays,
			now,
		);

		// Surplus (negative balance) on one customer never reduces other customers' owed totals
		const owed = Math.max(0, summary.balancePesewas);
		totalOwedPesewas += owed;

		if (summary.status === 'overdue') {
			overdueCount += 1;
			overdueTotalPesewas += owed;
			overdueCustomers.push(summary);
		} else if (summary.status === 'due_soon') {
			dueSoonCount += 1;
			dueSoonTotalPesewas += owed;
		}
	}

	overdueCustomers.sort((a, b) => {
		if (b.balancePesewas !== a.balancePesewas) {
			return b.balancePesewas - a.balancePesewas;
		}
		return a.name.localeCompare(b.name);
	});

	// Paid this week = PAYMENT_CASH + PAYMENT_MOMO net of payment reversals.
	// Payment entries are negative (-amount), payment reversals are positive (+amount).
	// Reversals of CREDIT entries are ignored so they never inflate weekly collections.
	let netPaidPesewas = 0;
	for (const entry of weeklyEntries) {
		assertIntegerPesewas(entry.amount, 'entry.amount');
		if (entry.type === 'PAYMENT_CASH' || entry.type === 'PAYMENT_MOMO') {
			netPaidPesewas += -entry.amount;
		} else if (
			entry.type === 'REVERSAL' &&
			(entry.reverses?.type === 'PAYMENT_CASH' ||
				entry.reverses?.type === 'PAYMENT_MOMO')
		) {
			netPaidPesewas += -entry.amount;
		}
	}

	return {
		totalOwedPesewas: assertIntegerPesewas(totalOwedPesewas, 'totalOwedPesewas'),
		overdueCount,
		overdueTotalPesewas: assertIntegerPesewas(
			overdueTotalPesewas,
			'overdueTotalPesewas',
		),
		dueSoonCount,
		dueSoonTotalPesewas: assertIntegerPesewas(
			dueSoonTotalPesewas,
			'dueSoonTotalPesewas',
		),
		paidThisWeekPesewas: assertIntegerPesewas(
			Math.max(0, netPaidPesewas),
			'paidThisWeekPesewas',
		),
		activeCustomerCount: rawCustomers.length,
		overdueCustomers: overdueCustomers.slice(0, OVERDUE_PREVIEW_LIMIT),
		recentEntries: latestEntries.map((e) => ({
			id: e.id,
			customerId: e.customerId,
			customerName: e.customer.name,
			type: e.type,
			amount: e.amount,
			note: e.note,
			createdAt: e.createdAt.toISOString(),
		})),
		weekStartAt: weekStart.toISOString(),
		asOf: now.toISOString(),
	};
}
