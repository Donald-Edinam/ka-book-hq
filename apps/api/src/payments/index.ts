import {
	assertSandboxPaymentCredentials,
	type PaymentAdapter,
} from '@/payments/adapter';
import { MockPaymentAdapter } from '@/payments/mock';
import { PaystackSandboxAdapter } from '@/payments/paystack';

export * from '@/payments/adapter';
export * from '@/payments/mock';
export * from '@/payments/paystack';
export * from '@/payments/nameCheck';

let activePaymentAdapter: PaymentAdapter | null = null;

export function createPaymentAdapterFromEnv(
	env: Record<string, string | undefined> = process.env,
): PaymentAdapter {
	assertSandboxPaymentCredentials(env);

	const provider = (env.PAYMENT_PROVIDER || 'mock').trim().toLowerCase();
	if (env.NODE_ENV === 'test' || provider === 'mock') {
		return new MockPaymentAdapter();
	}

	if (provider === 'paystack') {
		const secretKey = env.PAYSTACK_SECRET_KEY;
		if (!secretKey) {
			throw new Error(
				'PAYSTACK_SECRET_KEY (sk_test_...) is required when PAYMENT_PROVIDER=paystack.',
			);
		}
		return new PaystackSandboxAdapter(secretKey);
	}

	throw new Error(`Unsupported PAYMENT_PROVIDER: ${provider}`);
}

export function getPaymentAdapter(): PaymentAdapter {
	if (!activePaymentAdapter) {
		activePaymentAdapter = createPaymentAdapterFromEnv();
	}
	return activePaymentAdapter;
}

export function setPaymentAdapter(adapter: PaymentAdapter): void {
	activePaymentAdapter = adapter;
}

export function resetPaymentAdapter(): void {
	activePaymentAdapter = null;
}
