import { NextFunction, Request, Response } from 'express';
import { ZodTypeAny } from 'zod';

export interface ValidateSchemas {
	body?: ZodTypeAny;
	query?: ZodTypeAny;
	params?: ZodTypeAny;
}

/**
 * Validates request body, query, and/or params with @ka-book/shared Zod schemas.
 * Stores parsed/normalized results in req.validated (and updates req.body directly)
 * without reassigning Express 5's read-only req.query getter.
 */
export const validate =
	(schemas: ValidateSchemas) =>
	(req: Request, _res: Response, next: NextFunction) => {
		try {
			req.validated = req.validated ?? {};

			if (schemas.body) {
				const parsedBody = schemas.body.parse(req.body);
				req.body = parsedBody;
				req.validated.body = parsedBody;
			}

			if (schemas.query) {
				req.validated.query = schemas.query.parse(req.query);
			}

			if (schemas.params) {
				req.validated.params = schemas.params.parse(req.params);
			}

			next();
		} catch (err) {
			next(err);
		}
	};
