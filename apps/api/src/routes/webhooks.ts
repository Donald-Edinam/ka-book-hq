import { Router } from 'express';
import { ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { getPaymentAdapter } from '@/payments';
import { processVerifiedGatewayPayment } from '@/services/payments';
import { getSmsAdapter } from '@/sms';
import ApiError from '@/utils/ApiError';

const router = Router();

router.post('/payments', async (req, res) => {
	const rawBody = Buffer.isBuffer(req.body)
		? req.body
		: Buffer.from(
				typeof req.body === 'string'
					? req.body
					: JSON.stringify(req.body ?? {}),
				'utf8',
			);

	const adapter = getPaymentAdapter();
	const verified = adapter.verifyWebhook(rawBody, req.headers);

	const result = await processVerifiedGatewayPayment({
		providerRef: verified.providerRef,
		status: verified.status,
		amountPesewas: verified.amountPesewas,
		rawEvent: verified.rawEvent,
	});

	res.status(200).json({
		received: true,
		outcome: result.outcome,
		paymentId: result.paymentId,
	});
});

router.post('/sms', async (req, res) => {
	const rawBody = Buffer.isBuffer(req.body)
		? req.body
		: Buffer.from(
				typeof req.body === 'string'
					? req.body
					: JSON.stringify(req.body ?? {}),
				'utf8',
			);

	if (rawBody.length === 0) {
		throw new ApiError(
			400,
			ERROR_CODES.VALIDATION_ERROR,
			'Empty SMS webhook body.',
		);
	}

	const verified = getSmsAdapter().verifyDeliveryWebhook(rawBody, req.headers);

	const existing = await prisma.smsMessage.findUnique({
		where: { providerId: verified.providerId },
		select: { id: true, status: true },
	});

	if (existing) {
		await prisma.smsMessage.update({
			where: { id: existing.id },
			data: {
				status: verified.status,
				...(verified.status === 'DELIVERED'
					? { deliveredAt: new Date() }
					: {}),
			},
		});
	}

	res.status(200).json({
		received: true,
		updated: Boolean(existing),
		providerId: verified.providerId,
		status: verified.status,
	});
});

export default router;
