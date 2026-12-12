"use client";

import type { LedgerEntryType } from "@ka-book/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FIRST_CREDIT_FLAG_KEY } from "@/components/InstallPrompt";
import { apiClient, WebApiError } from "@/lib/api/axios";
import { getOfflineDb, type OfflineCustomer } from "@/lib/offline/db";
import { enqueueOfflineMutation } from "@/lib/offline/syncEngine";

export interface ApiCustomerSummary {
  id: string;
  name: string;
  phone: string;
  creditLimitPesewas: number | null;
  balancePesewas: number;
  status?: "overdue" | "due_soon" | "current" | "paid";
  oldestUnpaidAt?: string | null;
  archivedAt?: string | null;
  updatedAt?: string;
  unsynced?: boolean;
}

export interface ApiCustomerDetail {
  id: string;
  shopId: string;
  name: string;
  phone: string;
  creditLimit: number | null;
  balancePesewas: number;
  oldestUnpaidAt: string | null;
  status: "overdue" | "due_soon" | "current" | "paid";
  creditLeftPesewas: number | null;
  lastReminderAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiLedgerEntry {
  id: string;
  shopId: string;
  customerId: string;
  type: LedgerEntryType;
  amount: number;
  note: string | null;
  clientId: string;
  source: string;
  reversesId: string | null;
  reversedBy: { id: string; createdAt: string } | null;
  createdAt: string;
  synced?: boolean;
}

export const CUSTOMERS_KEY = ["customers"] as const;

async function fetchCustomersWithOfflineFallback(): Promise<ApiCustomerSummary[]> {
  try {
    const res = await apiClient.get<{ customers: ApiCustomerSummary[] }>(
      "/customers",
    );
    const list = res.data.customers;

    const db = getOfflineDb();
    if (db) {
      const nowIso = new Date().toISOString();
      const records: OfflineCustomer[] = list.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        creditLimitPesewas: c.creditLimitPesewas ?? null,
        balancePesewas: c.balancePesewas,
        archivedAt: c.archivedAt ?? null,
        updatedAt: c.updatedAt ?? nowIso,
        unsynced: false,
      }));
      await db.customers.bulkPut(records);
    }

    return list;
  } catch (err) {
    if (err instanceof WebApiError && err.status === 401) {
      throw err;
    }
    const db = getOfflineDb();
    if (db) {
      const cached = await db.customers.filter((c) => !c.archivedAt).toArray();
      return cached.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        creditLimitPesewas: c.creditLimitPesewas,
        balancePesewas: c.balancePesewas,
        status: c.balancePesewas > 0 ? "current" : "paid",
        archivedAt: c.archivedAt,
        updatedAt: c.updatedAt,
        unsynced: c.unsynced,
      }));
    }
    throw err;
  }
}

export function useCustomers() {
  return useQuery({
    queryKey: CUSTOMERS_KEY,
    queryFn: fetchCustomersWithOfflineFallback,
  });
}

export function useRecordLedgerEntry() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      customerId: string;
      mode: "CREDIT" | "PAYMENT_CASH";
      amountPesewas: number;
      projectedBalancePesewas: number;
      note: string | null;
    }) => {
      const clientId = crypto.randomUUID();
      const nowIso = new Date().toISOString();

      // 1. Write immediately to Dexie + optimistic customer balance update
      const db = getOfflineDb();
      if (db) {
        await db.entries.put({
          id: clientId,
          clientId,
          customerId: input.customerId,
          type: input.mode,
          amountPesewas: input.amountPesewas,
          note: input.note,
          createdAt: nowIso,
          synced: false,
        });

        const existing = await db.customers.get(input.customerId);
        if (existing) {
          await db.customers.update(input.customerId, {
            balancePesewas: input.projectedBalancePesewas,
            updatedAt: nowIso,
            unsynced: true,
          });
        }
      }

      if (input.mode === "CREDIT") {
        try {
          window.localStorage.setItem(FIRST_CREDIT_FLAG_KEY, "1");
        } catch {
          // ignore
        }
      }

      // 2. Enqueue in outbox (auto-flushes to POST /sync via Axios when online)
      await enqueueOfflineMutation({
        clientId,
        entity: "entry",
        action: "create",
        payload: {
          customerId: input.customerId,
          type: input.mode,
          amountPesewas: input.amountPesewas,
          ...(input.note ? { note: input.note } : {}),
        },
        createdAt: nowIso,
      });

      return {
        clientId,
        offline: typeof navigator !== "undefined" && !navigator.onLine,
      };
    },
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: CUSTOMERS_KEY });
      void qc.invalidateQueries({
        queryKey: ["customer", vars.customerId],
      });
    },
  });
}

export function useCustomerDetail(customerId: string) {
  return useQuery({
    queryKey: ["customer", customerId, "detail"],
    enabled: Boolean(customerId),
    queryFn: async (): Promise<ApiCustomerDetail> => {
      try {
        const res = await apiClient.get<ApiCustomerDetail>(
          `/customers/${customerId}`,
        );
        return res.data;
      } catch (err) {
        if (err instanceof WebApiError && err.status === 401) throw err;
        const db = getOfflineDb();
        if (db) {
          const cached = await db.customers.get(customerId);
          if (cached) {
            return {
              id: cached.id,
              shopId: "",
              name: cached.name,
              phone: cached.phone,
              creditLimit: cached.creditLimitPesewas,
              balancePesewas: cached.balancePesewas,
              oldestUnpaidAt: null,
              status: cached.balancePesewas > 0 ? "current" : "paid",
              creditLeftPesewas:
                cached.creditLimitPesewas !== null
                  ? Math.max(0, cached.creditLimitPesewas - cached.balancePesewas)
                  : null,
              lastReminderAt: null,
              archivedAt: cached.archivedAt,
              createdAt: cached.updatedAt,
              updatedAt: cached.updatedAt,
            };
          }
        }
        throw err;
      }
    },
  });
}

export function useCustomerEntries(customerId: string) {
  return useQuery({
    queryKey: ["customer", customerId, "entries"],
    enabled: Boolean(customerId),
    queryFn: async (): Promise<ApiLedgerEntry[]> => {
      try {
        const res = await apiClient.get<{ entries: ApiLedgerEntry[] }>(
          `/customers/${customerId}/entries`,
        );
        return res.data.entries.map((e) => ({ ...e, synced: true }));
      } catch (err) {
        if (err instanceof WebApiError && err.status === 401) throw err;
        const db = getOfflineDb();
        if (db) {
          const cached = await db.entries
            .where("customerId")
            .equals(customerId)
            .reverse()
            .sortBy("createdAt");
          return cached.map((e) => ({
            id: e.id,
            shopId: "",
            customerId: e.customerId,
            type: e.type,
            amount: e.amountPesewas,
            note: e.note,
            clientId: e.clientId ?? e.id,
            source: "OFFLINE",
            reversesId: null,
            reversedBy: null,
            createdAt: e.createdAt,
            synced: e.synced,
          }));
        }
        throw err;
      }
    },
  });
}

export function useReverseEntry(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      entryId,
      reason,
    }: {
      entryId: string;
      reason: string;
    }) => {
      const res = await apiClient.post<{
        entry: ApiLedgerEntry;
        reversedEntryId: string;
        balancePesewas: number;
      }>(`/entries/${entryId}/reverse`, {
        clientId: crypto.randomUUID(),
        reason,
      });
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CUSTOMERS_KEY });
      void qc.invalidateQueries({ queryKey: ["customer", customerId] });
    },
  });
}

export function useUpdateCustomer(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      name?: string;
      phone?: string;
      creditLimitPesewas?: number | null;
    }) => {
      const res = await apiClient.patch<ApiCustomerDetail>(
        `/customers/${customerId}`,
        payload,
      );
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CUSTOMERS_KEY });
      void qc.invalidateQueries({ queryKey: ["customer", customerId] });
    },
  });
}

export function useResetPortalLink(customerId: string) {
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.post<{
        portalUrl?: string;
        portalToken?: string;
      }>(`/customers/${customerId}/portal-link`);
      return res.data;
    },
  });
}

export function useArchiveCustomer(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (confirmWithBalance: boolean = true) => {
      const res = await apiClient.post(`/customers/${customerId}/archive`, {
        confirmWithBalance,
      });
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CUSTOMERS_KEY });
      void qc.invalidateQueries({ queryKey: ["customer", customerId] });
    },
  });
}

export function useDeleteCustomerPersonalData(customerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.delete(
        `/customers/${customerId}/personal-data`,
      );
      return res.data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CUSTOMERS_KEY });
    },
  });
}
