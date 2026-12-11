import { apiErrorResponseSchema, type ApiErrorResponse } from '@ka-book/shared';

const DEFAULT_API_URL = 'http://localhost:4000/api/v1';

export function getApiBaseUrl(): string {
  return process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '') || DEFAULT_API_URL;
}

export class MobileApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function mobileApiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    sessionToken?: string | null;
    headers?: Record<string, string>;
  } = {},
): Promise<T> {
  const url = `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  const headers: Record<string, string> = {
    'x-client-type': 'mobile',
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options.sessionToken
      ? { Authorization: `Bearer ${options.sessionToken}` }
      : {}),
    ...options.headers,
  };

  const response = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  const data = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const parsed = apiErrorResponseSchema.safeParse(data);
    if (parsed.success) {
      const err: ApiErrorResponse = parsed.data;
      throw new MobileApiError(response.status, err.error.code, err.error.message);
    }
    throw new MobileApiError(
      response.status,
      'INTERNAL_ERROR',
      'Something went wrong. Please try again.',
    );
  }

  return data as T;
}
