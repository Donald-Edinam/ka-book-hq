import { Router } from 'express';
import {
	adminSecuritySettingsSchema,
	type AdminSecuritySettingsInput,
} from '@ka-book/shared';
import prisma from '@/db/prisma';
import { can, requireAdmin, stepUp } from '@/middleware/adminAuth';
import { validate } from '@/middleware/validate';
import { maskSecretTail } from '@/utils/adminMasking';

const securityPolicyState = {
	requireWebAuthnForAdmins: false,
	sessionTtlHours: 12,
	stepUpWindowMinutes: 15,
};

const router = Router();

router.get('/', requireAdmin, can('settings.read'), (_req, res) => {
	res.status(200).json({
		providers: {
			payment: {
				provider: process.env.PAYMENT_PROVIDER?.trim() || 'mock',
				secretMasked: maskSecretTail(process.env.PAYSTACK_SECRET_KEY),
				webhookSecretMasked: maskSecretTail(process.env.PAYMENT_WEBHOOK_SECRET),
			},
			sms: {
				provider: process.env.SMS_PROVIDER?.trim() || 'mock',
				apiKeyMasked: maskSecretTail(
					process.env.ARKESEL_API_KEY || process.env.AGOOSMS_API_KEY,
				),
				webhookSecretMasked: maskSecretTail(process.env.SMS_WEBHOOK_SECRET),
			},
			storage: {
				bucket: process.env.R2_BUCKET?.trim() || null,
				accessKeyMasked: maskSecretTail(process.env.R2_ACCESS_KEY_ID),
			},
		},
		security: { ...securityPolicyState },
	});
});

router.patch(
	'/security',
	requireAdmin,
	can('settings.security.manage'),
	stepUp(15),
	validate({ body: adminSecuritySettingsSchema }),
	async (req, res) => {
		const body = req.validated!.body as AdminSecuritySettingsInput;
		const before = { ...securityPolicyState };

		if (body.requireWebAuthnForAdmins !== undefined) {
			securityPolicyState.requireWebAuthnForAdmins =
				body.requireWebAuthnForAdmins;
		}
		if (body.sessionTtlHours !== undefined) {
			securityPolicyState.sessionTtlHours = body.sessionTtlHours;
		}
		if (body.stepUpWindowMinutes !== undefined) {
			securityPolicyState.stepUpWindowMinutes = body.stepUpWindowMinutes;
		}

		await prisma.auditEvent.create({
			data: {
				shopId: null,
				actor: req.admin!.id,
				actorType: 'admin',
				action: 'ADMIN_SECURITY_SETTINGS_UPDATED',
				sensitive: true,
				ip: req.ip ?? null,
				metadata: {
					actorRole: req.admin!.role,
					before,
					after: { ...securityPolicyState },
				},
			},
		});

		res.status(200).json({ security: { ...securityPolicyState } });
	},
);

export default router;
