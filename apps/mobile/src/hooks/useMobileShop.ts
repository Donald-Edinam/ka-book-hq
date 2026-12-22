import type { LedgerEntryType, SyncMutation } from '@ka-book/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { mobileApi, MobileApiError } from '../lib/axios';
import {
  type LocalCustomer,
  listLocalCustomers,
  upsertCustomers,
} from '../lib/db';
import {
  enqueueOfflineMutation,
  flushSyncOutbox,
  getSyncSnapshot,
  type SyncStatusSnapshot,
  subscribeSyncStatus,
} from '../lib/sync';
import { generateUuidV4 } from '../lib/uuid';

export interface MobileCustomerItem extends LocalCustomer {
  status?: 'overdue' | 'due_soon' | 'current' | 'settled';
  oldestUnpaidDays?: number | null;
}

export interface DashboardRecentEntry {
  id: string;
  customerId: string;
  customerName: string;
  type: LedgerEntryType;
  amount: number;
  note: string | null;
  createdAt: string;
}

export interface DashboardResponse {
  totalOwedPesewas: number;
  overdueCount: number;
  overdueTotalPesewas: number;
  dueSoonCount: number;
  dueSoonTotalPesewas: number;
  paidThisWeekPesewas: number;
  activeCustomerCount: number;
  overdueCustomers: MobileCustomerItem[];
  recentEntries?: DashboardRecentEntry[];
  weekStartAt: string;
  asOf: string;
}

export interface MobileCustomerDetail {
  id: string;
  name: string;
  phone: string;
  creditLimit: number | null;
  balancePesewas: number;
  status: 'overdue' | 'due_soon' | 'current' | 'settled';
  oldestUnpaidDays: number | null;
  lastReminderAt: string | null;
  portalUrl?: string | null;
  createdAt: string;
}

export interface MobileLedgerEntry {
  id: string;
  customerId: string;
  type: LedgerEntryType;
  amount: number;
  note: string | null;
  reversesId: string | null;
  reversedBy?: { id: string; createdAt: string } | null;
  createdAt: string;
}

export interface MobileProductItem {
  id: string;
  shopId?: string;
  name: string;
  category: string;
  pricePesewas: number;
  photoUrl: string | null;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MobileOrderLine {
  productId: string;
  name: string;
  pricePesewas: number;
  quantity: number;
  lineTotalPesewas: number;
}

export interface MobileOrderItem {
  id: string;
  customerId: string;
  customer: {
    id: string;
    name: string;
    phone: string;
    creditLimit: number | null;
  };
  status: 'NEW' | 'ACCEPTED' | 'DECLINED';
  lines: MobileOrderLine[];
  totalPesewas: number;
  declineReason: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface MobileOrderDetailResponse {
  order: MobileOrderItem;
  customerBalancePesewas: number;
  customerCreditLeftPesewas: number | null;
}

export interface MobileSmsMessageItem {
  id: string;
  customerId: string | null;
  toPhone: string;
  kind: string;
  body: string;
  status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'UNDELIVERED';
  attempts: number;
  lastError: string | null;
  sendAfter: string;
  sentAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
}

export interface BulkReminderPreview {
  preview: boolean;
  willSendCount?: number;
  queuedCount?: number;
  skippedCooldownCount: number;
  skippedCapCount: number;
  sendAfter: string;
  delayedByQuietHours: boolean;
  sampleMessages?: Array<{
    customerId: string;
    customerName: string;
    balancePesewas: number;
    body: string;
  }>;
}

function generateClientId(): string {
  return generateUuidV4();
}

export function useSyncStatus(): SyncStatusSnapshot {
  const [snapshot, setSnapshot] = useState<SyncStatusSnapshot>(getSyncSnapshot);
  useEffect(() => subscribeSyncStatus(setSnapshot), []);
  return snapshot;
}

export function useMobileDashboard(enabled: boolean) {
  return useQuery({
    queryKey: ['mobile', 'dashboard'],
    enabled,
    queryFn: async () => {
      const { data } = await mobileApi.get<{ dashboard: DashboardResponse }>(
        '/dashboard',
      );
      return data.dashboard;
    },
  });
}

export function useMobileCustomers(
  q: string,
  enabled: boolean,
  status?: 'overdue' | 'due_soon' | 'settled',
) {
  return useQuery({
    queryKey: ['mobile', 'customers', q, status ?? 'all'],
    enabled,
    queryFn: async () => {
      try {
        const { data } = await mobileApi.get<{
          customers?: Array<{
            id: string;
            name: string;
            phone: string;
            creditLimit?: number | null;
            creditLimitPesewas?: number | null;
            balancePesewas: number;
            status?: 'overdue' | 'due_soon' | 'current' | 'settled';
            oldestUnpaidDays?: number | null;
            archivedAt?: string | null;
            updatedAt?: string;
          }>;
          items?: Array<{
            id: string;
            name: string;
            phone: string;
            creditLimit?: number | null;
            creditLimitPesewas?: number | null;
            balancePesewas: number;
            status?: 'overdue' | 'due_soon' | 'current' | 'settled';
            oldestUnpaidDays?: number | null;
            archivedAt?: string | null;
            updatedAt?: string;
          }>;
        }>('/customers', {
          params: {
            ...(q.trim() ? { q: q.trim() } : {}),
            ...(status ? { status } : {}),
          },
        });

        const rawList = data.customers ?? data.items ?? [];
        const normalized: MobileCustomerItem[] = rawList.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          creditLimit: c.creditLimit ?? c.creditLimitPesewas ?? null,
          balancePesewas: c.balancePesewas,
          status: c.status,
          oldestUnpaidDays: c.oldestUnpaidDays ?? null,
          archivedAt: c.archivedAt ?? null,
          updatedAt: c.updatedAt ?? new Date().toISOString(),
        }));

        if (!q.trim() && !status) {
          upsertCustomers(normalized);
        }
        return { items: normalized, fromCache: false };
      } catch (err) {
        if (err instanceof MobileApiError && err.code === 'NETWORK_ERROR') {
          return { items: listLocalCustomers(q), fromCache: true };
        }
        throw err;
      }
    },
  });
}

export function useMobileCustomerDetail(customerId: string) {
  return useQuery({
    queryKey: ['mobile', 'customers', 'detail', customerId],
    enabled: Boolean(customerId),
    queryFn: async () => {
      const { data } = await mobileApi.get<{ customer: MobileCustomerDetail }>(
        `/customers/${encodeURIComponent(customerId)}`,
      );
      return data.customer;
    },
  });
}

export function useMobileCustomerEntries(customerId: string) {
  return useQuery({
    queryKey: ['mobile', 'customers', 'entries', customerId],
    enabled: Boolean(customerId),
    queryFn: async () => {
      const { data } = await mobileApi.get<{
        entries?: MobileLedgerEntry[];
        items?: MobileLedgerEntry[];
      }>(`/customers/${encodeURIComponent(customerId)}/entries`);
      return data.entries ?? data.items ?? [];
    },
  });
}

export function useCreateMobileCustomer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      name: string;
      phone: string;
      creditLimit?: number | null;
    }) => {
      const snap = getSyncSnapshot();
      if (!snap.isOnline) {
        enqueueOfflineMutation({
          clientId: generateClientId(),
          entity: 'customer',
          action: 'create',
          createdAt: new Date().toISOString(),
          payload: input,
        });
        return { queuedOffline: true };
      }
      const { data } = await mobileApi.post<{ customer: MobileCustomerDetail }>(
        '/customers',
        input,
      );
      return { queuedOffline: false, customer: data.customer };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mobile', 'customers'] });
      void qc.invalidateQueries({ queryKey: ['mobile', 'dashboard'] });
    },
  });
}

export function useImportContacts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (customers: Array<{ name: string; phone: string }>) => {
      const { data } = await mobileApi.post<{
        created?: unknown[];
        skippedDuplicates?: unknown[];
        importedCount?: number;
        skippedCount?: number;
      }>('/customers/import', { customers });
      return {
        importedCount: data.importedCount ?? data.created?.length ?? 0,
        skippedCount: data.skippedCount ?? data.skippedDuplicates?.length ?? 0,
      };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mobile', 'customers'] });
      void qc.invalidateQueries({ queryKey: ['mobile', 'dashboard'] });
    },
  });
}

export function useSendCustomerReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (customerId: string) => {
      const { data } = await mobileApi.post(
        `/customers/${encodeURIComponent(customerId)}/remind`,
      );
      return data;
    },
    onSuccess: (_data, customerId) => {
      void qc.invalidateQueries({
        queryKey: ['mobile', 'customers', 'detail', customerId],
      });
    },
  });
}

export function usePortalLink() {
  return useMutation({
    mutationFn: async (customerId: string) => {
      const { data } = await mobileApi.post<{
        portalUrl?: string;
        portalPath?: string;
      }>(`/customers/${encodeURIComponent(customerId)}/portal-link`);
      if (data.portalUrl) return data.portalUrl;
      const webBase = (
        process.env.EXPO_PUBLIC_WEB_URL || 'https://kabook.app'
      ).replace(/\/+$/, '');
      return `${webBase}${data.portalPath ?? ''}`;
    },
  });
}

export function useOutboxSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => flushSyncOutbox(),
    onSuccess: (res) => {
      if (res.applied > 0) {
        void qc.invalidateQueries({ queryKey: ['mobile', 'dashboard'] });
        void qc.invalidateQueries({ queryKey: ['mobile', 'customers'] });
      }
    },
  });
}

export function useRecordQuickEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      customerId: string;
      type: 'CREDIT' | 'PAYMENT_CASH';
      amountPesewas: number;
      note?: string;
    }) => {
      const clientId = generateClientId();
      const createdAt = new Date().toISOString();

      const mutation: SyncMutation = {
        clientId,
        entity: 'entry',
        action: 'create',
        createdAt,
        payload: {
          customerId: input.customerId,
          type: input.type,
          amountPesewas: input.amountPesewas,
          ...(input.note ? { note: input.note } : {}),
        },
      };

      const snap = getSyncSnapshot();
      // Pass autoFlush: false so we await the actual sync below before onSuccess invalidates queries
      enqueueOfflineMutation(mutation, { autoFlush: false });

      if (!snap.isOnline) {
        return { queuedOffline: true };
      }

      const res = await flushSyncOutbox();
      return { queuedOffline: res.applied === 0 };
    },
    onSuccess: async (_res, vars) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['mobile', 'dashboard'] }),
        qc.invalidateQueries({ queryKey: ['mobile', 'customers'] }),
        qc.invalidateQueries({
          queryKey: ['mobile', 'customers', 'detail', vars.customerId],
        }),
        qc.invalidateQueries({
          queryKey: ['mobile', 'customers', 'entries', vars.customerId],
        }),
      ]);
    },
  });
}

export function useReverseLedgerEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      entryId: string;
      customerId: string;
      reason?: string;
    }) => {
      const clientId = generateClientId();
      const { data } = await mobileApi.post<{
        entry: MobileLedgerEntry;
        reversedEntryId: string;
        balancePesewas: number;
      }>(
        `/entries/${encodeURIComponent(input.entryId)}/reverse`,
        {
          clientId,
          ...(input.reason?.trim() ? { reason: input.reason.trim() } : {}),
        },
        {
          headers: { 'Idempotency-Key': clientId },
        },
      );
      return data;
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ['mobile', 'dashboard'] });
      void qc.invalidateQueries({ queryKey: ['mobile', 'customers'] });
      void qc.invalidateQueries({
        queryKey: ['mobile', 'customers', 'detail', vars.customerId],
      });
      void qc.invalidateQueries({
        queryKey: ['mobile', 'customers', 'entries', vars.customerId],
      });
    },
  });
}

export function useMobileProducts(enabled: boolean, category?: string) {
  return useQuery({
    queryKey: ['mobile', 'products', category ?? 'all'],
    enabled,
    queryFn: async () => {
      const { data } = await mobileApi.get<{
        products?: MobileProductItem[];
        items?: MobileProductItem[];
      }>('/products', {
        params: category?.trim() ? { category: category.trim() } : undefined,
      });
      return data.products ?? data.items ?? [];
    },
  });
}

export function useCreateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      name: string;
      category: string;
      pricePesewas: number;
      photoUrl?: string | null;
    }) => {
      const { data } = await mobileApi.post<{ product: MobileProductItem }>(
        '/products',
        input,
      );
      return data.product;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mobile', 'products'] });
    },
  });
}

export function useUpdateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      name?: string;
      category?: string;
      pricePesewas?: number;
      photoUrl?: string | null;
      active?: boolean;
    }) => {
      const { id, ...body } = input;
      const { data } = await mobileApi.patch<{ product: MobileProductItem }>(
        `/products/${encodeURIComponent(id)}`,
        body,
      );
      return data.product;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mobile', 'products'] });
    },
  });
}

export function useUploadProductPhoto() {
  return useMutation({
    mutationFn: async (input: {
      uri: string;
      contentType: 'image/jpeg' | 'image/png' | 'image/webp';
      sizeBytes: number;
    }) => {
      const { data } = await mobileApi.post<{
        upload: {
          uploadUrl: string;
          publicUrl: string;
          headers: Record<string, string>;
        };
      }>('/uploads/product-photo', {
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
      });

      const localResp = await fetch(input.uri);
      const blob = await localResp.blob();

      const putResp = await fetch(data.upload.uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': input.contentType,
          ...data.upload.headers,
        },
        body: blob,
      });

      if (!putResp.ok) {
        throw new MobileApiError(
          putResp.status,
          'INTERNAL_ERROR',
          'Could not upload product photo to storage.',
        );
      }

      return data.upload.publicUrl;
    },
  });
}

export function useMobileOrders(
  enabled: boolean,
  status?: 'new' | 'accepted' | 'declined',
) {
  return useQuery({
    queryKey: ['mobile', 'orders', status ?? 'all'],
    enabled,
    queryFn: async () => {
      const { data } = await mobileApi.get<{
        orders?: MobileOrderItem[];
        nextCursor?: string | null;
      }>('/orders', {
        params: status ? { status } : undefined,
      });
      return data.orders ?? [];
    },
  });
}

export function useAcceptOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (orderId: string) => {
      const { data } = await mobileApi.post(
        `/orders/${encodeURIComponent(orderId)}/accept`,
      );
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mobile', 'orders'] });
      void qc.invalidateQueries({ queryKey: ['mobile', 'dashboard'] });
      void qc.invalidateQueries({ queryKey: ['mobile', 'customers'] });
    },
  });
}

export function useDeclineOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { orderId: string; reason?: string }) => {
      const { data } = await mobileApi.post(
        `/orders/${encodeURIComponent(input.orderId)}/decline`,
        input.reason?.trim() ? { reason: input.reason.trim() } : {},
      );
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mobile', 'orders'] });
    },
  });
}

export function useBulkReminderPreview(enabled: boolean) {
  return useQuery({
    queryKey: ['mobile', 'reminders', 'preview'],
    enabled,
    queryFn: async () => {
      const { data } = await mobileApi.post<BulkReminderPreview>(
        '/reminders/bulk',
        { preview: true },
      );
      return data;
    },
  });
}

export function useMobileOrderDetail(orderId: string) {
  return useQuery({
    queryKey: ['mobile', 'orders', 'detail', orderId],
    enabled: Boolean(orderId),
    queryFn: async () => {
      const { data } = await mobileApi.get<MobileOrderDetailResponse>(
        `/orders/${encodeURIComponent(orderId)}`,
      );
      return data;
    },
  });
}

export function useMobileSmsMessages(enabled: boolean) {
  return useQuery({
    queryKey: ['mobile', 'sms'],
    enabled,
    queryFn: async () => {
      const { data } = await mobileApi.get<{
        messages?: MobileSmsMessageItem[];
      }>('/sms', { params: { limit: 20 } });
      return data.messages ?? [];
    },
  });
}

export function useRetrySmsMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (smsId: string) => {
      const { data } = await mobileApi.post(
        `/sms/${encodeURIComponent(smsId)}/retry`,
      );
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mobile', 'sms'] });
    },
  });
}

export function useSendBulkReminders() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data } = await mobileApi.post<BulkReminderPreview>(
        '/reminders/bulk',
        { preview: false },
      );
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mobile', 'reminders'] });
      void qc.invalidateQueries({ queryKey: ['mobile', 'dashboard'] });
    },
  });
}

export type MobileNotificationType = 'NEW_ORDER' | 'MOMO_PAYMENT' | 'FAILED_SMS';

export interface MobileNotificationItem {
  id: string;
  type: MobileNotificationType;
  title: string;
  body: string;
  customerId: string | null;
  customerName: string | null;
  targetId: string;
  amountPesewas: number | null;
  createdAt: string;
  read: boolean;
}

export function useMobileNotifications(enabled: boolean) {
  return useQuery({
    queryKey: ['mobile', 'notifications'],
    enabled,
    queryFn: async () => {
      const { data } = await mobileApi.get<{
        notifications?: MobileNotificationItem[];
        unreadCount?: number;
      }>('/notifications');
      return {
        notifications: data.notifications ?? [],
        unreadCount: data.unreadCount ?? 0,
      };
    },
  });
}

export function useMarkNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { ids?: string[]; all?: boolean }) => {
      const { data } = await mobileApi.post<{
        markedAll: boolean;
        markedCount: number;
        readAt: string;
      }>('/notifications/read', input);
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mobile', 'notifications'] });
    },
  });
}
