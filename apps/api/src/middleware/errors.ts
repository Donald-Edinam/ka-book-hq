import { NextFunction, Request, Response } from 'express';
import logger from '@/utils/logger';
import ApiError from '@/utils/ApiError';
import config from '@/config/environment';
import { Constants } from '@/config/constants';

export const notFoundHandler = (
	req: Request,
	_res: Response,
	next: NextFunction,
) => {
	next(
		new ApiError(
			Constants.HTTP_STATUS.NOT_FOUND,
			`Route not found: ${req.method} ${req.originalUrl}`,
		),
	);
};

export const errorHandler = (
	err: Error | ApiError,
	_req: Request,
	res: Response,
	_next: NextFunction,
) => {
	const status = (err as ApiError).statusCode || 500;
	const message = err.message || 'Internal Server Error';

	if (config.isDevelopment) {
		logger.error({
			msg: `[${status}] ${message}`,
			stack: err.stack,
		});
	} else {
		logger.error(`[${status}] ${message}`);
	}

	res.status(status).json({
		success: false,
		message,
		...(config.isDevelopment && { stack: err.stack }),
	});
};
