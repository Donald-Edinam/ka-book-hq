const PHONE_PATTERN =
  /(?:\+?233[\s\-()]?[2-9]\d{8}|(?<!\d)0[2-9]\d[\s\-]?\d{3}[\s\-]?\d{4}(?!\d))/g;
const PORTAL_TOKEN_PATTERN = /(\/p\/)[A-Za-z0-9_-]{8,}/g;
const BEARER_PATTERN = /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi;
const INLINE_SECRET_PATTERN =
  /\b(pin|otp|code|token|password|secret)\b(\s*[:=]\s*["']?)([A-Za-z0-9._-]{3,})(["']?)/gi;

function scrubWebString(input: string): string {
  return input
    .replace(PHONE_PATTERN, "[REDACTED_PHONE]")
    .replace(PORTAL_TOKEN_PATTERN, "$1[REDACTED_TOKEN]")
    .replace(BEARER_PATTERN, "$1[REDACTED]")
    .replace(INLINE_SECRET_PATTERN, "$1$2[REDACTED]$4");
}

function parseDsn(rawDsn: string) {
  try {
    const url = new URL(rawDsn.trim());
    const publicKey = url.username;
    const projectId = url.pathname.replace(/^\/+/, "").split("/")[0];
    if (!publicKey || !projectId || !url.host) return null;
    const protocol = url.protocol === "http:" ? "http:" : "https:";
    return {
      publicKey,
      envelopeUrl: `${protocol}//${url.host}/api/${projectId}/envelope/`,
    };
  } catch {
    return null;
  }
}

export async function register() {
  // Optional in local dev: if SENTRY_DSN is unset, web runs offline with zero telemetry errors.
  const dsn =
    process.env.SENTRY_DSN?.trim() ||
    process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
  if (!dsn) return;

  const parsed = parseDsn(dsn);
  if (!parsed && process.env.NODE_ENV !== "test") {
    console.warn("[ka-book/web] Invalid SENTRY_DSN; telemetry disabled.");
  }
}

export async function onRequestError(
  err: { digest?: string; message?: string; name?: string },
  request: { path: string; method: string; headers: Record<string, string | string[] | undefined> },
  context: { routerKind: string; routePath: string; routeType: string },
) {
  const dsn =
    process.env.SENTRY_DSN?.trim() ||
    process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();
  if (!dsn) return;

  const parsed = parseDsn(dsn);
  if (!parsed) return;

  const release =
    process.env.NEXT_PUBLIC_SENTRY_RELEASE?.trim() ||
    process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
    "ka-book-web@0.1.0";
  const environment =
    process.env.NEXT_PUBLIC_APP_ENV?.trim() ||
    process.env.VERCEL_ENV?.trim() ||
    process.env.NODE_ENV ||
    "development";

  const eventId = crypto.randomUUID().replace(/-/g, "");
  const event = {
    event_id: eventId,
    timestamp: Math.floor(Date.now() / 1000),
    platform: "javascript",
    level: "error",
    release,
    environment,
    exception: {
      values: [
        {
          type: err.name || "NextRequestError",
          value: scrubWebString(err.message || "Unhandled Next.js request error"),
        },
      ],
    },
    tags: {
      routerKind: context.routerKind,
      routeType: context.routeType,
      routePath: scrubWebString(context.routePath),
    },
    request: {
      method: request.method,
      url: scrubWebString(request.path),
      headers: {
        // Explicitly strip Cookie / Authorization / custom tokens
        "user-agent":
          typeof request.headers["user-agent"] === "string"
            ? request.headers["user-agent"]
            : undefined,
      },
    },
  };

  const body = [
    JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn }),
    JSON.stringify({ type: "event" }),
    JSON.stringify(event),
  ].join("\n");

  try {
    await fetch(parsed.envelopeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_client=ka-book-web/0.1.0, sentry_key=${parsed.publicKey}`,
      },
      body,
    });
  } catch {
    // Never fail a user request because telemetry is unreachable
  }
}
