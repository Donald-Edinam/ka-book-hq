import { Router } from 'express';
import {
	adminInviteCreateSchema,
	adminRoleChangeSchema,
	type AdminInviteCreateInput,
	type AdminRoleChangeInput,
} from '@ka-book/shared';
import { can, requireAdmin, stepUp } from '@/middleware/adminAuth';
import { validate } from '@/middleware/validate';
import {
	changeAdminRole,
	createAdminInvite,
	disableAdminUser,
	listAdminTeam,
	resendAdminInvite,
} from '@/services/adminTeam';

const router = Router();

router.get('/', requireAdmin, can('team.read'), async (_req, res) => {
	const result = await listAdminTeam();
	res.status(200).json(result);
});

router.post(
	'/invites',
	requireAdmin,
	can('team.manage'),
	stepUp(15),
	validate({ body: adminInviteCreateSchema }),
	async (req, res) => {
		const body = req.validated!.body as AdminInviteCreateInput;
		const result = await createAdminInvite({
			email: body.email,
			roleKey: body.roleKey,
			actorId: req.admin!.id,
			actorRole: req.admin!.role,
			ip: req.ip,
		});
		res.status(201).json(result);
	},
);

router.post(
	'/invites/:id/resend',
	requireAdmin,
	can('team.manage'),
	async (req, res) => {
		const result = await resendAdminInvite({
			inviteId: String(req.params.id),
			actorId: req.admin!.id,
			actorRole: req.admin!.role,
			ip: req.ip,
		});
		res.status(200).json(result);
	},
);

router.patch(
	'/:id/role',
	requireAdmin,
	can('team.manage'),
	stepUp(15),
	validate({ body: adminRoleChangeSchema }),
	async (req, res) => {
		const body = req.validated!.body as AdminRoleChangeInput;
		const result = await changeAdminRole({
			targetUserId: String(req.params.id),
			newRoleKey: body.roleKey,
			reason: body.reason,
			actorId: req.admin!.id,
			actorRole: req.admin!.role,
			ip: req.ip,
		});
		res.status(200).json(result);
	},
);

router.post(
	'/:id/disable',
	requireAdmin,
	can('team.manage'),
	stepUp(15),
	async (req, res) => {
		const reason =
			typeof req.body?.reason === 'string' && req.body.reason.trim()
				? req.body.reason.trim()
				: undefined;
		const result = await disableAdminUser({
			targetUserId: String(req.params.id),
			reason,
			actorId: req.admin!.id,
			actorRole: req.admin!.role,
			ip: req.ip,
		});
		res.status(200).json(result);
	},
);

export default router;
