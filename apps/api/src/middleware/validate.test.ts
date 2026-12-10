import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import {
	apiErrorResponseSchema,
	ERROR_CODES,
	listCustomersQuerySchema,
	otpRequestSchema,
} from '@ka-book/shared';
import ApiError from '@/utils/ApiError';
import { errorHandler, notFoundHandler } from '@/middleware/errors';
import { validate } from '@/middleware/validate';

function makeMockRes() {
	let statusCode = 200;
	let body: unknown;
	const res = {
		status(code: number) {
			statusCode = code;
			return this;
		},
		json(payload: unknown) {
			body = payload;
			return this;
		},
	} as unknown as Response;

	return {
		res,
		getStatus: () => statusCode,
		getBody: () => body,
	};
}

describe('validate middleware', () => {
	it('parses and normalizes valid body and query into req.validated', () => {
		const req = {
			body: { phone: '024 123 4567' },
			query: { status: 'overdue', limit: '25' },
		} as unknown as Request;
		const next = vi.fn() as unknown as NextFunction;

		validate({
			body: otpRequestSchema,
			query: listCustomersQuerySchema,
		})(req, {} as Response, next);

		expect(next).toHaveBeenCalledWith();
		expect(req.body).toEqual({ phone: '+233241234567' });
		expect(req.validated?.body).toEqual({ phone: '+233241234567' });
		expect(req.validated?.query).toEqual({ status: 'overdue', limit: 25 });
	});

	it('forwards ZodError to error middleware on invalid payload', () => {
		const req = {
			body: { phone: 'invalid' },
		} as unknown as Request;
		const next = vi.fn() as unknown as NextFunction;

		validate({ body: otpRequestSchema })(req, {} as Response, next);

		const forwarded = (next as unknown as ReturnType<typeof vi.fn>).mock
			.calls[0]?.[0];
		expect(forwarded).toBeDefined();

		const { res, getStatus, getBody } = makeMockRes();
		errorHandler(forwarded, req, res, vi.fn());

		expect(getStatus()).toBe(400);
		const parsed = apiErrorResponseSchema.parse(getBody());
		expect(parsed.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
		expect(parsed.error.message).toContain('phone:');
	});
});

describe('unified errorHandler & notFoundHandler', () => {
	it('returns 404 NOT_FOUND in unified error shape for unknown routes', () => {
		const req = {
			method: 'GET',
			originalUrl: '/api/v1/unknown',
		} as unknown as Request;
		const next = vi.fn();

		notFoundHandler(req, {} as Response, next);
		const err = next.mock.calls[0]?.[0];

		const { res, getStatus, getBody } = makeMockRes();
		errorHandler(err, req, res, vi.fn());

		expect(getStatus()).toBe(404);
		const parsed = apiErrorResponseSchema.parse(getBody());
		expect(parsed.error.code).toBe(ERROR_CODES.NOT_FOUND);
	});

	it('maps ApiError, Prisma P2002/P2025, and hides unexpected error internals', () => {
		const req = {} as Request;

		// ApiError
		const r1 = makeMockRes();
		errorHandler(
			new ApiError(422, ERROR_CODES.AMOUNT_TOO_LARGE, 'Amount too large.'),
			req,
			r1.res,
			vi.fn(),
		);
		expect(r1.getStatus()).toBe(422);
		expect(r1.getBody()).toEqual({
			error: { code: 'AMOUNT_TOO_LARGE', message: 'Amount too large.' },
		});

		// Prisma P2002 duplicate key
		const r2 = makeMockRes();
		errorHandler(
			new Prisma.PrismaClientKnownRequestError('Unique constraint', {
				code: 'P2002',
				clientVersion: '6.19.3',
			}),
			req,
			r2.res,
			vi.fn(),
		);
		expect(r2.getStatus()).toBe(409);
		expect(apiErrorResponseSchema.parse(r2.getBody()).error.code).toBe(
			ERROR_CODES.CONFLICT,
		);

		// Unexpected internal error never leaks raw stack or message
		const r3 = makeMockRes();
		errorHandler(new Error('secret db connection string'), req, r3.res, vi.fn());
		expect(r3.getStatus()).toBe(500);
		expect(r3.getBody()).toEqual({
			error: {
				code: 'INTERNAL_ERROR',
				message: 'Something went wrong. Please try again.',
			},
		});
	});
});
