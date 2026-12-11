export type SmsProviderName = 'mock' | 'agoosms' | 'arkesel' | 'hubtel';

export interface SendSmsInput {
	/** Recipient phone in E.164 format (+233...). */
	to: string;
	/** Message body (<= 160 chars for single-segment Ghana SMS). */
	body: string;
	/** Registered sender ID (defaults to KaBook). */
	senderId?: string;
}

export interface SendSmsResult {
	providerId: string;
	status: 'SENT' | 'QUEUED' | 'FAILED';
	error?: string;
}

export interface VerifiedSmsWebhook {
	providerId: string;
	status: 'DELIVERED' | 'UNDELIVERED';
	rawEvent: Record<string, unknown>;
}

export interface SmsAdapter {
	readonly providerName: SmsProviderName;
	send(input: SendSmsInput): Promise<SendSmsResult>;
	verifyDeliveryWebhook(
		rawBody: Buffer,
		headers: Record<string, string | string[] | undefined>,
	): VerifiedSmsWebhook;
}

/**
 * Enforces staging recipient whitelist so staging never accidentally sends real SMS
 * to shop customers. When APP_ENV=staging or SMS_WHITELIST_PHONES is set, only
 * whitelisted E.164 phone numbers are allowed through.
 */
export function isPhoneAllowedByStagingWhitelist(
	toPhone: string,
	env: Record<string, string | undefined> = process.env,
): boolean {
	const rawList = env.SMS_WHITELIST_PHONES?.trim();
	const isStaging = env.APP_ENV?.trim().toLowerCase() === 'staging';

	if (!isStaging && !rawList) {
		return true;
	}

	if (!rawList) {
		// In staging with no whitelist configured, block all outbound SMS by default
		return false;
	}

	const allowed = new Set(
		rawList
			.split(',')
			.map((item) => item.trim())
			.filter(Boolean),
	);
	return allowed.has(toPhone);
}
