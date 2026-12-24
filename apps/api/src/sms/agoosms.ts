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

const AGOOSMS_DEFAULT_BASE_URL = 'https://api.agoosms.com';

export function signAgooSmsWebhook(
	rawBody: Buffer | string,
	webhookSecret: string,
): string {
	return createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
}

export class AgooSmsAdapter implements SmsAdapter {
	readonly providerName = 'agoosms' as const;
	private readonly apiKey: string;
	private readonly webhookSecret: string;
	private readonly defaultSenderId: string;
	private readonly baseUrl: string;

	constructor(params: {
		apiKey: string;
		webhookSecret?: string;
		defaultSenderId?: string;
		baseUrl?: string;
	}) {
		this.apiKey = params.apiKey.trim();
		this.webhookSecret = (params.webhookSecret || params.apiKey).trim();
		this.defaultSenderId = params.defaultSenderId?.trim() || 'KaBook';
		this.baseUrl = (params.baseUrl || AGOOSMS_DEFAULT_BASE_URL).replace(
			/\/+$/,
			'',
		);
	}

	async send(input: SendSmsInput): Promise<SendSmsResult> {
		if (!isPhoneAllowedByStagingWhitelist(input.to)) {
			return {
				providerId: '',
				status: 'FAILED',
				error: 'Recipient blocked by staging SMS whitelist.',
			};
		}

		const res = await fetch(`${this.baseUrl}/v1/sms/send`, {
			method: 'POST',
			headers: {
				'X-API-Key': this.apiKey,
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({
				to: input.to,
				message: input.body,
				senderId: input.senderId || this.defaultSenderId,
			}),
		});

		const json = (await res.json()) as {
			id?: string;
			message_id?: string;
			status?: string;
			message?: string;
			error?: string | { code?: string; message?: string };
			data?: { id?: string; message_id?: string };
		};

		if (!res.ok) {
			const errorText =
				typeof json.error === 'string'
					? json.error
					: json.error?.message || json.message || `AgooSMS HTTP ${res.status}`;
			return {
				providerId: '',
				status: 'FAILED',
				error: errorText,
			};
		}

		const providerId =
			json.id ||
			json.message_id ||
			json.data?.id ||
			json.data?.message_id ||
			`agoo_${Date.now()}`;

		return {
			providerId,
			status: 'SENT',
		};
	}

	verifyDeliveryWebhook(
		rawBody: Buffer,
		headers: Record<string, string | string[] | undefined>,
	): VerifiedSmsWebhook {
		const signature =
			getHeaderValue(headers, 'x-agoosms-signature') ||
			getHeaderValue(headers, 'x-webhook-signature');
		if (!signature) {
			throw new ApiError(
				401,
				ERROR_CODES.UNAUTHORIZED,
				'Missing AgooSMS webhook signature.',
			);
		}

		const expected = signAgooSmsWebhook(rawBody, this.webhookSecret);
		const sigBuf = Buffer.from(signature, 'utf8');
		const expBuf = Buffer.from(expected, 'utf8');
		if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
			throw new ApiError(
				401,
				ERROR_CODES.UNAUTHORIZED,
				'Invalid AgooSMS webhook signature.',
			);
		}

		let parsed: Record<string, unknown>;
		try {
			parsed = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
		} catch {
			throw new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				'Invalid AgooSMS webhook JSON payload.',
			);
		}

		const providerId =
			typeof parsed.id === 'string'
				? parsed.id
				: typeof parsed.message_id === 'string'
					? parsed.message_id
					: '';
		const rawStatus =
			typeof parsed.status === 'string' ? parsed.status.toUpperCase() : '';

		if (!providerId) {
			throw new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				'Missing message ID in AgooSMS webhook payload.',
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
