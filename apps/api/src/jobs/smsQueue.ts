import prisma from '@/db/prisma';
import { getSmsAdapter } from '@/sms';
import logger from '@/utils/logger';

export const SMS_MAX_ATTEMPTS = 3;
export const SMS_RETRY_BACKOFF_MINUTES = [1, 5, 30] as const;

export interface SmsQueueProcessResult {
	processed: number;
	sent: number;
	retried: number;
	failed: number;
}

/**
 * Computes the next retry timestamp after a failed SMS delivery attempt.
 * - After attempt 1 failure -> +1 minute
 * - After attempt 2 failure -> +5 minutes
 * - After attempt 3 failure -> null (mark permanently FAILED)
 * (Backoff slot 30m is also exposed for extended retry policies.)
 */
export function computeNextSmsRetryAt(
	attemptsAfterFailure: number,
	now: Date = new Date(),
): Date | null {
	if (attemptsAfterFailure >= SMS_MAX_ATTEMPTS) {
		return null;
	}

	const minutes =
		SMS_RETRY_BACKOFF_MINUTES[attemptsAfterFailure - 1] ??
		SMS_RETRY_BACKOFF_MINUTES[SMS_RETRY_BACKOFF_MINUTES.length - 1];

	return new Date(now.getTime() + minutes * 60_000);
}

export async function processSmsQueue(
	options: { batchSize?: number; now?: Date } = {},
): Promise<SmsQueueProcessResult> {
	const batchSize = options.batchSize ?? 25;
	const now = options.now ?? new Date();
	const adapter = getSmsAdapter();

	const dueMessages = await prisma.smsMessage.findMany({
		where: {
			status: 'QUEUED',
			sendAfter: { lte: now },
			attempts: { lt: SMS_MAX_ATTEMPTS },
		},
		select: {
			id: true,
			toPhone: true,
			body: true,
			attempts: true,
		},
		orderBy: [{ sendAfter: 'asc' }, { createdAt: 'asc' }],
		take: batchSize,
	});

	let processed = 0;
	let sent = 0;
	let retried = 0;
	let failed = 0;

	for (const msg of dueMessages) {
		processed += 1;
		const nextAttempt = msg.attempts + 1;

		try {
			const result = await adapter.send({
				to: msg.toPhone,
				body: msg.body,
			});

			if (result.status === 'SENT' || result.status === 'QUEUED') {
				await prisma.smsMessage.update({
					where: { id: msg.id },
					data: {
						status: 'SENT',
						providerId: result.providerId || null,
						attempts: nextAttempt,
						sentAt: now,
						lastError: null,
					},
				});
				sent += 1;
				continue;
			}

			const errMsg = result.error || 'SMS provider rejected message.';
			const nextSendAfter = computeNextSmsRetryAt(nextAttempt, now);

			if (nextSendAfter === null) {
				await prisma.smsMessage.update({
					where: { id: msg.id },
					data: {
						status: 'FAILED',
						attempts: nextAttempt,
						lastError: errMsg.slice(0, 500),
					},
				});
				failed += 1;
			} else {
				await prisma.smsMessage.update({
					where: { id: msg.id },
					data: {
						status: 'QUEUED',
						attempts: nextAttempt,
						sendAfter: nextSendAfter,
						lastError: errMsg.slice(0, 500),
					},
				});
				retried += 1;
			}
		} catch (err) {
			const errMsg =
				err instanceof Error ? err.message : 'Unexpected SMS send error';
			const nextSendAfter = computeNextSmsRetryAt(nextAttempt, now);

			if (nextSendAfter === null) {
				await prisma.smsMessage.update({
					where: { id: msg.id },
					data: {
						status: 'FAILED',
						attempts: nextAttempt,
						lastError: errMsg.slice(0, 500),
					},
				});
				failed += 1;
			} else {
				await prisma.smsMessage.update({
					where: { id: msg.id },
					data: {
						status: 'QUEUED',
						attempts: nextAttempt,
						sendAfter: nextSendAfter,
						lastError: errMsg.slice(0, 500),
					},
				});
				retried += 1;
			}
		}
	}

	if (processed > 0) {
		logger.info(
			`SMS queue processed=${processed} sent=${sent} retried=${retried} failed=${failed}`,
		);
	}

	return { processed, sent, retried, failed };
}
