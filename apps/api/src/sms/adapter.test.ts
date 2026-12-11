import { afterEach, describe, expect, it } from 'vitest';
import {
	AgooSmsAdapter,
	createSmsAdapterFromEnv,
	isPhoneAllowedByStagingWhitelist,
	MOCK_SMS_SIGNATURE_HEADER,
	MockSmsAdapter,
	signAgooSmsWebhook,
	signMockSmsWebhook,
} from '@/sms';

describe('SMS adapters & staging whitelist guard (M30)', () => {
	const originalAppEnv = process.env.APP_ENV;
	const originalWhitelist = process.env.SMS_WHITELIST_PHONES;

	afterEach(() => {
		if (originalAppEnv === undefined) delete process.env.APP_ENV;
		else process.env.APP_ENV = originalAppEnv;

		if (originalWhitelist === undefined) delete process.env.SMS_WHITELIST_PHONES;
		else process.env.SMS_WHITELIST_PHONES = originalWhitelist;
	});

	it('enforces staging SMS whitelist when APP_ENV=staging', () => {
		expect(
			isPhoneAllowedByStagingWhitelist('+233241234567', {
				APP_ENV: 'staging',
				SMS_WHITELIST_PHONES: '+233241234567,+233550000001',
			}),
		).toBe(true);

		expect(
			isPhoneAllowedByStagingWhitelist('+233249999999', {
				APP_ENV: 'staging',
				SMS_WHITELIST_PHONES: '+233241234567',
			}),
		).toBe(false);

		// Staging with no whitelist blocks everyone by default
		expect(
			isPhoneAllowedByStagingWhitelist('+233241234567', {
				APP_ENV: 'staging',
			}),
		).toBe(false);
	});

	it('MockSmsAdapter sends messages and verifies signed delivery webhooks', async () => {
		const adapter = new MockSmsAdapter();
		const res = await adapter.send({
			to: '+233241234567',
			body: 'Ka Book test receipt',
		});

		expect(res.status).toBe('SENT');
		expect(adapter.sentMessages).toHaveLength(1);

		const rawBody = Buffer.from(
			JSON.stringify({
				providerId: res.providerId,
				status: 'DELIVERED',
			}),
			'utf8',
		);

		const verified = adapter.verifyDeliveryWebhook(rawBody, {
			[MOCK_SMS_SIGNATURE_HEADER]: signMockSmsWebhook(rawBody),
		});
		expect(verified).toMatchObject({
			providerId: res.providerId,
			status: 'DELIVERED',
		});

		expect(() =>
			adapter.verifyDeliveryWebhook(rawBody, {
				[MOCK_SMS_SIGNATURE_HEADER]: 'bad-signature',
			}),
		).toThrow(/Invalid SMS webhook signature/);
	});

	it('factory selects mock in test and AgooSMS / Arkesel when configured', () => {
		const mock = createSmsAdapterFromEnv({ NODE_ENV: 'test' });
		expect(mock.providerName).toBe('mock');

		const agoosms = createSmsAdapterFromEnv({
			NODE_ENV: 'development',
			SMS_PROVIDER: 'agoosms',
			AGOOSMS_API_KEY: 'agoo_test_key',
			SMS_WEBHOOK_SECRET: 'agoo_webhook_secret',
		});
		expect(agoosms.providerName).toBe('agoosms');

		const arkesel = createSmsAdapterFromEnv({
			NODE_ENV: 'development',
			SMS_PROVIDER: 'arkesel',
			ARKESEL_API_KEY: 'ark_test_key',
			SMS_WEBHOOK_SECRET: 'ark_webhook_secret',
		});
		expect(arkesel.providerName).toBe('arkesel');
	});

	it('AgooSmsAdapter verifies signed delivery webhooks and rejects invalid signatures', () => {
		const adapter = new AgooSmsAdapter({
			apiKey: 'agoo_test_key',
			webhookSecret: 'agoo_wh_secret',
		});
		const rawBody = Buffer.from(
			JSON.stringify({ message_id: 'agoo_msg_1', status: 'DELIVERED' }),
			'utf8',
		);

		const verified = adapter.verifyDeliveryWebhook(rawBody, {
			'x-agoosms-signature': signAgooSmsWebhook(rawBody, 'agoo_wh_secret'),
		});
		expect(verified).toMatchObject({
			providerId: 'agoo_msg_1',
			status: 'DELIVERED',
		});

		expect(() =>
			adapter.verifyDeliveryWebhook(rawBody, {
				'x-agoosms-signature': 'wrong',
			}),
		).toThrow(/Invalid AgooSMS webhook signature/);
	});
});
