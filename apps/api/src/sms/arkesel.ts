import { createHmac, timingSafeEqual } from 'node:crypto';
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

const ARKESEL_SEND_URL = 'https://sms.arkesel.com/api/v2/sms/send';

function toArkeselRecipient(e164Phone: string): string {
	return e164Phone.startsWith('+') ? e164Phone.slice(1) : e164Phone;
}

export class ArkeselSmsAdapter implements SmsAdapter {
	readonly providerName = 'arkesel' as const;
	private readonly apiKey: string;
	private readonly webhookSecret: string;
	private readonly defaultSenderId: string;

	constructor(params: {
		apiKey: string;
		webhookSecret: string;
		defaultSenderId?: string;
	}) {
		this.apiKey = params.apiKey.trim();
		this.webhookSecret = params.webhookSecret.trim();
		this.defaultSenderId = params.defaultSenderId?.trim() || 'KaBook';
	}

	async send(input: SendSmsInput): Promise<SendSmsResult> {
		if (!isPhoneAllowedByStagingWhitelist(input.to)) {
			return {
				providerId: '',
				status: 'FAILED',
				error: 'Recipient blocked by staging SMS whitelist.',
			};
		}

		const res = await fetch(ARKESEL_SEND_URL, {
			method: 'POST',
			headers: {
				'api-key': this.apiKey,
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({
				sender: input.senderId || this.defaultSenderId,
				message: input.body,
				recipients: [toArkeselRecipient(input.to)],
			}),
		});

		const json = (await res.json()) as {
			status?: string;
			message?: string;
			data?: Array<{ id?: string; recipient?: string }>;
		};

		if (!res.ok || json.status !== 'success') {
			return {
				providerId: '',
				status: 'FAILED',
				error: json.message || `Arkesel HTTP ${res.status}`,
			};
		}

		const providerId = json.data?.[0]?.id || `ark_${Date.now()}`;
		return {
			providerId,
			status: 'SENT',
		};
	}

	verifyDeliveryWebhook(
		rawBody: Buffer,
		headers: Record<string, string | string[] | undefined>,
	): VerifiedSmsWebhook {
		const signature = getHeaderValue(headers, 'x-arkesel-signature');
		if (!signature) {
			throw new ApiError(
				401,
				ERROR_CODES.UNAUTHORIZED,
				'Missing x-arkesel-signature header.',
			);
		}

		const expected = createHmac('sha256', this.webhookSecret)
			.update(rawBody)
			.digest('hex');
		const sigBuf = Buffer.from(signature, 'utf8');
		const expBuf = Buffer.from(expected, 'utf8');
		if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
			throw new ApiError(
				401,
				ERROR_CODES.UNAUTHORIZED,
				'Invalid Arkesel webhook signature.',
			);
		}

		let parsed: Record<string, unknown>;
		try {
			parsed = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
		} catch {
			throw new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				'Invalid Arkesel webhook JSON payload.',
			);
		}

		const providerId =
			typeof parsed.id === 'string'
				? parsed.id
				: typeof parsed.sms_id === 'string'
					? parsed.sms_id
					: '';
		const rawStatus =
			typeof parsed.status === 'string' ? parsed.status.toUpperCase() : '';

		if (!providerId) {
			throw new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				'Missing provider message ID in SMS webhook.',
			);
		}

		const status: VerifiedSmsWebhook['status'] =
			rawStatus === 'DELIVERED' ? 'DELIVERED' : 'UNDELIVERED';

		return {
			providerId,
			status,
			rawEvent: parsed,
		};
	}
}
