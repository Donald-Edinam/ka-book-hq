import type { LedgerEntryType, SyncMutation } from '@ka-book/shared';
import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

export interface LocalCustomer {
  id: string;
  name: string;
  phone: string;
  creditLimit: number | null;
  balancePesewas: number;
  status?: 'overdue' | 'due_soon' | 'current' | 'settled';
  archivedAt: string | null;
  updatedAt: string;
}

export interface LocalEntry {
  id: string;
  clientId: string | null;
  customerId: string;
  type: LedgerEntryType;
  amountPesewas: number;
  note: string | null;
  createdAt: string;
  pending: boolean;
}

export interface OutboxMutationRow {
  clientId: string;
  mutation: SyncMutation;
  createdAt: string;
}

export interface RejectedMutationRow {
  clientId: string;
  entity: string;
  payload: string;
  code: string;
  message: string;
  createdAt: string;
}

let dbInstance: SQLite.SQLiteDatabase | null = null;

// Web fallback stores (when running `expo start --web`)
const webStore = {
  customers: new Map<string, LocalCustomer>(),
  entries: new Map<string, LocalEntry>(),
  outbox: new Map<string, OutboxMutationRow>(),
  rejected: new Map<string, RejectedMutationRow>(),
  meta: new Map<string, string>(),
};

export function getMobileDb(): SQLite.SQLiteDatabase | null {
  if (Platform.OS === 'web') return null;
  if (dbInstance) return dbInstance;
  const db = SQLite.openDatabaseSync('kabook_owner.db');
  db.execSync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      credit_limit INTEGER,
      balance_pesewas INTEGER NOT NULL DEFAULT 0,
      archived_at TEXT,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY NOT NULL,
      client_id TEXT,
      customer_id TEXT NOT NULL,
      type TEXT NOT NULL,
      amount_pesewas INTEGER NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL,
      pending INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS outbox (
      client_id TEXT PRIMARY KEY NOT NULL,
      entity TEXT NOT NULL,
      action TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS rejected_mutations (
      client_id TEXT PRIMARY KEY NOT NULL,
      entity TEXT NOT NULL,
      payload TEXT NOT NULL,
      code TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sync_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);
  dbInstance = db;
  return db;
}

export function getSyncMeta(key: string): string | null {
  const db = getMobileDb();
  if (!db) return webStore.meta.get(key) ?? null;
  const row = db.getFirstSync<{ value: string }>(
    'SELECT value FROM sync_meta WHERE key = ?',
    [key],
  );
  return row?.value ?? null;
}

export function setSyncMeta(key: string, value: string): void {
  const db = getMobileDb();
  if (!db) {
    webStore.meta.set(key, value);
    return;
  }
  db.runSync(
    'INSERT OR REPLACE INTO sync_meta (key, value) VALUES (?, ?)',
    [key, value],
  );
}

export function upsertCustomers(items: LocalCustomer[]): void {
  const db = getMobileDb();
  if (!db) {
    for (const c of items) webStore.customers.set(c.id, c);
    return;
  }
  db.withTransactionSync(() => {
    for (const c of items) {
      db.runSync(
        `INSERT OR REPLACE INTO customers
          (id, name, phone, credit_limit, balance_pesewas, archived_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          c.id,
          c.name,
          c.phone,
          c.creditLimit,
          c.balancePesewas,
          c.archivedAt,
          c.updatedAt,
        ],
      );
    }
  });
}

export function listLocalCustomers(query?: string): LocalCustomer[] {
  const q = query?.trim().toLowerCase() ?? '';
  const db = getMobileDb();
  if (!db) {
    const all = Array.from(webStore.customers.values()).filter(
      (c) => !c.archivedAt,
    );
    const filtered = q
      ? all.filter(
          (c) =>
            c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q),
        )
      : all;
    return filtered.sort((a, b) => b.balancePesewas - a.balancePesewas);
  }

  const rows = q
    ? db.getAllSync<{
        id: string;
        name: string;
        phone: string;
        credit_limit: number | null;
        balance_pesewas: number;
        archived_at: string | null;
        updated_at: string;
      }>(
        `SELECT id, name, phone, credit_limit, balance_pesewas, archived_at, updated_at
         FROM customers
         WHERE archived_at IS NULL AND (lower(name) LIKE ? OR phone LIKE ?)
         ORDER BY balance_pesewas DESC`,
        [`%${q}%`, `%${q}%`],
      )
    : db.getAllSync<{
        id: string;
        name: string;
        phone: string;
        credit_limit: number | null;
        balance_pesewas: number;
        archived_at: string | null;
        updated_at: string;
      }>(
        `SELECT id, name, phone, credit_limit, balance_pesewas, archived_at, updated_at
         FROM customers
         WHERE archived_at IS NULL
         ORDER BY balance_pesewas DESC`,
      );

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone,
    creditLimit: r.credit_limit,
    balancePesewas: r.balance_pesewas,
    archivedAt: r.archived_at,
    updatedAt: r.updated_at,
  }));
}

export function applyOptimisticCustomerDelta(
  customerId: string,
  deltaPesewas: number,
): void {
  const db = getMobileDb();
  const now = new Date().toISOString();
  if (!db) {
    const existing = webStore.customers.get(customerId);
    if (existing) {
      webStore.customers.set(customerId, {
        ...existing,
        balancePesewas: existing.balancePesewas + deltaPesewas,
        updatedAt: now,
      });
    }
    return;
  }
  db.runSync(
    'UPDATE customers SET balance_pesewas = balance_pesewas + ?, updated_at = ? WHERE id = ?',
    [deltaPesewas, now, customerId],
  );
}

export function upsertEntries(items: LocalEntry[]): void {
  const db = getMobileDb();
  if (!db) {
    for (const e of items) webStore.entries.set(e.id, e);
    return;
  }
  db.withTransactionSync(() => {
    for (const e of items) {
      db.runSync(
        `INSERT OR REPLACE INTO entries
          (id, client_id, customer_id, type, amount_pesewas, note, created_at, pending)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          e.id,
          e.clientId,
          e.customerId,
          e.type,
          e.amountPesewas,
          e.note,
          e.createdAt,
          e.pending ? 1 : 0,
        ],
      );
    }
  });
}

export function deletePendingEntryByClientId(clientId: string): void {
  const db = getMobileDb();
  if (!db) {
    webStore.entries.delete(clientId);
    return;
  }
  db.runSync('DELETE FROM entries WHERE id = ? AND pending = 1', [clientId]);
}

export function insertOutboxMutation(mutation: SyncMutation): void {
  const db = getMobileDb();
  if (!db) {
    webStore.outbox.set(mutation.clientId, {
      clientId: mutation.clientId,
      mutation,
      createdAt: mutation.createdAt,
    });
    return;
  }
  db.runSync(
    'INSERT OR REPLACE INTO outbox (client_id, entity, action, payload, created_at) VALUES (?, ?, ?, ?, ?)',
    [
      mutation.clientId,
      mutation.entity,
      mutation.action,
      JSON.stringify(mutation),
      mutation.createdAt,
    ],
  );
}

export function listOutboxMutations(limit: number): SyncMutation[] {
  const db = getMobileDb();
  if (!db) {
    return Array.from(webStore.outbox.values())
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(0, limit)
      .map((r) => r.mutation);
  }
  const rows = db.getAllSync<{ payload: string }>(
    'SELECT payload FROM outbox ORDER BY created_at ASC LIMIT ?',
    [limit],
  );
  return rows.map((r) => JSON.parse(r.payload) as SyncMutation);
}

export function deleteOutboxMutation(clientId: string): void {
  const db = getMobileDb();
  if (!db) {
    webStore.outbox.delete(clientId);
    return;
  }
  db.runSync('DELETE FROM outbox WHERE client_id = ?', [clientId]);
}

export function moveOutboxToRejected(
  mutation: SyncMutation,
  code: string,
  message: string,
): void {
  const db = getMobileDb();
  if (!db) {
    webStore.outbox.delete(mutation.clientId);
    webStore.rejected.set(mutation.clientId, {
      clientId: mutation.clientId,
      entity: mutation.entity,
      payload: JSON.stringify(mutation),
      code,
      message,
      createdAt: new Date().toISOString(),
    });
    return;
  }
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM outbox WHERE client_id = ?', [mutation.clientId]);
    db.runSync(
      'INSERT OR REPLACE INTO rejected_mutations (client_id, entity, payload, code, message, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [
        mutation.clientId,
        mutation.entity,
        JSON.stringify(mutation),
        code,
        message,
        new Date().toISOString(),
      ],
    );
  });
}

export function getOutboxAndRejectedCounts(): {
  pendingCount: number;
  rejectedCount: number;
} {
  const db = getMobileDb();
  if (!db) {
    return {
      pendingCount: webStore.outbox.size,
      rejectedCount: webStore.rejected.size,
    };
  }
  const p = db.getFirstSync<{ cnt: number }>('SELECT COUNT(*) as cnt FROM outbox');
  const r = db.getFirstSync<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM rejected_mutations',
  );
  return {
    pendingCount: p?.cnt ?? 0,
    rejectedCount: r?.cnt ?? 0,
  };
}

export function listRejectedMutations(): RejectedMutationRow[] {
  const db = getMobileDb();
  if (!db) return Array.from(webStore.rejected.values());
  return db.getAllSync<{
    clientId: string;
    entity: string;
    payload: string;
    code: string;
    message: string;
    createdAt: string;
  }>(
    'SELECT client_id as clientId, entity, payload, code, message, created_at as createdAt FROM rejected_mutations ORDER BY created_at DESC',
  );
}

export function clearMobileDb(): void {
  const db = getMobileDb();
  if (!db) {
    webStore.customers.clear();
    webStore.entries.clear();
    webStore.outbox.clear();
    webStore.rejected.clear();
    webStore.meta.clear();
    return;
  }
  db.execSync(`
    DELETE FROM customers;
    DELETE FROM entries;
    DELETE FROM outbox;
    DELETE FROM rejected_mutations;
    DELETE FROM sync_meta;
  `);
}
