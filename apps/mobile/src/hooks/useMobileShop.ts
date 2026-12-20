import type { LedgerEntryType, SyncMutation } from '@ka-book/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { mobileApi, MobileApiError } from '../lib/axios';
import {
  applyOptimisticCustomerDelta,
  type LocalCustomer,
  listLocalCustomers,
  upsertCustomers,
  upsertEntries,
} from '../lib/db';
import {
  enqueueOfflineMutation,
  flushSyncOutbox,
  getSyncSnapshot,
  type SyncStatusSnapshot,
  subscribeSyncStatus,
} from '../lib/sync';

export interface MobileCustomerItem extends LocalCustomer {
  status?: 'overdue' | 'due_soon' | 'current' | 'settled';
  oldestUnpaidDays?: number | null;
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
  name: string;
  pricePesewas: number;
  category?: string | null;
  inStock: boolean;
}

function generateClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mob-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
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
      const signedDelta =
        input.type === 'CREDIT' ? input.amountPesewas : -input.amountPesewas;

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

      // Optimistic local SQLite write so balances update instantaneously even offline
      applyOptimisticCustomerDelta(input.customerId, signedDelta);
      upsertEntries([
        {
          id: `pending-${clientId}`,
          clientId,
          customerId: input.customerId,
          type: input.type,
          amountPesewas: signedDelta,
          note: input.note ?? null,
          createdAt,
          pending: true,
        },
      ]);

      const snap = getSyncSnapshot();
      enqueueOfflineMutation(mutation);

      if (!snap.isOnline) {
        return { queuedOffline: true };
      }

      const res = await flushSyncOutbox();
      return { queuedOffline: res.applied === 0 };
    },
    onSuccess: (_res, vars) => {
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

export function useMobileProducts(enabled: boolean) {
  return useQuery({
    queryKey: ['mobile', 'products'],
    enabled,
    queryFn: async () => {
      try {
        const { data } = await mobileApi.get<{
          products?: MobileProductItem[];
          items?: MobileProductItem[];
        }>('/products');
        return data.products ?? data.items ?? [];
      } catch {
        return [];
      }
    },
  });
}
