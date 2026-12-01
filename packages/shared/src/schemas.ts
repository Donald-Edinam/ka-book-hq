import { z } from "zod";

export const entryDirectionSchema = z.enum(["CREDIT", "PAYMENT"]);

export const customerSchema = z.object({
  id: z.string().min(1),
  shopId: z.string().min(1),
  name: z.string().min(1).max(120),
  phone: z.string().min(7).max(20),
  portalToken: z.string().min(1),
});

export const createLedgerEntrySchema = z.object({
  customerId: z.string().min(1),
  direction: entryDirectionSchema,
  amountMinor: z.number().int().positive(),
  note: z.string().max(280).optional(),
  occurredAt: z.string().datetime().optional(),
});

export const syncMutationSchema = z.object({
  mutationId: z.string().min(1),
  entity: z.enum(["customer", "entry", "product", "order"]),
  action: z.enum(["create", "update", "delete"]),
  payload: z.record(z.unknown()),
  createdAt: z.string().datetime(),
});
