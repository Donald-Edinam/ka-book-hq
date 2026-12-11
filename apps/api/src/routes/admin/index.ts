import { Router } from 'express';
import adminAuthRoutes from '@/routes/admin/auth';
import adminAuditRoutes from '@/routes/admin/audit';
import adminCustomerRoutes from '@/routes/admin/customers';
import adminExportRoutes from '@/routes/admin/exports';
import adminOverviewRoutes from '@/routes/admin/overview';
import adminPaymentRoutes from '@/routes/admin/payments';
import adminPrivacyRoutes from '@/routes/admin/privacy';
import adminSettingRoutes from '@/routes/admin/settings';
import adminShopRoutes from '@/routes/admin/shops';
import adminSmsRoutes from '@/routes/admin/sms';
import adminTeamRoutes from '@/routes/admin/team';
import adminTransactionRoutes from '@/routes/admin/transactions';

export const adminWorkRouter = Router();

adminWorkRouter.use('/overview', adminOverviewRoutes);
adminWorkRouter.use('/shops', adminShopRoutes);
adminWorkRouter.use('/customers', adminCustomerRoutes);
adminWorkRouter.use('/transactions', adminTransactionRoutes);
adminWorkRouter.use('/payments', adminPaymentRoutes);
adminWorkRouter.use('/sms', adminSmsRoutes);
adminWorkRouter.use('/team', adminTeamRoutes);
adminWorkRouter.use('/audit', adminAuditRoutes);
adminWorkRouter.use('/exports', adminExportRoutes);
adminWorkRouter.use('/settings', adminSettingRoutes);
adminWorkRouter.use('/privacy-requests', adminPrivacyRoutes);

const router = Router();
router.use('/', adminAuthRoutes);
router.use('/', adminWorkRouter);

export default router;
