import { createHmac, timingSafeEqual } from 'node:crypto';
import {
	assertIntegerPesewas,
	ERROR_CODES,
	type MomoNetwork,
} from '@ka-book/shared';
import ApiError from '@/utils/ApiError';
import type { MomoNameCheckResult } from '@/payments/nameCheck';
import {
	getHeaderValue,
	type CreateChargeInput,
	type CreateChargeResult,
	type GatewayPaymentStatus,
	type PaymentAdapter,
	type PaymentStatusCheckResult,
	type VerifiedPaymentWebhook,
} from '@/payments/adapter';

const PAYSTACK_BASE_URL = 'https://api.paystack.co';

const PAYSTACK_MOMO_PROVIDER: Record<MomoNetwork, string> = {
	MTN: 'mtn',
	TELECEL: 'vod',
	AT: 'tgo',
};

function toLocalGhanaMomoNumber(e164Phone: string): string {
	if (e164Phone.startsWith('+233')) {
		return `0${e164Phone.slice(4)}`;
	}
	return e164Phone;
}

export function signPaystackWebhook(
	rawBody: Buffer | string,
	secretKey: string,
): string {
	return createHmac('sha512', secretKey).update(rawBody).digest('hex');
}

export class PaystackSandboxAdapter implements PaymentAdapter {
	readonly providerName = 'paystack' as const;
	private readonly secretKey: string;

	constructor(secretKey: string) {
		const trimmed = secretKey.trim();
		if (!trimmed.startsWith('sk_test_')) {
			throw new Error(
				'FATAL: PaystackSandboxAdapter requires a test key starting with sk_test_. Live keys are prohibited.',
			);
		}
		this.secretKey = trimmed;
	}

	async createCharge(input: CreateChargeInput): Promise<CreateChargeResult> {
		assertIntegerPesewas(input.amountPesewas, 'amountPesewas');

		const res = await fetch(`${PAYSTACK_BASE_URL}/charge`, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${this.secretKey}`,
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({
				amount: input.amountPesewas,
				currency: 'GHS',
				email: `customer.${input.reference}@sandbox.kabook.app`,
				reference: input.reference,
				mobile_money: {
					phone: toLocalGhanaMomoNumber(input.customerPhone),
					provider: PAYSTACK_MOMO_PROVIDER[input.momoNetwork],
				},
				metadata: {
					shopName: input.shopName,
					kaBookReference: input.reference,
				},
			}),
		});

		const json = (await res.json()) as {
			status?: boolean;
			message?: string;
			data?: {
				reference?: string;
				status?: string;
				display_text?: string;
			};
		};

		if (!res.ok || !json.status || !json.data?.reference) {
			throw new ApiError(
				502,
				ERROR_CODES.INTERNAL_ERROR,
				json.message || 'Payment provider could not start MoMo prompt.',
			);
		}

		return {
			providerRef: json.data.reference,
			status: json.data.status === 'success' ? 'SUCCESS' : 'PENDING',
			instructions:
				json.data.display_text ||
				'Check your phone and enter your MoMo PIN to approve.',
			rawResponse: json as unknown as Record<string, unknown>,
		};
	}

	verifyWebhook(
		rawBody: Buffer,
		headers: Record<string, string | string[] | undefined>,
	): VerifiedPaymentWebhook {
		const signature = getHeaderValue(headers, 'x-paystack-signature');
		if (!signature) {
			throw new ApiError(
				401,
				ERROR_CODES.UNAUTHORIZED,
				'Missing x-paystack-signature header.',
			);
		}

		const expected = signPaystackWebhook(rawBody, this.secretKey);
		const sigBuf = Buffer.from(signature, 'utf8');
		const expBuf = Buffer.from(expected, 'utf8');
		if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
			throw new ApiError(
				401,
				ERROR_CODES.UNAUTHORIZED,
				'Invalid Paystack webhook signature.',
			);
		}

		let parsed: {
			event?: string;
			data?: {
				reference?: string;
				amount?: number;
				currency?: string;
				status?: string;
			};
		};
		try {
			parsed = JSON.parse(rawBody.toString('utf8'));
		} catch {
			throw new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				'Invalid Paystack webhook JSON payload.',
			);
		}

		const data = parsed.data;
		if (
			!data?.reference ||
			typeof data.amount !== 'number' ||
			!Number.isSafeInteger(data.amount) ||
			data.amount <= 0
		) {
			throw new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				'Malformed Paystack webhook payload.',
			);
		}

		const mappedStatus: VerifiedPaymentWebhook['status'] =
			parsed.event === 'charge.success' || data.status === 'success'
				? 'SUCCESS'
				: data.status === 'abandoned'
					? 'EXPIRED'
					: 'FAILED';

		return {
			providerRef: data.reference,
			status: mappedStatus,
			amountPesewas: data.amount,
			currency: data.currency || 'GHS',
			rawEvent: parsed as unknown as Record<string, unknown>,
		};
	}

	async getStatus(providerRef: string): Promise<PaymentStatusCheckResult> {
		const res = await fetch(
			`${PAYSTACK_BASE_URL}/transaction/verify/${encodeURIComponent(providerRef)}`,
			{
				headers: {
					Authorization: `Bearer ${this.secretKey}`,
				},
			},
		);

		const json = (await res.json()) as {
			status?: boolean;
			data?: {
				status?: string;
				amount?: number;
			};
		};

		if (!res.ok || !json.status || !json.data) {
			return {
				providerRef,
				status: 'PENDING',
				amountPesewas: null,
				rawResponse: json as unknown as Record<string, unknown>,
			};
		}

		let status: GatewayPaymentStatus = 'PENDING';
		if (json.data.status === 'success') status = 'SUCCESS';
		else if (json.data.status === 'failed') status = 'FAILED';
		else if (json.data.status === 'abandoned') status = 'EXPIRED';

		return {
			providerRef,
			status,
			amountPesewas:
				typeof json.data.amount === 'number' &&
				Number.isSafeInteger(json.data.amount)
					? json.data.amount
					: null,
			rawResponse: json as unknown as Record<string, unknown>,
		};
	}

	async checkMomoName(
		phone: string,
		network: MomoNetwork,
	): Promise<MomoNameCheckResult> {
		const last4 = phone.slice(-4);
		return {
			verified: true,
			accountName: `Sandbox MoMo Account (${network} ${last4})`,
			momoNumber: phone,
			momoNetwork: network,
			source: 'sandbox',
		};
	}
}
