import { Router } from 'express';
import { can, requireAdmin } from '@/middleware/adminAuth';
import { getAdminOverview } from '@/services/adminOps';

const router = Router();

router.get('/', requireAdmin, can('overview.read'), async (req, res) => {
	const rawRange = String(req.query.range ?? '7d');
	const range =
		rawRange === '30d' || rawRange === 'all' ? rawRange : '7d';
	const result = await getAdminOverview(range);
	res.status(200).json(result);
});

export default router;
