import type { SmsAdapter } from '@/sms/adapter';
import { AgooSmsAdapter } from '@/sms/agoosms';
import { ArkeselSmsAdapter } from '@/sms/arkesel';
import { MockSmsAdapter } from '@/sms/mock';

export * from '@/sms/adapter';
export * from '@/sms/agoosms';
export * from '@/sms/mock';
export * from '@/sms/arkesel';
export * from '@/sms/templates';

let activeSmsAdapter: SmsAdapter | null = null;

export function createSmsAdapterFromEnv(
	env: Record<string, string | undefined> = process.env,
): SmsAdapter {
	const provider = (env.SMS_PROVIDER || 'mock').trim().toLowerCase();
	if (env.NODE_ENV === 'test' || provider === 'mock') {
		return new MockSmsAdapter();
	}

	if (provider === 'agoosms') {
		const apiKey = env.AGOOSMS_API_KEY;
		if (!apiKey) {
			throw new Error(
				'AGOOSMS_API_KEY is required when SMS_PROVIDER=agoosms.',
			);
		}
		return new AgooSmsAdapter({
			apiKey,
			webhookSecret: env.SMS_WEBHOOK_SECRET,
			defaultSenderId: env.SMS_SENDER_ID,
			baseUrl: env.AGOOSMS_BASE_URL,
		});
	}

	if (provider === 'arkesel') {
		const apiKey = env.ARKESEL_API_KEY;
		const webhookSecret = env.SMS_WEBHOOK_SECRET;
		if (!apiKey || !webhookSecret) {
			throw new Error(
				'ARKESEL_API_KEY and SMS_WEBHOOK_SECRET are required when SMS_PROVIDER=arkesel.',
			);
		}
		return new ArkeselSmsAdapter({
			apiKey,
			webhookSecret,
			defaultSenderId: env.SMS_SENDER_ID,
		});
	}

	throw new Error(`Unsupported SMS_PROVIDER: ${provider}`);
}

export function getSmsAdapter(): SmsAdapter {
	if (!activeSmsAdapter) {
		activeSmsAdapter = createSmsAdapterFromEnv();
	}
	return activeSmsAdapter;
}

export function setSmsAdapter(adapter: SmsAdapter): void {
	activeSmsAdapter = adapter;
}

export function resetSmsAdapter(): void {
	activeSmsAdapter = null;
}
