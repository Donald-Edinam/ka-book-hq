import logger from '@/utils/logger';
import { processSmsQueue } from '@/jobs/smsQueue';
import { scheduleDueReminders } from '@/jobs/reminders';
import { runPaymentReconciliation } from '@/jobs/reconciliation';

export async function runWorkerTick(): Promise<void> {
	logger.info('Starting KaBook worker tick');
	await processSmsQueue();
	await scheduleDueReminders();
	await runPaymentReconciliation();
	logger.info('Completed KaBook worker tick');
}
