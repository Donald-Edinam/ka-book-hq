import { describe, expect, it } from 'vitest';
import {
	buildSentryEvent,
	parseSentryDsn,
	scrubPii,
	scrubStringPii,
} from '@/utils/sentry';

describe('Sentry PII scrubbing & DSN parsing (M41)', () => {
	it('redacts Ghana phone numbers, portal tokens, bearer tokens, PINs, and OTPs in strings', () => {
		const raw =
			'Failed SMS for +233241234567 and 055 123 4567 on /p/secretPortalToken12345 with Bearer eyJhbGciOiJIUzI1NiJ9 pin=1234 otp=654321';
		const scrubbed = scrubStringPii(raw);

		expect(scrubbed).not.toContain('+233241234567');
		expect(scrubbed).not.toContain('055 123 4567');
		expect(scrubbed).not.toContain('secretPortalToken12345');
		expect(scrubbed).not.toContain('eyJhbGciOiJIUzI1NiJ9');
		expect(scrubbed).not.toContain('1234');
		expect(scrubbed).not.toContain('654321');
		expect(scrubbed).toContain('[REDACTED_PHONE]');
		expect(scrubbed).toContain('/p/[REDACTED_TOKEN]');
	});

	it('redacts sensitive keys recursively in event payloads', () => {
		const payload = scrubPii({
			headers: {
				authorization: 'Bearer abcdef123456',
				cookie: 'kabook_session=xyz',
				'user-agent': 'KaBookMobile/1.0',
			},
			extra: {
				phone: '+233241234567',
				pin: '4321',
				otp: '998877',
				shopId: 'shop_123',
			},
		});

		expect(payload.headers.authorization).toBe('[REDACTED]');
		expect(payload.headers.cookie).toBe('[REDACTED]');
		expect(payload.headers['user-agent']).toBe('KaBookMobile/1.0');
		expect(payload.extra.phone).toBe('[REDACTED]');
		expect(payload.extra.pin).toBe('[REDACTED]');
		expect(payload.extra.otp).toBe('[REDACTED]');
		expect(payload.extra.shopId).toBe('shop_123');
	});

	it('builds a scrubbed Sentry event with release tag and zero leaked PII', () => {
		const event = buildSentryEvent(
			new Error('Sync failed for +233241234567 at /p/abc123456789'),
			{
				request: {
					method: 'POST',
					url: '/api/v1/p/abc123456789/pay',
					headers: {
						cookie: 'kabook_session=secret',
					},
				},
			},
		);

		expect(event.release).toBeTruthy();
		expect(event.exception?.values[0]?.value).not.toContain('+233241234567');
		expect(event.exception?.values[0]?.value).not.toContain('abc123456789');
		expect(event.request?.url).toContain('/p/[REDACTED_TOKEN]');
		expect(event.request?.headers?.cookie).toBe('[REDACTED]');
	});

	it('parses valid Sentry DSNs and rejects malformed values', () => {
		const parsed = parseSentryDsn(
			'https://publicKey123@o12345.ingest.de.sentry.io/987654',
		);
		expect(parsed).toEqual({
			publicKey: 'publicKey123',
			host: 'o12345.ingest.de.sentry.io',
			projectId: '987654',
			envelopeUrl:
				'https://o12345.ingest.de.sentry.io/api/987654/envelope/',
		});
		expect(parseSentryDsn('not-a-url')).toBeNull();
	});
});
