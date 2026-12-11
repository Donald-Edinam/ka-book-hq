import prisma from '@/db/prisma';
import { getPaymentAdapter } from '@/payments';
import { processVerifiedGatewayPayment } from '@/services/payments';
import logger from '@/utils/logger';

export interface ReconciliationSummary {
	checked: number;
	settled: number;
	failed: number;
	expired: number;
	reviewRequired: number;
	stillPending: number;
	errors: number;
}

const DEFAULT_STALE_MINUTES = 30;
const BATCH_SIZE = 50;

export async function runPaymentReconciliation(options?: {
	staleMinutes?: number;
	now?: Date;
}): Promise<ReconciliationSummary> {
	const now = options?.now ?? new Date();
	const staleMinutes = options?.staleMinutes ?? DEFAULT_STALE_MINUTES;
	const cutoff = new Date(now.getTime() - staleMinutes * 60 * 1000);

	const stalePayments = await prisma.payment.findMany({
		where: {
			status: 'PENDING',
			createdAt: { lt: cutoff },
		},
		orderBy: { createdAt: 'asc' },
		take: BATCH_SIZE,
		select: {
			id: true,
			providerRef: true,
		},
	});

	const summary: ReconciliationSummary = {
		checked: stalePayments.length,
		settled: 0,
		failed: 0,
		expired: 0,
		reviewRequired: 0,
		stillPending: 0,
		errors: 0,
	};

	if (stalePayments.length === 0) {
		return summary;
	}

	const adapter = getPaymentAdapter();

	for (const payment of stalePayments) {
		try {
			const statusCheck = await adapter.getStatus(payment.providerRef);
			if (statusCheck.status === 'PENDING') {
				summary.stillPending += 1;
				continue;
			}

			const result = await processVerifiedGatewayPayment({
				providerRef: statusCheck.providerRef,
				status: statusCheck.status,
				amountPesewas: statusCheck.amountPesewas,
				rawEvent: statusCheck.rawResponse ?? {
					source: 'reconciliation',
					checkedAt: now.toISOString(),
				},
				now,
			});

			if (result.outcome === 'SETTLED') summary.settled += 1;
			else if (result.outcome === 'FAILED') summary.failed += 1;
			else if (result.outcome === 'EXPIRED') summary.expired += 1;
			else if (result.outcome === 'REVIEW_REQUIRED') summary.reviewRequired += 1;
		} catch (error) {
			summary.errors += 1;
			logger.error(
				{
					paymentId: payment.id,
					providerRef: payment.providerRef,
					error: error instanceof Error ? error.message : String(error),
				},
				'Payment reconciliation check failed',
			);
		}
	}

	logger.info({ ...summary }, 'Payment reconciliation run complete');
	return summary;
}
