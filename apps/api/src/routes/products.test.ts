import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { apiRequest } from '@/test/helpers';
import { SESSION_COOKIE_NAME } from '@/services/session';
import {
	CloudflareR2UploadAdapter,
	createUploadAdapterFromEnv,
	resetUploadAdapter,
} from '@/uploads/r2';

const VALID_COOKIE = `${SESSION_COOKIE_NAME}=products-route-test-session-token`;

function mockUnlockedOwner(shopId = 'shop_1') {
	const now = new Date();
	vi.spyOn(prisma.session, 'findUnique').mockResolvedValueOnce({
		id: 'sess_prod',
		ownerId: 'owner_1',
		tokenHash: 'hash',
		pinUnlockedAt: now,
		expiresAt: new Date(now.getTime() + 29 * 24 * 60 * 60 * 1000),
		revokedAt: null,
		userAgent: 'vitest',
		createdAt: now,
		owner: {
			id: 'owner_1',
			shopId,
			phone: '+233241234567',
			pinHash: '$argon2id$hash',
			pinFailedAttempts: 0,
			pinLockedUntil: null,
			lastSeenAt: now,
			createdAt: now,
			updatedAt: now,
			shop: {
				id: shopId,
				name: "Auntie Ama's Shop",
				area: 'Madina',
				kind: 'Provision Shop',
				momoNumber: '+233241234567',
				momoNetwork: 'MTN',
				language: 'en',
				voiceGuide: true,
				creditTermsDays: 30,
				closedAt: null,
			},
		},
	} as never);
	vi.spyOn(prisma.session, 'update').mockResolvedValue({} as never);
}

describe('Cloudflare R2 S3v4 presigned upload adapter (M31)', () => {
	afterEach(() => {
		resetUploadAdapter();
	});

	it('generates a valid S3v4 presigned PUT URL locking content-type and content-length', () => {
		const adapter = new CloudflareR2UploadAdapter({
			accountId: 'abc123account',
			accessKeyId: 'r2_access_key_id',
			secretAccessKey: 'r2_secret_access_key',
			bucket: 'ka-book-media',
			publicUrl: 'https://media.kabook.app/',
		});

		const result = adapter.createSignedProductPhotoUpload({
			shopId: 'shop_1',
			input: { contentType: 'image/webp', sizeBytes: 120_000 },
			now: new Date('2026-12-11T12:00:00.000Z'),
		});

		expect(result.provider).toBe('r2');
		expect(result.method).toBe('PUT');
		expect(result.expiresInSeconds).toBe(300);
		expect(result.key).toMatch(/^shops\/shop_1\/products\/.+\.webp$/);
		expect(result.publicUrl).toBe(`https://media.kabook.app/${result.key}`);
		expect(result.headers).toEqual({
			'Content-Type': 'image/webp',
			'Content-Length': '120000',
		});

		const url = new URL(result.uploadUrl);
		expect(url.hostname).toBe('abc123account.r2.cloudflarestorage.com');
		expect(url.pathname).toBe(`/ka-book-media/${result.key}`);
		expect(url.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
		expect(url.searchParams.get('X-Amz-Credential')).toBe(
			'r2_access_key_id/20261211/auto/s3/aws4_request',
		);
		expect(url.searchParams.get('X-Amz-Date')).toBe('20261211T120000Z');
		expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
		expect(url.searchParams.get('X-Amz-SignedHeaders')).toBe(
			'content-length;content-type;host',
		);
		expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[a-f0-9]{64}$/);
	});

	it('throws in production when R2 env variables are missing', () => {
		expect(() =>
			createUploadAdapterFromEnv({ NODE_ENV: 'production' }),
		).toThrow(/Missing Cloudflare R2 configuration/);
	});
});

describe('/api/v1/products & /api/v1/uploads/product-photo (Supertest)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		resetUploadAdapter();
	});

	it('GET /products lists both active and hidden products scoped to req.shopId', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date('2026-12-11T10:00:00.000Z');
		const findMany = vi
			.spyOn(prisma.product, 'findMany')
			.mockResolvedValueOnce([
				{
					id: 'prod_1',
					shopId: 'shop_1',
					name: 'Perfumed Rice (5kg)',
					category: 'Grains & Staples',
					price: 11500,
					photoUrl: null,
					active: true,
					createdAt: now,
					updatedAt: now,
				},
				{
					id: 'prod_2',
					shopId: 'shop_1',
					name: 'Old Tin Tomatoes',
					category: 'Canned & Pantry',
					price: 1800,
					photoUrl: null,
					active: false,
					createdAt: now,
					updatedAt: now,
				},
			] as never);

		const res = await apiRequest()
			.get('/api/v1/products')
			.set('Cookie', VALID_COOKIE);

		expect(res.status).toBe(200);
		expect(res.body.products).toHaveLength(2);
		expect(res.body.products[0].pricePesewas).toBe(11500);
		expect(res.body.products[0].category).toBe('Grains & Staples');
		expect(res.body.products[1].active).toBe(false);
		expect(findMany).toHaveBeenCalledWith(
			expect.objectContaining({ where: { shopId: 'shop_1' } }),
		);
	});

	it('POST /products creates product with integer pesewas and writes AuditEvent', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date('2026-12-11T10:00:00.000Z');
		const auditCreate = vi.fn().mockResolvedValue({ id: 'audit_prod_1' });

		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				product: {
					create: vi.fn().mockImplementation(async ({ data }) => ({
						id: 'prod_new',
						...data,
						createdAt: now,
						updatedAt: now,
					})),
				},
				auditEvent: { create: auditCreate },
			});
		});

		const res = await apiRequest()
			.post('/api/v1/products')
			.set('Cookie', VALID_COOKIE)
			.send({
				name: 'Cooking Oil (1L)',
				category: 'Cooking Oils',
				pricePesewas: 3500,
				photoUrl: 'https://media.kabook.app/shops/shop_1/products/oil.jpg',
			});

		expect(res.status).toBe(201);
		expect(res.body.product).toMatchObject({
			id: 'prod_new',
			name: 'Cooking Oil (1L)',
			category: 'Cooking Oils',
			pricePesewas: 3500,
			active: true,
		});

		// Missing required category -> 400 VALIDATION_ERROR
		mockUnlockedOwner('shop_1');
		const resMissingCat = await apiRequest()
			.post('/api/v1/products')
			.set('Cookie', VALID_COOKIE)
			.send({
				name: 'Uncategorized Item',
				pricePesewas: 1500,
			});
		expect(resMissingCat.status).toBe(400);
		expect(apiErrorResponseSchema.parse(resMissingCat.body).error.code).toBe(
			ERROR_CODES.VALIDATION_ERROR,
		);
		expect(auditCreate).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					shopId: 'shop_1',
					actor: 'owner_1',
					action: 'PRODUCT_CREATED',
					targetId: 'prod_new',
				}),
			}),
		);
	});

	it('PATCH /products/:id hides product with active=false and returns 404 for cross-shop product', async () => {
		mockUnlockedOwner('shop_1');
		const now = new Date('2026-12-11T10:00:00.000Z');
		vi.spyOn(prisma.product, 'findFirst').mockResolvedValueOnce({
			id: 'prod_1',
		} as never);
		vi.spyOn(prisma, '$transaction').mockImplementationOnce(async (cb: unknown) => {
			const fn = cb as (tx: unknown) => Promise<unknown>;
			return fn({
				product: {
					update: vi.fn().mockResolvedValue({
						id: 'prod_1',
						shopId: 'shop_1',
						name: 'Cooking Oil (1L)',
						category: 'Pantry Oils',
						price: 3800,
						photoUrl: null,
						active: false,
						createdAt: now,
						updatedAt: now,
					}),
				},
				auditEvent: { create: vi.fn().mockResolvedValue({ id: 'audit_upd' }) },
			});
		});

		const resOk = await apiRequest()
			.patch('/api/v1/products/prod_1')
			.set('Cookie', VALID_COOKIE)
			.send({ category: 'Pantry Oils', pricePesewas: 3800, active: false });

		expect(resOk.status).toBe(200);
		expect(resOk.body.product.category).toBe('Pantry Oils');

		expect(resOk.status).toBe(200);
		expect(resOk.body.product.active).toBe(false);
		expect(resOk.body.product.pricePesewas).toBe(3800);

		// Cross-shop edit => 404
		mockUnlockedOwner('shop_1');
		vi.spyOn(prisma.product, 'findFirst').mockResolvedValueOnce(null);
		const res404 = await apiRequest()
			.patch('/api/v1/products/prod_from_shop_2')
			.set('Cookie', VALID_COOKIE)
			.send({ name: 'Hijacked' });
		expect(res404.status).toBe(404);
		expect(apiErrorResponseSchema.parse(res404.body).error.code).toBe(
			ERROR_CODES.NOT_FOUND,
		);
	});

	it('POST /uploads/product-photo returns R2 signed PUT URL and rejects non-image MIME or >2MB', async () => {
		mockUnlockedOwner('shop_1');
		const resOk = await apiRequest()
			.post('/api/v1/uploads/product-photo')
			.set('Cookie', VALID_COOKIE)
			.send({ contentType: 'image/jpeg', sizeBytes: 500_000 });

		expect(resOk.status).toBe(201);
		expect(resOk.body.upload.provider).toBe('r2');
		expect(resOk.body.upload.method).toBe('PUT');
		expect(resOk.body.upload.uploadUrl).toContain('X-Amz-Signature=');
		expect(resOk.body.upload.key).toMatch(/^shops\/shop_1\/products\/.+\.jpg$/);

		// Reject non-image MIME type (e.g. application/pdf)
		mockUnlockedOwner('shop_1');
		const resBadMime = await apiRequest()
			.post('/api/v1/uploads/product-photo')
			.set('Cookie', VALID_COOKIE)
			.send({ contentType: 'application/pdf', sizeBytes: 100_000 });
		expect(resBadMime.status).toBe(400);
		expect(apiErrorResponseSchema.parse(resBadMime.body).error.code).toBe(
			ERROR_CODES.VALIDATION_ERROR,
		);

		// Reject > 2 MB (2 * 1024 * 1024 + 1)
		mockUnlockedOwner('shop_1');
		const resTooBig = await apiRequest()
			.post('/api/v1/uploads/product-photo')
			.set('Cookie', VALID_COOKIE)
			.send({ contentType: 'image/png', sizeBytes: 2 * 1024 * 1024 + 1 });
		expect(resTooBig.status).toBe(400);
		expect(apiErrorResponseSchema.parse(resTooBig.body).error.code).toBe(
			ERROR_CODES.VALIDATION_ERROR,
		);
	});
});
