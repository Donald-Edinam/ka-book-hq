import { z } from "zod";
import { ROLE_KEYS } from "./rbac";

/** Max single-entry amount: GH₵ 1,000,000.00 (100,000,000 pesewas) to prevent accidental typos. */
export const MAX_AMOUNT_PESEWAS = 100_000_000;
/** Minimum MoMo payment: GH₵ 1.00 (100 pesewas). */
export const MIN_MOMO_PAYMENT_PESEWAS = 100;
/** Max offline mutations per POST /sync request. */
export const MAX_SYNC_BATCH_SIZE = 50;

/**
 * Normalizes a Ghanaian phone number into E.164 format (+233XXXXXXXXX).
 * Accepts "+233241234567", "233241234567", or local "0241234567" (with spaces/dashes).
 */
export function normalizeGhanaPhone(raw: string): string | null {
  const compact = raw.replace(/[\s\-()]/g, "");
  if (/^\+233[2-9]\d{8}$/.test(compact)) {
    return compact;
  }
  if (/^233[2-9]\d{8}$/.test(compact)) {
    return `+${compact}`;
  }
  if (/^0[2-9]\d{8}$/.test(compact)) {
    return `+233${compact.slice(1)}`;
  }
  return null;
}

export const ghanaPhoneSchema = z
  .string()
  .trim()
  .transform((val, ctx) => {
    const normalized = normalizeGhanaPhone(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Enter a valid Ghana phone number (e.g. 024 123 4567 or +233241234567)",
      });
      return z.NEVER;
    }
    return normalized;
  });

export const positivePesewasSchema = z
  .number()
  .int("Amount must be a whole number of pesewas")
  .positive("Amount must be greater than zero")
  .max(MAX_AMOUNT_PESEWAS, "Amount exceeds the maximum allowed per entry");

export const nonNegativePesewasSchema = z
  .number()
  .int("Amount must be a whole number of pesewas")
  .min(0, "Amount cannot be negative")
  .max(MAX_AMOUNT_PESEWAS, "Amount exceeds the maximum allowed");

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Code must be 6 digits");

export const pinSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "PIN must be 4 digits");

export const lastFourDigitsSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "Enter the last 4 digits of your phone number");

export const clientIdSchema = z.string().uuid("clientId must be a valid UUID");

export const languageSchema = z.enum(["en", "tw"]);
export const momoNetworkSchema = z.enum(["MTN", "TELECEL", "AT"]);
export const customerStatusSchema = z.enum([
  "overdue",
  "due_soon",
  "current",
  "paid",
]);
export const ledgerEntryTypeSchema = z.enum([
  "CREDIT",
  "PAYMENT_CASH",
  "PAYMENT_MOMO",
  "REVERSAL",
]);
export const ownerLedgerEntryTypeSchema = z.enum(["CREDIT", "PAYMENT_CASH"]);
export const orderStatusSchema = z.enum(["NEW", "ACCEPTED", "DECLINED"]);
export const paymentStatusSchema = z.enum([
  "PENDING",
  "SUCCESS",
  "FAILED",
  "EXPIRED",
  "REVIEW_REQUIRED",
]);
export const smsKindSchema = z.enum([
  "OTP",
  "CREDIT_RECEIPT",
  "PAYMENT_RECEIPT",
  "REMINDER",
  "ORDER_UPDATE",
]);
export const smsStatusSchema = z.enum([
  "QUEUED",
  "SENT",
  "DELIVERED",
  "UNDELIVERED",
  "FAILED",
]);

/* -------------------- Auth -------------------- */

export const otpRequestSchema = z.object({
  phone: ghanaPhoneSchema,
});

export const otpVerifySchema = z.object({
  phone: ghanaPhoneSchema,
  code: otpCodeSchema,
});

export const setPinSchema = z.object({
  pin: pinSchema,
});

export const unlockPinSchema = z.object({
  pin: pinSchema,
});

export const resetPinSchema = z.object({
  phone: ghanaPhoneSchema,
  code: otpCodeSchema,
  newPin: pinSchema,
});

/* -------------------- Shop -------------------- */

export const updateShopSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  area: z.string().trim().max(120).nullable().optional(),
  kind: z.string().trim().max(80).nullable().optional(),
  language: languageSchema.optional(),
  voiceGuide: z.boolean().optional(),
  creditTermsDays: z.number().int().min(1).max(365).optional(),
});

export const setMomoSchema = z.object({
  momoNumber: ghanaPhoneSchema,
  momoNetwork: momoNetworkSchema,
});

export const momoNameCheckSchema = z.object({
  momoNumber: ghanaPhoneSchema,
  momoNetwork: momoNetworkSchema,
});

export const closeShopSchema = z.object({
  code: otpCodeSchema,
});

/* -------------------- Customers -------------------- */

export const createCustomerSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required").max(120),
  phone: ghanaPhoneSchema,
  creditLimit: nonNegativePesewasSchema.nullable().optional(),
});

export const updateCustomerSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  phone: ghanaPhoneSchema.optional(),
  creditLimit: nonNegativePesewasSchema.nullable().optional(),
});

export const importCustomersSchema = z.object({
  customers: z.array(createCustomerSchema).min(1).max(200),
});

export const listCustomersQuerySchema = z.object({
  status: z.enum(["overdue", "due_soon", "paid"]).optional(),
  q: z.string().trim().max(120).optional(),
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  includeArchived: z.coerce.boolean().optional(),
});

export const archiveCustomerSchema = z.object({
  confirmWithBalance: z.boolean().optional(),
});

/* -------------------- Ledger -------------------- */

export const ledgerItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  quantity: z.number().int().positive().max(999).default(1),
  unitPricePesewas: nonNegativePesewasSchema.optional(),
});

export const createLedgerEntrySchema = z.object({
  type: ownerLedgerEntryTypeSchema,
  amountPesewas: positivePesewasSchema,
  note: z.string().trim().max(280).optional(),
  items: z.array(ledgerItemSchema).max(50).optional(),
  clientId: clientIdSchema,
});

export const reverseLedgerEntrySchema = z.object({
  reason: z.string().trim().min(2, "Please enter a short reason").max(280),
  clientId: clientIdSchema.optional(),
});

export const listEntriesQuerySchema = z.object({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

/* -------------------- Products -------------------- */

export const createProductSchema = z.object({
  name: z.string().trim().min(1, "Product name is required").max(120),
  category: z.string().trim().min(1, "Product category is required").max(80),
  pricePesewas: positivePesewasSchema,
  photoUrl: z.string().url().max(500).nullable().optional(),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  pricePesewas: positivePesewasSchema.optional(),
  photoUrl: z.string().url().max(500).nullable().optional(),
  active: z.boolean().optional(),
});

export const listProductsQuerySchema = z.object({
  category: z.string().trim().min(1).max(80).optional(),
});

export const productPhotoUploadSchema = z.object({
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  sizeBytes: z.number().int().positive().max(2 * 1024 * 1024),
});

/* -------------------- Orders -------------------- */

export const orderLineInputSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive().max(99),
});

export const createOrderSchema = z.object({
  lines: z.array(orderLineInputSchema).min(1).max(30),
  note: z.string().trim().max(280).optional(),
});

export const declineOrderSchema = z.object({
  reason: z.string().trim().max(280).optional(),
});

export const listOrdersQuerySchema = z.object({
  status: z.enum(["new", "accepted", "declined"]).optional(),
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

/* -------------------- Offline Sync -------------------- */

export const syncMutationSchema = z.discriminatedUnion("entity", [
  z.object({
    clientId: clientIdSchema,
    entity: z.literal("entry"),
    action: z.literal("create"),
    createdAt: z.string().datetime(),
    payload: z.object({
      customerId: z.string().min(1),
      type: ownerLedgerEntryTypeSchema,
      amountPesewas: positivePesewasSchema,
      note: z.string().trim().max(280).optional(),
      items: z.array(ledgerItemSchema).max(50).optional(),
    }),
  }),
  z.object({
    clientId: clientIdSchema,
    entity: z.literal("customer"),
    action: z.enum(["create", "update"]),
    createdAt: z.string().datetime(),
    payload: z.object({
      id: z.string().min(1).optional(),
      name: z.string().trim().min(1).max(120).optional(),
      phone: ghanaPhoneSchema.optional(),
      creditLimit: nonNegativePesewasSchema.nullable().optional(),
    }),
  }),
]);

export const syncRequestSchema = z.object({
  cursor: z.string().min(1).optional(),
  mutations: z.array(syncMutationSchema).max(MAX_SYNC_BATCH_SIZE),
});

/* -------------------- Customer Portal -------------------- */

export const portalCheckSchema = z.object({
  lastFourDigits: lastFourDigitsSchema,
});

export const createPortalPaymentSchema = z.object({
  amountPesewas: z
    .number()
    .int("Amount must be a whole number of pesewas")
    .min(MIN_MOMO_PAYMENT_PESEWAS, "Minimum MoMo payment is GH₵ 1.00")
    .max(MAX_AMOUNT_PESEWAS, "Amount exceeds maximum allowed"),
  momoNumber: ghanaPhoneSchema.optional(),
  momoNetwork: momoNetworkSchema.optional(),
});

/* -------------------- Notifications & Reminders -------------------- */

export const markNotificationsReadSchema = z.object({
  ids: z.array(z.string().min(1)).max(100).optional(),
  all: z.boolean().optional(),
});

export const bulkRemindSchema = z.object({
  customerIds: z.array(z.string().min(1)).min(1).max(200).optional(),
  preview: z.boolean().optional(),
});

export const listSmsQuerySchema = z.object({
  customerId: z.string().min(1).optional(),
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

/* -------------------- Payments -------------------- */

export const listPaymentsQuerySchema = z.object({
  status: paymentStatusSchema.optional(),
  customerId: z.string().min(1).optional(),
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

/* -------------------- Admin & RBAC -------------------- */

export const adminEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Enter a valid @kabook.app email address")
  .refine((email) => email.endsWith("@kabook.app"), {
    message: "Admin accounts must use an @kabook.app email address",
  });

export const adminRoleKeySchema = z.enum(ROLE_KEYS);

export const adminReasonSchema = z
  .string()
  .trim()
  .min(5, "Please provide a reason (at least 5 characters)")
  .max(300, "Reason must be at most 300 characters");

export const adminInviteCreateSchema = z.object({
  email: adminEmailSchema,
  roleKey: adminRoleKeySchema.default("read_only"),
});

export const adminRoleChangeSchema = z.object({
  roleKey: adminRoleKeySchema,
  reason: adminReasonSchema.optional(),
});

export const adminReasonBodySchema = z.object({
  reason: adminReasonSchema,
});

export const adminCustomerLookupQuerySchema = z.object({
  phone: z.string().trim().min(1).max(32).optional(),
  query: z.string().trim().min(1).max(120).optional(),
  reason: adminReasonSchema,
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const adminSecuritySettingsSchema = z.object({
  requireWebAuthnForAdmins: z.boolean().optional(),
  sessionTtlHours: z.coerce.number().int().min(1).max(24).optional(),
  stepUpWindowMinutes: z.coerce.number().int().min(5).max(60).optional(),
});

export const adminPrivacyCompleteSchema = z.object({
  reason: adminReasonSchema,
  resolutionNote: z.string().trim().max(500).optional(),
});

export const adminPasswordLoginSchema = z.object({
  email: adminEmailSchema,
  password: z.string().min(1, "Password is required").max(128),
});

export const adminTotpVerifySchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit authenticator code"),
  trustDevice: z.boolean().optional(),
});

export const adminBackupCodeVerifySchema = z.object({
  code: z.string().trim().min(6, "Enter a valid backup code").max(32),
  trustDevice: z.boolean().optional(),
});

export const adminInviteAcceptSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(120),
  password: z
    .string()
    .min(12, "Password must be at least 12 characters")
    .max(128)
    .optional(),
});

export const adminEnrollTotpSchema = z.object({
  label: z.string().trim().min(1).max(60).optional(),
  secret: z.string().trim().min(16).max(128).optional(),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter a 6-digit authenticator code")
    .optional(),
});

export const adminEnrollWebAuthnSchema = z.object({
  label: z.string().trim().min(1).max(60).optional(),
  credentialId: z.string().min(1).max(512),
  publicKey: z.string().min(1).max(4096),
});

export const adminWebAuthnVerifySchema = z.object({
  credentialId: z.string().min(1),
  challenge: z.string().min(1),
  clientDataJSON: z.string().min(1),
  authenticatorData: z.string().min(1),
  signature: z.string().min(1),
  trustDevice: z.boolean().optional(),
});
