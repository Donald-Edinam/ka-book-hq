import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import {
	MOCK_SMS_SIGNATURE_HEADER,
	resetSmsAdapter,
	signMockSmsWebhook,
} from '@/sms';

describe('/api/v1/webhooks/sms & /api/v1/internal/worker-tick (M34)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		resetSmsAdapter();
	});

	it('POST /webhooks/sms verifies signature on raw body and updates message status to DELIVERED', async () => {
		const rawBody = JSON.stringify({
			providerId: 'mock_sms_abc',
			status: 'DELIVERED',
		});
		const sig = signMockSmsWebhook(rawBody);

		vi.spyOn(prisma.smsMessage, 'findUnique').mockResolvedValueOnce({
			id: 'sms_1',
			status: 'SENT',
		} as never);
		const updateSpy = vi
			.spyOn(prisma.smsMessage, 'update')
			.mockResolvedValueOnce({} as never);

		const res = await apiRequest()
			.post('/api/v1/webhooks/sms')
			.set('Content-Type', 'application/json')
			.set(MOCK_SMS_SIGNATURE_HEADER, sig)
			.send(rawBody);

		expect(res.status).toBe(200);
		expect(res.body).toEqual({
			received: true,
			updated: true,
			providerId: 'mock_sms_abc',
			status: 'DELIVERED',
		});
		expect(updateSpy).toHaveBeenCalledWith({
			where: { id: 'sms_1' },
			data: expect.objectContaining({
				status: 'DELIVERED',
				deliveredAt: expect.any(Date),
			}),
		});
	});

	it('POST /webhooks/sms rejects unsigned or tampered payloads with 401 UNAUTHORIZED', async () => {
		const resMissing = await apiRequest()
			.post('/api/v1/webhooks/sms')
			.set('Content-Type', 'application/json')
			.send(JSON.stringify({ providerId: 'x', status: 'DELIVERED' }));
		expect(resMissing.status).toBe(401);
		expect(apiErrorResponseSchema.parse(resMissing.body).error.code).toBe(
			ERROR_CODES.UNAUTHORIZED,
		);

		const resBadSig = await apiRequest()
			.post('/api/v1/webhooks/sms')
			.set('Content-Type', 'application/json')
			.set(MOCK_SMS_SIGNATURE_HEADER, 'tampered-signature')
			.send(JSON.stringify({ providerId: 'x', status: 'DELIVERED' }));
		expect(resBadSig.status).toBe(401);
	});

	it('POST /internal/worker-tick enforces x-worker-secret and runs worker tick when valid', async () => {
		const res401 = await apiRequest()
			.post('/api/v1/internal/worker-tick')
			.set('x-worker-secret', 'wrong-secret');
		expect(res401.status).toBe(401);

		vi.spyOn(prisma.smsMessage, 'findMany').mockResolvedValueOnce([] as never);
		vi.spyOn(prisma.payment, 'findMany').mockResolvedValueOnce([] as never);
		const res200 = await apiRequest()
			.post('/api/v1/internal/worker-tick')
			.set('x-worker-secret', 'ka-book-dev-worker-secret');
		expect(res200.status).toBe(200);
		expect(res200.body.ok).toBe(true);
		expect(res200.body.sms).toEqual({
			processed: 0,
			sent: 0,
			retried: 0,
			failed: 0,
		});
	});
});
