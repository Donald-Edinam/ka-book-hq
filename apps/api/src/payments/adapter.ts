import type { MomoNetwork } from '@ka-book/shared';
import type { MomoNameCheckResult } from '@/payments/nameCheck';

export type PaymentProviderName = 'mock' | 'paystack' | 'hubtel';
export type GatewayPaymentStatus = 'PENDING' | 'SUCCESS' | 'FAILED' | 'EXPIRED';

export interface CreateChargeInput {
	/** Internal Ka Book payment reference (unique). */
	reference: string;
	/** Positive integer pesewas (GH₵ 1 = 100). */
	amountPesewas: number;
	/** Customer E.164 phone number (+233...). */
	customerPhone: string;
	/** Mobile Money network. */
	momoNetwork: MomoNetwork;
	/** Shop display name for customer prompt context. */
	shopName: string;
	/** Optional callback URL for provider notifications. */
	callbackUrl?: string;
}

export interface CreateChargeResult {
	providerRef: string;
	status: GatewayPaymentStatus;
	instructions: string;
	rawResponse?: Record<string, unknown>;
}

export interface VerifiedPaymentWebhook {
	providerRef: string;
	status: Extract<GatewayPaymentStatus, 'SUCCESS' | 'FAILED' | 'EXPIRED'>;
	/** Amount in integer pesewas reported by the provider (must equal stored Payment.amount). */
	amountPesewas: number;
	currency: string;
	rawEvent: Record<string, unknown>;
}

export interface PaymentStatusCheckResult {
	providerRef: string;
	status: GatewayPaymentStatus;
	amountPesewas: number | null;
	rawResponse?: Record<string, unknown>;
}

export interface PaymentAdapter {
	readonly providerName: PaymentProviderName;
	createCharge(input: CreateChargeInput): Promise<CreateChargeResult>;
	verifyWebhook(
		rawBody: Buffer,
		headers: Record<string, string | string[] | undefined>,
	): VerifiedPaymentWebhook;
	getStatus(providerRef: string): Promise<PaymentStatusCheckResult>;
	checkMomoName(
		phone: string,
		network: MomoNetwork,
	): Promise<MomoNameCheckResult>;
}

const LIVE_KEY_PATTERNS: RegExp[] = [
	/^sk_live_/i,
	/^pk_live_/i,
	/^live_/i,
	/^hubtel_live_/i,
];

const PAYMENT_SECRET_ENV_KEYS = [
	'PAYSTACK_SECRET_KEY',
	'PAYSTACK_PUBLIC_KEY',
	'PAYMENT_SECRET_KEY',
	'PAYMENT_API_KEY',
	'HUBTEL_API_KEY',
	'HUBTEL_API_SECRET',
] as const;

/**
 * Hard-fails on startup or adapter selection if live real-money payment credentials
 * or live mode flags are detected in ANY environment.
 * Ka Book uses sandbox/test payments only this semester.
 */
export function assertSandboxPaymentCredentials(
	env: Record<string, string | undefined> = process.env,
): void {
	const modeFlags = [env.PAYMENT_MODE, env.HUBTEL_ENV, env.PAYSTACK_ENV];
	for (const flag of modeFlags) {
		if (flag && flag.trim().toLowerCase() === 'live') {
			throw new Error(
				'FATAL: Live payment mode is prohibited in Ka Book. Use sandbox/test credentials only.',
			);
		}
	}

	for (const key of PAYMENT_SECRET_ENV_KEYS) {
		const value = env[key]?.trim();
		if (!value) continue;
		if (LIVE_KEY_PATTERNS.some((pattern) => pattern.test(value))) {
			throw new Error(
				`FATAL: Live payment credential detected in ${key}. Ka Book strictly prohibits live keys.`,
			);
		}
	}
}

export function getHeaderValue(
	headers: Record<string, string | string[] | undefined>,
	name: string,
): string | null {
	const target = name.toLowerCase();
	for (const [k, v] of Object.entries(headers)) {
		if (k.toLowerCase() === target) {
			if (Array.isArray(v)) return v[0] ?? null;
			return typeof v === 'string' ? v : null;
		}
	}
	return null;
}
