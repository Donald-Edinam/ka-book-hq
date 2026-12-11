import logger from '@/utils/logger';
import {
	processSmsQueue,
	type SmsQueueProcessResult,
} from '@/jobs/smsQueue';
import { scheduleDueReminders } from '@/jobs/reminders';
import { runPaymentReconciliation } from '@/jobs/reconciliation';

export interface WorkerTickResult {
	sms: SmsQueueProcessResult;
	ranAt: string;
}

export async function runWorkerTick(
	now: Date = new Date(),
): Promise<WorkerTickResult> {
	logger.info('Starting KaBook worker tick');
	const sms = await processSmsQueue({ now });
	await scheduleDueReminders();
	await runPaymentReconciliation();
	logger.info('Completed KaBook worker tick');

	return {
		sms,
		ranAt: now.toISOString(),
	};
}

const DEFAULT_WORKER_INTERVAL_MS = 15_000;

if (require.main === module) {
	const intervalMs = Number(
		process.env.WORKER_INTERVAL_MS || DEFAULT_WORKER_INTERVAL_MS,
	);
	logger.info(`Starting KaBook background worker loop (${intervalMs}ms)`);
	void runWorkerTick();
	setInterval(() => {
		void runWorkerTick().catch((err) => {
			logger.error('Worker tick failed', err);
		});
	}, intervalMs);
}
