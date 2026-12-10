import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorResponseSchema, ERROR_CODES } from '@ka-book/shared';
import prisma from '@/db/prisma';
import {
	apiRequest,
	assertTestEnvironment,
	resetTestDatabase,
} from '@/test/helpers';

describe('GET /api/v1/health & Express HTTP conventions (Supertest)', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('returns 200 with db: connected when Prisma responds', async () => {
		vi.spyOn(prisma, '$queryRaw').mockResolvedValueOnce([{ '?column?': 1 }]);

		const res = await apiRequest().get('/api/v1/health');

		expect(res.status).toBe(200);
		expect(res.body).toMatchObject({
			status: 'OK',
			db: 'connected',
		});
		expect(typeof res.body.timestamp).toBe('string');
	});

	it('returns 503 with db: disconnected when Prisma is unreachable', async () => {
		vi.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(
			new Error('Connection refused'),
		);

		const res = await apiRequest().get('/api/v1/health');

		expect(res.status).toBe(503);
		expect(res.body).toMatchObject({
			status: 'DEGRADED',
			db: 'disconnected',
		});
		expect(typeof res.body.timestamp).toBe('string');
	});

	it('returns 404 in unified error shape for unknown routes', async () => {
		const res = await apiRequest().get('/api/v1/does-not-exist');

		expect(res.status).toBe(404);
		const parsed = apiErrorResponseSchema.parse(res.body);
		expect(parsed.error.code).toBe(ERROR_CODES.NOT_FOUND);
	});

	it('returns 400 VALIDATION_ERROR for malformed JSON bodies', async () => {
		const res = await apiRequest()
			.post('/api/v1/auth/login')
			.set('Content-Type', 'application/json')
			.send('{"broken":');

		expect(res.status).toBe(400);
		const parsed = apiErrorResponseSchema.parse(res.body);
		expect(parsed.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
	});
});

describe('test database reset guard', () => {
	it('refuses to wipe tables when NODE_ENV is not test', async () => {
		const mockDb = { $executeRawUnsafe: vi.fn() };

		expect(() => assertTestEnvironment({ NODE_ENV: 'development' })).toThrow(
			/expected "test"/,
		);
		await expect(
			resetTestDatabase(mockDb, { NODE_ENV: 'production' }),
		).rejects.toThrow(/expected "test"/);
		expect(mockDb.$executeRawUnsafe).not.toHaveBeenCalled();
	});

	it('truncates all Ka Book tables when NODE_ENV is test', async () => {
		const mockDb = { $executeRawUnsafe: vi.fn().mockResolvedValue(0) };

		await resetTestDatabase(mockDb, { NODE_ENV: 'test' });
		expect(mockDb.$executeRawUnsafe).toHaveBeenCalledTimes(1);
		expect(mockDb.$executeRawUnsafe.mock.calls[0]?.[0]).toContain(
			'TRUNCATE TABLE',
		);
		expect(mockDb.$executeRawUnsafe.mock.calls[0]?.[0]).toContain('"LedgerEntry"');
	});
});
