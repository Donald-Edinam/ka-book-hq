import { apiErrorResponseSchema, type ErrorCode } from "@ka-book/shared";
import axios, { AxiosError } from "axios";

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

export const apiClient = axios.create({
  baseURL: getApiBaseUrl(),
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15_000,
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (error instanceof WebApiError) {
      return Promise.reject(error);
    }

    if (error instanceof AxiosError) {
      if (!error.response) {
        return Promise.reject(
          new WebApiError(
            0,
            "NETWORK_ERROR",
            "Could not reach Ka Book. Check your internet connection and try again.",
          ),
        );
      }

      const parsed = apiErrorResponseSchema.safeParse(error.response.data);
      if (parsed.success) {
        return Promise.reject(
          new WebApiError(
            error.response.status,
            parsed.data.error.code,
            parsed.data.error.message,
          ),
        );
      }

      return Promise.reject(
        new WebApiError(
          error.response.status,
          "INTERNAL_ERROR",
          "Something went wrong. Please try again.",
        ),
      );
    }

    return Promise.reject(
      new WebApiError(
        0,
        "INTERNAL_ERROR",
        "Something went wrong. Please try again.",
      ),
    );
  },
);
