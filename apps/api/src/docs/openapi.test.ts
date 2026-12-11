import { describe, expect, it } from 'vitest';
import { apiRequest } from '@/test/helpers';
import openApiSpec from '@/docs/openapi';

describe('Scalar OpenAPI documentation routes', () => {
	it('GET /api/v1/openapi.json serves a valid OpenAPI 3.1.0 spec for all built routes', async () => {
		const res = await apiRequest().get('/api/v1/openapi.json');

		expect(res.status).toBe(200);
		expect(res.body.openapi).toBe('3.1.0');
		expect(res.body.info.title).toBe('Ka Book API');

		const documentedPaths = Object.keys(res.body.paths);
		expect(documentedPaths).toContain('/health');
		expect(documentedPaths).toContain('/auth/otp');
		expect(documentedPaths).toContain('/auth/verify');
		expect(documentedPaths).toContain('/auth/pin/unlock');
		expect(documentedPaths).toContain('/auth/me');
		expect(documentedPaths).toContain('/shop');
		expect(documentedPaths).toContain('/shop/export');
		expect(documentedPaths).toContain('/customers');
		expect(documentedPaths).toContain('/customers/{id}/portal-link');
		expect(documentedPaths).toContain('/customers/{id}/personal-data');
		expect(documentedPaths).toContain('/customers/{id}/entries');
		expect(documentedPaths).toContain('/entries/{id}/reverse');
		expect(documentedPaths).toContain('/dashboard');
		expect(documentedPaths).toContain('/notifications');
		expect(documentedPaths).toContain('/notifications/read');
		expect(documentedPaths).toContain('/sync');
		expect(documentedPaths).toContain('/products');
		expect(documentedPaths).toContain('/products/{id}');
		expect(documentedPaths).toContain('/uploads/product-photo');
		expect(documentedPaths).toContain('/orders');
		expect(documentedPaths).toContain('/orders/{id}');
		expect(documentedPaths).toContain('/orders/{id}/accept');
		expect(documentedPaths).toContain('/orders/{id}/decline');
		expect(documentedPaths).toContain('/customers/{id}/remind');
		expect(documentedPaths).toContain('/reminders/bulk');
		expect(documentedPaths).toContain('/sms');
		expect(documentedPaths).toContain('/sms/{id}/retry');
		expect(documentedPaths).toContain('/payments');
		expect(documentedPaths).toContain('/portal/{token}');
		expect(documentedPaths).toContain('/portal/{token}/entries');
		expect(documentedPaths).toContain('/portal/{token}/products');
		expect(documentedPaths).toContain('/portal/{token}/orders/{id}');
		expect(documentedPaths).toContain('/portal/{token}/payments/{id}');
		expect(documentedPaths).toContain('/portal/{token}/check');
		expect(documentedPaths).toContain('/portal/{token}/orders');
		expect(documentedPaths).toContain('/portal/{token}/payments');
		expect(documentedPaths).toContain('/admin/auth/google');
		expect(documentedPaths).toContain('/admin/auth/google/callback');
		expect(documentedPaths).toContain('/admin/auth/password');
		expect(documentedPaths).toContain('/admin/auth/totp');
		expect(documentedPaths).toContain('/admin/auth/webauthn/options');
		expect(documentedPaths).toContain('/admin/auth/webauthn/verify');
		expect(documentedPaths).toContain('/admin/auth/backup-code');
		expect(documentedPaths).toContain('/admin/invites/{token}/accept');
		expect(documentedPaths).toContain('/admin/me/mfa/totp');
		expect(documentedPaths).toContain('/admin/me/mfa/webauthn');
		expect(documentedPaths).toContain('/admin/me/mfa/{id}');
		expect(documentedPaths).toContain('/admin/me');
		expect(documentedPaths).toContain('/admin/auth/logout');
		expect(documentedPaths).toContain('/admin/team');
		expect(documentedPaths).toContain('/admin/team/invites');
		expect(documentedPaths).toContain('/admin/team/invites/{id}/resend');
		expect(documentedPaths).toContain('/admin/team/{id}/role');
		expect(documentedPaths).toContain('/admin/team/{id}/disable');
		expect(documentedPaths).toContain('/admin/audit');
		expect(documentedPaths).toContain('/webhooks/payments');
		expect(documentedPaths).toContain('/webhooks/sms');
		expect(documentedPaths).toContain('/internal/worker-tick');
		expect(documentedPaths.length).toBe(Object.keys(openApiSpec.paths).length);
	});

	it('GET /api/v1/docs renders the interactive Scalar API Reference HTML without blocking CSP', async () => {
		const res = await apiRequest().get('/api/v1/docs');

		expect(res.status).toBe(200);
		expect(res.headers['content-type']).toContain('text/html');
		expect(res.headers['content-security-policy']).toBeUndefined();
		expect(res.text).toContain('/api/v1/openapi.json');
		expect(res.text.toLowerCase()).toContain('scalar');
	});
});
