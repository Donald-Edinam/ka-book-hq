import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mobileApi, MobileApiError } from '../lib/axios';
import { clearSessionToken, getSessionToken, setSessionToken } from '../lib/auth';
import { clearMobileDb } from '../lib/db';

export interface MobileShopInfo {
  id: string;
  name: string;
  area: string | null;
  kind: string | null;
  status: string;
}

export interface MobileOwnerInfo {
  id: string;
  phone: string;
  name: string | null;
}

export interface MobileMeResponse {
  owner: MobileOwnerInfo;
  shop: MobileShopInfo | null;
}

export const MOBILE_ME_KEY = ['mobile', 'me'] as const;

export function useMobileMe() {
  return useQuery({
    queryKey: MOBILE_ME_KEY,
    retry: false,
    queryFn: async (): Promise<MobileMeResponse | null> => {
      const token = await getSessionToken();
      if (!token) return null;
      try {
        const { data } = await mobileApi.get<MobileMeResponse>('/auth/me');
        return data;
      } catch (err) {
        if (err instanceof MobileApiError && err.status === 401) {
          await clearSessionToken();
          return null;
        }
        throw err;
      }
    },
  });
}

export function useRequestOtp() {
  return useMutation({
    mutationFn: async (phone: string) => {
      const { data } = await mobileApi.post<{ ok: boolean; expiresInSeconds: number }>(
        '/auth/otp/request',
        { phone },
      );
      return data;
    },
  });
}

export function useVerifyOtp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { phone: string; code: string }) => {
      const { data } = await mobileApi.post<{
        sessionToken: string;
        owner: MobileOwnerInfo;
        shop: MobileShopInfo | null;
      }>('/auth/otp/verify', payload);
      if (data.sessionToken) {
        await setSessionToken(data.sessionToken);
      }
      return data;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: MOBILE_ME_KEY });
    },
  });
}

export function useMobileLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      try {
        await mobileApi.post('/auth/logout');
      } finally {
        await clearSessionToken();
      }
    },
    onSuccess: () => {
      clearMobileDb();
      qc.removeQueries({ queryKey: ['mobile'] });
    },
  });
}
