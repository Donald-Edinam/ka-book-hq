import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mobileApi, MobileApiError } from '../lib/axios';
import {
  type CachedCustomer,
  enqueueOutboxEntry,
  flushOutbox,
  getOutboxCount,
  loadCachedCustomers,
  saveCachedCustomers,
} from '../lib/offlineDb';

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
          items: CachedCustomer[];
        }>('/customers', {
          params: q.trim() ? { q: q.trim() } : undefined,
        });
        if (!q.trim()) {
          saveCachedCustomers(data.items);
        }
        return { items: data.items, fromCache: false };
      } catch (err) {
        if (err instanceof MobileApiError && err.code === 'NETWORK_ERROR') {
          return { items: loadCachedCustomers(q), fromCache: true };
        }
        throw err;
      }
    },
  });
}

export function useOutboxSync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => flushOutbox(),
    onSuccess: (res) => {
      if (res.synced > 0) {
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
      const clientId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const payload = { clientId, ...input };
      try {
        const { data } = await mobileApi.post('/ledger/entries', payload);
        return { queuedOffline: false, data };
      } catch (err) {
        if (err instanceof MobileApiError && err.code === 'NETWORK_ERROR') {
          enqueueOutboxEntry(payload);
          return { queuedOffline: true, pendingCount: getOutboxCount() };
        }
        throw err;
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['mobile', 'dashboard'] });
      void qc.invalidateQueries({ queryKey: ['mobile', 'customers'] });
    },
  });
}
