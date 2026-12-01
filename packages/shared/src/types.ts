import { z } from "zod";
import {
  createLedgerEntrySchema,
  customerSchema,
  entryDirectionSchema,
  syncMutationSchema,
} from "./schemas";

export type EntryDirection = z.infer<typeof entryDirectionSchema>;
export type Customer = z.infer<typeof customerSchema>;
export type CreateLedgerEntryInput = z.infer<typeof createLedgerEntrySchema>;
export type SyncMutation = z.infer<typeof syncMutationSchema>;
