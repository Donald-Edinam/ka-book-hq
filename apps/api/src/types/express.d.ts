import 'express';
import type { Language, MomoNetwork } from '@prisma/client';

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
}

export interface AuthenticatedOwner {
	id: string;
	shopId: string;
	phone: string;
	hasPin: boolean;
	pinUnlocked: boolean;
	shop: AuthenticatedShopSummary;
}

declare global {
	namespace Express {
		interface Request {
			owner?: AuthenticatedOwner;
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
