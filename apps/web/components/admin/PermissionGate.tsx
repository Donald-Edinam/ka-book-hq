"use client";

import {
  hasPermission,
  type AdminRoleKey,
  type Permission,
} from "@ka-book/shared";
import type { ReactNode } from "react";

export interface PermissionGateProps {
  role: AdminRoleKey | undefined;
  permission: Permission;
  children: ReactNode;
  fallback?: ReactNode;
}

export function PermissionGate({
  role,
  permission,
  children,
  fallback = null,
}: PermissionGateProps) {
  if (!role || !hasPermission(role, permission)) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}
