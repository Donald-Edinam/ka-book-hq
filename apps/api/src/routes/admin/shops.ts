import type { ShopStatus } from '@prisma/client';
import { Router } from 'express';
import {
	can,
	needsReason,
	requireAdmin,
	stepUp,
} from '@/middleware/adminAuth';
import {
	getAdminShopDetail,
	listAdminShops,
	setAdminShopFlag,
	setAdminShopStatus,
	signOutShopOwnerSessions,
} from '@/services/adminOps';

const router = Router();

router.get('/', requireAdmin, can('shops.read'), async (req, res) => {
	const rawStatus =
		typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
	const status =
		rawStatus === 'ACTIVE' ||
		rawStatus === 'PAUSED' ||
		rawStatus === 'CLOSED'
			? (rawStatus as ShopStatus)
			: undefined;
	const flagged =
		req.query.flagged === 'true'
			? true
			: req.query.flagged === 'false'
				? false
				: undefined;
	const q =
		typeof req.query.q === 'string' && req.query.q.trim()
			? req.query.q.trim()
			: undefined;
	const cursor =
		typeof req.query.cursor === 'string' && req.query.cursor.trim()
			? req.query.cursor.trim()
			: undefined;
	const rawLimit = Number(req.query.limit ?? 25);
	const limit = Number.isFinite(rawLimit) ? rawLimit : 25;

	const result = await listAdminShops({ status, flagged, q, cursor, limit });
	res.status(200).json(result);
});

router.get('/:id', requireAdmin, can('shops.read'), async (req, res) => {
	const result = await getAdminShopDetail(String(req.params.id));
	res.status(200).json(result);
});

router.post(
	'/:id/pause',
	requireAdmin,
	can('shops.pause'),
	stepUp(15),
	needsReason,
	async (req, res) => {
		const result = await setAdminShopStatus({
			shopId: String(req.params.id),
			status: 'PAUSED',
			reason: req.adminReason!,
			actorId: req.admin!.id,
			actorRole: req.admin!.role,
			ip: req.ip,
		});
		res.status(200).json(result);
	},
);

router.post(
	'/:id/unpause',
	requireAdmin,
	can('shops.pause'),
	stepUp(15),
	needsReason,
	async (req, res) => {
		const result = await setAdminShopStatus({
			shopId: String(req.params.id),
			status: 'ACTIVE',
			reason: req.adminReason!,
			actorId: req.admin!.id,
			actorRole: req.admin!.role,
			ip: req.ip,
		});
		res.status(200).json(result);
	},
);

router.post(
	'/:id/flag',
	requireAdmin,
	can('shops.pause'),
	needsReason,
	async (req, res) => {
		const result = await setAdminShopFlag({
			shopId: String(req.params.id),
			flagged: true,
			reason: req.adminReason!,
			actorId: req.admin!.id,
			actorRole: req.admin!.role,
			ip: req.ip,
		});
		res.status(200).json(result);
	},
);

router.delete(
	'/:id/flag',
	requireAdmin,
	can('shops.pause'),
	needsReason,
	async (req, res) => {
		const result = await setAdminShopFlag({
			shopId: String(req.params.id),
			flagged: false,
			reason: req.adminReason!,
			actorId: req.admin!.id,
			actorRole: req.admin!.role,
			ip: req.ip,
		});
		res.status(200).json(result);
	},
);

router.post(
	'/:id/sign-out-owner',
	requireAdmin,
	can('shops.reset_owner_sessions'),
	needsReason,
	async (req, res) => {
		const result = await signOutShopOwnerSessions({
			shopId: String(req.params.id),
			reason: req.adminReason!,
			actorId: req.admin!.id,
			actorRole: req.admin!.role,
			ip: req.ip,
		});
		res.status(200).json(result);
	},
);

export default router;
