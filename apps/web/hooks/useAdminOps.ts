"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/axios";

export type OverviewRange = "7d" | "30d" | "all";

export interface AdminOverviewData {
  range: OverviewRange;
  shops: {
    active: number;
    paused: number;
    flagged: number;
  };
  ledger: {
    totalOwedPesewas: number;
  };
  momo: {
    volumePesewas: number;
    successfulCount: number;
  };
  sms: {
    total: number;
    deliveredOrSent: number;
    deliveryRatePercent: number;
  };
  providers: {
    payment: string;
    sms: string;
  };
}

export interface AdminShopSummary {
  id: string;
  name: string;
  area: string | null;
  kind: string | null;
  status: "ACTIVE" | "PAUSED" | "CLOSED";
  flagged: boolean;
  creditTermsDays: number;
  dailySmsCap: number;
  ownerPhoneMasked: string | null;
  customerCount: number;
  entryCount: number;
  createdAt: string;
}

export interface AdminShopDetail {
  id: string;
  name: string;
  area: string | null;
  kind: string | null;
  status: "ACTIVE" | "PAUSED" | "CLOSED";
  statusReason: string | null;
  statusChangedBy: string | null;
  statusChangedAt: string | null;
  flagged: boolean;
  language: string;
  creditTermsDays: number;
  dailySmsCap: number;
  createdAt: string;
  owners: Array<{
    id: string;
    phoneMasked: string | null;
    lastSeenAt: string | null;
  }>;
  counts: {
    customers: number;
    entries: number;
    orders: number;
    payments: number;
    smsMessages: number;
  };
  metrics: {
    totalOwedPesewas: number;
    totalCreditIssuedPesewas: number;
    momoCollectedPesewas: number;
    momoSuccessCount: number;
  };
}

export interface AdminCustomerSummary {
  id: string;
  shopId: string;
  shopName: string;
  shopStatus: string;
  name: string;
  phoneMasked: string | null;
  creditLimitPesewas: number;
  balancePesewas: number;
  archivedAt: string | null;
  createdAt: string;
}

export interface AdminCustomerDetail {
  id: string;
  shopId: string;
  shop: { id: string; name: string; status: string };
  name: string;
  phoneMasked: string | null;
  creditLimitPesewas: number;
  balancePesewas: number;
  archivedAt: string | null;
  anonymisedAt: string | null;
  lastReminderAt: string | null;
  createdAt: string;
  counts: {
    orders: number;
    payments: number;
    smsMessages: number;
  };
  recentEntries: Array<{
    id: string;
    type: "CREDIT" | "PAYMENT_CASH" | "PAYMENT_MOMO" | "REVERSAL";
    amountPesewas: number;
    note: string | null;
    source: string;
    createdAt: string;
  }>;
}

export interface AdminTransactionItem {
  id: string;
  shopId: string;
  shopName: string;
  customerId: string;
  customerName: string;
  customerPhoneMasked: string | null;
  type: "CREDIT" | "PAYMENT_CASH" | "PAYMENT_MOMO" | "REVERSAL";
  amountPesewas: number;
  note: string | null;
  source: string;
  reversesId: string | null;
  createdAt: string;
}

export function useAdminOverview(range: OverviewRange = "7d") {
  return useQuery({
    queryKey: ["admin", "overview", range],
    queryFn: async () => {
      const { data } = await apiClient.get<AdminOverviewData>("/admin/overview", {
        params: { range },
      });
      return data;
    },
  });
}

export function useAdminShops(params: {
  status?: "ACTIVE" | "PAUSED" | "CLOSED";
  flagged?: boolean;
  q?: string;
  cursor?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["admin", "shops", params],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        items: AdminShopSummary[];
        nextCursor: string | null;
      }>("/admin/shops", { params });
      return data;
    },
  });
}

export function useAdminShopDetail(shopId: string) {
  return useQuery({
    queryKey: ["admin", "shops", "detail", shopId],
    enabled: Boolean(shopId),
    queryFn: async () => {
      const { data } = await apiClient.get<{ shop: AdminShopDetail }>(
        `/admin/shops/${encodeURIComponent(shopId)}`,
      );
      return data.shop;
    },
  });
}

export function usePauseAdminShop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { shopId: string; reason: string }) => {
      const { data } = await apiClient.post(
        `/admin/shops/${encodeURIComponent(input.shopId)}/pause`,
        { reason: input.reason },
      );
      return data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["admin", "shops"] });
      void qc.invalidateQueries({
        queryKey: ["admin", "shops", "detail", vars.shopId],
      });
      void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    },
  });
}

export function useUnpauseAdminShop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { shopId: string; reason: string }) => {
      const { data } = await apiClient.post(
        `/admin/shops/${encodeURIComponent(input.shopId)}/unpause`,
        { reason: input.reason },
      );
      return data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["admin", "shops"] });
      void qc.invalidateQueries({
        queryKey: ["admin", "shops", "detail", vars.shopId],
      });
      void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    },
  });
}

export function useFlagAdminShop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { shopId: string; reason: string }) => {
      const { data } = await apiClient.post(
        `/admin/shops/${encodeURIComponent(input.shopId)}/flag`,
        { reason: input.reason },
      );
      return data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["admin", "shops"] });
      void qc.invalidateQueries({
        queryKey: ["admin", "shops", "detail", vars.shopId],
      });
    },
  });
}

export function useUnflagAdminShop() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { shopId: string; reason: string }) => {
      const { data } = await apiClient.delete(
        `/admin/shops/${encodeURIComponent(input.shopId)}/flag`,
        {
          data: { reason: input.reason },
          headers: { "x-admin-reason": input.reason },
        },
      );
      return data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ["admin", "shops"] });
      void qc.invalidateQueries({
        queryKey: ["admin", "shops", "detail", vars.shopId],
      });
    },
  });
}

export function useSignOutShopOwner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { shopId: string; reason: string }) => {
      const { data } = await apiClient.post<{ revokedCount: number }>(
        `/admin/shops/${encodeURIComponent(input.shopId)}/sign-out-owner`,
        { reason: input.reason },
      );
      return data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({
        queryKey: ["admin", "shops", "detail", vars.shopId],
      });
    },
  });
}

export function useAdminCustomerSearch(params: {
  phone?: string;
  query?: string;
  reason: string;
  enabled: boolean;
}) {
  return useQuery({
    queryKey: ["admin", "customers", "search", params.phone, params.query, params.reason],
    enabled: params.enabled && Boolean(params.reason.trim()),
    queryFn: async () => {
      const { data } = await apiClient.get<{
        items: AdminCustomerSummary[];
        nextCursor: string | null;
      }>("/admin/customers", {
        params: {
          phone: params.phone || undefined,
          query: params.query || undefined,
          reason: params.reason,
        },
        headers: { "x-admin-reason": params.reason },
      });
      return data;
    },
  });
}

export function useAdminCustomerDetail(customerId: string | null) {
  return useQuery({
    queryKey: ["admin", "customers", "detail", customerId],
    enabled: Boolean(customerId),
    queryFn: async () => {
      const { data } = await apiClient.get<{ customer: AdminCustomerDetail }>(
        `/admin/customers/${encodeURIComponent(customerId!)}`,
      );
      return data.customer;
    },
  });
}

export function useRevealCustomerPhone() {
  return useMutation({
    mutationFn: async (input: { customerId: string; reason: string }) => {
      const { data } = await apiClient.post<{
        customerId: string;
        phone: string;
      }>(`/admin/customers/${encodeURIComponent(input.customerId)}/phone`, {
        reason: input.reason,
      });
      return data;
    },
  });
}

export function useAdminTransactions(params: {
  type?: "CREDIT" | "PAYMENT_CASH" | "PAYMENT_MOMO" | "REVERSAL";
  shopId?: string;
  q?: string;
  cursor?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["admin", "transactions", params],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        items: AdminTransactionItem[];
        nextCursor: string | null;
      }>("/admin/transactions", { params });
      return data;
    },
  });
}


export interface AdminPaymentItem {
  id: string;
  shopId: string;
  shopName: string;
  customerId: string;
  customerName: string;
  customerPhoneMasked: string | null;
  amountPesewas: number;
  provider: string;
  providerRef: string;
  status: "PENDING" | "SUCCESS" | "FAILED" | "EXPIRED" | "REVIEW_REQUIRED";
  ledgerEntryId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSmsItem {
  id: string;
  shopId: string | null;
  shopName: string | null;
  customerId: string | null;
  toPhoneMasked: string | null;
  kind: "OTP" | "CREDIT_ALERT" | "PAYMENT_RECEIPT" | "REMINDER" | "ORDER_UPDATE";
  status: "QUEUED" | "SENT" | "DELIVERED" | "UNDELIVERED" | "FAILED";
  attempts: number;
  lastError: string | null;
  sendAfter: string;
  sentAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
}

export interface AdminSmsSummary {
  provider: string;
  counts: {
    queued: number;
    sent: number;
    delivered: number;
    undelivered: number;
    failed: number;
  };
}

export interface AdminSettingsResponse {
  providers: {
    payment: {
      provider: string;
      secretMasked: string | null;
      webhookSecretMasked: string | null;
    };
    sms: {
      provider: string;
      apiKeyMasked: string | null;
      webhookSecretMasked: string | null;
    };
    storage: {
      bucket: string | null;
      accessKeyMasked: string | null;
    };
  };
  security: {
    requireWebAuthnForAdmins: boolean;
    sessionTtlHours: number;
    stepUpWindowMinutes: number;
  };
}

export interface AdminPrivacyRequestItem {
  id: string;
  kind: string;
  subjectType: string;
  subjectId: string;
  shopId: string | null;
  receivedVia: string;
  status: string;
  notes: string | null;
  handledById: string | null;
  handledAt: string | null;
  createdAt: string;
}

export function useAdminPayments(params: {
  status?: AdminPaymentItem["status"];
  shopId?: string;
  cursor?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["admin", "payments", params],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        items: AdminPaymentItem[];
        nextCursor: string | null;
      }>("/admin/payments", { params });
      return data;
    },
  });
}

export function useRecheckAdminPayments() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post<{
        summary: Record<string, number>;
      }>("/admin/payments/recheck");
      return data.summary;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "payments"] });
      void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    },
  });
}

export function useSettleAdminPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (paymentId: string) => {
      const { data } = await apiClient.post<{
        outcome: string;
        paymentId?: string;
      }>(`/admin/payments/${encodeURIComponent(paymentId)}/settle`);
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "payments"] });
      void qc.invalidateQueries({ queryKey: ["admin", "overview"] });
    },
  });
}

export function useAdminSms(params: {
  status?: AdminSmsItem["status"];
  kind?: AdminSmsItem["kind"];
  shopId?: string;
  cursor?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["admin", "sms", params],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        items: AdminSmsItem[];
        nextCursor: string | null;
      }>("/admin/sms", { params });
      return data;
    },
  });
}

export function useAdminSmsSummary() {
  return useQuery({
    queryKey: ["admin", "sms", "summary"],
    queryFn: async () => {
      const { data } = await apiClient.get<AdminSmsSummary>(
        "/admin/sms/summary",
      );
      return data;
    },
  });
}

export function useRetryAdminSms() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (smsId: string) => {
      const { data } = await apiClient.post<{
        sms: { id: string; status: string; sendAfter: string };
      }>(`/admin/sms/${encodeURIComponent(smsId)}/retry`);
      return data.sms;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "sms"] });
    },
  });
}

export function useAdminSettings() {
  return useQuery({
    queryKey: ["admin", "settings"],
    queryFn: async () => {
      const { data } =
        await apiClient.get<AdminSettingsResponse>("/admin/settings");
      return data;
    },
  });
}

export function useUpdateAdminSecuritySettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      requireWebAuthnForAdmins?: boolean;
      sessionTtlHours?: number;
      stepUpWindowMinutes?: number;
    }) => {
      const { data } = await apiClient.patch<{
        security: AdminSettingsResponse["security"];
      }>("/admin/settings/security", payload);
      return data.security;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "settings"] });
    },
  });
}

export function useAdminPrivacyRequests(status?: "open" | "completed") {
  return useQuery({
    queryKey: ["admin", "privacy-requests", status],
    queryFn: async () => {
      const { data } = await apiClient.get<{
        items: AdminPrivacyRequestItem[];
      }>("/admin/privacy-requests", {
        params: status ? { status } : undefined,
      });
      return data.items;
    },
  });
}

export function useCompleteAdminPrivacyRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; resolutionNote?: string }) => {
      const { data } = await apiClient.post(
        `/admin/privacy-requests/${encodeURIComponent(input.id)}/complete`,
        { resolutionNote: input.resolutionNote },
      );
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "privacy-requests"] });
    },
  });
}
