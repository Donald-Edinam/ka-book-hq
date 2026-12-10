import { NextFunction, Request, Response } from 'express';
import { ERROR_CODES } from '@ka-book/shared';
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
			new ApiError(
				Constants.HTTP_STATUS.UNAUTHORIZED,
				ERROR_CODES.UNAUTHORIZED,
				'Authentication required.',
			),
		);
	}

	// TODO (M10): Verify session cookie and PIN unlock freshness
	return next();
};
