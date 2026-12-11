import { assertIntegerPesewas, formatGhs } from '@ka-book/shared';

export const MAX_SMS_LENGTH = 160;
export const QUIET_HOURS_START_UTC = 20; // 20:00 GMT
export const QUIET_HOURS_END_UTC = 7; // 07:00 GMT

function formatCompactGhs(pesewas: number): string {
	assertIntegerPesewas(pesewas, 'pesewas');
	return formatGhs(Math.max(0, pesewas)).replace('GH₵ ', 'GH₵');
}

/**
 * Fits `{shop}: {suffix}` strictly within 160 characters by truncating only
 * the shop name if needed so monetary amounts and portal links remain intact.
 */
function formatShopPrefixedSms(shopName: string, suffix: string): string {
	const cleanShop = shopName.trim() || 'Ka Book';
	const full = `${cleanShop}: ${suffix}`;
	if (full.length <= MAX_SMS_LENGTH) {
		return full;
	}

	const overhead = `: ${suffix}`.length;
	const maxShopLen = Math.max(4, MAX_SMS_LENGTH - overhead);
	if (cleanShop.length > maxShopLen) {
		const truncated = `${cleanShop.slice(0, Math.max(1, maxShopLen - 3)).trimEnd()}...`;
		return `${truncated}: ${suffix}`.slice(0, MAX_SMS_LENGTH);
	}

	return full.slice(0, MAX_SMS_LENGTH);
}

/**
 * Computes `sendAfter` for REMINDER SMS respecting Ghana quiet hours (20:00-07:00 GMT).
 * OTP codes and transaction receipts are NEVER delayed and must pass `now` directly.
 */
export function computeReminderSendAfter(now: Date = new Date()): Date {
	const hour = now.getUTCHours();

	if (hour >= QUIET_HOURS_START_UTC) {
		return new Date(
			Date.UTC(
				now.getUTCFullYear(),
				now.getUTCMonth(),
				now.getUTCDate() + 1,
				QUIET_HOURS_END_UTC,
				0,
				0,
				0,
			),
		);
	}

	if (hour < QUIET_HOURS_END_UTC) {
		return new Date(
			Date.UTC(
				now.getUTCFullYear(),
				now.getUTCMonth(),
				now.getUTCDate(),
				QUIET_HOURS_END_UTC,
				0,
				0,
				0,
			),
		);
	}

	return now;
}

export function otpTemplate(code: string): string {
	return `Your Ka Book code is ${code}. It expires in 10 minutes. Do not share it.`;
}

export function creditReceiptTemplate(params: {
	shopName: string;
	amountPesewas: number;
	balancePesewas: number;
	portalUrl?: string;
}): string {
	const amount = formatCompactGhs(params.amountPesewas);
	const balance = formatCompactGhs(params.balancePesewas);
	const link = params.portalUrl ? ` ${params.portalUrl.trim()}` : '';
	return formatShopPrefixedSms(
		params.shopName,
		`${amount} added to your book. You now owe ${balance}.${link}`,
	);
}

export function paymentReceiptTemplate(params: {
	shopName: string;
	amountPesewas: number;
	balancePesewas: number;
	portalUrl?: string;
}): string {
	const amount = formatCompactGhs(params.amountPesewas);
	const balance = formatCompactGhs(params.balancePesewas);
	const link = params.portalUrl ? ` ${params.portalUrl.trim()}` : '';
	return formatShopPrefixedSms(
		params.shopName,
		`thank you, ${amount} received. You now owe ${balance}.${link}`,
	);
}

export function reminderTemplate(params: {
	shopName: string;
	balancePesewas: number;
	portalUrl?: string;
}): string {
	const balance = formatCompactGhs(params.balancePesewas);
	const linkPart = params.portalUrl
		? ` Pay by MoMo here: ${params.portalUrl.trim()}`
		: '';
	return formatShopPrefixedSms(
		params.shopName,
		`a friendly reminder, you owe ${balance}.${linkPart}`,
	);
}

export function orderUpdateTemplate(params: {
	shopName: string;
	totalPesewas: number;
	decision: 'accepted' | 'declined';
	portalUrl?: string;
}): string {
	const total = formatCompactGhs(params.totalPesewas);
	const link = params.portalUrl ? ` ${params.portalUrl.trim()}` : '';
	return formatShopPrefixedSms(
		params.shopName,
		`your order of ${total} was ${params.decision}.${link}`,
	);
}

/**
 * Twi template column stubbed for future release once a fluent Twi speaker
 * verifies proper orthography (ɛ, ɔ) and <= 160 char GSM-7/UCS-2 length.
 */
export const TWI_TEMPLATE_STUBS = {
	OTP: 'TO_VERIFY: Wo Ka Book koodu ne {code}.',
	CREDIT_RECEIPT: 'TO_VERIFY: {shop}: Yɛde GH₵{amount} aka wo ka ho.',
	PAYMENT_RECEIPT: 'TO_VERIFY: {shop}: Medaase, yɛanya GH₵{amount}.',
	REMINDER: 'TO_VERIFY: {shop}: Nkaeɛ, wo ka yɛ GH₵{balance}.',
	ORDER_UPDATE: 'TO_VERIFY: {shop}: Wo adekyɛdeɛ GH₵{total} no {status}.',
} as const;
