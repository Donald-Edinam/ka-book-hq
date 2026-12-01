import { Router } from 'express';
import authRoutes from '@/routes/auth';
import shopRoutes from '@/routes/shop';
import customersRoutes from '@/routes/customers';
import entriesRoutes from '@/routes/entries';
import syncRoutes from '@/routes/sync';
import productsRoutes from '@/routes/products';
import ordersRoutes from '@/routes/orders';
import portalRoutes from '@/routes/portal';
import webhooksRoutes from '@/routes/webhooks';

const router = Router();

router.get('/health', (_req, res) => {
	res.status(200).json({
		status: 'OK',
		timestamp: new Date().toISOString(),
	});
});

router.use('/auth', authRoutes);
router.use('/shop', shopRoutes);
router.use('/customers', customersRoutes);
router.use('/entries', entriesRoutes);
router.use('/sync', syncRoutes);
router.use('/products', productsRoutes);
router.use('/orders', ordersRoutes);
router.use('/portal', portalRoutes);
router.use('/webhooks', webhooksRoutes);

export default router;
