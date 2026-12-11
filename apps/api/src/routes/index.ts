import { Router } from 'express';
import prisma from '@/db/prisma';
import authRoutes from '@/routes/auth';
import shopRoutes from '@/routes/shop';
import customersRoutes from '@/routes/customers';
import entriesRoutes from '@/routes/entries';
import dashboardRoutes from '@/routes/dashboard';
import notificationsRoutes from '@/routes/notifications';
import syncRoutes from '@/routes/sync';
import productsRoutes from '@/routes/products';
import uploadsRoutes from '@/routes/uploads';
import ordersRoutes from '@/routes/orders';
import remindersRoutes from '@/routes/reminders';
import smsRoutes from '@/routes/sms';
import portalRoutes from '@/routes/portal';
import paymentsRoutes from '@/routes/payments';
import webhooksRoutes from '@/routes/webhooks';
import internalRoutes from '@/routes/internal';
import adminRoutes from '@/routes/admin';

const router = Router();

router.get('/health', async (_req, res) => {
	const timestamp = new Date().toISOString();
	try {
		await prisma.$queryRaw`SELECT 1`;
		res.status(200).json({
			status: 'OK',
			db: 'connected',
			timestamp,
		});
	} catch {
		res.status(503).json({
			status: 'DEGRADED',
			db: 'disconnected',
			timestamp,
		});
	}
});

router.use('/auth', authRoutes);
router.use('/shop', shopRoutes);
router.use('/customers', customersRoutes);
router.use('/entries', entriesRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/notifications', notificationsRoutes);
router.use('/sync', syncRoutes);
router.use('/products', productsRoutes);
router.use('/uploads', uploadsRoutes);
router.use('/orders', ordersRoutes);
router.use('/reminders', remindersRoutes);
router.use('/sms', smsRoutes);
router.use('/portal', portalRoutes);
router.use('/payments', paymentsRoutes);
router.use('/webhooks', webhooksRoutes);
router.use('/internal', internalRoutes);
router.use('/admin', adminRoutes);

export default router;
