"use client";

import { ROLES, type Permission } from "@ka-book/shared";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon, type IconName } from "@/components/Icon";
import { useAdminLogout, useAdminMe } from "@/hooks/useAdminAuth";
import { PermissionGate } from "./PermissionGate";

interface AdminNavItem {
  href: string;
  label: string;
  icon: IconName;
  permission: Permission;
}

const ADMIN_NAV: AdminNavItem[] = [
  { href: "/admin", label: "Overview", icon: "home", permission: "overview.read" },
  { href: "/admin/shops", label: "Shops", icon: "bag", permission: "shops.read" },
  {
    href: "/admin/customers",
    label: "Customers",
    icon: "users",
    permission: "customers.read",
  },
  {
    href: "/admin/transactions",
    label: "Transactions",
    icon: "book",
    permission: "ledger.read",
  },
  {
    href: "/admin/payments",
    label: "MoMo Payments",
    icon: "wallet",
    permission: "payments.read",
  },
  { href: "/admin/sms", label: "SMS", icon: "bell", permission: "sms.read" },
  { href: "/admin/team", label: "Team & Roles", icon: "users", permission: "team.read" },
  {
    href: "/admin/audit",
    label: "Audit Log",
    icon: "shield",
    permission: "audit.read",
  },
  {
    href: "/admin/settings",
    label: "Settings",
    icon: "settings",
    permission: "settings.read",
  },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isSignIn = pathname.startsWith("/admin/sign-in");

  const { data: admin, isLoading, isError } = useAdminMe();
  const logout = useAdminLogout();

  useEffect(() => {
    if (isSignIn) return;
    if (!isLoading && (isError || !admin || !admin.mfaVerified)) {
      router.replace("/admin/sign-in");
    }
  }, [isSignIn, isLoading, isError, admin, router]);

  if (isSignIn) {
    return <div className="min-h-screen bg-canvas text-ink">{children}</div>;
  }

  if (isLoading || !admin || !admin.mfaVerified) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-ink">
        <div className="flex items-center gap-3 text-[15px] font-medium text-ink-secondary">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-line border-t-brand" />
          <span>Checking admin session...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-brand-strong p-5 text-[#FFFAF0] lg:flex">
        <Link href="/admin" className="flex items-center gap-2.5">
          <img
            src="/images/landing/app-icon-small.svg"
            alt=""
            width={32}
            height={32}
            className="h-8 w-8"
          />
          <div>
            <p className="text-[16px] font-extrabold leading-tight">Ka Book</p>
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-accent">
              Admin Ops
            </p>
          </div>
        </Link>

        <nav aria-label="Admin navigation" className="mt-7 flex flex-1 flex-col gap-1">
          {ADMIN_NAV.map((item) => {
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            return (
              <PermissionGate
                key={item.href}
                role={admin.role}
                permission={item.permission}
              >
                <Link
                  href={item.href}
                  className={`flex min-h-[42px] items-center gap-3 rounded-[var(--radius-md)] px-3 text-[14px] font-semibold transition-colors ${
                    active
                      ? "bg-accent text-on-accent"
                      : "text-[#FFFAF0]/80 hover:bg-white/10 hover:text-[#FFFAF0]"
                  }`}
                >
                  <Icon name={item.icon} size={18} />
                  <span>{item.label}</span>
                </Link>
              </PermissionGate>
            );
          })}
        </nav>

        <div className="border-t border-white/15 pt-4">
          <p className="truncate text-[14px] font-bold">{admin.name}</p>
          <p className="truncate text-[12px] text-[#FFFAF0]/70">{admin.email}</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <Badge variant="paid">{ROLES[admin.role].name}</Badge>
            <button
              type="button"
              onClick={async () => {
                await logout.mutateAsync();
                router.replace("/admin/sign-in");
              }}
              className="text-[12px] font-semibold text-[#FFFAF0]/75 hover:text-[#FFFAF0] hover:underline"
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile/Tablet top bar */}
        <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 lg:hidden">
          <Link href="/admin" className="text-[16px] font-extrabold text-ink">
            Ka Book Admin
          </Link>
          <div className="flex items-center gap-2">
            <Badge variant="paid">{ROLES[admin.role].name}</Badge>
            <Button
              variant="ghost"
              size="medium"
              onClick={async () => {
                await logout.mutateAsync();
                router.replace("/admin/sign-in");
              }}
            >
              Sign out
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-5 sm:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
