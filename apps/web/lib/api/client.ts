import { apiErrorResponseSchema, type ErrorCode } from "@ka-book/shared";

const DEFAULT_API_BASE = "http://localhost:4000/api/v1";

export function getApiBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || DEFAULT_API_BASE
  );
}

export class WebApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | "NETWORK_ERROR";

  constructor(
    status: number,
    code: ErrorCode | "NETWORK_ERROR",
    message: string,
  ) {
    super(message);
    this.name = "WebApiError";
    this.status = status;
    this.code = code;
  }
}

export interface ApiFetchOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  idempotencyKey?: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const url = `${getApiBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(options.idempotencyKey
      ? { "Idempotency-Key": options.idempotencyKey }
      : {}),
    ...options.headers,
  };

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? "GET",
      credentials: "include",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch {
    throw new WebApiError(
      0,
      "NETWORK_ERROR",
      "Could not reach Ka Book. Check your internet connection and try again.",
    );
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const parsed = apiErrorResponseSchema.safeParse(data);
    if (parsed.success) {
      throw new WebApiError(
        response.status,
        parsed.data.error.code,
        parsed.data.error.message,
      );
    }
    throw new WebApiError(
      response.status,
      "INTERNAL_ERROR",
      "Something went wrong. Please try again.",
    );
  }

  return data as T;
}
