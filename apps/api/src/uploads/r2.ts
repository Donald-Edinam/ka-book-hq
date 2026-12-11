import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { ProductPhotoUploadInput } from '@ka-book/shared';

export const SIGNED_UPLOAD_TTL_SECONDS = 300; // 5 minutes

export interface SignedUploadResult {
	provider: 'r2';
	method: 'PUT';
	uploadUrl: string;
	publicUrl: string;
	key: string;
	headers: {
		'Content-Type': string;
		'Content-Length': string;
	};
	expiresInSeconds: number;
}

export interface ProductPhotoUploadAdapter {
	createSignedProductPhotoUpload(params: {
		shopId: string;
		input: ProductPhotoUploadInput;
		now?: Date;
	}): SignedUploadResult;
}

export interface R2Config {
	accountId: string;
	accessKeyId: string;
	secretAccessKey: string;
	bucket: string;
	publicUrl: string;
}

const MIME_TO_EXT: Record<ProductPhotoUploadInput['contentType'], string> = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp',
};

function sha256Hex(value: string): string {
	return createHash('sha256').update(value, 'utf8').digest('hex');
}

function hmacSha256(key: Buffer | string, value: string): Buffer {
	return createHmac('sha256', key).update(value, 'utf8').digest();
}

function encodeRfc3986(value: string): string {
	return encodeURIComponent(value).replace(
		/[!'()*]/g,
		(c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
	);
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
	const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
	return {
		amzDate: iso, // YYYYMMDDTHHMMSSZ
		dateStamp: iso.slice(0, 8), // YYYYMMDD
	};
}

/**
 * Generates an AWS Signature Version 4 (S3v4) presigned PUT URL for Cloudflare R2.
 * Locks both Content-Type and Content-Length into X-Amz-SignedHeaders so R2 enforces
 * the validated image MIME type and <= 2 MB file size directly at the edge.
 */
export class CloudflareR2UploadAdapter implements ProductPhotoUploadAdapter {
	private readonly config: R2Config;

	constructor(config: R2Config) {
		this.config = {
			accountId: config.accountId.trim(),
			accessKeyId: config.accessKeyId.trim(),
			secretAccessKey: config.secretAccessKey.trim(),
			bucket: config.bucket.trim(),
			publicUrl: config.publicUrl.trim().replace(/\/+$/, ''),
		};
	}

	createSignedProductPhotoUpload(params: {
		shopId: string;
		input: ProductPhotoUploadInput;
		now?: Date;
	}): SignedUploadResult {
		const { shopId, input, now = new Date() } = params;
		const ext = MIME_TO_EXT[input.contentType];
		const key = `shops/${shopId}/products/${randomUUID()}.${ext}`;
		const host = `${this.config.accountId}.r2.cloudflarestorage.com`;
		const canonicalUri = `/${encodeRfc3986(this.config.bucket)}/${key
			.split('/')
			.map(encodeRfc3986)
			.join('/')}`;

		const region = 'auto';
		const service = 's3';
		const { amzDate, dateStamp } = formatAmzDate(now);
		const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
		const signedHeaders = 'content-length;content-type;host';

		const queryEntries: Array<[string, string]> = [
			['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
			['X-Amz-Credential', `${this.config.accessKeyId}/${credentialScope}`],
			['X-Amz-Date', amzDate],
			['X-Amz-Expires', String(SIGNED_UPLOAD_TTL_SECONDS)],
			['X-Amz-SignedHeaders', signedHeaders],
		];

		const canonicalQueryString = queryEntries
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
			.join('&');

		const canonicalHeaders = [
			`content-length:${input.sizeBytes}`,
			`content-type:${input.contentType}`,
			`host:${host}`,
			'',
		].join('\n');

		const canonicalRequest = [
			'PUT',
			canonicalUri,
			canonicalQueryString,
			canonicalHeaders,
			signedHeaders,
			'UNSIGNED-PAYLOAD',
		].join('\n');

		const stringToSign = [
			'AWS4-HMAC-SHA256',
			amzDate,
			credentialScope,
			sha256Hex(canonicalRequest),
		].join('\n');

		const kDate = hmacSha256(`AWS4${this.config.secretAccessKey}`, dateStamp);
		const kRegion = hmacSha256(kDate, region);
		const kService = hmacSha256(kRegion, service);
		const kSigning = hmacSha256(kService, 'aws4_request');
		const signature = hmacSha256(kSigning, stringToSign).toString('hex');

		const uploadUrl = `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
		const publicUrl = `${this.config.publicUrl}/${key}`;

		return {
			provider: 'r2',
			method: 'PUT',
			uploadUrl,
			publicUrl,
			key,
			headers: {
				'Content-Type': input.contentType,
				'Content-Length': String(input.sizeBytes),
			},
			expiresInSeconds: SIGNED_UPLOAD_TTL_SECONDS,
		};
	}
}

let activeUploadAdapter: ProductPhotoUploadAdapter | null = null;

export function createUploadAdapterFromEnv(
	env: Record<string, string | undefined> = process.env,
): ProductPhotoUploadAdapter {
	const accountId = env.R2_ACCOUNT_ID?.trim();
	const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
	const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
	const bucket = env.R2_BUCKET?.trim();
	const publicUrl = env.R2_PUBLIC_URL?.trim();

	if (accountId && accessKeyId && secretAccessKey && bucket && publicUrl) {
		return new CloudflareR2UploadAdapter({
			accountId,
			accessKeyId,
			secretAccessKey,
			bucket,
			publicUrl,
		});
	}

	if (env.NODE_ENV === 'test' || env.NODE_ENV === 'development') {
		return new CloudflareR2UploadAdapter({
			accountId: accountId || 'dev-r2-account',
			accessKeyId: accessKeyId || 'dev-r2-access-key',
			secretAccessKey: secretAccessKey || 'dev-r2-secret-key',
			bucket: bucket || 'ka-book-dev',
			publicUrl: publicUrl || 'https://media.dev.kabook.app',
		});
	}

	throw new Error(
		'Missing Cloudflare R2 configuration: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, and R2_PUBLIC_URL are required.',
	);
}

export function getUploadAdapter(): ProductPhotoUploadAdapter {
	if (!activeUploadAdapter) {
		activeUploadAdapter = createUploadAdapterFromEnv();
	}
	return activeUploadAdapter;
}

export function setUploadAdapter(adapter: ProductPhotoUploadAdapter): void {
	activeUploadAdapter = adapter;
}

export function resetUploadAdapter(): void {
	activeUploadAdapter = null;
}
