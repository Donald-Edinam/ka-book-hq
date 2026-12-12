"use client";

import type { AdminRoleKey } from "@ka-book/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/axios";

export interface AdminTeamMember {
  id: string;
  email: string;
  name: string;
  roleKey: AdminRoleKey;
  status: string;
  lastActiveAt: string | null;
  createdAt: string;
  mfaFactorCount?: number;
  mfaFactors: Array<{ id: string; type: string }>;
}

export interface AdminPendingInvite {
  id: string;
  email: string;
  roleKey: AdminRoleKey;
  expiresAt: string;
  createdAt: string;
  invitedBy: { id: string; name: string; email: string } | null;
}

export interface AdminRoleSummary {
  key: AdminRoleKey;
  name: string;
  description: string;
  permissions: string[];
}

export interface AdminTeamResponse {
  users: AdminTeamMember[];
  pendingInvites: AdminPendingInvite[];
  roles: AdminRoleSummary[];
}

export interface AdminAuditEvent {
  id: string;
  shopId: string | null;
  actor: string;
  actorType: string;
  action: string;
  targetId: string | null;
  reason: string | null;
  sensitive: boolean;
  ip: string | null;
  metadata: Record<string, unknown> | null;
  at: string;
}

export const ADMIN_TEAM_KEY = ["admin", "team"] as const;
export const ADMIN_AUDIT_KEY = ["admin", "audit"] as const;

export function useAdminTeam() {
  return useQuery({
    queryKey: ADMIN_TEAM_KEY,
    queryFn: async (): Promise<AdminTeamResponse> => {
      const res = await apiClient.get<{
        users?: AdminTeamMember[];
        members?: AdminTeamMember[];
        pendingInvites?: AdminPendingInvite[];
        roles?: AdminRoleSummary[];
      }>("/admin/team");
      const rawUsers = res.data.users ?? res.data.members ?? [];
      return {
        users: rawUsers.map((u) => ({
          ...u,
          mfaFactors:
            u.mfaFactors ??
            Array.from({ length: u.mfaFactorCount ?? 0 }, (_, idx) => ({
              id: `factor-${idx}`,
              type: "totp",
            })),
        })),
        pendingInvites: res.data.pendingInvites ?? [],
        roles: res.data.roles ?? [],
      };
    },
  });
}

export function useCreateAdminInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { email: string; roleKey: AdminRoleKey }) => {
      const res = await apiClient.post<{
        invite: AdminPendingInvite;
        inviteLink?: string;
      }>("/admin/team/invites", payload);
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADMIN_TEAM_KEY });
      void qc.invalidateQueries({ queryKey: ADMIN_AUDIT_KEY });
    },
  });
}

export function useResendAdminInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (inviteId: string) => {
      const res = await apiClient.post(`/admin/team/invites/${inviteId}/resend`);
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADMIN_TEAM_KEY });
    },
  });
}

export function useChangeAdminRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userId,
      roleKey,
      reason,
    }: {
      userId: string;
      roleKey: AdminRoleKey;
      reason: string;
    }) => {
      const res = await apiClient.patch(`/admin/team/${userId}/role`, {
        roleKey,
        reason,
      });
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADMIN_TEAM_KEY });
      void qc.invalidateQueries({ queryKey: ADMIN_AUDIT_KEY });
    },
  });
}

export function useDisableAdminUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userId,
      reason,
    }: {
      userId: string;
      reason?: string;
    }) => {
      const res = await apiClient.post(`/admin/team/${userId}/disable`, {
        ...(reason ? { reason } : {}),
      });
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADMIN_TEAM_KEY });
      void qc.invalidateQueries({ queryKey: ADMIN_AUDIT_KEY });
    },
  });
}

export function useAdminAudit(filters: {
  who?: string;
  area?: string;
  sensitive?: boolean;
}) {
  return useQuery({
    queryKey: [...ADMIN_AUDIT_KEY, filters],
    queryFn: async () => {
      const res = await apiClient.get<{
        items: AdminAuditEvent[];
        nextCursor: string | null;
      }>("/admin/audit", {
        params: {
          ...(filters.who ? { who: filters.who } : {}),
          ...(filters.area ? { area: filters.area } : {}),
          ...(filters.sensitive !== undefined
            ? { sensitive: String(filters.sensitive) }
            : {}),
          limit: 50,
        },
      });
      return res.data;
    },
  });
}
