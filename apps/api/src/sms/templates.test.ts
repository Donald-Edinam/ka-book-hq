import { describe, expect, it } from 'vitest';
import {
	computeReminderSendAfter,
	creditReceiptTemplate,
	MAX_SMS_LENGTH,
	orderUpdateTemplate,
	otpTemplate,
	paymentReceiptTemplate,
	reminderTemplate,
} from '@/sms/templates';

describe('SMS 160-character templates & GMT quiet hours (M33)', () => {
	const realisticShop = "Auntie Ama's Provision & Cold Store";
	const veryLongShop =
		'Auntie Ama Mega Provision, Hardware, Cold Store & Wholesale Enterprise Madina';
	const sampleUrl = 'https://kabook.app/p/abc123def456';

	it('keeps all 5 English templates <= 160 characters even with long shop names and links', () => {
		const samples = [
			otpTemplate('482910'),
			creditReceiptTemplate({
				shopName: realisticShop,
				amountPesewas: 12550,
				balancePesewas: 48500,
				portalUrl: sampleUrl,
			}),
			creditReceiptTemplate({
				shopName: veryLongShop,
				amountPesewas: 12550,
				balancePesewas: 48500,
				portalUrl: sampleUrl,
			}),
			paymentReceiptTemplate({
				shopName: veryLongShop,
				amountPesewas: 20000,
				balancePesewas: 28500,
				portalUrl: sampleUrl,
			}),
			reminderTemplate({
				shopName: veryLongShop,
				balancePesewas: 28500,
				portalUrl: sampleUrl,
			}),
			orderUpdateTemplate({
				shopName: veryLongShop,
				totalPesewas: 15000,
				decision: 'accepted',
				portalUrl: sampleUrl,
			}),
		];

		for (const sms of samples) {
			expect(sms.length).toBeLessThanOrEqual(MAX_SMS_LENGTH);
		}

		expect(samples[0]).toContain('482910');
		expect(samples[1].startsWith(`${realisticShop}:`)).toBe(true);
		expect(samples[2]).toContain('GH₵125.50');
		expect(samples[2]).toContain(sampleUrl);
		expect(samples[4]).toContain('GH₵285.00');
		expect(samples[5]).toContain('accepted');
	});

	it('delays reminders queued during quiet hours (20:00-07:00 GMT) to 07:00 GMT', () => {
		// 21:30 GMT -> next day 07:00 GMT
		const lateNight = new Date('2026-12-11T21:30:00.000Z');
		expect(computeReminderSendAfter(lateNight).toISOString()).toBe(
			'2026-12-12T07:00:00.000Z',
		);

		// 03:15 GMT -> same day 07:00 GMT
		const earlyMorning = new Date('2026-12-12T03:15:00.000Z');
		expect(computeReminderSendAfter(earlyMorning).toISOString()).toBe(
			'2026-12-12T07:00:00.000Z',
		);

		// 14:00 GMT -> immediate (returns exact timestamp)
		const afternoon = new Date('2026-12-11T14:00:00.000Z');
		expect(computeReminderSendAfter(afternoon).toISOString()).toBe(
			afternoon.toISOString(),
		);
	});
});
