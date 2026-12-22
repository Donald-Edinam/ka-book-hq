import logger from '@/utils/logger';
import { captureException } from '@/utils/sentry';
import {
	processSmsQueue,
	type SmsQueueProcessResult,
} from '@/jobs/smsQueue';
import { scheduleDueReminders } from '@/jobs/reminders';
import { runPaymentReconciliation } from '@/jobs/reconciliation';
import { runDailyHealthDigest } from '@/jobs/healthDigest';

export interface WorkerTickResult {
	sms: SmsQueueProcessResult;
	ranAt: string;
}

let lastDigestUtcDate: string | null = null;

export async function runWorkerTick(
	now: Date = new Date(),
): Promise<WorkerTickResult> {
	logger.info('Starting KaBook worker tick');
	const sms = await processSmsQueue({ now });
	await scheduleDueReminders();
	await runPaymentReconciliation();

	const utcDate = now.toISOString().slice(0, 10);
	if (
		process.env.ENABLE_DAILY_HEALTH_DIGEST === 'true' &&
		lastDigestUtcDate !== utcDate
	) {
		lastDigestUtcDate = utcDate;
		await runDailyHealthDigest(now);
	}

	logger.info('Completed KaBook worker tick');

	return {
		sms,
		ranAt: now.toISOString(),
	};
}

const DEFAULT_WORKER_INTERVAL_MS = 15_000;

let workerTimer: NodeJS.Timeout | null = null;
let isTickRunning = false;

export function startWorkerLoop(
	intervalMs: number = Number(
		process.env.WORKER_INTERVAL_MS || DEFAULT_WORKER_INTERVAL_MS,
	),
): void {
	if (workerTimer) return;
	logger.info(`Starting KaBook background worker loop (${intervalMs}ms)`);

	const executeTick = () => {
		if (isTickRunning) return;
		isTickRunning = true;
		void runWorkerTick()
			.catch((err) => {
				logger.error({ err }, 'Worker tick failed');
				void captureException(err, { tags: { source: 'worker_tick' } });
			})
			.finally(() => {
				isTickRunning = false;
			});
	};

	executeTick();
	workerTimer = setInterval(executeTick, intervalMs);
}

export function stopWorkerLoop(): void {
	if (!workerTimer) return;
	clearInterval(workerTimer);
	workerTimer = null;
	logger.info('Stopped KaBook background worker loop.');
}

if (require.main === module) {
	startWorkerLoop();
}
