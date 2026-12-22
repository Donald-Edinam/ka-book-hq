import prisma from '@/db/prisma';
import { reconcileBalances } from '@/ledger/reconcile';
import logger from '@/utils/logger';

export interface DailyHealthDigest {
	generatedAt: string;
	windowHours: number;
	environment: string;
	failedSmsCount: number;
	smsSentCount: number;
	stuckPendingPaymentsCount: number;
	reviewRequiredPaymentsCount: number;
	syncAndJobErrorCount: number;
	reconciliationOk: boolean;
	reconciliationIssueCount: number;
}

const STUCK_PENDING_MINUTES = 15;

export async function collectDailyHealthDigest(
	now: Date = new Date(),
	windowHours: number = 24,
): Promise<DailyHealthDigest> {
	const since = new Date(now.getTime() - windowHours * 60 * 60 * 1000);
	const stuckCutoff = new Date(
		now.getTime() - STUCK_PENDING_MINUTES * 60 * 1000,
	);

	const [
		failedSmsCount,
		smsSentCount,
		stuckPendingPaymentsCount,
		reviewRequiredPaymentsCount,
		syncAndJobErrorCount,
		reconciliation,
	] = await Promise.all([
		prisma.smsMessage.count({
			where: {
				status: { in: ['FAILED', 'UNDELIVERED'] },
				createdAt: { gte: since },
			},
		}),
		prisma.smsMessage.count({
			where: {
				status: { in: ['SENT', 'DELIVERED'] },
				createdAt: { gte: since },
			},
		}),
		prisma.payment.count({
			where: {
				status: 'PENDING',
				createdAt: { lte: stuckCutoff },
			},
		}),
		prisma.payment.count({
			where: { status: 'REVIEW_REQUIRED' },
		}),
		prisma.auditEvent.count({
			where: {
				action: { in: ['SYNC_ERROR', 'WORKER_TICK_FAILED'] },
				at: { gte: since },
			},
		}),
		reconcileBalances(prisma),
	]);

	return {
		generatedAt: now.toISOString(),
		windowHours,
		environment: process.env.APP_ENV || process.env.NODE_ENV || 'local',
		failedSmsCount,
		smsSentCount,
		stuckPendingPaymentsCount,
		reviewRequiredPaymentsCount,
		syncAndJobErrorCount,
		reconciliationOk: reconciliation.ok,
		reconciliationIssueCount: reconciliation.issues.length,
	};
}

export function formatHealthDigestText(digest: DailyHealthDigest): string {
	const status =
		digest.reconciliationOk &&
		digest.failedSmsCount === 0 &&
		digest.stuckPendingPaymentsCount === 0 &&
		digest.reviewRequiredPaymentsCount === 0 &&
		digest.syncAndJobErrorCount === 0
			? 'ALL CLEAR'
			: 'ATTENTION NEEDED';

	return [
		`[Ka Book Daily Health Digest — ${digest.environment.toUpperCase()}] ${status}`,
		`Window: last ${digest.windowHours}h (${digest.generatedAt})`,
		`• Ledger reconciliation: ${digest.reconciliationOk ? 'OK (0 drift)' : `ALERT (${digest.reconciliationIssueCount} issue(s))`}`,
		`• SMS sent: ${digest.smsSentCount} | Failed/undelivered: ${digest.failedSmsCount}`,
		`• Stuck PENDING payments (>15m): ${digest.stuckPendingPaymentsCount} | REVIEW_REQUIRED: ${digest.reviewRequiredPaymentsCount}`,
		`• Sync / job errors: ${digest.syncAndJobErrorCount}`,
	].join('\n');
}

export async function runDailyHealthDigest(
	now: Date = new Date(),
): Promise<DailyHealthDigest> {
	const digest = await collectDailyHealthDigest(now);
	const text = formatHealthDigestText(digest);

	const webhookUrl = process.env.HEALTH_DIGEST_WEBHOOK_URL?.trim();
	if (webhookUrl) {
		try {
			const res = await fetch(webhookUrl, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					text,
					content: text,
					digest,
				}),
			});
			if (!res.ok) {
				logger.warn(
					`Daily health digest webhook returned HTTP ${res.status}`,
				);
			} else {
				logger.info('Posted KaBook daily health digest to team channel.');
			}
		} catch (err) {
			logger.error({ err }, 'Failed to post daily health digest webhook');
		}
	} else {
		logger.info({ digest }, text);
	}

	return digest;
}

if (require.main === module) {
	void runDailyHealthDigest()
		.then(() => process.exit(0))
		.catch((err) => {
			logger.error({ err }, 'Daily health digest run failed');
			process.exit(1);
		});
}
