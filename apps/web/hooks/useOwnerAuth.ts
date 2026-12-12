"use client";

import type { Language, MomoNetwork } from "@ka-book/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/axios";
import {
  checkMomoName,
  fetchOwnerMe,
  requestOtp,
  requestOtpCall,
  resetPinWithOtp,
  saveMomo,
  setInitialPin,
  unlockWithPin,
  updateShop,
  verifyOtp,
} from "@/lib/api/ownerAuth";

export const OWNER_ME_KEY = ["owner", "me"] as const;

export function useOwnerMe() {
  return useQuery({
    queryKey: OWNER_ME_KEY,
    queryFn: fetchOwnerMe,
  });
}

export function useRequestOtp() {
  return useMutation({
    mutationFn: (phone: string) => requestOtp(phone),
  });
}

export function useRequestOtpCall() {
  return useMutation({
    mutationFn: (phone: string) => requestOtpCall(phone),
  });
}

export function useVerifyOtp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ phone, code }: { phone: string; code: string }) =>
      verifyOtp(phone, code),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: OWNER_ME_KEY });
    },
  });
}

export function useSetInitialPin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (pin: string) => setInitialPin(pin),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: OWNER_ME_KEY });
    },
  });
}

export function useUnlockWithPin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (pin: string) => unlockWithPin(pin),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: OWNER_ME_KEY });
    },
  });
}

export function useResetPinWithOtp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      phone,
      code,
      newPin,
    }: {
      phone: string;
      code: string;
      newPin: string;
    }) => resetPinWithOtp(phone, code, newPin),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: OWNER_ME_KEY });
    },
  });
}

export function useUpdateShop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      name?: string;
      area?: string | null;
      kind?: string | null;
      language?: Language;
      voiceGuide?: boolean;
      creditTermsDays?: number;
    }) => updateShop(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: OWNER_ME_KEY });
    },
  });
}

export function useCheckMomoName() {
  return useMutation({
    mutationFn: ({
      momoNumber,
      momoNetwork,
    }: {
      momoNumber: string;
      momoNetwork: MomoNetwork;
    }) => checkMomoName(momoNumber, momoNetwork),
  });
}

export function useSaveMomo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      momoNumber,
      momoNetwork,
    }: {
      momoNumber: string;
      momoNetwork: MomoNetwork;
    }) => saveMomo(momoNumber, momoNetwork),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: OWNER_ME_KEY });
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await apiClient.post("/auth/logout");
    },
    onSuccess: () => {
      qc.clear();
    },
  });
}

export function useLogoutAll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<{ revokedCount: number }>(
        "/auth/logout-all",
      );
      return res.data;
    },
    onSuccess: () => {
      qc.clear();
    },
  });
}

export function useCloseShop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (code: string) => {
      await apiClient.delete("/shop", { data: { code } });
    },
    onSuccess: () => {
      qc.clear();
    },
  });
}
