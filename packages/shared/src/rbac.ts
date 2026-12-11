export const ACTIVE_PERMISSIONS = [
  "overview.read",
  "shops.read",
  "customers.read",
  "customers.read_phone",
  "ledger.read",
  "payments.read",
  "payments.recheck",
  "sms.read",
  "sms.retry",
  "shops.pause",
  "shops.reset_owner_sessions",
  "data.export",
  "privacy_requests.manage",
  "audit.read",
  "team.read",
  "team.manage",
  "settings.read",
  "settings.security.manage",
] as const;

export const RESERVED_PERMISSIONS = [
  "support.reply",
  "payments.refund",
  "payments.refund_approve",
  "risk.cases.close",
  "billing.manage",
] as const;

export const PERMISSIONS = [
  ...ACTIVE_PERMISSIONS,
  ...RESERVED_PERMISSIONS,
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLE_KEYS = [
  "admin",
  "support",
  "payments",
  "risk",
  "finance",
  "read_only",
] as const;

export type AdminRoleKey = (typeof ROLE_KEYS)[number];

export interface AdminRoleDefinition {
  key: AdminRoleKey;
  name: string;
  description: string;
  permissions: readonly Permission[];
}

export const ROLES: Record<AdminRoleKey, AdminRoleDefinition> = {
  admin: {
    key: "admin",
    name: "Admin",
    description: "Everything, including team and security settings",
    permissions: PERMISSIONS,
  },
  support: {
    key: "support",
    name: "Support",
    description:
      "Look things up, see full phone numbers with a reason, retry SMS",
    permissions: [
      "overview.read",
      "shops.read",
      "customers.read",
      "customers.read_phone",
      "ledger.read",
      "payments.read",
      "sms.read",
      "sms.retry",
      "shops.reset_owner_sessions",
      "team.read",
      "settings.read",
      "support.reply",
    ],
  },
  payments: {
    key: "payments",
    name: "Payments",
    description: "See and retry MoMo payments",
    permissions: [
      "overview.read",
      "shops.read",
      "customers.read",
      "ledger.read",
      "payments.read",
      "payments.recheck",
      "sms.read",
      "team.read",
      "settings.read",
      "payments.refund",
    ],
  },
  risk: {
    key: "risk",
    name: "Risk",
    description: "See everything, pause and unpause shops",
    permissions: [
      "overview.read",
      "shops.read",
      "customers.read",
      "customers.read_phone",
      "ledger.read",
      "payments.read",
      "sms.read",
      "shops.pause",
      "shops.reset_owner_sessions",
      "audit.read",
      "team.read",
      "settings.read",
      "risk.cases.close",
    ],
  },
  finance: {
    key: "finance",
    name: "Finance",
    description: "See money, SMS costs, export reports",
    permissions: [
      "overview.read",
      "shops.read",
      "customers.read",
      "ledger.read",
      "payments.read",
      "sms.read",
      "data.export",
      "audit.read",
      "team.read",
      "settings.read",
      "payments.refund_approve",
      "billing.manage",
    ],
  },
  read_only: {
    key: "read_only",
    name: "Read only",
    description: "See everything except full phone numbers; change nothing",
    permissions: [
      "overview.read",
      "shops.read",
      "customers.read",
      "ledger.read",
      "payments.read",
      "sms.read",
      "audit.read",
      "team.read",
      "settings.read",
    ],
  },
};

export function getRolePermissions(roleKey: AdminRoleKey): readonly Permission[] {
  return ROLES[roleKey].permissions;
}

export function hasPermission(
  roleKey: AdminRoleKey,
  permission: Permission,
): boolean {
  return ROLES[roleKey].permissions.includes(permission);
}
