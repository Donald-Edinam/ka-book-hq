import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { ERROR_CODES, type ErrorCode } from '@ka-book/shared';
import logger from '@/utils/logger';
import { captureException } from '@/utils/sentry';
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
			ERROR_CODES.NOT_FOUND,
			`Route not found: ${req.method} ${req.originalUrl}`,
		),
	);
};

interface ZodLikeIssue {
	path?: Array<string | number>;
	message: string;
}

function isZodError(err: unknown): err is ZodError | { name: 'ZodError'; issues: ZodLikeIssue[] } {
	if (err instanceof ZodError) return true;
	return (
		err instanceof Error &&
		err.name === 'ZodError' &&
		'issues' in err &&
		Array.isArray((err as { issues?: unknown }).issues)
	);
}

function mapKnownError(
	err: unknown,
): { status: number; code: ErrorCode; message: string; isOperational: boolean } {
	if (err instanceof ApiError) {
		return {
			status: err.statusCode,
			code: err.code,
			message: err.message,
			isOperational: err.isOperational,
		};
	}

	if (isZodError(err)) {
		const firstIssue = err.issues[0];
		const field = firstIssue?.path?.length ? `${firstIssue.path.join('.')}: ` : '';
		const message = firstIssue
			? `${field}${firstIssue.message}`
			: 'Invalid request input.';
		return {
			status: Constants.HTTP_STATUS.BAD_REQUEST,
			code: ERROR_CODES.VALIDATION_ERROR,
			message,
			isOperational: true,
		};
	}

	if (err instanceof Prisma.PrismaClientKnownRequestError) {
		if (err.code === 'P2002') {
			return {
				status: Constants.HTTP_STATUS.CONFLICT,
				code: ERROR_CODES.CONFLICT,
				message: 'A record with these details already exists.',
				isOperational: true,
			};
		}
		if (err.code === 'P2025') {
			return {
				status: Constants.HTTP_STATUS.NOT_FOUND,
				code: ERROR_CODES.NOT_FOUND,
				message: 'Requested record was not found.',
				isOperational: true,
			};
		}
	}

	if (
		err instanceof SyntaxError &&
		'status' in err &&
		(err as { status?: number }).status === 400
	) {
		return {
			status: Constants.HTTP_STATUS.BAD_REQUEST,
			code: ERROR_CODES.VALIDATION_ERROR,
			message: 'Invalid JSON request body.',
			isOperational: true,
		};
	}

	return {
		status: Constants.HTTP_STATUS.INTERNAL_ERROR,
		code: ERROR_CODES.INTERNAL_ERROR,
		message: 'Something went wrong. Please try again.',
		isOperational: false,
	};
}

export const errorHandler = (
	err: unknown,
	req: Request,
	res: Response,
	_next: NextFunction,
) => {
	const mapped = mapKnownError(err);

	if (!mapped.isOperational || mapped.status >= 500) {
		logger.error({
			msg: `[${mapped.status}] ${mapped.code}: ${mapped.message}`,
			...(config.isDevelopment && err instanceof Error && { stack: err.stack }),
		});
		void captureException(err, {
			tags: {
				code: mapped.code,
				status: String(mapped.status),
			},
			request: {
				method: req.method,
				url: req.originalUrl,
			},
		});
	} else if (config.isDevelopment) {
		logger.warn(`[${mapped.status}] ${mapped.code}: ${mapped.message}`);
	}

	// Always respond with the single documented error shape; never expose stack traces.
	res.status(mapped.status).json({
		error: {
			code: mapped.code,
			message: mapped.message,
		},
	});
};
