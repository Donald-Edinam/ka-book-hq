import { apiErrorResponseSchema, type ErrorCode } from '@ka-book/shared';
import axios, { AxiosError } from 'axios';
import { getSessionToken } from './storage';

const DEFAULT_API_URL = 'http://localhost:4000/api/v1';

export function getApiBaseUrl(): string {
  return process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '') || DEFAULT_API_URL;
}

export class MobileApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | 'NETWORK_ERROR';

  constructor(
    status: number,
    code: ErrorCode | 'NETWORK_ERROR',
    message: string,
  ) {
    super(message);
    this.name = 'MobileApiError';
    this.status = status;
    this.code = code;
  }
}

export const mobileApi = axios.create({
  baseURL: getApiBaseUrl(),
  headers: {
    'x-client-type': 'mobile',
    'Content-Type': 'application/json',
  },
  timeout: 15_000,
});

mobileApi.interceptors.request.use(async (config) => {
  const token = await getSessionToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

mobileApi.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (error instanceof MobileApiError) {
      return Promise.reject(error);
    }

    if (error instanceof AxiosError) {
      if (!error.response) {
        return Promise.reject(
          new MobileApiError(
            0,
            'NETWORK_ERROR',
            'No internet connection. Changes are saved offline and will sync automatically.',
          ),
        );
      }

      const parsed = apiErrorResponseSchema.safeParse(error.response.data);
      if (parsed.success) {
        return Promise.reject(
          new MobileApiError(
            error.response.status,
            parsed.data.error.code,
            parsed.data.error.message,
          ),
        );
      }

      return Promise.reject(
        new MobileApiError(
          error.response.status,
          'INTERNAL_ERROR',
          'Something went wrong. Please try again.',
        ),
      );
    }

    return Promise.reject(
      new MobileApiError(
        0,
        'INTERNAL_ERROR',
        'Something went wrong. Please try again.',
      ),
    );
  },
);
