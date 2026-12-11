import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { ERROR_CODES } from '@ka-book/shared';
import ApiError from '@/utils/ApiError';
import { getHeaderValue } from '@/payments/adapter';
import {
	isPhoneAllowedByStagingWhitelist,
	type SendSmsInput,
	type SendSmsResult,
	type SmsAdapter,
	type VerifiedSmsWebhook,
} from '@/sms/adapter';

export const MOCK_SMS_SIGNATURE_HEADER = 'x-kabook-sms-signature';

function getMockSmsWebhookSecret(): string {
	return (
		process.env.SMS_WEBHOOK_SECRET || 'ka-book-dev-mock-sms-webhook-secret'
	);
}

export function signMockSmsWebhook(
	rawBody: Buffer | string,
	secret: string = getMockSmsWebhookSecret(),
): string {
	return createHmac('sha256', secret).update(rawBody).digest('hex');
}

export interface SentMockSmsRecord {
	providerId: string;
	to: string;
	body: string;
	senderId: string;
	sentAt: Date;
}

export class MockSmsAdapter implements SmsAdapter {
	readonly providerName = 'mock' as const;
	readonly sentMessages: SentMockSmsRecord[] = [];

	async send(input: SendSmsInput): Promise<SendSmsResult> {
		if (!isPhoneAllowedByStagingWhitelist(input.to)) {
			return {
				providerId: `blocked_${randomUUID()}`,
				status: 'FAILED',
				error: 'Recipient blocked by staging SMS whitelist.',
			};
		}

		const providerId = `mock_sms_${randomUUID()}`;
		this.sentMessages.push({
			providerId,
			to: input.to,
			body: input.body,
			senderId: input.senderId || process.env.SMS_SENDER_ID || 'KaBook',
			sentAt: new Date(),
		});

		return {
			providerId,
			status: 'SENT',
		};
	}

	verifyDeliveryWebhook(
		rawBody: Buffer,
		headers: Record<string, string | string[] | undefined>,
	): VerifiedSmsWebhook {
		const signature = getHeaderValue(headers, MOCK_SMS_SIGNATURE_HEADER);
		if (!signature) {
			throw new ApiError(
				401,
				ERROR_CODES.UNAUTHORIZED,
				'Missing SMS webhook signature.',
			);
		}

		const expected = signMockSmsWebhook(rawBody);
		const sigBuf = Buffer.from(signature, 'utf8');
		const expBuf = Buffer.from(expected, 'utf8');
		if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
			throw new ApiError(
				401,
				ERROR_CODES.UNAUTHORIZED,
				'Invalid SMS webhook signature.',
			);
		}

		let parsed: Record<string, unknown>;
		try {
			parsed = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
		} catch {
			throw new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				'Invalid SMS webhook JSON payload.',
			);
		}

		const providerId =
			typeof parsed.providerId === 'string' ? parsed.providerId : '';
		const status = parsed.status;
		if (
			!providerId ||
			(status !== 'DELIVERED' && status !== 'UNDELIVERED')
		) {
			throw new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				'Malformed SMS webhook payload.',
			);
		}

		return {
			providerId,
			status,
			rawEvent: parsed,
		};
	}
}
