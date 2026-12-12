import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import { mobileApi, MobileApiError } from './axios';

export interface CachedCustomer {
  id: string;
  name: string;
  phone: string;
  balancePesewas: number;
  creditLimitPesewas: number;
  overdueCount?: number;
}

export interface OutboxEntryPayload {
  clientId: string;
  customerId: string;
  type: 'CREDIT' | 'PAYMENT_CASH';
  amountPesewas: number;
  note?: string;
}

let dbInstance: SQLite.SQLiteDatabase | null = null;
const memoryOutbox: Array<{
  id: string;
  payload: OutboxEntryPayload;
  createdAt: string;
}> = [];
let memoryCustomers: CachedCustomer[] = [];

function getDb(): SQLite.SQLiteDatabase | null {
  if (Platform.OS === 'web') return null;
  if (dbInstance) return dbInstance;
  const db = SQLite.openDatabaseSync('kabook_mobile.db');
  db.execSync(`
    CREATE TABLE IF NOT EXISTS cached_customers (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      balance_pesewas INTEGER NOT NULL,
      credit_limit_pesewas INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS outbox_ops (
      id TEXT PRIMARY KEY NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_error TEXT
    );
  `);
  dbInstance = db;
  return db;
}

export function saveCachedCustomers(customers: CachedCustomer[]): void {
  memoryCustomers = customers;
  const db = getDb();
  if (!db) return;
  const now = new Date().toISOString();
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM cached_customers');
    for (const c of customers) {
      db.runSync(
        'INSERT OR REPLACE INTO cached_customers (id, name, phone, balance_pesewas, credit_limit_pesewas, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        [c.id, c.name, c.phone, c.balancePesewas, c.creditLimitPesewas, now],
      );
    }
  });
}

export function loadCachedCustomers(query?: string): CachedCustomer[] {
  const db = getDb();
  const q = query?.trim().toLowerCase() ?? '';
  if (!db) {
    if (!q) return memoryCustomers;
    return memoryCustomers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.includes(q),
    );
  }
  const rows = q
    ? db.getAllSync<{
        id: string;
        name: string;
        phone: string;
        balance_pesewas: number;
        credit_limit_pesewas: number;
      }>(
        'SELECT id, name, phone, balance_pesewas, credit_limit_pesewas FROM cached_customers WHERE lower(name) LIKE ? OR phone LIKE ? ORDER BY balance_pesewas DESC',
        [`%${q}%`, `%${q}%`],
      )
    : db.getAllSync<{
        id: string;
        name: string;
        phone: string;
        balance_pesewas: number;
        credit_limit_pesewas: number;
      }>(
        'SELECT id, name, phone, balance_pesewas, credit_limit_pesewas FROM cached_customers ORDER BY balance_pesewas DESC',
      );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    phone: r.phone,
    balancePesewas: r.balance_pesewas,
    creditLimitPesewas: r.credit_limit_pesewas,
  }));
}

export function enqueueOutboxEntry(payload: OutboxEntryPayload): void {
  const now = new Date().toISOString();
  const db = getDb();
  if (!db) {
    memoryOutbox.push({ id: payload.clientId, payload, createdAt: now });
    return;
  }
  db.runSync(
    'INSERT OR REPLACE INTO outbox_ops (id, payload, created_at, last_error) VALUES (?, ?, ?, NULL)',
    [payload.clientId, JSON.stringify(payload), now],
  );
}

export function getOutboxCount(): number {
  const db = getDb();
  if (!db) return memoryOutbox.length;
  const row = db.getFirstSync<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM outbox_ops',
  );
  return row?.cnt ?? 0;
}

export async function flushOutbox(): Promise<{
  synced: number;
  remaining: number;
}> {
  const db = getDb();
  const pending: Array<{ id: string; payload: OutboxEntryPayload }> = db
    ? db
        .getAllSync<{ id: string; payload: string }>(
          'SELECT id, payload FROM outbox_ops ORDER BY created_at ASC',
        )
        .map((r) => ({
          id: r.id,
          payload: JSON.parse(r.payload) as OutboxEntryPayload,
        }))
    : memoryOutbox.map((m) => ({ id: m.id, payload: m.payload }));

  let synced = 0;
  for (const item of pending) {
    try {
      await mobileApi.post('/ledger/entries', item.payload);
      synced += 1;
      if (db) {
        db.runSync('DELETE FROM outbox_ops WHERE id = ?', [item.id]);
      } else {
        const idx = memoryOutbox.findIndex((m) => m.id === item.id);
        if (idx !== -1) memoryOutbox.splice(idx, 1);
      }
    } catch (err) {
      if (err instanceof MobileApiError && err.code === 'NETWORK_ERROR') {
        break;
      }
      if (db) {
        db.runSync('UPDATE outbox_ops SET last_error = ? WHERE id = ?', [
          err instanceof Error ? err.message : 'Sync failed',
          item.id,
        ]);
      }
    }
  }

  return { synced, remaining: getOutboxCount() };
}
