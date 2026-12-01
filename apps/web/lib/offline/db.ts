import Dexie, { type EntityTable } from "dexie";

export interface OfflineCustomer {
  id: string;
  name: string;
  phone: string;
  balanceMinor: number;
  updatedAt: string;
}

export interface OfflineLedgerEntry {
  id: string;
  customerId: string;
  direction: "CREDIT" | "PAYMENT";
  amountMinor: number;
  note?: string;
  occurredAt: string;
  synced: boolean;
}

export interface OutboxMutation {
  id?: number;
  mutationId: string;
  entity: "customer" | "entry" | "product" | "order";
  action: "create" | "update" | "delete";
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
}

export class KaBookOfflineDb extends Dexie {
  customers!: EntityTable<OfflineCustomer, "id">;
  entries!: EntityTable<OfflineLedgerEntry, "id">;
  outbox!: EntityTable<OutboxMutation, "id">;

  constructor() {
    super("kabook-offline");
    this.version(1).stores({
      customers: "id, phone, updatedAt",
      entries: "id, customerId, occurredAt, synced",
      outbox: "++id, mutationId, entity, createdAt",
    });
  }
}

export const offlineDb = new KaBookOfflineDb();
