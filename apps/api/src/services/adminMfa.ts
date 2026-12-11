import crypto from 'node:crypto';
import { ERROR_CODES } from '@ka-book/shared';
import ApiError from '@/utils/ApiError';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const WEBAUTHN_CHALLENGE_TTL_MS = 5 * 60 * 1000;

function getMfaEncryptionKey(): Buffer {
	const configured = process.env.ADMIN_MFA_KEY?.trim();
	if (configured) {
		return crypto.createHash('sha256').update(configured).digest();
	}
	if (process.env.NODE_ENV === 'production') {
		throw new ApiError(
			503,
			ERROR_CODES.INTERNAL_ERROR,
			'ADMIN_MFA_KEY is not configured.',
		);
	}
	return crypto
		.createHash('sha256')
		.update('ka-book-dev-admin-mfa-key')
		.digest();
}

export function encryptMfaSecret(plainSecret: string): string {
	const key = getMfaEncryptionKey();
	const iv = crypto.randomBytes(12);
	const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
	const encrypted = Buffer.concat([
		cipher.update(plainSecret, 'utf8'),
		cipher.final(),
	]);
	const tag = cipher.getAuthTag();
	return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptMfaSecret(payload: string): string {
	const parts = payload.split('.');
	if (parts.length !== 3) {
		throw new ApiError(
			500,
			ERROR_CODES.INTERNAL_ERROR,
			'Invalid encrypted MFA factor.',
		);
	}
	const [ivB64, tagB64, dataB64] = parts;
	const key = getMfaEncryptionKey();
	const decipher = crypto.createDecipheriv(
		'aes-256-gcm',
		key,
		Buffer.from(ivB64!, 'base64url'),
	);
	decipher.setAuthTag(Buffer.from(tagB64!, 'base64url'));
	const decrypted = Buffer.concat([
		decipher.update(Buffer.from(dataB64!, 'base64url')),
		decipher.final(),
	]);
	return decrypted.toString('utf8');
}

export function base32Encode(buf: Buffer): string {
	let bits = 0;
	let value = 0;
	let out = '';
	for (const byte of buf) {
		value = (value << 8) | byte;
		bits += 8;
		while (bits >= 5) {
			out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
			bits -= 5;
		}
	}
	if (bits > 0) {
		out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
	}
	return out;
}

export function base32Decode(input: string): Buffer {
	const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
	let bits = 0;
	let value = 0;
	const bytes: number[] = [];
	for (const ch of clean) {
		const idx = BASE32_ALPHABET.indexOf(ch);
		if (idx === -1) continue;
		value = (value << 5) | idx;
		bits += 5;
		if (bits >= 8) {
			bytes.push((value >>> (bits - 8)) & 0xff);
			bits -= 8;
		}
	}
	return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
	return base32Encode(crypto.randomBytes(20));
}

export function buildTotpOtpAuthUrl(email: string, secret: string): string {
	const issuer = encodeURIComponent('KaBook Admin');
	const account = encodeURIComponent(email);
	return `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD_SECONDS}`;
}

export function generateTotpCode(
	secret: string,
	nowMs: number = Date.now(),
	stepOffset: number = 0,
): string {
	const key = base32Decode(secret);
	const counter = Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS) + stepOffset;
	const counterBuf = Buffer.alloc(8);
	counterBuf.writeBigUInt64BE(BigInt(counter));
	const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
	const offset = hmac[hmac.length - 1]! & 0x0f;
	const binary =
		((hmac[offset]! & 0x7f) << 24) |
		((hmac[offset + 1]! & 0xff) << 16) |
		((hmac[offset + 2]! & 0xff) << 8) |
		(hmac[offset + 3]! & 0xff);
	const otp = binary % 10 ** TOTP_DIGITS;
	return String(otp).padStart(TOTP_DIGITS, '0');
}

export function verifyTotpCode(
	secret: string,
	code: string,
	nowMs: number = Date.now(),
): boolean {
	const cleanCode = code.trim();
	if (!/^\d{6}$/.test(cleanCode)) return false;
	const providedBuf = Buffer.from(cleanCode, 'utf8');

	for (const offset of [-1, 0, 1]) {
		const expected = generateTotpCode(secret, nowMs, offset);
		const expectedBuf = Buffer.from(expected, 'utf8');
		if (crypto.timingSafeEqual(providedBuf, expectedBuf)) {
			return true;
		}
	}
	return false;
}

export function generateBackupCodes(count: number = 10): string[] {
	const codes: string[] = [];
	for (let i = 0; i < count; i += 1) {
		const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
		codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
	}
	return codes;
}

export function hashBackupCode(rawCode: string): string {
	const normalized = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
	return crypto.createHash('sha256').update(normalized).digest('hex');
}

interface WebAuthnChallengePayload {
	sessionId: string;
	adminUserId: string;
	nonce: string;
	exp: number;
}

export function issueWebAuthnChallenge(params: {
	sessionId: string;
	adminUserId: string;
	nowMs?: number;
}): string {
	const nowMs = params.nowMs ?? Date.now();
	const payload: WebAuthnChallengePayload = {
		sessionId: params.sessionId,
		adminUserId: params.adminUserId,
		nonce: crypto.randomBytes(16).toString('base64url'),
		exp: nowMs + WEBAUTHN_CHALLENGE_TTL_MS,
	};
	const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString(
		'base64url',
	);
	const sig = crypto
		.createHmac('sha256', getMfaEncryptionKey())
		.update(encoded)
		.digest('base64url');
	return `${encoded}.${sig}`;
}

export function verifyWebAuthnChallenge(
	challenge: string,
	expectedSessionId: string,
	expectedAdminUserId: string,
	nowMs: number = Date.now(),
): boolean {
	const parts = challenge.split('.');
	if (parts.length !== 2) return false;
	const [encoded, sig] = parts;
	if (!encoded || !sig) return false;

	const expectedSig = crypto
		.createHmac('sha256', getMfaEncryptionKey())
		.update(encoded)
		.digest('base64url');
	const sigBuf = Buffer.from(sig, 'utf8');
	const expectedBuf = Buffer.from(expectedSig, 'utf8');
	if (
		sigBuf.length !== expectedBuf.length ||
		!crypto.timingSafeEqual(sigBuf, expectedBuf)
	) {
		return false;
	}

	try {
		const decoded = JSON.parse(
			Buffer.from(encoded, 'base64url').toString('utf8'),
		) as Partial<WebAuthnChallengePayload>;
		return (
			decoded.sessionId === expectedSessionId &&
			decoded.adminUserId === expectedAdminUserId &&
			typeof decoded.exp === 'number' &&
			decoded.exp > nowMs
		);
	} catch {
		return false;
	}
}

export function verifyWebAuthnAssertionSignature(params: {
	publicKeyPemOrB64: string;
	authenticatorDataB64: string;
	clientDataJsonB64: string;
	signatureB64: string;
	expectedChallenge: string;
}): boolean {
	try {
		const clientDataBuf = Buffer.from(params.clientDataJsonB64, 'base64url');
		const clientData = JSON.parse(clientDataBuf.toString('utf8')) as {
			type?: string;
			challenge?: string;
		};
		if (
			clientData.type !== 'webauthn.get' ||
			clientData.challenge !== params.expectedChallenge
		) {
			return false;
		}

		const authDataBuf = Buffer.from(params.authenticatorDataB64, 'base64url');
		const clientHash = crypto.createHash('sha256').update(clientDataBuf).digest();
		const signedPayload = Buffer.concat([authDataBuf, clientHash]);
		const sigBuf = Buffer.from(params.signatureB64, 'base64url');

		const keyInput = params.publicKeyPemOrB64.includes('BEGIN PUBLIC KEY')
			? params.publicKeyPemOrB64
			: crypto.createPublicKey({
					key: Buffer.from(params.publicKeyPemOrB64, 'base64url'),
					format: 'der',
					type: 'spki',
				});

		return crypto.verify('sha256', signedPayload, keyInput, sigBuf);
	} catch {
		return false;
	}
}
