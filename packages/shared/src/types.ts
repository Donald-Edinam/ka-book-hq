import { z } from "zod";
import {
  adminBackupCodeVerifySchema,
  adminCustomerLookupQuerySchema,
  adminEnrollTotpSchema,
  adminEnrollWebAuthnSchema,
  adminInviteAcceptSchema,
  adminInviteCreateSchema,
  adminPasswordLoginSchema,
  adminPrivacyCompleteSchema,
  adminReasonBodySchema,
  adminRoleChangeSchema,
  adminSecuritySettingsSchema,
  adminTotpVerifySchema,
  adminWebAuthnVerifySchema,
  archiveCustomerSchema,
  bulkRemindSchema,
  closeShopSchema,
  createCustomerSchema,
  createLedgerEntrySchema,
  createOrderSchema,
  createPortalPaymentSchema,
  createProductSchema,
  customerStatusSchema,
  declineOrderSchema,
  importCustomersSchema,
  languageSchema,
  ledgerEntryTypeSchema,
  ledgerItemSchema,
  listCustomersQuerySchema,
  listEntriesQuerySchema,
  listOrdersQuerySchema,
  listPaymentsQuerySchema,
  listProductsQuerySchema,
  listSmsQuerySchema,
  markNotificationsReadSchema,
  momoNameCheckSchema,
  momoNetworkSchema,
  orderLineInputSchema,
  orderStatusSchema,
  otpRequestSchema,
  otpVerifySchema,
  ownerLedgerEntryTypeSchema,
  paymentStatusSchema,
  portalCheckSchema,
  productPhotoUploadSchema,
  resetPinSchema,
  reverseLedgerEntrySchema,
  setMomoSchema,
  setPinSchema,
  smsKindSchema,
  smsStatusSchema,
  syncMutationSchema,
  syncRequestSchema,
  unlockPinSchema,
  updateCustomerSchema,
  updateProductSchema,
  updateShopSchema,
} from "./schemas";

export type Language = z.infer<typeof languageSchema>;
export type MomoNetwork = z.infer<typeof momoNetworkSchema>;
export type CustomerStatus = z.infer<typeof customerStatusSchema>;
export type LedgerEntryType = z.infer<typeof ledgerEntryTypeSchema>;
export type OwnerLedgerEntryType = z.infer<typeof ownerLedgerEntryTypeSchema>;
export type OrderStatus = z.infer<typeof orderStatusSchema>;
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;
export type SmsKind = z.infer<typeof smsKindSchema>;
export type SmsStatus = z.infer<typeof smsStatusSchema>;

export type OtpRequestInput = z.infer<typeof otpRequestSchema>;
export type OtpVerifyInput = z.infer<typeof otpVerifySchema>;
export type SetPinInput = z.infer<typeof setPinSchema>;
export type UnlockPinInput = z.infer<typeof unlockPinSchema>;
export type ResetPinInput = z.infer<typeof resetPinSchema>;

export type UpdateShopInput = z.infer<typeof updateShopSchema>;
export type SetMomoInput = z.infer<typeof setMomoSchema>;
export type MomoNameCheckInput = z.infer<typeof momoNameCheckSchema>;
export type CloseShopInput = z.infer<typeof closeShopSchema>;

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
export type ImportCustomersInput = z.infer<typeof importCustomersSchema>;
export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>;
export type ArchiveCustomerInput = z.infer<typeof archiveCustomerSchema>;

export type LedgerItem = z.infer<typeof ledgerItemSchema>;
export type CreateLedgerEntryInput = z.infer<typeof createLedgerEntrySchema>;
export type ReverseLedgerEntryInput = z.infer<typeof reverseLedgerEntrySchema>;
export type ListEntriesQuery = z.infer<typeof listEntriesQuerySchema>;

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
export type ProductPhotoUploadInput = z.infer<typeof productPhotoUploadSchema>;

export type OrderLineInput = z.infer<typeof orderLineInputSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type DeclineOrderInput = z.infer<typeof declineOrderSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;

export type SyncMutation = z.infer<typeof syncMutationSchema>;
export type SyncRequestInput = z.infer<typeof syncRequestSchema>;

export type PortalCheckInput = z.infer<typeof portalCheckSchema>;
export type CreatePortalPaymentInput = z.infer<typeof createPortalPaymentSchema>;

export type MarkNotificationsReadInput = z.infer<typeof markNotificationsReadSchema>;
export type BulkRemindInput = z.infer<typeof bulkRemindSchema>;
export type ListSmsQuery = z.infer<typeof listSmsQuerySchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;

export type AdminInviteCreateInput = z.infer<typeof adminInviteCreateSchema>;
export type AdminRoleChangeInput = z.infer<typeof adminRoleChangeSchema>;
export type AdminReasonBodyInput = z.infer<typeof adminReasonBodySchema>;
export type AdminCustomerLookupQuery = z.infer<typeof adminCustomerLookupQuerySchema>;
export type AdminSecuritySettingsInput = z.infer<typeof adminSecuritySettingsSchema>;
export type AdminPrivacyCompleteInput = z.infer<typeof adminPrivacyCompleteSchema>;
export type AdminPasswordLoginInput = z.infer<typeof adminPasswordLoginSchema>;
export type AdminTotpVerifyInput = z.infer<typeof adminTotpVerifySchema>;
export type AdminBackupCodeVerifyInput = z.infer<typeof adminBackupCodeVerifySchema>;
export type AdminInviteAcceptInput = z.infer<typeof adminInviteAcceptSchema>;
export type AdminEnrollTotpInput = z.infer<typeof adminEnrollTotpSchema>;
export type AdminEnrollWebAuthnInput = z.infer<typeof adminEnrollWebAuthnSchema>;
export type AdminWebAuthnVerifyInput = z.infer<typeof adminWebAuthnVerifySchema>;
