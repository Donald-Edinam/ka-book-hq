"use client";

import type { SmsKind, SmsStatus } from "@ka-book/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/axios";
import { CUSTOMERS_KEY } from "./useCustomers";

export interface ApiSmsMessage {
  id: string;
  shopId: string;
  customerId: string | null;
  toPhone: string;
  kind: SmsKind;
  body: string;
  status: SmsStatus;
  attempts: number;
  lastError: string | null;
  sendAfter: string;
  sentAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
}

export interface BulkRemindPreviewResponse {
  preview: true;
  willSendCount: number;
  skippedCooldownCount: number;
  skippedCapCount: number;
  sendAfter: string;
  delayedByQuietHours: boolean;
  sampleMessages: Array<{
    customerId: string;
    customerName: string;
    balancePesewas: number;
    body: string;
  }>;
}

export interface BulkRemindSentResponse {
  preview: false;
  queuedCount: number;
  skippedCooldownCount: number;
  skippedCapCount: number;
  sendAfter: string;
  delayedByQuietHours: boolean;
}

export const SMS_KEY = ["sms"] as const;

export function useSmsMessages(customerId?: string) {
  return useQuery({
    queryKey: [...SMS_KEY, customerId ?? "all"],
    queryFn: async (): Promise<ApiSmsMessage[]> => {
      const res = await apiClient.get<{ messages: ApiSmsMessage[] }>("/sms", {
        params: customerId ? { customerId } : undefined,
      });
      return res.data.messages;
    },
  });
}

export function useSendCustomerReminder(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<{
        sms: ApiSmsMessage;
        delayedByQuietHours?: boolean;
      }>(`/customers/${customerId}/remind`);
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: SMS_KEY });
      void qc.invalidateQueries({ queryKey: ["customer", customerId] });
      void qc.invalidateQueries({ queryKey: CUSTOMERS_KEY });
    },
  });
}

export function useBulkRemindersPreview(enabled = true) {
  return useQuery({
    queryKey: ["reminders", "bulk-preview"],
    enabled,
    queryFn: async () => {
      const res = await apiClient.post<BulkRemindPreviewResponse>(
        "/reminders/bulk",
        { preview: true },
      );
      return res.data;
    },
  });
}

export function useSendBulkReminders() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (customerIds?: string[]) => {
      const res = await apiClient.post<BulkRemindSentResponse>(
        "/reminders/bulk",
        {
          preview: false,
          ...(customerIds && customerIds.length > 0 ? { customerIds } : {}),
        },
      );
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: SMS_KEY });
      void qc.invalidateQueries({ queryKey: ["reminders", "bulk-preview"] });
      void qc.invalidateQueries({ queryKey: CUSTOMERS_KEY });
    },
  });
}

export function useRetrySms() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (smsId: string) => {
      const res = await apiClient.post<{ sms: ApiSmsMessage }>(
        `/sms/${smsId}/retry`,
      );
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: SMS_KEY });
    },
  });
}
