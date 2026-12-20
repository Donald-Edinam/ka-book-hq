import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  clearOwnerPin,
  clearSessionToken,
  getSessionToken,
  setOwnerPin,
  setSessionToken,
  touchLastActiveAt,
} from '../lib/auth';
import { mobileApi, MobileApiError } from '../lib/axios';
import { clearMobileDb } from '../lib/db';

export interface MobileShopInfo {
  id: string;
  name: string;
  area?: string | null;
  kind?: string | null;
  momoNumber?: string | null;
  momoNetwork?: 'MTN' | 'TELECEL' | 'AIRTELTIGO' | null;
  language: string;
  voiceGuide: boolean;
  creditTermsDays?: number;
}

export interface MobileOwnerInfo {
  id: string;
  phone: string;
  shopId: string;
  hasPin?: boolean;
  pinUnlocked?: boolean;
}

export interface MobileMeResponse {
  owner: MobileOwnerInfo;
  shop: MobileShopInfo;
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
      const { data } = await mobileApi.post<{ ok: boolean }>('/auth/otp', {
        phone,
      });
      return data;
    },
  });
}

export function useRequestOtpCall() {
  return useMutation({
    mutationFn: async (phone: string) => {
      const { data } = await mobileApi.post<{ ok: boolean }>('/auth/otp/call', {
        phone,
      });
      return data;
    },
  });
}

export function useVerifyOtp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { phone: string; code: string }) => {
      const { data } = await mobileApi.post<{
        isNewOwner: boolean;
        needsPinSetup: boolean;
        sessionToken?: string;
        owner: MobileOwnerInfo;
        shop: MobileShopInfo;
      }>('/auth/verify', payload);
      if (data.sessionToken) {
        await setSessionToken(data.sessionToken);
      }
      await touchLastActiveAt();
      return data;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: MOBILE_ME_KEY });
    },
  });
}

export function useSetPin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (pin: string) => {
      const { data } = await mobileApi.post<{ pinSet: boolean }>('/auth/pin', {
        pin,
      });
      await setOwnerPin(pin);
      await touchLastActiveAt();
      return data;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: MOBILE_ME_KEY });
    },
  });
}

export function useUnlockPin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (pin: string) => {
      const { data } = await mobileApi.post<{ unlocked: boolean }>(
        '/auth/pin/unlock',
        { pin },
      );
      await touchLastActiveAt();
      return data;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: MOBILE_ME_KEY });
    },
  });
}

export function useUpdateShop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      name?: string;
      area?: string;
      kind?: string;
      language?: 'en' | 'tw';
      voiceGuide?: boolean;
      creditTermsDays?: number;
    }) => {
      const { data } = await mobileApi.patch<{ shop: MobileShopInfo }>(
        '/shop',
        payload,
      );
      return data.shop;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: MOBILE_ME_KEY });
    },
  });
}

export function useSetShopMomo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      momoNumber: string;
      momoNetwork: 'MTN' | 'TELECEL' | 'AIRTELTIGO';
    }) => {
      const { data } = await mobileApi.put<{ shop: MobileShopInfo }>(
        '/shop/momo',
        payload,
      );
      return data.shop;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: MOBILE_ME_KEY });
    },
  });
}

export function useCheckMomoName() {
  return useMutation({
    mutationFn: async (payload: {
      momoNumber: string;
      momoNetwork: 'MTN' | 'TELECEL' | 'AIRTELTIGO';
    }) => {
      const { data } = await mobileApi.post<{ accountName: string }>(
        '/shop/momo/name-check',
        payload,
      );
      return data;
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
        await clearOwnerPin();
      }
    },
    onSuccess: () => {
      clearMobileDb();
      qc.removeQueries({ queryKey: ['mobile'] });
    },
  });
}
