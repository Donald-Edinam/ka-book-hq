import { describe, expect, it } from 'vitest';
import {
	assertSandboxPaymentCredentials,
	createPaymentAdapterFromEnv,
	MOCK_PAYMENT_SIGNATURE_HEADER,
	MockPaymentAdapter,
	PaystackSandboxAdapter,
	signMockPaymentWebhook,
	signPaystackWebhook,
} from '@/payments';

describe('Payment adapters & sandbox safety guard (M30)', () => {
	it('throws immediately on live payment keys or live mode flags in ANY environment', () => {
		expect(() =>
			assertSandboxPaymentCredentials({
				PAYSTACK_SECRET_KEY: 'sk_live_1234567890',
			}),
		).toThrow(/Live payment credential/);

		expect(() =>
			assertSandboxPaymentCredentials({
				PAYSTACK_PUBLIC_KEY: 'pk_live_abcdef',
			}),
		).toThrow(/Live payment credential/);

		expect(() =>
			assertSandboxPaymentCredentials({
				PAYMENT_MODE: 'live',
			}),
		).toThrow(/Live payment mode is prohibited/);

		expect(() =>
			assertSandboxPaymentCredentials({
				HUBTEL_ENV: 'LIVE',
			}),
		).toThrow(/Live payment mode is prohibited/);

		// Sandbox / test credentials pass cleanly
		expect(() =>
			assertSandboxPaymentCredentials({
				PAYMENT_PROVIDER: 'paystack',
				PAYMENT_MODE: 'sandbox',
				PAYSTACK_SECRET_KEY: 'sk_test_sandbox_only_key',
			}),
		).not.toThrow();
	});

	it('PaystackSandboxAdapter rejects non-sk_test_ keys and verifies HMAC-SHA512 webhooks', () => {
		expect(() => new PaystackSandboxAdapter('sk_live_danger')).toThrow(
			/sk_test_/,
		);

		const secret = 'sk_test_ka_book_unit_test_secret';
		const adapter = new PaystackSandboxAdapter(secret);
		const rawBody = Buffer.from(
			JSON.stringify({
				event: 'charge.success',
				data: {
					reference: 'kb_ref_001',
					amount: 12500,
					currency: 'GHS',
					status: 'success',
				},
			}),
			'utf8',
		);

		const validSig = signPaystackWebhook(rawBody, secret);
		const verified = adapter.verifyWebhook(rawBody, {
			'x-paystack-signature': validSig,
		});
		expect(verified).toMatchObject({
			providerRef: 'kb_ref_001',
			status: 'SUCCESS',
			amountPesewas: 12500,
			currency: 'GHS',
		});

		// Tampered body or invalid signature must throw 401
		expect(() =>
			adapter.verifyWebhook(Buffer.from('{"tampered":true}'), {
				'x-paystack-signature': validSig,
			}),
		).toThrow(/Invalid Paystack webhook signature/);

		expect(() => adapter.verifyWebhook(rawBody, {})).toThrow(
			/Missing x-paystack-signature/,
		);
	});

	it('MockPaymentAdapter supports createCharge, getStatus, checkMomoName, and signed webhooks', async () => {
		const adapter = new MockPaymentAdapter();

		const charge = await adapter.createCharge({
			reference: 'ref_abc',
			amountPesewas: 5000,
			customerPhone: '+233241234567',
			momoNetwork: 'MTN',
			shopName: "Auntie Ama's Shop",
		});
		expect(charge.providerRef).toBe('mock_momo_ref_abc');
		expect(charge.status).toBe('PENDING');

		const initialStatus = await adapter.getStatus(charge.providerRef);
		expect(initialStatus.status).toBe('PENDING');

		const rawBody = Buffer.from(
			JSON.stringify({
				providerRef: charge.providerRef,
				status: 'SUCCESS',
				amountPesewas: 5000,
				currency: 'GHS',
			}),
			'utf8',
		);
		const verified = adapter.verifyWebhook(rawBody, {
			[MOCK_PAYMENT_SIGNATURE_HEADER]: signMockPaymentWebhook(rawBody),
		});
		expect(verified.status).toBe('SUCCESS');

		const afterStatus = await adapter.getStatus(charge.providerRef);
		expect(afterStatus.status).toBe('SUCCESS');

		const nameCheck = await adapter.checkMomoName('+233241234567', 'MTN');
		expect(nameCheck.verified).toBe(true);
	});

	it('factory selects Mock in test/local and PaystackSandbox when configured with sk_test_', () => {
		const mock = createPaymentAdapterFromEnv({ NODE_ENV: 'test' });
		expect(mock.providerName).toBe('mock');

		const paystack = createPaymentAdapterFromEnv({
			NODE_ENV: 'development',
			PAYMENT_PROVIDER: 'paystack',
			PAYSTACK_SECRET_KEY: 'sk_test_123',
		});
		expect(paystack.providerName).toBe('paystack');
	});
});
