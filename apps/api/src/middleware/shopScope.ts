import { NextFunction, Request, Response } from 'express';
import ApiError from '@/utils/ApiError';
import { Constants } from '@/config/constants';

export const requireShopScope = (
	req: Request,
	_res: Response,
	next: NextFunction,
) => {
	if (!req.user?.shopId) {
		return next(
			new ApiError(Constants.HTTP_STATUS.FORBIDDEN, 'Shop scope required'),
		);
	}

	return next();
};
