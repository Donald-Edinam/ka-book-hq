import { NextFunction, Request, Response } from 'express';
import { ERROR_CODES } from '@ka-book/shared';
import ApiError from '@/utils/ApiError';
import { Constants } from '@/config/constants';

export const requireShopScope = (
	req: Request,
	_res: Response,
	next: NextFunction,
) => {
	if (!req.user?.shopId) {
		return next(
			new ApiError(
				Constants.HTTP_STATUS.FORBIDDEN,
				ERROR_CODES.FORBIDDEN,
				'Shop scope required.',
			),
		);
	}

	req.shopId = req.user.shopId;
	return next();
};
