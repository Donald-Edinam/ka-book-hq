import { afterEach, describe, expect, it, vi } from 'vitest';
import prisma from '@/db/prisma';
import {
	computeNextSmsRetryAt,
	processSmsQueue,
	SMS_RETRY_BACKOFF_MINUTES,
} from '@/jobs/smsQueue';
import { resetSmsAdapter, setSmsAdapter, type SmsAdapter } from '@/sms';

describe('SMS Outbox Worker Queue & Backoff Retries (M34)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		resetSmsAdapter();
	});

	it('computes 1m, 5m, 30m backoff schedule and returns null after attempt 3', () => {
		const now = new Date('2026-12-11T12:00:00.000Z');
		expect(SMS_RETRY_BACKOFF_MINUTES).toEqual([1, 5, 30]);
		expect(computeNextSmsRetryAt(1, now)?.toISOString()).toBe(
			'2026-12-11T12:01:00.000Z',
		);
		expect(computeNextSmsRetryAt(2, now)?.toISOString()).toBe(
			'2026-12-11T12:05:00.000Z',
		);
		expect(computeNextSmsRetryAt(3, now)).toBeNull();
	});

	it('retries transient failures at +1m, +5m and marks FAILED after attempt 3', async () => {
		const t0 = new Date('2026-12-11T12:00:00.000Z');
		const failingAdapter: SmsAdapter = {
			providerName: 'mock',
			send: vi.fn().mockResolvedValue({
				providerId: '',
				status: 'FAILED',
				error: 'Gateway 503',
			}),
			verifyDeliveryWebhook: vi.fn(),
		};
		setSmsAdapter(failingAdapter);

		const updates: Array<{ id: string; data: Record<string, unknown> }> = [];
		vi.spyOn(prisma.smsMessage, 'update').mockImplementation(
			(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
				updates.push({ id: where.id, data });
				return {};
			}) as never,
		);

		// Attempt 1 (attempts was 0) -> QUEUED with sendAfter +1m
		vi.spyOn(prisma.smsMessage, 'findMany').mockResolvedValueOnce([
			{ id: 'sms_a', toPhone: '+233240000001', body: 'Msg', attempts: 0 },
		] as never);
		const r1 = await processSmsQueue({ now: t0 });
		expect(r1).toEqual({ processed: 1, sent: 0, retried: 1, failed: 0 });
		expect(updates[0]?.data).toMatchObject({
			status: 'QUEUED',
			attempts: 1,
			sendAfter: new Date('2026-12-11T12:01:00.000Z'),
		});

		// Attempt 2 (attempts was 1) -> QUEUED with sendAfter +5m
		vi.spyOn(prisma.smsMessage, 'findMany').mockResolvedValueOnce([
			{ id: 'sms_a', toPhone: '+233240000001', body: 'Msg', attempts: 1 },
		] as never);
		const r2 = await processSmsQueue({ now: t0 });
		expect(r2).toEqual({ processed: 1, sent: 0, retried: 1, failed: 0 });
		expect(updates[1]?.data).toMatchObject({
			status: 'QUEUED',
			attempts: 2,
			sendAfter: new Date('2026-12-11T12:05:00.000Z'),
		});

		// Attempt 3 (attempts was 2) -> FAILED permanently
		vi.spyOn(prisma.smsMessage, 'findMany').mockResolvedValueOnce([
			{ id: 'sms_a', toPhone: '+233240000001', body: 'Msg', attempts: 2 },
		] as never);
		const r3 = await processSmsQueue({ now: t0 });
		expect(r3).toEqual({ processed: 1, sent: 0, retried: 0, failed: 1 });
		expect(updates[2]?.data).toMatchObject({
			status: 'FAILED',
			attempts: 3,
			lastError: 'Gateway 503',
		});
	});

	it('marks message SENT with providerId and sentAt on adapter success', async () => {
		const t0 = new Date('2026-12-11T12:00:00.000Z');
		vi.spyOn(prisma.smsMessage, 'findMany').mockResolvedValueOnce([
			{ id: 'sms_ok', toPhone: '+233240000002', body: 'Receipt', attempts: 0 },
		] as never);
		const updateSpy = vi
			.spyOn(prisma.smsMessage, 'update')
			.mockResolvedValueOnce({} as never);

		const res = await processSmsQueue({ now: t0 });
		expect(res).toEqual({ processed: 1, sent: 1, retried: 0, failed: 0 });
		expect(updateSpy).toHaveBeenCalledWith({
			where: { id: 'sms_ok' },
			data: expect.objectContaining({
				status: 'SENT',
				attempts: 1,
				sentAt: t0,
				lastError: null,
			}),
		});
	});
});
