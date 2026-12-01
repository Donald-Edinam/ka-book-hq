import logger from '@/utils/logger';

export async function runPaymentReconciliation(): Promise<void> {
	logger.info('Running payment reconciliation job...');
	// TODO: Reconcile pending payments against gateway provider state
}
