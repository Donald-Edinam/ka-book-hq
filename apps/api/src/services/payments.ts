import { randomUUID } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import {
	ERROR_CODES,
	MIN_MOMO_PAYMENT_PESEWAS,
	type MomoNetwork,
	type PaymentStatus,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import { computeBalance, toSignedAmount } from '@/ledger';
import { getPaymentAdapter, type GatewayPaymentStatus } from '@/payments';
import { paymentReceiptTemplate } from '@/sms/templates';
import ApiError from '@/utils/ApiError';
import logger from '@/utils/logger';

export interface InitiateMomoPaymentInput {
	shopId: string;
	customerId: string;
	amountPesewas: number;
	momoNumber?: string;
	momoNetwork?: MomoNetwork;
	callbackUrl?: string;
}

export interface ProcessGatewayPaymentInput {
	providerRef: string;
	status: Extract<GatewayPaymentStatus, 'SUCCESS' | 'FAILED' | 'EXPIRED'>;
	amountPesewas: number | null;
	rawEvent: Record<string, unknown>;
	now?: Date;
}

export type ProcessGatewayPaymentResult =
	| { outcome: 'NOT_FOUND'; paymentId: null }
	| { outcome: 'ALREADY_SETTLED'; paymentId: string }
	| { outcome: 'ALREADY_TERMINAL'; paymentId: string; status: PaymentStatus }
	| { outcome: 'REVIEW_REQUIRED'; paymentId: string }
	| { outcome: 'FAILED' | 'EXPIRED'; paymentId: string }
	| { outcome: 'SETTLED'; paymentId: string; ledgerEntryId: string };

export async function initiateCustomerMomoPayment(
	input: InitiateMomoPaymentInput,
) {
	if (
		!Number.isInteger(input.amountPesewas) ||
		input.amountPesewas < MIN_MOMO_PAYMENT_PESEWAS
	) {
		throw new ApiError(
			400,
			ERROR_CODES.VALIDATION_ERROR,
			`Minimum MoMo payment is ${MIN_MOMO_PAYMENT_PESEWAS} pesewas (GH₵ 1.00).`,
		);
	}

	const shop = await prisma.shop.findUnique({
		where: { id: input.shopId },
		select: { id: true, name: true, closedAt: true },
	});

	if (!shop || shop.closedAt !== null) {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'Shop is not active for payments.',
		);
	}

	const customer = await prisma.customer.findFirst({
		where: {
			id: input.customerId,
			shopId: input.shopId,
			archivedAt: null,
			anonymisedAt: null,
		},
		select: {
			id: true,
			name: true,
			phone: true,
			entries: {
				select: { amount: true },
			},
		},
	});

	if (!customer) {
		throw new ApiError(404, ERROR_CODES.NOT_FOUND, 'Customer not found.');
	}

	const currentBalance = computeBalance(customer.entries);
	if (currentBalance <= 0) {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'Customer has no outstanding balance to pay.',
		);
	}

	if (input.amountPesewas > currentBalance) {
		throw new ApiError(
			409,
			ERROR_CODES.CONFLICT,
			'Payment amount cannot exceed current balance owed.',
		);
	}

	const adapter = getPaymentAdapter();
	const initialRef = `kabook_${randomUUID()}`;

	const payment = await prisma.payment.create({
		data: {
			shopId: shop.id,
			customerId: customer.id,
			amount: input.amountPesewas,
			provider: adapter.providerName,
			providerRef: initialRef,
			status: 'PENDING',
		},
	});

	try {
		const charge = await adapter.createCharge({
			reference: initialRef,
			amountPesewas: input.amountPesewas,
			customerPhone: input.momoNumber ?? customer.phone,
			momoNetwork: input.momoNetwork ?? 'MTN',
			shopName: shop.name,
			callbackUrl: input.callbackUrl,
		});

		const updated = await prisma.payment.update({
			where: { id: payment.id },
			data: {
				providerRef: charge.providerRef,
				rawEvent: (charge.rawResponse ?? {}) as Prisma.InputJsonValue,
			},
			select: {
				id: true,
				shopId: true,
				customerId: true,
				amount: true,
				provider: true,
				providerRef: true,
				status: true,
				createdAt: true,
			},
		});

		return {
			payment: updated,
			instructions: charge.instructions,
		};
	} catch (error) {
		await prisma.payment.update({
			where: { id: payment.id },
			data: {
				status: 'FAILED',
				rawEvent: {
					error: error instanceof Error ? error.message : String(error),
				} as Prisma.InputJsonValue,
			},
		});
		throw error;
	}
}

export async function processVerifiedGatewayPayment(
	input: ProcessGatewayPaymentInput,
): Promise<ProcessGatewayPaymentResult> {
	const now = input.now ?? new Date();

	const payment = await prisma.payment.findUnique({
		where: { providerRef: input.providerRef },
		include: {
			shop: { select: { id: true, name: true } },
			customer: { select: { id: true, name: true, phone: true } },
		},
	});

	if (!payment) {
		logger.warn(
			{ providerRef: input.providerRef },
			'Payment not found for gateway event',
		);
		return { outcome: 'NOT_FOUND', paymentId: null };
	}

	if (payment.status === 'SUCCESS') {
		return { outcome: 'ALREADY_SETTLED', paymentId: payment.id };
	}

	if (payment.status !== 'PENDING') {
		return {
			outcome: 'ALREADY_TERMINAL',
			paymentId: payment.id,
			status: payment.status,
		};
	}

	if (
		input.amountPesewas !== null &&
		input.amountPesewas !== payment.amount
	) {
		await prisma.$transaction(async (tx) => {
			await tx.payment.update({
				where: { id: payment.id },
				data: {
					status: 'REVIEW_REQUIRED',
					rawEvent: input.rawEvent as Prisma.InputJsonValue,
				},
			});

			await tx.auditEvent.create({
				data: {
					shopId: payment.shopId,
					actor: 'SYSTEM',
					action: 'PAYMENT_AMOUNT_MISMATCH',
					targetId: payment.id,
					metadata: {
						providerRef: payment.providerRef,
						expectedAmountPesewas: payment.amount,
						receivedAmountPesewas: input.amountPesewas,
					},
				},
			});
		});

		logger.error(
			{
				paymentId: payment.id,
				providerRef: payment.providerRef,
				expected: payment.amount,
				received: input.amountPesewas,
			},
			'Payment amount mismatch; flagged REVIEW_REQUIRED',
		);

		return { outcome: 'REVIEW_REQUIRED', paymentId: payment.id };
	}

	if (input.status === 'FAILED' || input.status === 'EXPIRED') {
		const terminalStatus = input.status;
		await prisma.$transaction(async (tx) => {
			await tx.payment.update({
				where: { id: payment.id },
				data: {
					status: terminalStatus,
					rawEvent: input.rawEvent as Prisma.InputJsonValue,
				},
			});

			await tx.auditEvent.create({
				data: {
					shopId: payment.shopId,
					actor: 'SYSTEM',
					action: `PAYMENT_${terminalStatus}`,
					targetId: payment.id,
					metadata: {
						providerRef: payment.providerRef,
						amountPesewas: payment.amount,
					},
				},
			});
		});

		return { outcome: terminalStatus, paymentId: payment.id };
	}

	const txResult = await prisma.$transaction(async (tx) => {
		const fresh = await tx.payment.findUnique({
			where: { id: payment.id },
			select: { status: true },
		});

		if (fresh?.status === 'SUCCESS') {
			return { outcome: 'ALREADY_SETTLED' as const, paymentId: payment.id };
		}

		const entries = await tx.ledgerEntry.findMany({
			where: {
				shopId: payment.shopId,
				customerId: payment.customerId,
			},
			select: { amount: true },
		});

		const currentBalance = computeBalance(entries);
		const signedAmount = toSignedAmount('PAYMENT_MOMO', payment.amount);
		const newBalance = Math.max(0, currentBalance + signedAmount);

		const ledgerEntry = await tx.ledgerEntry.create({
			data: {
				shopId: payment.shopId,
				customerId: payment.customerId,
				type: 'PAYMENT_MOMO',
				amount: signedAmount,
				note: `MoMo payment (${payment.providerRef})`,
				source: 'MOMO_WEBHOOK',
				clientId: `momo:${payment.id}`,
			},
		});

		await tx.payment.update({
			where: { id: payment.id },
			data: {
				status: 'SUCCESS',
				ledgerEntryId: ledgerEntry.id,
				rawEvent: input.rawEvent as Prisma.InputJsonValue,
			},
		});

		const receiptBody = paymentReceiptTemplate({
			shopName: payment.shop.name,
			amountPesewas: payment.amount,
			balancePesewas: newBalance,
		});

		await tx.smsMessage.create({
			data: {
				shopId: payment.shopId,
				customerId: payment.customerId,
				toPhone: payment.customer.phone,
				kind: 'PAYMENT_RECEIPT',
				body: receiptBody,
				status: 'QUEUED',
				sendAfter: now,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId: payment.shopId,
				actor: 'SYSTEM',
				action: 'PAYMENT_MOMO_SETTLED',
				targetId: payment.id,
				metadata: {
					providerRef: payment.providerRef,
					amountPesewas: payment.amount,
					ledgerEntryId: ledgerEntry.id,
				},
			},
		});

		return {
			outcome: 'SETTLED' as const,
			paymentId: payment.id,
			ledgerEntryId: ledgerEntry.id,
		};
	});

	return txResult;
}

export async function listShopPayments(params: {
	shopId: string;
	status?: PaymentStatus;
	customerId?: string;
	cursor?: string;
	limit?: number;
}) {
	const limit = Math.min(Math.max(params.limit ?? 25, 1), 100);

	const rows = await prisma.payment.findMany({
		where: {
			shopId: params.shopId,
			...(params.status ? { status: params.status } : {}),
			...(params.customerId ? { customerId: params.customerId } : {}),
		},
		orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
		take: limit + 1,
		...(params.cursor
			? {
					cursor: { id: params.cursor },
					skip: 1,
				}
			: {}),
		select: {
			id: true,
			shopId: true,
			customerId: true,
			amount: true,
			provider: true,
			providerRef: true,
			status: true,
			ledgerEntryId: true,
			createdAt: true,
			updatedAt: true,
			customer: {
				select: {
					id: true,
					name: true,
					phone: true,
				},
			},
		},
	});

	const hasMore = rows.length > limit;
	const items = hasMore ? rows.slice(0, limit) : rows;
	const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

	return {
		items,
		nextCursor,
	};
}
