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

interface RawAdminMeResponse {
  admin: {
    id: string;
    email: string;
    name: string;
    roleKey: AdminRoleKey;
    status: string;
    mfaCompleted: boolean;
    mfaFactors?: Array<{ id: string; type: string; label: string }>;
  };
}

interface RawAdminPasswordResponse {
  user: {
    id: string;
    email: string;
    name: string;
    roleKey: AdminRoleKey;
    status: string;
    mfaRequired: boolean;
    enrolledFactors?: Array<{ id: string; type: string; label: string }>;
  };
}

export const ADMIN_ME_KEY = ["admin", "me"] as const;

export function useAdminMe() {
  return useQuery({
    queryKey: ADMIN_ME_KEY,
    retry: false,
    queryFn: async (): Promise<AdminUserProfile> => {
      const res = await apiClient.get<RawAdminMeResponse>("/admin/me");
      const a = res.data.admin;
      return {
        id: a.id,
        email: a.email,
        name: a.name,
        role: a.roleKey,
        status: a.status,
        mfaVerified: a.mfaCompleted,
        needsMfaEnrollment: !a.mfaFactors?.length,
        mfaFactors: a.mfaFactors,
      };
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
      const res = await apiClient.post<RawAdminPasswordResponse>(
        "/admin/auth/password",
        payload,
      );
      const u = res.data.user;
      return {
        id: u.id,
        email: u.email,
        name: u.name,
        role: u.roleKey,
        status: u.status,
        mfaVerified: !u.mfaRequired,
        needsMfaEnrollment: !u.enrolledFactors?.length,
        mfaFactors: u.enrolledFactors,
      } satisfies AdminUserProfile;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ADMIN_ME_KEY });
    },
  });
}

export function useAdminVerifyTotp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { code: string; trustDevice?: boolean }) => {
      const res = await apiClient.post<{ mfaVerified?: boolean; ok?: boolean }>(
        "/admin/auth/totp",
        payload,
      );
      return res.data;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ADMIN_ME_KEY });
    },
  });
}

export function useAdminVerifyBackupCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { code: string; trustDevice?: boolean }) => {
      const res = await apiClient.post<{ mfaVerified?: boolean; ok?: boolean }>(
        "/admin/auth/backup-code",
        payload,
      );
      return res.data;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ADMIN_ME_KEY });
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
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ADMIN_ME_KEY });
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
