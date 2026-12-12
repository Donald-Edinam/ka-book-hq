"use client";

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
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: CUSTOMERS_KEY });
    },
  });
}
