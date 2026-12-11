import Dexie, { type EntityTable } from "dexie";
import type { LedgerEntryType, SyncMutation } from "@ka-book/shared";

export interface OfflineCustomer {
  id: string;
  name: string;
  phone: string;
  creditLimitPesewas: number | null;
  balancePesewas: number;
  archivedAt: string | null;
  updatedAt: string;
  unsynced?: boolean;
}

export interface OfflineLedgerEntry {
  id: string;
  clientId?: string;
  customerId: string;
  type: LedgerEntryType;
  amountPesewas: number;
  note: string | null;
  createdAt: string;
  synced: boolean;
}

export interface OutboxRecord {
  id?: number;
  clientId: string;
  entity: SyncMutation["entity"];
  action: SyncMutation["action"];
  payload: SyncMutation["payload"];
  createdAt: string;
  attempts: number;
}

export interface RejectedMutationRecord {
  id?: number;
  clientId: string;
  entity: SyncMutation["entity"];
  action: SyncMutation["action"];
  payload: Record<string, unknown>;
  errorCode: string;
  errorMessage: string;
  createdAt: string;
  rejectedAt: string;
}

export interface SyncMetaRecord {
  key: "cursor" | "lastSyncedAt";
  value: string;
}

export class KaBookOfflineDb extends Dexie {
  customers!: EntityTable<OfflineCustomer, "id">;
  entries!: EntityTable<OfflineLedgerEntry, "id">;
  outbox!: EntityTable<OutboxRecord, "id">;
  rejected!: EntityTable<RejectedMutationRecord, "id">;
  syncMeta!: EntityTable<SyncMetaRecord, "key">;

  constructor() {
    super("kabook-offline");
    this.version(1).stores({
      customers: "id, phone, updatedAt",
      entries: "id, customerId, occurredAt, synced",
      outbox: "++id, mutationId, entity, createdAt",
    });
    this.version(2).stores({
      customers: "id, phone, updatedAt, archivedAt",
      entries: "id, clientId, customerId, createdAt, synced",
      outbox: "++id, &clientId, entity, createdAt",
      rejected: "++id, &clientId, createdAt",
      syncMeta: "key",
    });
  }
}

let dbInstance: KaBookOfflineDb | null = null;

/**
 * SSR-safe Dexie accessor: returns null during Next.js server rendering.
 */
export function getOfflineDb(): KaBookOfflineDb | null {
  if (typeof window === "undefined") return null;
  if (!dbInstance) {
    dbInstance = new KaBookOfflineDb();
  }
  return dbInstance;
}
