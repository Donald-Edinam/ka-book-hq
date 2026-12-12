"use client";

import { ROLES, type Permission } from "@ka-book/shared";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/Icon";
import { useAdminLogout, useAdminMe } from "@/hooks/useAdminAuth";
import { PermissionGate } from "./PermissionGate";

interface AdminNavItem {
  href: string;
  label: string;
  icon: IconName;
  permission: Permission;
}

interface AdminNavGroup {
  title: string;
  items: AdminNavItem[];
}

const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    title: "MAIN",
    items: [
      {
        href: "/admin",
        label: "Overview",
        icon: "home",
        permission: "overview.read",
      },
      {
        href: "/admin/shops",
        label: "Shops",
        icon: "bag",
        permission: "shops.read",
      },
      {
        href: "/admin/customers",
        label: "Customers",
        icon: "users",
        permission: "customers.read",
      },
    ],
  },
  {
    title: "MONEY AND MESSAGES",
    items: [
      {
        href: "/admin/transactions",
        label: "Transactions",
        icon: "book",
        permission: "ledger.read",
      },
      {
        href: "/admin/payments",
        label: "MoMo payments",
        icon: "wallet",
        permission: "payments.read",
      },
      {
        href: "/admin/sms",
        label: "SMS",
        icon: "bell",
        permission: "sms.read",
      },
    ],
  },
  {
    title: "CARE AND SAFETY",
    items: [
      {
        href: "/admin/support",
        label: "Support",
        icon: "phone",
        permission: "overview.read",
      },
      {
        href: "/admin/risk",
        label: "Risk and fraud",
        icon: "shield",
        permission: "audit.read",
      },
    ],
  },
  {
    title: "ADMIN",
    items: [
      {
        href: "/admin/team",
        label: "Team and roles",
        icon: "users",
        permission: "team.read",
      },
      {
        href: "/admin/audit",
        label: "Audit log",
        icon: "clock",
        permission: "audit.read",
      },
      {
        href: "/admin/settings",
        label: "Settings",
        icon: "settings",
        permission: "settings.read",
      },
    ],
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "KA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isSignIn = pathname.startsWith("/admin/sign-in");
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { data: admin, isLoading, isError } = useAdminMe();
  const logout = useAdminLogout();

  useEffect(() => {
    if (isSignIn) return;
    if (!isLoading && (isError || !admin || !admin.mfaVerified)) {
      router.replace("/admin/sign-in");
    }
  }, [isSignIn, isLoading, isError, admin, router]);

  if (isSignIn) {
    return (
      <div className="min-h-screen bg-[#FBF7EF] text-[#142019]">{children}</div>
    );
  }

  if (isLoading || !admin || !admin.mfaVerified) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FBF7EF] text-[#142019]">
        <div className="flex items-center gap-3 text-[15px] font-medium text-[#5C665E]">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#E5DEC9] border-t-[#1F6B4A]" />
          <span>Checking admin session...</span>
        </div>
      </div>
    );
  }

  async function handleSignOut() {
    await logout.mutateAsync();
    router.replace("/admin/sign-in");
  }

  function renderSidebarContent(onNavigate?: () => void) {
    if (!admin) return null;
    return (
      <>
        <div>
          {/* Brand + Environment Pill — Figma 79:4 */}
          <div className="px-4 pt-5 pb-4">
            <Link
              href="/admin"
              onClick={onNavigate}
              className="flex items-center gap-2.5"
            >
              <img
                src="/images/landing/app-icon-small.svg"
                alt=""
                width={32}
                height={32}
                className="h-8 w-8"
              />
              <span className="text-[17px] font-extrabold tracking-[-0.02em] text-[#FFFAF0]">
                Ka Book
              </span>
              <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] text-[#E6A43A]">
                ADMIN
              </span>
            </Link>

            <div className="mt-3.5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/8 px-3 py-1 text-[12px] font-semibold text-[#FFFAF0]/90">
              <span className="h-2 w-2 rounded-full bg-[#2FB675]" />
              <span>Production</span>
            </div>
          </div>

          {/* Grouped navigation */}
          <nav
            aria-label="Admin navigation"
            className="mt-2 flex flex-col gap-5 px-3"
          >
            {ADMIN_NAV_GROUPS.map((group) => (
              <div key={group.title}>
                <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.08em] text-[#FFFAF0]/45">
                  {group.title}
                </p>
                <div className="flex flex-col gap-0.5">
                  {group.items.map((item) => {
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
                          onClick={onNavigate}
                          className={`flex min-h-[38px] items-center gap-2.5 rounded-[10px] px-3 text-[13.5px] font-semibold transition-colors ${
                            active
                              ? "bg-[#1F6B4A] text-[#FFFAF0] shadow-xs"
                              : "text-[#FFFAF0]/75 hover:bg-white/8 hover:text-[#FFFAF0]"
                          }`}
                        >
                          <Icon name={item.icon} size={17} />
                          <span>{item.label}</span>
                        </Link>
                      </PermissionGate>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Footer — Staff guide & Sign out */}
        <div className="border-t border-white/10 p-3">
          <Link
            href="/admin/settings"
            onClick={onNavigate}
            className="flex min-h-[36px] items-center gap-2.5 rounded-[10px] px-3 text-[13px] font-medium text-[#FFFAF0]/75 transition-colors hover:bg-white/8 hover:text-[#FFFAF0]"
          >
            <Icon name="book" size={16} />
            <span>Staff guide</span>
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-1 flex min-h-[36px] w-full items-center gap-2.5 rounded-[10px] px-3 text-[13px] font-medium text-[#FFFAF0]/70 transition-colors hover:bg-white/8 hover:text-[#FFFAF0]"
          >
            <Icon name="arrow-left" size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#FBF7EF] text-[#142019]">
      {/* Desktop Sidebar — 256px fixed dark green (#0E1F17) */}
      <aside className="hidden w-[256px] shrink-0 flex-col justify-between bg-[#0E1F17] text-[#FFFAF0] lg:flex">
        {renderSidebarContent()}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-[264px] flex-col justify-between bg-[#0E1F17] text-[#FFFAF0]">
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar — Figma 79:114 (75px) */}
        <header className="sticky top-0 z-30 flex h-[75px] items-center justify-between gap-4 border-b border-[#E5DEC9] bg-[#FAF5EB]/95 px-4 backdrop-blur-xs sm:px-8">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-[#E5DEC9] bg-white text-[#142019] lg:hidden"
            >
              <Icon name="book" size={18} />
            </button>

            <div className="relative flex h-[40px] w-full max-w-[380px] items-center gap-2 rounded-[10px] border border-[#E5DEC9] bg-white px-3 text-[13px] text-[#7A847C]">
              <Icon name="search" size={16} className="shrink-0 text-[#7A847C]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && searchQuery.trim()) {
                    router.push(
                      `/admin/shops?q=${encodeURIComponent(searchQuery.trim())}`,
                    );
                  }
                }}
                placeholder="Search shops, customers, refs..."
                className="w-full bg-transparent text-[13px] text-[#142019] placeholder:text-[#7A847C] focus:outline-none"
              />
              <kbd className="hidden shrink-0 rounded bg-[#F3EDE0] px-1.5 py-0.5 text-[11px] font-semibold text-[#5C665E] sm:inline-block">
                Ctrl K
              </kbd>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/admin/audit"
              className="flex h-[40px] items-center gap-2 rounded-[10px] border border-[#E5DEC9] bg-white px-3.5 text-[13px] font-semibold text-[#142019] transition-colors hover:bg-[#F3EDE0]"
            >
              <Icon name="bell" size={16} className="text-[#5C665E]" />
              <span className="hidden sm:inline">Alerts</span>
            </Link>

            <div className="flex h-[42px] items-center gap-2.5 rounded-full border border-[#E5DEC9] bg-white py-1 pl-1.5 pr-3.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1F6B4A] text-[11px] font-extrabold text-[#FFFAF0]">
                {getInitials(admin.name)}
              </div>
              <div className="hidden leading-tight sm:block">
                <p className="text-[13px] font-bold text-[#142019]">
                  {admin.name}
                </p>
                <p className="text-[11px] font-medium text-[#5C665E]">
                  {ROLES[admin.role].name}
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 p-5 sm:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
