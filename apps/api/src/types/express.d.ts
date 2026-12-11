import 'express';
import type { Language, MomoNetwork, ShopStatus } from '@prisma/client';
import type { AdminRoleKey, Permission } from '@ka-book/shared';

export interface AuthenticatedShopSummary {
	id: string;
	name: string;
	area: string | null;
	kind: string | null;
	momoNumber: string | null;
	momoNetwork: MomoNetwork | null;
	language: Language;
	voiceGuide: boolean;
	creditTermsDays: number;
	status?: ShopStatus;
}

export interface AuthenticatedOwner {
	id: string;
	shopId: string;
	phone: string;
	hasPin: boolean;
	pinUnlocked: boolean;
	shop: AuthenticatedShopSummary;
}

export interface PortalCustomerContext {
	id: string;
	shopId: string;
	firstName: string;
	phone: string;
	creditLimit: number | null;
	portalFailedChecks: number;
	portalLockedUntil: Date | null;
	shop: {
		id: string;
		name: string;
		area: string | null;
		kind: string | null;
		language: Language;
		creditTermsDays: number;
		supportPhone: string | null;
	};
}

export interface AuthenticatedAdmin {
	id: string;
	email: string;
	name: string;
	role: AdminRoleKey;
	perms: readonly Permission[];
	mfaAt: Date;
	sessionId: string;
}

declare global {
	namespace Express {
		interface Request {
			owner?: AuthenticatedOwner;
			admin?: AuthenticatedAdmin;
			adminReason?: string;
			portalCustomer?: PortalCustomerContext;
			sessionId?: string;
			shopId?: string;
			validated?: {
				body?: unknown;
				query?: unknown;
				params?: unknown;
			};
		}
	}
}
