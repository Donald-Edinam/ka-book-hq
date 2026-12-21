import {
  MAX_SYNC_BATCH_SIZE,
  type LedgerEntryType,
  type SyncMutation,
} from "@ka-book/shared";
import { apiFetch, WebApiError } from "../api/client";
import {
  getOfflineDb,
  type OutboxRecord,
  type RejectedMutationRecord,
} from "./db";

export type SyncBarState = "idle" | "saved-offline" | "syncing" | "failed";

export interface SyncStatusSnapshot {
  state: SyncBarState;
  isOnline: boolean;
  pendingCount: number;
  rejectedCount: number;
  lastError: string | null;
  lastSyncedAt: string | null;
}

interface SyncApiResponse {
  accepted?: Array<{
    clientId: string;
    entity: string;
    action: string;
    serverId: string;
    idempotentReplay?: boolean;
  }>;
  applied?: Array<{ clientId: string; status: "applied" | "duplicate"; id?: string }>;
  rejected?: Array<{ clientId: string; code: string; message: string }>;
  nextCursor?: string;
  syncedAt?: string;
  changes?: {
    customers?: Array<{
      id: string;
      name: string;
      phone: string;
      creditLimit: number | null;
      balancePesewas?: number;
      archivedAt: string | null;
      updatedAt: string;
    }>;
    entries?: Array<{
      id: string;
      clientId?: string | null;
      customerId: string;
      type: LedgerEntryType;
      amount: number;
      note: string | null;
      createdAt: string;
    }>;
  };
}

type SyncListener = (snapshot: SyncStatusSnapshot) => void;

const listeners = new Set<SyncListener>();
let isFlushing = false;
let syncTimer: number | null = null;
let listenersAttached = false;

let currentSnapshot: SyncStatusSnapshot = {
  state: "idle",
  isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
  pendingCount: 0,
  rejectedCount: 0,
  lastError: null,
  lastSyncedAt: null,
};

function emit(patch: Partial<SyncStatusSnapshot>) {
  currentSnapshot = { ...currentSnapshot, ...patch };
  for (const listener of listeners) {
    listener(currentSnapshot);
  }
}

export function getSyncSnapshot(): SyncStatusSnapshot {
  return currentSnapshot;
}

export function subscribeSyncStatus(listener: SyncListener): () => void {
  listeners.add(listener);
  listener(currentSnapshot);
  void refreshCounts();
  return () => {
    listeners.delete(listener);
  };
}

export async function refreshCounts(): Promise<void> {
  const db = getOfflineDb();
  if (!db) return;

  const [pendingCount, rejectedCount, lastSynced] = await Promise.all([
    db.outbox.count(),
    db.rejected.count(),
    db.syncMeta.get("lastSyncedAt"),
  ]);

  const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
  let state: SyncBarState = currentSnapshot.state;

  if (!isFlushing) {
    if (rejectedCount > 0 || currentSnapshot.lastError) {
      state = "failed";
    } else if (pendingCount > 0 || !isOnline) {
      state = "saved-offline";
    } else {
      state = "idle";
    }
  }

  emit({
    state,
    isOnline,
    pendingCount,
    rejectedCount,
    lastSyncedAt: lastSynced?.value ?? currentSnapshot.lastSyncedAt,
  });
}

export async function enqueueOfflineMutation(
  mutation: SyncMutation,
): Promise<void> {
  const db = getOfflineDb();
  if (!db) return;

  const record: OutboxRecord = {
    clientId: mutation.clientId,
    entity: mutation.entity,
    action: mutation.action,
    payload: mutation.payload,
    createdAt: mutation.createdAt,
    attempts: 0,
  };

  await db.outbox.put(record);
  await refreshCounts();

  if (typeof navigator !== "undefined" && navigator.onLine) {
    void flushSyncOutbox();
  }
}

export async function flushSyncOutbox(): Promise<void> {
  const db = getOfflineDb();
  if (!db || isFlushing) return;

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    await refreshCounts();
    return;
  }

  isFlushing = true;
  emit({ state: "syncing", lastError: null, isOnline: true });

  try {
    const [batch, cursorRow] = await Promise.all([
      db.outbox.orderBy("createdAt").limit(MAX_SYNC_BATCH_SIZE).toArray(),
      db.syncMeta.get("cursor"),
    ]);

    const mutations: SyncMutation[] = batch.map((item) => ({
      clientId: item.clientId,
      entity: item.entity,
      action: item.action,
      createdAt: item.createdAt,
      payload: item.payload,
    })) as SyncMutation[];

    const res = await apiFetch<SyncApiResponse>("/sync", {
      method: "POST",
      body: {
        ...(cursorRow?.value ? { cursor: cursorRow.value } : {}),
        mutations,
      },
    });

    const nowIso = new Date().toISOString();
    const acceptedItems = res.accepted ?? res.applied ?? [];
    const appliedIds = new Set(acceptedItems.map((a) => a.clientId));
    const rejectedMap = new Map(
      (res.rejected ?? []).map((r) => [r.clientId, r]),
    );

    await db.transaction(
      "rw",
      [db.outbox, db.rejected, db.customers, db.entries, db.syncMeta],
      async () => {
        for (const item of batch) {
          if (appliedIds.has(item.clientId)) {
            if (item.id !== undefined) await db.outbox.delete(item.id);
            continue;
          }

          const rejection = rejectedMap.get(item.clientId);
          if (rejection) {
            if (item.id !== undefined) await db.outbox.delete(item.id);
            await db.rejected.put({
              clientId: item.clientId,
              entity: item.entity,
              action: item.action,
              payload: item.payload as unknown as Record<string, unknown>,
              errorCode: rejection.code,
              errorMessage: rejection.message,
              createdAt: item.createdAt,
              rejectedAt: nowIso,
            });
          }
        }

        if (res.changes?.customers?.length) {
          await db.customers.bulkPut(
            res.changes.customers.map((c) => ({
              id: c.id,
              name: c.name,
              phone: c.phone,
              creditLimitPesewas: c.creditLimit,
              balancePesewas: c.balancePesewas ?? 0,
              archivedAt: c.archivedAt,
              updatedAt: c.updatedAt,
              unsynced: false,
            })),
          );
        }

        if (res.changes?.entries?.length) {
          await db.entries.bulkPut(
            res.changes.entries.map((e) => ({
              id: e.id,
              clientId: e.clientId ?? undefined,
              customerId: e.customerId,
              type: e.type,
              amountPesewas: e.amount,
              note: e.note,
              createdAt: e.createdAt,
              synced: true,
            })),
          );
        }

        if (res.nextCursor) {
          await db.syncMeta.put({ key: "cursor", value: res.nextCursor });
        }
        await db.syncMeta.put({ key: "lastSyncedAt", value: nowIso });
      },
    );

    emit({ lastError: null, lastSyncedAt: nowIso });
  } catch (err) {
    const message =
      err instanceof WebApiError
        ? err.message
        : "Sync could not finish. Your changes are still safely saved on this phone.";
    emit({ state: "failed", lastError: message });
  } finally {
    isFlushing = false;
    await refreshCounts();
  }
}

export async function getRejectedMutations(): Promise<
  RejectedMutationRecord[]
> {
  const db = getOfflineDb();
  if (!db) return [];
  return db.rejected.orderBy("createdAt").reverse().toArray();
}

export async function dismissRejectedMutation(clientId: string): Promise<void> {
  const db = getOfflineDb();
  if (!db) return;
  await db.rejected.where("clientId").equals(clientId).delete();
  await refreshCounts();
}

export function startSyncListeners(): () => void {
  if (typeof window === "undefined" || listenersAttached) {
    return () => {};
  }
  listenersAttached = true;

  const handleOnline = () => {
    emit({ isOnline: true });
    void flushSyncOutbox();
  };

  const handleOffline = () => {
    emit({ isOnline: false, state: "saved-offline" });
  };

  window.addEventListener("online", handleOnline);
  window.addEventListener("offline", handleOffline);
  syncTimer = window.setInterval(() => {
    if (navigator.onLine) {
      void flushSyncOutbox();
    }
  }, 60_000);

  void refreshCounts();

  return () => {
    window.removeEventListener("online", handleOnline);
    window.removeEventListener("offline", handleOffline);
    if (syncTimer !== null) {
      window.clearInterval(syncTimer);
      syncTimer = null;
    }
    listenersAttached = false;
  };
}
