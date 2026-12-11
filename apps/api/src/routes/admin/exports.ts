import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import prisma from '@/db/prisma';
import { can, requireAdmin, stepUp } from '@/middleware/adminAuth';

const router = Router();

router.post(
	'/',
	requireAdmin,
	can('data.export'),
	stepUp(15),
	async (req, res) => {
		const kind =
			typeof req.body?.kind === 'string' && req.body.kind.trim()
				? req.body.kind.trim()
				: 'transactions';
		const exportId = `exp_${randomUUID()}`;
		const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

		await prisma.auditEvent.create({
			data: {
				shopId: null,
				actor: req.admin!.id,
				actorType: 'admin',
				action: 'ADMIN_DATA_EXPORTED',
				targetId: exportId,
				sensitive: true,
				ip: req.ip ?? null,
				metadata: {
					actorRole: req.admin!.role,
					kind,
				},
			},
		});

		res.status(202).json({
			exportId,
			kind,
			status: 'QUEUED',
			expiresAt,
		});
	},
);

export default router;
