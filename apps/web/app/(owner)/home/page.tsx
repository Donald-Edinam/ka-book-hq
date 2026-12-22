"use client";

import { normalizeGhanaPhone, smartFilter } from "@ka-book/shared";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/Button";
import { CustomerRow, type CustomerDueStatus } from "@/components/CustomerRow";
import {
  DashboardSummary,
  type DashboardFilter,
} from "@/components/DashboardSummary";
import { Icon } from "@/components/Icon";
import {
  FIRST_CREDIT_FLAG_KEY,
  InstallPrompt,
} from "@/components/InstallPrompt";
import { Sheet } from "@/components/Sheet";
import { apiFetch, WebApiError } from "@/lib/api/client";
import { createCustomer, fetchOwnerMe } from "@/lib/api/ownerAuth";
import { getOfflineDb, type OfflineCustomer } from "@/lib/offline/db";
import { enqueueOfflineMutation } from "@/lib/offline/syncEngine";

interface ApiCustomerItem {
  id: string;
  name: string;
  phone: string;
  creditLimitPesewas: number | null;
  balancePesewas: number;
  status?: "overdue" | "due_soon" | "current" | "paid";
  oldestUnpaidAt?: string | null;
  archivedAt?: string | null;
  updatedAt?: string;
}

interface DashboardCustomer {
  id: string;
  name: string;
  phone: string;
  balancePesewas: number;
  status: CustomerDueStatus;
  subtitle?: string;
  unsynced?: boolean;
}

const STATUS_RANK: Record<CustomerDueStatus, number> = {
  overdue: 0,
  "due-soon": 1,
  current: 2,
  paid: 3,
};

function mapApiStatus(
  apiStatus: ApiCustomerItem["status"],
  balancePesewas: number,
): CustomerDueStatus {
  if (apiStatus === "overdue") return "overdue";
  if (apiStatus === "due_soon") return "due-soon";
  if (apiStatus === "paid") return "paid";
  if (apiStatus === "current") return "current";
  return balancePesewas > 0 ? "current" : "paid";
}

function formatSubtitle(phone: string, oldestUnpaidAt?: string | null): string {
  if (!oldestUnpaidAt) return phone;
  const date = new Date(oldestUnpaidAt);
  if (Number.isNaN(date.getTime())) return phone;
  const formatted = date.toLocaleDateString("en-GH", {
    day: "numeric",
    month: "short",
  });
  return `Since ${formatted} · ${phone}`;
}

export default function OwnerDashboardPage() {
  const router = useRouter();
  const [shopName, setShopName] = useState<string>("");
  const [customers, setCustomers] = useState<DashboardCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<DashboardFilter>("all");
  const [hasRecordedFirstCredit, setHasRecordedFirstCredit] = useState(false);

  // Add Customer Sheet state
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newOpening, setNewOpening] = useState("");
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const loadFromDexie = useCallback(async () => {
    const db = getOfflineDb();
    if (!db) return;
    try {
      const [cached, creditCount] = await Promise.all([
        db.customers.filter((c) => !c.archivedAt).toArray(),
        db.entries.filter((e) => e.type === "CREDIT").count(),
      ]);

      if (creditCount > 0) {
        setHasRecordedFirstCredit(true);
      } else {
        try {
          if (window.localStorage.getItem(FIRST_CREDIT_FLAG_KEY) === "1") {
            setHasRecordedFirstCredit(true);
          }
        } catch {
          // ignore
        }
      }

      if (cached.length > 0) {
        setCustomers(
          cached.map((c) => ({
            id: c.id,
            name: c.name,
            phone: c.phone,
            balancePesewas: c.balancePesewas,
            status: c.balancePesewas > 0 ? "current" : "paid",
            subtitle: c.phone,
            unsynced: c.unsynced,
          })),
        );
        setLoading(false);
      }
    } catch {
      // Ignore Dexie errors on first boot
    }
  }, []);

  const refreshFromApi = useCallback(async () => {
    try {
      const [meRes, listRes] = await Promise.all([
        fetchOwnerMe(),
        apiFetch<{ customers: ApiCustomerItem[] }>("/customers"),
      ]);

      setShopName(meRes.shop.name);
      const mapped: DashboardCustomer[] = listRes.customers.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        balancePesewas: c.balancePesewas,
        status: mapApiStatus(c.status, c.balancePesewas),
        subtitle: formatSubtitle(c.phone, c.oldestUnpaidAt),
      }));

      setCustomers(mapped);

      if (mapped.some((c) => c.balancePesewas > 0)) {
        setHasRecordedFirstCredit(true);
      }

      const db = getOfflineDb();
      if (db) {
        const nowIso = new Date().toISOString();
        const records: OfflineCustomer[] = listRes.customers.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          creditLimitPesewas: c.creditLimitPesewas ?? null,
          balancePesewas: c.balancePesewas,
          archivedAt: c.archivedAt ?? null,
          updatedAt: c.updatedAt ?? nowIso,
          unsynced: false,
        }));
        await db.customers.bulkPut(records);
      }
    } catch (err) {
      if (err instanceof WebApiError && err.status === 401) {
        router.replace("/unlock");
        return;
      }
      // Offline or transient error — keep Dexie data visible
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadFromDexie().then(() => refreshFromApi());
  }, [loadFromDexie, refreshFromApi]);

  const stats = useMemo(() => {
    let totalOwedPesewas = 0;
    let overdueCount = 0;
    let overduePesewas = 0;
    let dueSoonCount = 0;
    let paidCount = 0;

    for (const c of customers) {
      totalOwedPesewas += Math.max(0, c.balancePesewas);
      if (c.status === "overdue") {
        overdueCount += 1;
        overduePesewas += Math.max(0, c.balancePesewas);
      } else if (c.status === "due-soon") {
        dueSoonCount += 1;
      } else if (c.status === "paid") {
        paidCount += 1;
      }
    }

    return {
      totalOwedPesewas,
      overdueCount,
      overduePesewas,
      dueSoonCount,
      paidCount,
    };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const byStatus = customers
      .filter((c) => filter === "all" || c.status === filter)
      .sort((a, b) => {
        const rankDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
        if (rankDiff !== 0) return rankDiff;
        if (b.balancePesewas !== a.balancePesewas) {
          return b.balancePesewas - a.balancePesewas;
        }
        return a.name.localeCompare(b.name);
      });

    if (!search.trim()) return byStatus;
    return smartFilter(byStatus, search, (c) => ({
      primary: c.name,
      phones: [c.phone],
      secondary: [
        c.status.replace("_", " "),
        c.status === "paid" ? "settled" : undefined,
        (c.balancePesewas / 100).toFixed(2),
      ],
    }));
  }, [customers, filter, search]);

  async function handleAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeGhanaPhone(newPhone);
    if (!newName.trim() || !normalized) {
      setAddError("Enter customer name and a valid Ghana phone number.");
      return;
    }

    const parsedCedis = Number.parseFloat(newOpening);
    const openingBalancePesewas =
      Number.isFinite(parsedCedis) && parsedCedis > 0
        ? Math.round(parsedCedis * 100)
        : 0;

    setSavingCustomer(true);
    setAddError(null);

    try {
      const res = await createCustomer({
        name: newName.trim(),
        phone: normalized,
        openingBalancePesewas:
          openingBalancePesewas > 0 ? openingBalancePesewas : undefined,
      });

      const created: DashboardCustomer = {
        id: res.customer.id,
        name: res.customer.name,
        phone: res.customer.phone,
        balancePesewas: openingBalancePesewas,
        status: openingBalancePesewas > 0 ? "current" : "paid",
        subtitle: res.customer.phone,
      };
      setCustomers((prev) => [created, ...prev]);

      const db = getOfflineDb();
      if (db) {
        await db.customers.put({
          id: created.id,
          name: created.name,
          phone: created.phone,
          creditLimitPesewas: null,
          balancePesewas: created.balancePesewas,
          archivedAt: null,
          updatedAt: new Date().toISOString(),
          unsynced: false,
        });
      }

      setAddOpen(false);
      setNewName("");
      setNewPhone("");
      setNewOpening("");
      setToastMsg(`${created.name} added to your book.`);
    } catch (err) {
      if (err instanceof WebApiError && err.code === "NETWORK_ERROR") {
        // Offline fallback: save locally + queue mutation
        const tempId = crypto.randomUUID();
        const nowIso = new Date().toISOString();
        const offlineCustomer: DashboardCustomer = {
          id: tempId,
          name: newName.trim(),
          phone: normalized,
          balancePesewas: openingBalancePesewas,
          status: openingBalancePesewas > 0 ? "current" : "paid",
          subtitle: normalized,
          unsynced: true,
        };
        const db = getOfflineDb();
        if (db) {
          await db.customers.put({
            id: tempId,
            name: offlineCustomer.name,
            phone: offlineCustomer.phone,
            creditLimitPesewas: null,
            balancePesewas: openingBalancePesewas,
            archivedAt: null,
            updatedAt: nowIso,
            unsynced: true,
          });
        }
        await enqueueOfflineMutation({
          clientId: tempId,
          entity: "customer",
          action: "create",
          payload: {
            name: offlineCustomer.name,
            phone: normalized,
            ...(openingBalancePesewas > 0 ? { openingBalancePesewas } : {}),
          },
          createdAt: nowIso,
        });
        setCustomers((prev) => [offlineCustomer, ...prev]);
        setAddOpen(false);
        setNewName("");
        setNewPhone("");
        setNewOpening("");
        setToastMsg(
          "No network. Saved on this phone, will send when you are back online.",
        );
      } else {
        setAddError(
          err instanceof WebApiError
            ? err.message
            : "Could not add customer. Please try again.",
        );
      }
    } finally {
      setSavingCustomer(false);
    }
  }

  const FILTER_CHIPS: Array<{ id: DashboardFilter; label: string }> = [
    { id: "all", label: `All (${customers.length})` },
    { id: "overdue", label: `Overdue (${stats.overdueCount})` },
    { id: "due-soon", label: `Due soon (${stats.dueSoonCount})` },
    { id: "paid", label: `Paid (${stats.paidCount})` },
  ];

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-5">
      {/* Header row */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="type-h1 text-ink">Customers</h1>
        <Button
          variant="primary"
          size="medium"
          onClick={() => {
            setAddError(null);
            setAddOpen(true);
          }}
        >
          <Icon name="plus" size={18} />
          <span>Add customer</span>
        </Button>
      </div>

      {/* Inline status toast */}
      {toastMsg && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-line-brand bg-brand-subtle px-4 py-3 text-[14px] font-medium text-ink"
        >
          <span>{toastMsg}</span>
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setToastMsg(null)}
            className="text-ink-secondary hover:text-ink"
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      )}

      {/* Summary Hero + Overdue / Due soon / Paid cards */}
      <DashboardSummary
        shopName={shopName}
        totalOwedPesewas={stats.totalOwedPesewas}
        customerCount={customers.length}
        overdueCount={stats.overdueCount}
        overduePesewas={stats.overduePesewas}
        dueSoonCount={stats.dueSoonCount}
        paidCount={stats.paidCount}
        activeFilter={filter}
        onSelectFilter={setFilter}
      />

      {/* Deferred PWA Install Prompt — only visible after first credit */}
      <InstallPrompt hasRecordedFirstCredit={hasRecordedFirstCredit} />

      {/* Search + status filter chips */}
      {customers.length > 0 && (
        <section aria-label="Filter customers" className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-line-strong bg-surface px-3.5 py-2.5 focus-within:border-brand">
            <Icon name="search" size={18} className="shrink-0 text-ink-secondary" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name or phone..."
              aria-label="Search customers by name or phone"
              className="min-h-[28px] w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-tertiary"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="text-ink-secondary hover:text-ink"
              >
                <Icon name="x" size={16} />
              </button>
            )}
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {FILTER_CHIPS.map((chip) => {
              const active = filter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilter(chip.id)}
                  aria-pressed={active}
                  className={`min-h-[40px] shrink-0 rounded-full px-4 text-[13px] font-semibold transition-colors ${
                    active
                      ? "bg-brand text-on-brand"
                      : "border border-line bg-surface text-ink-secondary hover:bg-subtle hover:text-ink"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Customer List / Loading / Empty states */}
      {loading ? (
        <div className="flex flex-col gap-2.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-[72px] animate-pulse rounded-[var(--radius-md)] border border-line bg-surface/70"
            />
          ))}
        </div>
      ) : customers.length === 0 ? (
        <div className="flex flex-col items-center rounded-[22px] border border-line bg-surface px-6 py-10 text-center">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-brand-subtle text-ink-brand">
            <Icon name="users" size={28} />
          </span>
          <h2 className="type-h2 mt-4 text-ink">No customers yet</h2>
          <p className="mt-1.5 max-w-[320px] text-[15px] text-ink-secondary">
            Add your first customer to start recording credit and sending polite
            SMS receipts.
          </p>
          <Button
            variant="primary"
            size="large"
            className="mt-6"
            onClick={() => setAddOpen(true)}
          >
            <Icon name="plus" size={18} />
            <span>Add your first customer</span>
          </Button>
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="rounded-[var(--radius-lg)] border border-line bg-surface p-6 text-center">
          <p className="text-[16px] font-semibold text-ink">
            No matching customers
          </p>
          <p className="mt-1 text-[14px] text-ink-secondary">
            Try another name, phone number, or switch back to All.
          </p>
          <Button
            variant="secondary"
            size="medium"
            className="mt-4"
            onClick={() => {
              setSearch("");
              setFilter("all");
            }}
          >
            Show all customers
          </Button>
        </div>
      ) : (
        <section aria-label="Customer list" className="flex flex-col gap-2.5">
          {filteredCustomers.map((c) => (
            <CustomerRow
              key={c.id}
              name={c.name}
              balancePesewas={c.balancePesewas}
              status={c.status}
              subtitle={c.subtitle}
              unsynced={c.unsynced}
              href={`/customers/${c.id}`}
            />
          ))}
        </section>
      )}

      {/* Add Customer Sheet */}
      <Sheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add customer"
        description="Save a customer to your book. Works even offline."
      >
        <form onSubmit={handleAddCustomer} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="add-cust-name" className="text-[14px] font-semibold text-ink">
              Customer name *
            </label>
            <input
              id="add-cust-name"
              type="text"
              required
              placeholder="e.g. Ama Serwaa"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[16px] text-ink outline-none focus:border-brand"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="add-cust-phone" className="text-[14px] font-semibold text-ink">
              Phone number *
            </label>
            <input
              id="add-cust-phone"
              type="tel"
              inputMode="tel"
              required
              placeholder="024 123 4567"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[16px] text-ink outline-none focus:border-brand"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="add-cust-opening" className="text-[14px] font-semibold text-ink">
              Already owes from paper book (optional, GH₵)
            </label>
            <input
              id="add-cust-opening"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.50"
              placeholder="0.00"
              value={newOpening}
              onChange={(e) => setNewOpening(e.target.value)}
              className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[16px] tabular-nums text-ink outline-none focus:border-brand"
            />
          </div>

          {addError && (
            <p
              role="alert"
              className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-3.5 py-2.5 text-[13px] font-medium text-[#B8342A]"
            >
              {addError}
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            size="large"
            fullWidth
            loading={savingCustomer}
          >
            Save customer
          </Button>
        </form>
      </Sheet>
    </main>
  );
}
