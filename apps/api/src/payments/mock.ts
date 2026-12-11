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

export const MOCK_PAYMENT_SIGNATURE_HEADER = 'x-kabook-mock-signature';

function getMockWebhookSecret(): string {
	return (
		process.env.PAYMENT_WEBHOOK_SECRET ||
		'ka-book-dev-mock-payment-webhook-secret'
	);
}

export function signMockPaymentWebhook(
	rawBody: Buffer | string,
	secret: string = getMockWebhookSecret(),
): string {
	return createHmac('sha256', secret).update(rawBody).digest('hex');
}

interface MockChargeState {
	providerRef: string;
	amountPesewas: number;
	status: GatewayPaymentStatus;
}

export class MockPaymentAdapter implements PaymentAdapter {
	readonly providerName = 'mock' as const;
	private readonly charges = new Map<string, MockChargeState>();

	setChargeStatus(providerRef: string, status: GatewayPaymentStatus): void {
		const existing = this.charges.get(providerRef);
		if (existing) {
			existing.status = status;
		} else {
			this.charges.set(providerRef, {
				providerRef,
				amountPesewas: 0,
				status,
			});
		}
	}

	async createCharge(input: CreateChargeInput): Promise<CreateChargeResult> {
		assertIntegerPesewas(input.amountPesewas, 'amountPesewas');
		const providerRef = `mock_momo_${input.reference}`;
		this.charges.set(providerRef, {
			providerRef,
			amountPesewas: input.amountPesewas,
			status: 'PENDING',
		});

		return {
			providerRef,
			status: 'PENDING',
			instructions: 'Check your phone and enter your MoMo PIN to approve.',
			rawResponse: {
				mock: true,
				network: input.momoNetwork,
				reference: input.reference,
			},
		};
	}

	verifyWebhook(
		rawBody: Buffer,
		headers: Record<string, string | string[] | undefined>,
	): VerifiedPaymentWebhook {
		const signature = getHeaderValue(headers, MOCK_PAYMENT_SIGNATURE_HEADER);
		if (!signature) {
			throw new ApiError(
				401,
				ERROR_CODES.UNAUTHORIZED,
				'Missing payment webhook signature.',
			);
		}

		const expected = signMockPaymentWebhook(rawBody);
		const sigBuf = Buffer.from(signature, 'utf8');
		const expBuf = Buffer.from(expected, 'utf8');
		if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
			throw new ApiError(
				401,
				ERROR_CODES.UNAUTHORIZED,
				'Invalid payment webhook signature.',
			);
		}

		let parsed: Record<string, unknown>;
		try {
			parsed = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
		} catch {
			throw new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				'Invalid payment webhook JSON payload.',
			);
		}

		const providerRef =
			typeof parsed.providerRef === 'string' ? parsed.providerRef : '';
		const status = parsed.status;
		const amountPesewas = parsed.amountPesewas;
		const currency =
			typeof parsed.currency === 'string' ? parsed.currency : 'GHS';

		if (
			!providerRef ||
			(status !== 'SUCCESS' && status !== 'FAILED' && status !== 'EXPIRED') ||
			typeof amountPesewas !== 'number' ||
			!Number.isSafeInteger(amountPesewas) ||
			amountPesewas <= 0
		) {
			throw new ApiError(
				400,
				ERROR_CODES.VALIDATION_ERROR,
				'Malformed payment webhook payload.',
			);
		}

		this.setChargeStatus(providerRef, status);

		return {
			providerRef,
			status,
			amountPesewas,
			currency,
			rawEvent: parsed,
		};
	}

	async getStatus(providerRef: string): Promise<PaymentStatusCheckResult> {
		const found = this.charges.get(providerRef);
		return {
			providerRef,
			status: found?.status ?? 'PENDING',
			amountPesewas: found ? found.amountPesewas : null,
			rawResponse: { mock: true },
		};
	}

	async checkMomoName(
		phone: string,
		network: MomoNetwork,
	): Promise<MomoNameCheckResult> {
		const last4 = phone.slice(-4);
		return {
			verified: true,
			accountName: `Ka Book Merchant (${network} ${last4})`,
			momoNumber: phone,
			momoNetwork: network,
			source: 'mock',
		};
	}
}
