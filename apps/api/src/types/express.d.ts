import 'express';

declare global {
	namespace Express {
		interface Request {
			user?: {
				id: string;
				role: string;
				shopId: string;
			};
			shopId?: string;
			validated?: {
				body?: unknown;
				query?: unknown;
				params?: unknown;
			};
		}
	}
}
