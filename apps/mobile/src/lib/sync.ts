import {
  MAX_SYNC_BATCH_SIZE,
  type LedgerEntryType,
  type SyncMutation,
} from '@ka-book/shared';
import { mobileApi, MobileApiError } from './axios';
import {
  applyOptimisticCustomerDelta,
  deleteOutboxMutation,
  deletePendingEntryByClientId,
  getOutboxAndRejectedCounts,
  getSyncMeta,
  insertOutboxMutation,
  listOutboxMutations,
  moveOutboxToRejected,
  repairInvalidOutboxClientIds,
  setSyncMeta,
  upsertCustomers,
  upsertEntries,
} from './db';

export type SyncBarState = 'idle' | 'saved-offline' | 'syncing' | 'failed';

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
  applied?: Array<{ clientId: string; status: 'applied' | 'duplicate'; id?: string }>;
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
let inFlightFlush: Promise<{ applied: number; rejected: number }> | null = null;
let syncTimer: ReturnType<typeof setInterval> | null = null;

let currentSnapshot: SyncStatusSnapshot = {
  state: 'idle',
  isOnline: true,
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

export function refreshSyncCounts(isOnline?: boolean): void {
  const { pendingCount, rejectedCount } = getOutboxAndRejectedCounts();
  const lastSyncedAt = getSyncMeta('lastSyncedAt');
  const online = isOnline ?? currentSnapshot.isOnline;

  let state: SyncBarState = currentSnapshot.state;
  if (!inFlightFlush) {
    if (rejectedCount > 0 || currentSnapshot.lastError) {
      state = 'failed';
    } else if (pendingCount > 0) {
      state = 'saved-offline';
    } else {
      state = 'idle';
    }
  }

  emit({
    isOnline: online,
    pendingCount,
    rejectedCount,
    lastSyncedAt,
    state,
  });
}

export function subscribeSyncStatus(listener: SyncListener): () => void {
  listeners.add(listener);
  listener(currentSnapshot);
  refreshSyncCounts();
  return () => {
    listeners.delete(listener);
  };
}

export function setOnlineStatus(online: boolean): void {
  const wasOffline = !currentSnapshot.isOnline;
  refreshSyncCounts(online);
  if (online && wasOffline) {
    void flushSyncOutbox();
  }
}

export function enqueueOfflineMutation(
  mutation: SyncMutation,
  options?: { autoFlush?: boolean },
): void {
  insertOutboxMutation(mutation);

  // Optimistic local state update
  if (mutation.entity === 'entry' && mutation.action === 'create') {
    const signedDelta =
      mutation.payload.type === 'CREDIT'
        ? mutation.payload.amountPesewas
        : -mutation.payload.amountPesewas;

    applyOptimisticCustomerDelta(mutation.payload.customerId, signedDelta);
    upsertEntries([
      {
        id: mutation.clientId,
        clientId: mutation.clientId,
        customerId: mutation.payload.customerId,
        type: mutation.payload.type,
        amountPesewas: mutation.payload.amountPesewas,
        note: mutation.payload.note ?? null,
        createdAt: mutation.createdAt,
        pending: true,
      },
    ]);
  } else if (mutation.entity === 'customer') {
    const id = mutation.payload.id ?? mutation.clientId;
    upsertCustomers([
      {
        id,
        name: mutation.payload.name ?? 'Customer',
        phone: mutation.payload.phone ?? '',
        creditLimit: mutation.payload.creditLimit ?? null,
        balancePesewas: 0,
        archivedAt: null,
        updatedAt: mutation.createdAt,
      },
    ]);
  }

  refreshSyncCounts();
  if (options?.autoFlush !== false && currentSnapshot.isOnline) {
    void flushSyncOutbox();
  }
}

function applyServerChanges(changes?: SyncApiResponse['changes']): void {
  if (!changes) return;

  if (changes.customers?.length) {
    upsertCustomers(
      changes.customers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        creditLimit: c.creditLimit,
        balancePesewas: c.balancePesewas ?? 0,
        archivedAt: c.archivedAt,
        updatedAt: c.updatedAt,
      })),
    );
  }

  if (changes.entries?.length) {
    upsertEntries(
      changes.entries.map((e) => ({
        id: e.id,
        clientId: e.clientId ?? null,
        customerId: e.customerId,
        type: e.type,
        amountPesewas: e.amount,
        note: e.note,
        createdAt: e.createdAt,
        pending: false,
      })),
    );
  }
}

export async function flushSyncOutbox(): Promise<{
  applied: number;
  rejected: number;
}> {
  if (!currentSnapshot.isOnline) {
    return { applied: 0, rejected: 0 };
  }

  if (inFlightFlush) {
    return inFlightFlush;
  }

  const run = (async () => {
    emit({ state: 'syncing', lastError: null });

    let totalApplied = 0;
    let totalRejected = 0;

    try {
      repairInvalidOutboxClientIds();
      // Drain outbox in batches of up to 50, or pull delta if outbox is empty
      let hasMore = true;
      while (hasMore) {
        const batch = listOutboxMutations(MAX_SYNC_BATCH_SIZE);
        const cursor = getSyncMeta('cursor') ?? undefined;

        const { data } = await mobileApi.post<SyncApiResponse>('/sync', {
          ...(cursor ? { cursor } : {}),
          mutations: batch,
        });

        const batchByClientId = new Map(batch.map((m) => [m.clientId, m]));

        const acceptedItems = data.accepted ?? data.applied ?? [];
        for (const item of acceptedItems) {
          deleteOutboxMutation(item.clientId);
          deletePendingEntryByClientId(item.clientId);
          totalApplied += 1;
        }

        for (const rej of data.rejected ?? []) {
          const mut = batchByClientId.get(rej.clientId);
          if (mut) {
            moveOutboxToRejected(mut, rej.code, rej.message);
          } else {
            deleteOutboxMutation(rej.clientId);
          }
          deletePendingEntryByClientId(rej.clientId);
          totalRejected += 1;
        }

        applyServerChanges(data.changes);

        if (data.nextCursor) {
          setSyncMeta('cursor', data.nextCursor);
        }
        setSyncMeta('lastSyncedAt', new Date().toISOString());

        hasMore = listOutboxMutations(1).length > 0 && acceptedItems.length > 0;
      }

      inFlightFlush = null;
      refreshSyncCounts();
      return { applied: totalApplied, rejected: totalRejected };
    } catch (err) {
      inFlightFlush = null;
      const message =
        err instanceof MobileApiError
          ? err.message
          : 'Sync failed. Will retry when connection stabilizes.';
      emit({ state: 'failed', lastError: message });
      refreshSyncCounts();
      return { applied: totalApplied, rejected: totalRejected };
    }
  })();

  inFlightFlush = run;
  return run;
}

export function startSyncLoop(): void {
  if (syncTimer) return;
  syncTimer = setInterval(() => {
    if (currentSnapshot.isOnline) {
      void flushSyncOutbox();
    }
  }, 60_000);
}

export function stopSyncLoop(): void {
  if (syncTimer) {
    clearInterval(syncTimer);
    syncTimer = null;
  }
}
