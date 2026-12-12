"use client";

import type { LedgerEntryType, MomoNetwork, OrderStatus, PaymentStatus } from "@ka-book/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/axios";

export interface PortalShopInfo {
  id: string;
  name: string;
  area: string | null;
  kind: string | null;
  phone?: string | null;
  language?: string;
}

export interface PortalEntryItem {
  id: string;
  type: LedgerEntryType;
  amountPesewas: number;
  note: string | null;
  items: unknown;
  createdAt: string;
}

export interface PortalOverviewResponse {
  shop: PortalShopInfo;
  customer: {
    id: string;
    firstName: string;
    creditLimitPesewas: number | null;
    balancePesewas: number;
    creditLeftPesewas: number | null;
    oldestUnpaid: { amountPesewas: number; createdAt: string } | null;
  };
  recentEntries: PortalEntryItem[];
}

export interface PortalProductItem {
  id: string;
  name: string;
  category: string;
  pricePesewas: number;
  photoUrl: string | null;
}

export interface PortalPaymentRecord {
  id: string;
  amountPesewas: number;
  provider?: string;
  providerRef?: string | null;
  status: PaymentStatus;
  ledgerEntryId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PortalOrderRecord {
  id: string;
  status: OrderStatus;
  lines: Array<{
    productId: string;
    name: string;
    unitPricePesewas: number;
    quantity: number;
    lineTotalPesewas: number;
  }>;
  totalPesewas: number;
  declineReason: string | null;
  createdAt: string;
}

export function portalKey(token: string) {
  return ["portal", token] as const;
}

export function usePortalOverview(
  token: string,
  initialData?: PortalOverviewResponse | null,
) {
  return useQuery({
    queryKey: [...portalKey(token), "overview"],
    enabled: Boolean(token),
    initialData: initialData ?? undefined,
    queryFn: async () => {
      const res = await apiClient.get<PortalOverviewResponse>(
        `/portal/${token}`,
      );
      return res.data;
    },
  });
}

export function usePortalProducts(token: string, enabled: boolean) {
  return useQuery({
    queryKey: [...portalKey(token), "products"],
    enabled: Boolean(token) && enabled,
    queryFn: async () => {
      const res = await apiClient.get<{ items: PortalProductItem[] }>(
        `/portal/${token}/products`,
      );
      return res.data.items;
    },
  });
}

export function usePortalCheck(token: string) {
  return useMutation({
    mutationFn: async (lastFourDigits: string) => {
      const res = await apiClient.post<{
        actionPass: string;
        expiresAt: string;
      }>(`/portal/${token}/check`, { lastFourDigits });
      return res.data;
    },
  });
}

export function useInitiatePortalPayment(token: string) {
  return useMutation({
    mutationFn: async ({
      actionPass,
      amountPesewas,
      momoNumber,
      momoNetwork,
    }: {
      actionPass: string;
      amountPesewas: number;
      momoNumber?: string;
      momoNetwork?: MomoNetwork;
    }) => {
      const res = await apiClient.post<{ payment: PortalPaymentRecord }>(
        `/portal/${token}/payments`,
        {
          amountPesewas,
          ...(momoNumber ? { momoNumber } : {}),
          ...(momoNetwork ? { momoNetwork } : {}),
        },
        {
          headers: { "X-Portal-Pass": actionPass },
        },
      );
      return res.data.payment;
    },
  });
}

export function usePortalPaymentStatus(token: string, paymentId: string | null) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: [...portalKey(token), "payment", paymentId],
    enabled: Boolean(token && paymentId),
    queryFn: async () => {
      const res = await apiClient.get<{ payment: PortalPaymentRecord }>(
        `/portal/${token}/payments/${paymentId}`,
      );
      if (res.data.payment.status === "SUCCESS") {
        void qc.invalidateQueries({ queryKey: [...portalKey(token), "overview"] });
      }
      return res.data.payment;
    },
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (!status || status === "PENDING") {
        return 3000;
      }
      return false;
    },
  });
}

export function useCreatePortalOrder(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      actionPass,
      lines,
      note,
    }: {
      actionPass: string;
      lines: Array<{ productId: string; quantity: number }>;
      note?: string;
    }) => {
      const res = await apiClient.post<{ order: PortalOrderRecord }>(
        `/portal/${token}/orders`,
        {
          lines,
          ...(note ? { note } : {}),
        },
        {
          headers: { "X-Portal-Pass": actionPass },
        },
      );
      return res.data.order;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: [...portalKey(token), "overview"] });
    },
  });
}
