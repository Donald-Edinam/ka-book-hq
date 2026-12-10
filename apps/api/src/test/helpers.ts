import request from 'supertest';
import type { PrismaClient } from '@prisma/client';
import app from '@/app';

/**
 * Supertest client bound directly to the Express app (no open network port needed).
 */
export function apiRequest() {
	return request(app);
}

/**
 * Guard preventing destructive test DB helpers from ever running outside NODE_ENV=test.
 */
export function assertTestEnvironment(env: NodeJS.ProcessEnv = process.env): void {
	if (env.NODE_ENV !== 'test') {
		throw new Error(
			`Refusing to run destructive test helper when NODE_ENV="${env.NODE_ENV ?? 'undefined'}" (expected "test").`,
		);
	}
}

export function hasTestDatabase(env: NodeJS.ProcessEnv = process.env): boolean {
	return Boolean(env.TEST_DATABASE_URL);
}

const TABLES_TO_TRUNCATE = [
	'"AuditEvent"',
	'"OtpCode"',
	'"SmsMessage"',
	'"Payment"',
	'"Order"',
	'"Product"',
	'"LedgerEntry"',
	'"Customer"',
	'"Session"',
	'"Owner"',
	'"Shop"',
] as const;

/**
 * Truncates all Ka Book tables cleanly between Postgres-backed integration tests.
 * Always enforces NODE_ENV === "test" before executing.
 */
export async function resetTestDatabase(
	db: Pick<PrismaClient, '$executeRawUnsafe'>,
	env: NodeJS.ProcessEnv = process.env,
): Promise<void> {
	assertTestEnvironment(env);
	await db.$executeRawUnsafe(
		`TRUNCATE TABLE ${TABLES_TO_TRUNCATE.join(', ')} RESTART IDENTITY CASCADE`,
	);
}
