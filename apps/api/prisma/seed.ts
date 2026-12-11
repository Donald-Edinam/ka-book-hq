import crypto from 'node:crypto';
import {
	Language,
	LedgerEntrySource,
	LedgerEntryType,
	MomoNetwork,
	PrismaClient,
} from '@prisma/client';
import { ROLE_KEYS, ROLES } from '@ka-book/shared';

const prisma = new PrismaClient();
const MS_PER_DAY = 86_400_000;

function sha256(value: string): string {
	return crypto.createHash('sha256').update(value).digest('hex');
}

function deterministicUuid(seed: string): string {
	const hex = sha256(seed).slice(0, 32);
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function daysAgo(days: number): Date {
	return new Date(Date.now() - days * MS_PER_DAY);
}

const SHOP_1_ID = 'seed_shop_madina';
const SHOP_2_ID = 'seed_shop_kaneshie';

const GHANA_CUSTOMER_NAMES = [
	'Kofi Boateng',
	'Akua Mensah',
	'Yaw Owusu',
	'Abena Osei',
	'Kwame Appiah',
	'Ama Asante',
	'Kwesi Agyemang',
	'Efua Darko',
	'Kojo Antwi',
	'Adwoa Frimpong',
	'Nii Lartey',
	'Esi Boadu',
	'Fiifi Quansah',
	'Akosua Sarpong',
	'Kweku Tetteh',
	'Afia Nyarko',
	'Yao Klutse',
	'Mansa Abbey',
	'Selorm Agbeko',
	'Dede Aryee',
	'Baba Ibrahim',
	'Hawa Sulemana',
	'Issah Alhassan',
	'Mariama Fuseini',
	'Tetteh Quarshie',
	'Naa Lamiley',
	'Osei Bonsu',
	'Gifty Amoah',
	'Samuel Nkrumah',
	'Comfort Yeboah',
	'Daniel Ofori',
	'Grace Adjei',
	'Joseph Boakye',
	'Patience Addo',
	'Emmanuel Kumi',
	'Victoria Sackey',
	'Francis Opoku',
	'Beatrice Acheampong',
	'Isaac Baah',
	'Lydia Gyamfi',
];

async function seedShopAndOwner(params: {
	shopId: string;
	name: string;
	area: string;
	kind: string;
	phone: string;
	momoNetwork: MomoNetwork;
	language: Language;
}) {
	await prisma.shop.upsert({
		where: { id: params.shopId },
		update: {
			name: params.name,
			area: params.area,
			kind: params.kind,
			momoNumber: params.phone,
			momoNetwork: params.momoNetwork,
			language: params.language,
		},
		create: {
			id: params.shopId,
			name: params.name,
			area: params.area,
			kind: params.kind,
			momoNumber: params.phone,
			momoNetwork: params.momoNetwork,
			language: params.language,
			voiceGuide: true,
			creditTermsDays: 30,
		},
	});

	await prisma.owner.upsert({
		where: { phone: params.phone },
		update: { shopId: params.shopId },
		create: {
			shopId: params.shopId,
			phone: params.phone,
			// Dev placeholder hash (PIN setup tested via M09 Argon2id flow)
			pinHash: null,
		},
	});
}

async function seedProducts() {
	const products = [
		{ id: 'seed_prod_1', shopId: SHOP_1_ID, name: 'Perfumed Rice (5kg)', category: 'Grains & Staples', price: 11500 },
		{ id: 'seed_prod_2', shopId: SHOP_1_ID, name: 'Frytol Cooking Oil (1L)', category: 'Cooking Oils', price: 3800 },
		{ id: 'seed_prod_3', shopId: SHOP_1_ID, name: 'Titus Sardines (Tin)', category: 'Canned & Pantry', price: 1600 },
		{ id: 'seed_prod_4', shopId: SHOP_1_ID, name: 'Milo Tin (400g)', category: 'Beverages', price: 5200 },
		{ id: 'seed_prod_5', shopId: SHOP_1_ID, name: 'Gino Tomato Paste (Tin)', category: 'Canned & Pantry', price: 1200 },
		{ id: 'seed_prod_6', shopId: SHOP_2_ID, name: 'GHACEM Cement (50kg)', category: 'Building Materials', price: 10500 },
		{ id: 'seed_prod_7', shopId: SHOP_2_ID, name: 'Emulsion Paint (4L)', category: 'Paint & Finishes', price: 14500 },
		{ id: 'seed_prod_8', shopId: SHOP_2_ID, name: '3-Inch Nails (1kg)', category: 'Hardware', price: 2500 },
	];

	for (const product of products) {
		await prisma.product.upsert({
			where: { id: product.id },
			update: {
				name: product.name,
				category: product.category,
				price: product.price,
				active: true,
			},
			create: product,
		});
	}
}

async function seedCustomersAndLedger() {
	for (let i = 0; i < 40; i++) {
		const index = i + 1;
		const shopId = i < 30 ? SHOP_1_ID : SHOP_2_ID;
		const customerId = `seed_cust_${String(index).padStart(2, '0')}`;
		// Reserved Ghana test numbers (+233200000001 .. +233200000040)
		const phone = `+23320000${String(index).padStart(4, '0')}`;
		const portalTokenHash = sha256(`seed-portal-token-${customerId}`);
		const creditLimit = index % 3 === 0 ? null : 50000 + (index % 5) * 15000;

		await prisma.customer.upsert({
			where: { shopId_phone: { shopId, phone } },
			update: {
				name: GHANA_CUSTOMER_NAMES[i],
				creditLimit,
			},
			create: {
				id: customerId,
				shopId,
				name: GHANA_CUSTOMER_NAMES[i],
				phone,
				creditLimit,
				portalTokenHash,
			},
		});

		// Distribute across: overdue (0..9), due_soon (10..19), current (20..29), paid (30..39)
		const bucket = i % 4;
		const baseCredit = 4000 + (index % 7) * 2500;

		const entriesToCreate: Array<{
			id: string;
			shopId: string;
			customerId: string;
			type: LedgerEntryType;
			amount: number;
			note: string;
			clientId: string;
			source: LedgerEntrySource;
			reversesId?: string;
			createdAt: Date;
		}> = [];

		if (bucket === 0) {
			// Overdue (> 30 days unpaid)
			entriesToCreate.push(
				{
					id: `${customerId}_e1`,
					shopId,
					customerId,
					type: LedgerEntryType.CREDIT,
					amount: baseCredit * 2,
					note: 'Weekly provisions on credit',
					clientId: deterministicUuid(`${customerId}_e1`),
					source: LedgerEntrySource.OWNER,
					createdAt: daysAgo(35 + (index % 15)),
				},
				{
					id: `${customerId}_e2`,
					shopId,
					customerId,
					type: LedgerEntryType.PAYMENT_CASH,
					amount: -baseCredit,
					note: 'Partial cash repayment',
					clientId: deterministicUuid(`${customerId}_e2`),
					source: LedgerEntrySource.OWNER,
					createdAt: daysAgo(12),
				},
			);
		} else if (bucket === 1) {
			// Due soon (18–28 days old on 30-day terms => due within 14 days)
			entriesToCreate.push({
				id: `${customerId}_e1`,
				shopId,
				customerId,
				type: LedgerEntryType.CREDIT,
				amount: baseCredit,
				note: 'Shop items on credit',
				clientId: deterministicUuid(`${customerId}_e1`),
				source: LedgerEntrySource.OWNER,
				createdAt: daysAgo(18 + (index % 10)),
			});
		} else if (bucket === 2) {
			// Current (2–10 days old)
			entriesToCreate.push({
				id: `${customerId}_e1`,
				shopId,
				customerId,
				type: LedgerEntryType.CREDIT,
				amount: baseCredit,
				note: 'Recent credit purchase',
				clientId: deterministicUuid(`${customerId}_e1`),
				source: LedgerEntrySource.OWNER,
				createdAt: daysAgo(2 + (index % 8)),
			});
		} else {
			// Paid (settled via MoMo or cash)
			entriesToCreate.push(
				{
					id: `${customerId}_e1`,
					shopId,
					customerId,
					type: LedgerEntryType.CREDIT,
					amount: baseCredit,
					note: 'Settled credit purchase',
					clientId: deterministicUuid(`${customerId}_e1`),
					source: LedgerEntrySource.OWNER,
					createdAt: daysAgo(25),
				},
				{
					id: `${customerId}_e2`,
					shopId,
					customerId,
					type: LedgerEntryType.PAYMENT_MOMO,
					amount: -baseCredit,
					note: 'MoMo repayment',
					clientId: deterministicUuid(`${customerId}_e2`),
					source: LedgerEntrySource.MOMO_WEBHOOK,
					createdAt: daysAgo(5),
				},
			);
		}

		// Add reversal + replacement demonstration entries for customers 1 and 31
		if (index === 1 || index === 31) {
			const wrongId = `${customerId}_wrong`;
			entriesToCreate.push(
				{
					id: wrongId,
					shopId,
					customerId,
					type: LedgerEntryType.CREDIT,
					amount: 25000,
					note: 'Entered wrong amount (reversed)',
					clientId: deterministicUuid(wrongId),
					source: LedgerEntrySource.OWNER,
					createdAt: daysAgo(6),
				},
				{
					id: `${customerId}_rev`,
					shopId,
					customerId,
					type: LedgerEntryType.REVERSAL,
					amount: -25000,
					note: 'Reversal: extra zero typo',
					clientId: deterministicUuid(`${customerId}_rev`),
					source: LedgerEntrySource.REVERSAL,
					reversesId: wrongId,
					createdAt: daysAgo(6),
				},
				{
					id: `${customerId}_fixed`,
					shopId,
					customerId,
					type: LedgerEntryType.CREDIT,
					amount: 2500,
					note: 'Corrected amount',
					clientId: deterministicUuid(`${customerId}_fixed`),
					source: LedgerEntrySource.OWNER,
					createdAt: daysAgo(6),
				},
			);
		}

		for (const entry of entriesToCreate) {
			await prisma.ledgerEntry.upsert({
				where: {
					shopId_clientId: { shopId: entry.shopId, clientId: entry.clientId },
				},
				update: {},
				create: entry,
			});
		}
	}
}

async function main() {
	console.log('Seeding KaBook development database (2 shops, 40 customers)...');

	await seedShopAndOwner({
		shopId: SHOP_1_ID,
		name: "Auntie Ama's Provision Shop",
		area: 'Madina',
		kind: 'Provision Shop',
		phone: '+233200000101',
		momoNetwork: MomoNetwork.MTN,
		language: Language.en,
	});

	await seedShopAndOwner({
		shopId: SHOP_2_ID,
		name: 'Kofi Mensah Hardware',
		area: 'Kaneshie',
		kind: 'Hardware Store',
		phone: '+233200000102',
		momoNetwork: MomoNetwork.TELECEL,
		language: Language.tw,
	});

	await seedProducts();
	await seedCustomersAndLedger();
	await seedAdminRoles();

	console.log('Seed completed idempotently.');
}

async function seedAdminRoles() {
	for (const roleKey of ROLE_KEYS) {
		const def = ROLES[roleKey];
		await prisma.adminRole.upsert({
			where: { key: def.key },
			update: { name: def.name, description: def.description },
			create: {
				key: def.key,
				name: def.name,
				description: def.description,
			},
		});

		await prisma.adminRolePermission.deleteMany({
			where: {
				roleKey: def.key,
				permission: { notIn: [...def.permissions] },
			},
		});

		for (const permission of def.permissions) {
			await prisma.adminRolePermission.upsert({
				where: {
					roleKey_permission: {
						roleKey: def.key,
						permission,
					},
				},
				update: {},
				create: {
					roleKey: def.key,
					permission,
				},
			});
		}
	}
}

main()
	.catch((err) => {
		console.error('Seed failed:', err);
		process.exit(1);
	})
	.finally(async () => {
		await prisma.$disconnect();
	});
