import { NextFunction, Request, Response } from 'express';
import { ERROR_CODES } from '@ka-book/shared';
import ApiError from '@/utils/ApiError';
import { Constants } from '@/config/constants';

/**
 * Enforces strict multi-tenant shop isolation.
 * Always derives req.shopId from the authenticated session (req.owner.shopId),
 * never from request body, query, or params.
 */
export const shopScope = (req: Request, _res: Response, next: NextFunction) => {
	if (!req.owner?.shopId) {
		return next(
			new ApiError(
				Constants.HTTP_STATUS.FORBIDDEN,
				ERROR_CODES.FORBIDDEN,
				'Shop scope required.',
			),
		);
	}

	req.shopId = req.owner.shopId;
	return next();
};

/** Alias preserved for existing route stubs. */
export const requireShopScope = shopScope;
