import { NextFunction, Request, Response } from 'express';
import ApiError from '@/utils/ApiError';
import { Constants } from '@/config/constants';

export const requireAuth = (
	req: Request,
	_res: Response,
	next: NextFunction,
) => {
	const authHeader = req.headers.authorization;
	if (!authHeader?.startsWith('Bearer ')) {
		return next(
			new ApiError(Constants.HTTP_STATUS.UNAUTHORIZED, 'Authentication required'),
		);
	}

	// TODO: Verify JWT / session token and attach req.user
	return next();
};
