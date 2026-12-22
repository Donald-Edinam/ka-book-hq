import crypto from 'node:crypto';
import logger from '@/utils/logger';

export interface SentryDsnParts {
	publicKey: string;
	host: string;
	projectId: string;
	envelopeUrl: string;
}

export interface SentryEventPayload {
	event_id: string;
	timestamp: number;
	platform: 'node';
	level: 'error' | 'warning' | 'info';
	release: string;
	environment: string;
	exception?: {
		values: Array<{
			type: string;
			value: string;
			stacktrace?: { frames: Array<{ filename: string }> };
		}>;
	};
	message?: string;
	tags?: Record<string, string>;
	extra?: Record<string, unknown>;
	request?: {
		method?: string;
		url?: string;
		headers?: Record<string, string>;
	};
}

const SENSITIVE_KEY_PATTERN =
	/^(authorization|cookie|set-cookie|x-api-key|token|access_token|refresh_token|pin|pinhash|otp|code|password|secret|phone|momonumber|tophone|portaltoken|portal_token)$/i;

// Matches Ghana E.164 (+233...), local Ghana (024/055/etc.), and international phone strings
const PHONE_PATTERN = /(?:\+?233[\s\-()]?[2-9]\d{8}|(?<!\d)0[2-9]\d[\s\-]?\d{3}[\s\-]?\d{4}(?!\d))/g;
// Matches customer portal paths /p/<token>
const PORTAL_TOKEN_PATTERN = /(\/p\/)[A-Za-z0-9_-]{8,}/g;
// Matches Bearer tokens & long hex/JWT secrets
const BEARER_PATTERN = /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi;
// Matches inline key=value or "pin":"1234" / "otp":"123456"
const INLINE_SECRET_PATTERN =
	/\b(pin|otp|code|token|password|secret)\b(\s*[:=]\s*["']?)([A-Za-z0-9._-]{3,})(["']?)/gi;

export function scrubStringPii(input: string): string {
	return input
		.replace(PHONE_PATTERN, '[REDACTED_PHONE]')
		.replace(PORTAL_TOKEN_PATTERN, '$1[REDACTED_TOKEN]')
		.replace(BEARER_PATTERN, '$1[REDACTED]')
		.replace(INLINE_SECRET_PATTERN, '$1$2[REDACTED]$4');
}

export function scrubPii<T>(value: T, depth: number = 0): T {
	if (depth > 8 || value === null || value === undefined) {
		return value;
	}
	if (typeof value === 'string') {
		return scrubStringPii(value) as T;
	}
	if (Array.isArray(value)) {
		return value.map((item) => scrubPii(item, depth + 1)) as T;
	}
	if (typeof value === 'object') {
		const out: Record<string, unknown> = {};
		for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
			if (SENSITIVE_KEY_PATTERN.test(key)) {
				out[key] = '[REDACTED]';
			} else {
				out[key] = scrubPii(val, depth + 1);
			}
		}
		return out as T;
	}
	return value;
}

export function parseSentryDsn(dsn: string): SentryDsnParts | null {
	try {
		const url = new URL(dsn.trim());
		const publicKey = url.username;
		const projectId = url.pathname.replace(/^\/+/, '').split('/')[0];
		if (!publicKey || !projectId || !url.host) return null;
		const protocol = url.protocol === 'http:' ? 'http:' : 'https:';
		return {
			publicKey,
			host: url.host,
			projectId,
			envelopeUrl: `${protocol}//${url.host}/api/${projectId}/envelope/`,
		};
	} catch {
		return null;
	}
}

let dsnParts: SentryDsnParts | null = null;
let sentryRelease = 'ka-book-api@0.1.0';
let sentryEnvironment = 'local';
let initialized = false;

export function initSentry(): boolean {
	if (initialized) return dsnParts !== null;
	initialized = true;

	const rawDsn = process.env.SENTRY_DSN?.trim();
	sentryRelease =
		process.env.SENTRY_RELEASE?.trim() ||
		process.env.KOYEB_GIT_SHA?.trim() ||
		process.env.GIT_SHA?.trim() ||
		'ka-book-api@0.1.0';
	sentryEnvironment =
		process.env.APP_ENV?.trim() || process.env.NODE_ENV?.trim() || 'local';

	if (!rawDsn) {
		// Optional in local/offline dev — zero telemetry errors
		return false;
	}

	const parsed = parseSentryDsn(rawDsn);
	if (!parsed) {
		logger.warn('SENTRY_DSN is set but invalid; error telemetry disabled.');
		return false;
	}

	dsnParts = parsed;
	logger.info(
		`Sentry initialized (env=${sentryEnvironment}, release=${sentryRelease})`,
	);
	return true;
}

export function beforeSendSentryEvent(
	event: SentryEventPayload,
): SentryEventPayload {
	return scrubPii(event);
}

export interface CaptureContext {
	tags?: Record<string, string>;
	extra?: Record<string, unknown>;
	request?: {
		method?: string;
		url?: string;
		headers?: Record<string, string>;
	};
}

export function buildSentryEvent(
	err: unknown,
	context?: CaptureContext,
): SentryEventPayload {
	const errorObj = err instanceof Error ? err : new Error(String(err));
	const rawEvent: SentryEventPayload = {
		event_id: crypto.randomUUID().replace(/-/g, ''),
		timestamp: Math.floor(Date.now() / 1000),
		platform: 'node',
		level: 'error',
		release: sentryRelease,
		environment: sentryEnvironment,
		exception: {
			values: [
				{
					type: errorObj.name || 'Error',
					value: errorObj.message || 'Unknown error',
				},
			],
		},
		...(context?.tags ? { tags: context.tags } : {}),
		...(context?.extra ? { extra: context.extra } : {}),
		...(context?.request ? { request: context.request } : {}),
	};

	return beforeSendSentryEvent(rawEvent);
}

export async function captureException(
	err: unknown,
	context?: CaptureContext,
): Promise<boolean> {
	if (!initialized) {
		initSentry();
	}
	if (!dsnParts) {
		return false;
	}

	const event = buildSentryEvent(err, context);
	const envelopeHeader = JSON.stringify({
		event_id: event.event_id,
		sent_at: new Date().toISOString(),
		dsn: process.env.SENTRY_DSN,
	});
	const itemHeader = JSON.stringify({ type: 'event' });
	const body = `${envelopeHeader}\n${itemHeader}\n${JSON.stringify(event)}`;

	try {
		const res = await fetch(dsnParts.envelopeUrl, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/x-sentry-envelope',
				'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=ka-book-api/0.1.0, sentry_key=${dsnParts.publicKey}`,
			},
			body,
		});
		return res.ok;
	} catch {
		// Never crash the API if Sentry is unreachable
		return false;
	}
}
