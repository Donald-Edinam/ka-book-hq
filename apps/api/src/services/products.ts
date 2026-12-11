import {
	ERROR_CODES,
	type CreateProductInput,
	type ListProductsQuery,
	type UpdateProductInput,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import ApiError from '@/utils/ApiError';

export interface ProductPublicView {
	id: string;
	shopId: string;
	name: string;
	category: string;
	pricePesewas: number;
	photoUrl: string | null;
	active: boolean;
	createdAt: string;
	updatedAt: string;
}

const PRODUCT_SELECT = {
	id: true,
	shopId: true,
	name: true,
	category: true,
	price: true,
	photoUrl: true,
	active: true,
	createdAt: true,
	updatedAt: true,
} as const;

function toProductView(row: {
	id: string;
	shopId: string;
	name: string;
	category: string;
	price: number;
	photoUrl: string | null;
	active: boolean;
	createdAt: Date;
	updatedAt: Date;
}): ProductPublicView {
	return {
		id: row.id,
		shopId: row.shopId,
		name: row.name,
		category: row.category,
		pricePesewas: row.price,
		photoUrl: row.photoUrl,
		active: row.active,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

export async function listShopProducts(params: {
	shopId: string;
	query?: ListProductsQuery;
}): Promise<{ products: ProductPublicView[] }> {
	const category = params.query?.category?.trim();

	const rows = await prisma.product.findMany({
		where: {
			shopId: params.shopId,
			...(category
				? { category: { equals: category, mode: 'insensitive' } }
				: {}),
		},
		select: PRODUCT_SELECT,
		orderBy: [{ active: 'desc' }, { category: 'asc' }, { name: 'asc' }],
	});

	return { products: rows.map(toProductView) };
}

export async function createShopProduct(params: {
	shopId: string;
	actorId: string;
	input: CreateProductInput;
}): Promise<{ product: ProductPublicView }> {
	const { shopId, actorId, input } = params;

	const created = await prisma.$transaction(async (tx) => {
		const product = await tx.product.create({
			data: {
				shopId,
				name: input.name,
				category: input.category,
				price: input.pricePesewas,
				photoUrl: input.photoUrl ?? null,
				active: true,
			},
			select: PRODUCT_SELECT,
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'PRODUCT_CREATED',
				targetId: product.id,
				metadata: {
					name: product.name,
					category: product.category,
					pricePesewas: product.price,
				},
			},
		});

		return product;
	});

	return { product: toProductView(created) };
}

export async function updateShopProduct(params: {
	shopId: string;
	productId: string;
	actorId: string;
	updates: UpdateProductInput;
}): Promise<{ product: ProductPublicView }> {
	const { shopId, productId, actorId, updates } = params;

	const existing = await prisma.product.findFirst({
		where: { id: productId, shopId },
		select: { id: true },
	});

	if (!existing) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Product not found.');
	}

	const data: {
		name?: string;
		category?: string;
		price?: number;
		photoUrl?: string | null;
		active?: boolean;
	} = {};

	if (updates.name !== undefined) data.name = updates.name;
	if (updates.category !== undefined) data.category = updates.category;
	if (updates.pricePesewas !== undefined) data.price = updates.pricePesewas;
	if (updates.photoUrl !== undefined) data.photoUrl = updates.photoUrl;
	if (updates.active !== undefined) data.active = updates.active;

	const updated = await prisma.$transaction(async (tx) => {
		const product = await tx.product.update({
			where: { id: existing.id },
			data,
			select: PRODUCT_SELECT,
		});

		await tx.auditEvent.create({
			data: {
				shopId,
				actor: actorId,
				action: 'PRODUCT_UPDATED',
				targetId: existing.id,
				metadata: { fields: Object.keys(updates) },
			},
		});

		return product;
	});

	return { product: toProductView(updated) };
}
