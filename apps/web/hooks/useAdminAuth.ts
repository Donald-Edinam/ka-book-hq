"use client";

import type { AdminRoleKey } from "@ka-book/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/axios";

export interface AdminUserProfile {
  id: string;
  email: string;
  name: string;
  role: AdminRoleKey;
  status: string;
  mfaVerified: boolean;
  needsMfaEnrollment?: boolean;
  mfaFactors?: Array<{ id: string; type: string; label: string }>;
}

export const ADMIN_ME_KEY = ["admin", "me"] as const;

export function useAdminMe() {
  return useQuery({
    queryKey: ADMIN_ME_KEY,
    queryFn: async (): Promise<AdminUserProfile> => {
      const res = await apiClient.get<{ user: AdminUserProfile }>("/admin/me");
      return res.data.user;
    },
  });
}

export function useAdminGoogleAuthUrl() {
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.get<{ authorizeUrl: string; state: string }>(
        "/admin/auth/google",
      );
      return res.data;
    },
  });
}

export function useAdminPasswordLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { email: string; password: string }) => {
      const res = await apiClient.post<{ user: AdminUserProfile }>(
        "/admin/auth/password",
        payload,
      );
      return res.data.user;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADMIN_ME_KEY });
    },
  });
}

export function useAdminVerifyTotp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { code: string; trustDevice?: boolean }) => {
      const res = await apiClient.post<{ mfaVerified: boolean }>(
        "/admin/auth/totp",
        payload,
      );
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADMIN_ME_KEY });
    },
  });
}

export function useAdminVerifyBackupCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { code: string; trustDevice?: boolean }) => {
      const res = await apiClient.post<{ mfaVerified: boolean }>(
        "/admin/auth/backup-code",
        payload,
      );
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADMIN_ME_KEY });
    },
  });
}

export function useAdminEnrollTotp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      label: string;
      secret: string;
      code: string;
    }) => {
      const res = await apiClient.post<{ backupCodes?: string[] }>(
        "/admin/me/mfa/totp",
        payload,
      );
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADMIN_ME_KEY });
    },
  });
}

export function useAdminLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await apiClient.post("/admin/auth/logout");
    },
    onSuccess: () => {
      qc.removeQueries({ queryKey: ["admin"] });
    },
  });
}
