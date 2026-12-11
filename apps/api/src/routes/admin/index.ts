import { Router } from 'express';
import adminAuthRoutes from '@/routes/admin/auth';
import adminAuditRoutes from '@/routes/admin/audit';
import adminCustomerRoutes from '@/routes/admin/customers';
import adminOverviewRoutes from '@/routes/admin/overview';
import adminShopRoutes from '@/routes/admin/shops';
import adminTeamRoutes from '@/routes/admin/team';
import adminTransactionRoutes from '@/routes/admin/transactions';

const router = Router();

router.use('/', adminAuthRoutes);
router.use('/overview', adminOverviewRoutes);
router.use('/shops', adminShopRoutes);
router.use('/customers', adminCustomerRoutes);
router.use('/transactions', adminTransactionRoutes);
router.use('/team', adminTeamRoutes);
router.use('/audit', adminAuditRoutes);

export default router;
