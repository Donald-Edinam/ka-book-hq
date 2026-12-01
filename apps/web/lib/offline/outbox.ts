import { offlineDb, type OutboxMutation } from "./db";

export async function enqueueMutation(
  mutation: Omit<OutboxMutation, "id" | "createdAt" | "attempts">,
): Promise<number> {
  const id = await offlineDb.outbox.add({
    ...mutation,
    createdAt: new Date().toISOString(),
    attempts: 0,
  });
  return id ?? 0;
}

export async function getPendingMutations(): Promise<OutboxMutation[]> {
  return offlineDb.outbox.orderBy("createdAt").toArray();
}

export async function markMutationSynced(id: number): Promise<void> {
  await offlineDb.outbox.delete(id);
}
