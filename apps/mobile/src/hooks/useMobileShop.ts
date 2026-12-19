import type { SyncMutation } from '@ka-book/shared';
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

export interface DashboardResponse {
  totalOwedPesewas: number;
  customerCount: number;
  overdueCount: number;
  overdueTotalPesewas: number;
  collectedThisWeekPesewas: number;
  collectedCountThisWeek: number;
  creditGivenThisWeekPesewas: number;
  creditCountThisWeek: number;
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
      const { data } = await mobileApi.get<DashboardResponse>(
        '/shops/me/dashboard',
      );
      return data;
    },
  });
}

export function useMobileCustomers(q: string, enabled: boolean) {
  return useQuery({
    queryKey: ['mobile', 'customers', q],
    enabled,
    queryFn: async () => {
      try {
        const { data } = await mobileApi.get<{
          items: Array<{
            id: string;
            name: string;
            phone: string;
            creditLimit?: number | null;
            creditLimitPesewas?: number | null;
            balancePesewas: number;
            archivedAt?: string | null;
            updatedAt?: string;
          }>;
        }>('/customers', {
          params: q.trim() ? { q: q.trim() } : undefined,
        });

        const normalized: LocalCustomer[] = data.items.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          creditLimit: c.creditLimit ?? c.creditLimitPesewas ?? null,
          balancePesewas: c.balancePesewas,
          archivedAt: c.archivedAt ?? null,
          updatedAt: c.updatedAt ?? new Date().toISOString(),
        }));

        if (!q.trim()) {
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
      const mutation: SyncMutation = {
        clientId: generateClientId(),
        entity: 'entry',
        action: 'create',
        createdAt: new Date().toISOString(),
        payload: {
          customerId: input.customerId,
          type: input.type,
          amountPesewas: input.amountPesewas,
          ...(input.note ? { note: input.note } : {}),
        },
      };

      const snap = getSyncSnapshot();
      enqueueOfflineMutation(mutation);

      if (!snap.isOnline) {
        return { queuedOffline: true };
      }

      const res = await flushSyncOutbox();
      return { queuedOffline: res.applied === 0 };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mobile', 'dashboard'] });
      void qc.invalidateQueries({ queryKey: ['mobile', 'customers'] });
    },
  });
}
