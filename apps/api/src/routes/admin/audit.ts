import { Router } from 'express';
import { can, requireAdmin } from '@/middleware/adminAuth';
import { listAuditEvents } from '@/services/adminTeam';

const router = Router();

router.get('/', requireAdmin, can('audit.read'), async (req, res) => {
	const who =
		typeof req.query.who === 'string' && req.query.who.trim()
			? req.query.who.trim()
			: undefined;
	const area =
		typeof req.query.area === 'string' && req.query.area.trim()
			? req.query.area.trim()
			: undefined;
	const from =
		typeof req.query.from === 'string' && req.query.from.trim()
			? req.query.from.trim()
			: undefined;
	const to =
		typeof req.query.to === 'string' && req.query.to.trim()
			? req.query.to.trim()
			: undefined;
	const sensitive =
		req.query.sensitive === 'true'
			? true
			: req.query.sensitive === 'false'
				? false
				: undefined;
	const cursor =
		typeof req.query.cursor === 'string' && req.query.cursor.trim()
			? req.query.cursor.trim()
			: undefined;
	const rawLimit = Number(req.query.limit ?? 30);
	const limit = Number.isFinite(rawLimit) ? rawLimit : 30;

	const result = await listAuditEvents({
		who,
		area,
		from,
		to,
		sensitive,
		cursor,
		limit,
	});
	res.status(200).json(result);
});

export default router;
