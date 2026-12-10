import crypto from 'node:crypto';

/**
 * Generates a 32-byte cryptographically random URL-safe portal link token
 * alongside its SHA-256 hash. Only the hash is ever persisted in PostgreSQL.
 */
export function generatePortalToken(): { rawToken: string; tokenHash: string } {
	const rawToken = crypto.randomBytes(32).toString('base64url');
	return {
		rawToken,
		tokenHash: hashPortalToken(rawToken),
	};
}

export function hashPortalToken(rawToken: string): string {
	return crypto.createHash('sha256').update(rawToken).digest('hex');
}
