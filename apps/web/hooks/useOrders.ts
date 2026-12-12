"use client";

import type { OrderStatus } from "@ka-book/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/axios";
import { CUSTOMERS_KEY } from "./useCustomers";

export interface ApiOrderLine {
  productId: string;
  name: string;
  unitPricePesewas: number;
  quantity: number;
  lineTotalPesewas: number;
}

export interface ApiOrder {
  id: string;
  shopId: string;
  customerId: string;
  customer: {
    id: string;
    name: string;
    phone: string;
    creditLimit: number | null;
  };
  status: OrderStatus;
  lines: ApiOrderLine[];
  totalPesewas: number;
  declineReason: string | null;
  decidedAt: string | null;
  ledgerEntryId: string | null;
  createdAt: string;
  updatedAt: string;
}

export const ORDERS_KEY = ["orders"] as const;

export function useOrders(status: "new" | "accepted" | "declined") {
  return useQuery({
    queryKey: [...ORDERS_KEY, status],
    queryFn: async (): Promise<ApiOrder[]> => {
      const res = await apiClient.get<{ orders: ApiOrder[] }>("/orders", {
        params: { status },
      });
      return res.data.orders;
    },
  });
}

export function useAcceptOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (orderId: string) => {
      const res = await apiClient.post<{ order: ApiOrder }>(
        `/orders/${orderId}/accept`,
      );
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ORDERS_KEY });
      void qc.invalidateQueries({ queryKey: CUSTOMERS_KEY });
    },
  });
}

export function useDeclineOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      orderId,
      reason,
    }: {
      orderId: string;
      reason?: string;
    }) => {
      const res = await apiClient.post<{ order: ApiOrder }>(
        `/orders/${orderId}/decline`,
        reason ? { reason } : {},
      );
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ORDERS_KEY });
    },
  });
}
