import { afterEach, describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import { redactPortalUrl } from '@/middleware/morgan';
import { resetPaymentAdapter } from '@/payments';
import { apiRequest } from '@/test/helpers';
import { hashPortalToken } from '@/utils/portalToken';

const RAW_TOKEN = 'secret-portal-token-abc123';

function mockPortalCustomer(overrides?: {
	portalFailedChecks?: number;
	portalLockedUntil?: Date | null;
}) {
	vi.spyOn(prisma.customer, 'findUnique').mockResolvedValueOnce({
		id: 'cust_1',
		shopId: 'shop_1',
		name: 'Kwame Mensah',
		phone: '+233241234567',
		creditLimit: 20000,
		portalFailedChecks: overrides?.portalFailedChecks ?? 0,
		portalLockedUntil: overrides?.portalLockedUntil ?? null,
		archivedAt: null,
		anonymisedAt: null,
		shop: {
			id: 'shop_1',
			name: "Auntie Ama's Shop",
			area: 'Madina',
			kind: 'Provision Shop',
			language: 'en',
			creditTermsDays: 30,
			closedAt: null,
			owners: [{ phone: '+233249998888' }],
		},
	} as never);
}

describe('M36 Customer Portal API (/api/v1/portal/:token)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		resetPaymentAdapter();
	});

	it('redacts raw portal token in HTTP log URLs', () => {
		expect(redactPortalUrl(`/api/v1/portal/${RAW_TOKEN}/payments?x=1`)).toBe(
			'/api/v1/portal/[REDACTED]/payments?x=1',
		);
		expect(redactPortalUrl(`/api/v1/portal/${RAW_TOKEN}`)).toBe(
			'/api/v1/portal/[REDACTED]',
		);
	});

	it('returns 404 when portal token is unknown or rotated', async () => {
		const findSpy = vi
			.spyOn(prisma.customer, 'findUnique')
			.mockResolvedValueOnce(null);

		const res = await apiRequest().get(`/api/v1/portal/${RAW_TOKEN}`);

		expect(res.status).toBe(404);
		expect(findSpy).toHaveBeenCalledWith(
			expect.objectContaining({
				where: { portalTokenHash: hashPortalToken(RAW_TOKEN) },
			}),
		);
	});

	it('GET /portal/:token returns first name, balance, oldest unpaid & entries without exposing customer phone', async () => {
		mockPortalCustomer();
		vi.spyOn(prisma.ledgerEntry, 'findMany').mockResolvedValueOnce([
			{
				id: 'e_pay',
				type: 'PAYMENT_CASH',
				amount: -1000,
				note: 'Part payment',
				items: null,
				createdAt: new Date('2026-12-10T12:00:00.000Z'),
			},
			{
				id: 'e_old',
				type: 'CREDIT',
				amount: 5000,
				note: 'Rice & oil',
				items: null,
				createdAt: new Date('2026-12-01T10:00:00.000Z'),
			},
		] as never);

		const res = await apiRequest().get(`/api/v1/portal/${RAW_TOKEN}`);

		expect(res.status).toBe(200);
		expect(res.body.customer).toEqual({
			id: 'cust_1',
			firstName: 'Kwame',
			creditLimitPesewas: 20000,
			balancePesewas: 4000,
			creditLeftPesewas: 16000,
			oldestUnpaid: {
				amountPesewas: 5000,
				createdAt: '2026-12-01T10:00:00.000Z',
			},
		});
		expect(res.body.shop.supportPhone).toBe('+233249998888');
		expect(JSON.stringify(res.body)).not.toContain('+233241234567');
		expect(JSON.stringify(res.body)).not.toContain('Mensah');
	});

	it('GET /portal/:token/entries, /products, /orders/:id, /payments/:id enforce customer scoping', async () => {
		// Entries
		mockPortalCustomer();
		vi.spyOn(prisma.ledgerEntry, 'findMany').mockResolvedValueOnce([
			{
				id: 'e_1',
				type: 'CREDIT',
				amount: 3000,
				note: null,
				items: null,
				createdAt: new Date('2026-12-10T09:00:00.000Z'),
			},
		] as never);
		const entriesRes = await apiRequest().get(
			`/api/v1/portal/${RAW_TOKEN}/entries?limit=10`,
		);
		expect(entriesRes.status).toBe(200);
		expect(entriesRes.body.items).toHaveLength(1);

		// Products
		mockPortalCustomer();
		vi.spyOn(prisma.product, 'findMany').mockResolvedValueOnce([
			{
				id: 'prod_1',
				name: 'Jasmine Rice 5kg',
				category: 'Grains',
				price: 8500,
				photoUrl: null,
			},
		] as never);
		const productsRes = await apiRequest().get(
			`/api/v1/portal/${RAW_TOKEN}/products`,
		);
		expect(productsRes.status).toBe(200);
		expect(productsRes.body.items[0].pricePesewas).toBe(8500);

		// Order not owned by customer -> 404
		mockPortalCustomer();
		vi.spyOn(prisma.order, 'findFirst').mockResolvedValueOnce(null);
		const order404 = await apiRequest().get(
			`/api/v1/portal/${RAW_TOKEN}/orders/other_order`,
		);
		expect(order404.status).toBe(404);

		// Payment owned by customer -> 200
		mockPortalCustomer();
		vi.spyOn(prisma.payment, 'findFirst').mockResolvedValueOnce({
			id: 'pay_1',
			amount: 2500,
			provider: 'mock',
			providerRef: 'mock_ref_1',
			status: 'SUCCESS',
			ledgerEntryId: 'entry_1',
			createdAt: new Date('2026-12-11T10:00:00.000Z'),
			updatedAt: new Date('2026-12-11T10:01:00.000Z'),
		} as never);
		const pay200 = await apiRequest().get(
			`/api/v1/portal/${RAW_TOKEN}/payments/pay_1`,
		);
		expect(pay200.status).toBe(200);
		expect(pay200.body.payment.status).toBe('SUCCESS');
	});

	it('POST /portal/:token/check locks for 1h (429 PORTAL_LOCKED) after 5 wrong tries while GET /portal/:token keeps returning 200', async () => {
		// 5th failed attempt
		mockPortalCustomer({ portalFailedChecks: 4, portalLockedUntil: null });
		const updateSpy = vi
			.spyOn(prisma.customer, 'update')
			.mockResolvedValueOnce({} as never);

		const res429 = await apiRequest()
			.post(`/api/v1/portal/${RAW_TOKEN}/check`)
			.send({ lastFourDigits: '0000' });

		expect(res429.status).toBe(429);
		expect(res429.body.error.code).toBe(ERROR_CODES.PORTAL_LOCKED);
		expect(updateSpy).toHaveBeenCalledWith(
			expect.objectContaining({
				data: expect.objectContaining({
					portalFailedChecks: 5,
					portalLockedUntil: expect.any(Date),
				}),
			}),
		);

		// Read-only view still returns 200 even while locked!
		mockPortalCustomer({
			portalFailedChecks: 5,
			portalLockedUntil: new Date(Date.now() + 60 * 60 * 1000),
		});
		vi.spyOn(prisma.ledgerEntry, 'findMany').mockResolvedValueOnce([] as never);
		const readRes = await apiRequest().get(`/api/v1/portal/${RAW_TOKEN}`);
		expect(readRes.status).toBe(200);
	});

	it('POST /portal/:token/check issues 15m actionPass unlocking /orders and /payments', async () => {
		// 1. Write without action pass -> 401
		mockPortalCustomer();
		const noPassRes = await apiRequest()
			.post(`/api/v1/portal/${RAW_TOKEN}/orders`)
			.send({ lines: [{ productId: 'prod_1', quantity: 2 }] });
		expect(noPassRes.status).toBe(401);

		// 2. Valid check -> 200 with actionPass
		mockPortalCustomer({ portalFailedChecks: 2, portalLockedUntil: null });
		vi.spyOn(prisma.customer, 'update').mockResolvedValueOnce({} as never);
		const checkRes = await apiRequest()
			.post(`/api/v1/portal/${RAW_TOKEN}/check`)
			.send({ lastFourDigits: '4567' });

		expect(checkRes.status).toBe(200);
		expect(typeof checkRes.body.actionPass).toBe('string');
		const actionPass = checkRes.body.actionPass as string;

		// 3. Submit credit order with actionPass -> 201
		mockPortalCustomer();
		vi.spyOn(prisma.product, 'findMany').mockResolvedValueOnce([
			{ id: 'prod_1', name: 'Milo 400g', price: 3200 },
		] as never);
		vi.spyOn(prisma.order, 'create').mockResolvedValueOnce({
			id: 'ord_portal_1',
			shopId: 'shop_1',
			customerId: 'cust_1',
			status: 'NEW',
			lines: [
				{
					productId: 'prod_1',
					name: 'Milo 400g',
					unitPricePesewas: 3200,
					quantity: 2,
					lineTotalPesewas: 6400,
				},
			],
			total: 6400,
			declineReason: null,
			decidedAt: null,
			ledgerEntryId: null,
			createdAt: new Date('2026-12-11T12:00:00.000Z'),
			updatedAt: new Date('2026-12-11T12:00:00.000Z'),
			customer: {
				id: 'cust_1',
				name: 'Kwame Mensah',
				phone: '+233241234567',
				creditLimit: 20000,
			},
		} as never);

		const orderRes = await apiRequest()
			.post(`/api/v1/portal/${RAW_TOKEN}/orders`)
			.set('x-portal-pass', actionPass)
			.send({ lines: [{ productId: 'prod_1', quantity: 2 }] });

		expect(orderRes.status).toBe(201);
		expect(orderRes.body.order.status).toBe('NEW');
		expect(orderRes.body.order.totalPesewas).toBe(6400);
		expect(JSON.stringify(orderRes.body)).not.toContain('+233241234567');

		// 4. Initiate MoMo payment with actionPass -> 201
		mockPortalCustomer();
		vi.spyOn(prisma.shop, 'findUnique').mockResolvedValueOnce({
			id: 'shop_1',
			name: "Auntie Ama's Shop",
			closedAt: null,
		} as never);
		vi.spyOn(prisma.customer, 'findFirst').mockResolvedValueOnce({
			id: 'cust_1',
			name: 'Kwame Mensah',
			phone: '+233241234567',
			entries: [{ amount: 6400 }],
		} as never);
		vi.spyOn(prisma.payment, 'create').mockResolvedValueOnce({
			id: 'pay_portal_1',
			shopId: 'shop_1',
			customerId: 'cust_1',
			amount: 2500,
			provider: 'mock',
			providerRef: 'kabook_temp',
			status: 'PENDING',
		} as never);
		vi.spyOn(prisma.payment, 'update').mockResolvedValueOnce({
			id: 'pay_portal_1',
			shopId: 'shop_1',
			customerId: 'cust_1',
			amount: 2500,
			provider: 'mock',
			providerRef: 'mock_momo_kabook_temp',
			status: 'PENDING',
			createdAt: new Date('2026-12-11T12:05:00.000Z'),
		} as never);

		const payRes = await apiRequest()
			.post(`/api/v1/portal/${RAW_TOKEN}/payments`)
			.set('x-portal-pass', actionPass)
			.send({ amountPesewas: 2500 });

		expect(payRes.status).toBe(201);
		expect(payRes.body.payment.status).toBe('PENDING');
		expect(payRes.body.payment.amount).toBe(2500);
		expect(payRes.body.instructions).toContain('MoMo PIN');
	});
});
