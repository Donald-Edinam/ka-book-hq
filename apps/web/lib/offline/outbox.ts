import type { SyncMutation } from "@ka-book/shared";
import { getOfflineDb, type OutboxRecord } from "./db";
import { enqueueOfflineMutation } from "./syncEngine";

export async function enqueueMutation(mutation: SyncMutation): Promise<void> {
  await enqueueOfflineMutation(mutation);
}

export async function getPendingMutations(): Promise<OutboxRecord[]> {
  const db = getOfflineDb();
  if (!db) return [];
  return db.outbox.orderBy("createdAt").toArray();
}

export async function markMutationSynced(id: number): Promise<void> {
  const db = getOfflineDb();
  if (!db) return;
  await db.outbox.delete(id);
}
