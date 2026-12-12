import { apiClient, getApiBaseUrl, WebApiError } from "./axios";

export { apiClient, getApiBaseUrl, WebApiError };

export interface ApiFetchOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  idempotencyKey?: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

/**
 * Thin Axios-backed helper retained for compatibility with syncEngine & low-level callers.
 * New UI code should use Axios + TanStack React Query hooks in `apps/web/hooks/`.
 */
export async function apiFetch<T>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const response = await apiClient.request<T>({
    url: path.startsWith("/") ? path : `/${path}`,
    method: options.method ?? "GET",
    data: options.body,
    signal: options.signal,
    headers: {
      ...(options.idempotencyKey
        ? { "Idempotency-Key": options.idempotencyKey }
        : {}),
      ...options.headers,
    },
  });
  return response.data;
}
