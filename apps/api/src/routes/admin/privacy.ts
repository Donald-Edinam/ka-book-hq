import { Router } from 'express';
import {
	adminPrivacyCompleteSchema,
	ERROR_CODES,
	type AdminPrivacyCompleteInput,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import { can, requireAdmin, stepUp } from '@/middleware/adminAuth';
import { validate } from '@/middleware/validate';
import ApiError from '@/utils/ApiError';

const router = Router();

router.get('/', requireAdmin, can('settings.read'), async (req, res) => {
	const rawStatus =
		typeof req.query.status === 'string' ? req.query.status.toLowerCase() : '';
	const status =
		rawStatus === 'open' || rawStatus === 'completed' ? rawStatus : undefined;

	const items = await prisma.privacyRequest.findMany({
		where: status ? { status } : undefined,
		orderBy: [{ createdAt: 'desc' }],
		take: 50,
		select: {
			id: true,
			kind: true,
			subjectType: true,
			subjectId: true,
			shopId: true,
			receivedVia: true,
			status: true,
			notes: true,
			handledById: true,
			handledAt: true,
			createdAt: true,
		},
	});

	res.status(200).json({
		items: items.map((r) => ({
			...r,
			handledAt: r.handledAt?.toISOString() ?? null,
			createdAt: r.createdAt.toISOString(),
		})),
	});
});

router.post(
	'/:id/complete',
	requireAdmin,
	can('privacy_requests.manage'),
	stepUp(15),
	validate({ body: adminPrivacyCompleteSchema }),
	async (req, res) => {
		const body = req.validated!.body as AdminPrivacyCompleteInput;
		const now = new Date();

		const requestRow = await prisma.privacyRequest.findUnique({
			where: { id: String(req.params.id) },
		});

		if (!requestRow) {
			throw new ApiError(
				404,
				ERROR_CODES.NOT_FOUND,
				'Privacy request not found.',
			);
		}

		if (requestRow.status === 'completed') {
			throw new ApiError(
				409,
				ERROR_CODES.CONFLICT,
				'Privacy request has already been completed.',
			);
		}

		const completed = await prisma.$transaction(async (tx) => {
			if (
				requestRow.kind === 'delete' &&
				requestRow.subjectType === 'customer'
			) {
				await tx.customer.update({
					where: { id: requestRow.subjectId },
					data: {
						name: 'Deleted Customer',
						phone: `DELETED_${requestRow.subjectId}`,
						portalTokenHash: `DELETED_${requestRow.subjectId}`,
						anonymisedAt: now,
					},
				});
			}

			const updated = await tx.privacyRequest.update({
				where: { id: requestRow.id },
				data: {
					status: 'completed',
					notes: body.resolutionNote ?? requestRow.notes,
					handledById: req.admin!.id,
					handledAt: now,
				},
			});

			await tx.auditEvent.create({
				data: {
					shopId: requestRow.shopId,
					actor: req.admin!.id,
					actorType: 'admin',
					action: 'ADMIN_PRIVACY_REQUEST_COMPLETED',
					targetId: requestRow.id,
					reason: body.reason,
					sensitive: true,
					ip: req.ip ?? null,
					metadata: {
						actorRole: req.admin!.role,
						kind: requestRow.kind,
						subjectType: requestRow.subjectType,
						subjectId: requestRow.subjectId,
					},
				},
			});

			return updated;
		});

		res.status(200).json({ request: completed });
	},
);

export default router;
