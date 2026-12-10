import { ERROR_CODES, type ErrorCode } from '@ka-book/shared';

export default class ApiError extends Error {
	public readonly statusCode: number;
	public readonly code: ErrorCode;
	public readonly isOperational: boolean;

	constructor(
		statusCode: number,
		code: ErrorCode = ERROR_CODES.INTERNAL_ERROR,
		message: string,
		isOperational = true,
	) {
		super(message);
		this.name = 'ApiError';
		this.statusCode = statusCode;
		this.code = code;
		this.isOperational = isOperational;
		Error.captureStackTrace(this, this.constructor);
	}
}
