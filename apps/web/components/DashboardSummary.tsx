"use client";

import { formatGhs } from "@ka-book/shared";
import Link from "next/link";
import { Icon } from "./Icon";

export type DashboardFilter = "all" | "overdue" | "due-soon" | "paid";

export interface DashboardSummaryProps {
  shopName?: string;
  totalOwedPesewas: number;
  customerCount: number;
  overdueCount: number;
  overduePesewas: number;
  dueSoonCount: number;
  paidCount: number;
  activeFilter: DashboardFilter;
  onSelectFilter: (filter: DashboardFilter) => void;
}

export function DashboardSummary({
  shopName,
  totalOwedPesewas,
  customerCount,
  overdueCount,
  overduePesewas,
  dueSoonCount,
  paidCount,
  activeFilter,
  onSelectFilter,
}: DashboardSummaryProps) {
  const toggleFilter = (target: DashboardFilter) => {
    onSelectFilter(activeFilter === target ? "all" : target);
  };

  return (
    <section aria-label="Shop summary" className="flex flex-col gap-3">
      {/* Total owed hero card */}
      <div className="rounded-[22px] bg-brand-strong p-5 text-on-brand shadow-md">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-bold tracking-[0.06em] text-accent uppercase">
              {shopName ? `${shopName} · ` : ""}OWED TO YOU
            </p>
            <p className="mt-1 text-[34px] font-extrabold leading-tight tracking-[-0.02em] tabular-nums text-[#FFFAF0]">
              {formatGhs(totalOwedPesewas)}
            </p>
            <p className="mt-1 text-[13px] font-medium text-[#FFFAF0]/80">
              {customerCount}{" "}
              {customerCount === 1 ? "customer" : "customers"}
              {overdueCount > 0 ? (
                <span className="ml-1.5 font-semibold text-accent">
                  · {overdueCount} overdue ({formatGhs(overduePesewas)})
                </span>
              ) : null}
            </p>
          </div>
        </div>

        {/* Primary quick actions */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Link
            href="/credit"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-md)] bg-accent px-4 text-[14px] font-bold text-on-accent shadow-xs transition-all active:scale-[0.98]"
          >
            <Icon name="plus" size={18} />
            <span>Add credit</span>
          </Link>
          <Link
            href="/paid"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[var(--radius-md)] border border-white/25 bg-white/10 px-4 text-[14px] font-bold text-[#FFFAF0] transition-all hover:bg-white/15 active:scale-[0.98]"
          >
            <Icon name="wallet" size={18} />
            <span>Got paid</span>
          </Link>
        </div>
      </div>

      {/* Overdue / Due soon / Paid summary cards */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => toggleFilter("overdue")}
          aria-pressed={activeFilter === "overdue"}
          className={`flex min-h-[78px] flex-col items-start justify-between rounded-[var(--radius-md)] border p-3 text-left transition-all active:scale-[0.98] ${
            activeFilter === "overdue"
              ? "border-line-danger bg-danger-subtle shadow-xs"
              : "border-line bg-surface hover:bg-subtle/60"
          }`}
        >
          <span className="text-[11px] font-bold tracking-[0.04em] text-[#B8342A] uppercase">
            Overdue
          </span>
          <span className="text-[22px] font-extrabold tabular-nums text-ink">
            {overdueCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => toggleFilter("due-soon")}
          aria-pressed={activeFilter === "due-soon"}
          className={`flex min-h-[78px] flex-col items-start justify-between rounded-[var(--radius-md)] border p-3 text-left transition-all active:scale-[0.98] ${
            activeFilter === "due-soon"
              ? "border-focus bg-accent-subtle shadow-xs"
              : "border-line bg-surface hover:bg-subtle/60"
          }`}
        >
          <span className="text-[11px] font-bold tracking-[0.04em] text-warning uppercase">
            Due soon
          </span>
          <span className="text-[22px] font-extrabold tabular-nums text-ink">
            {dueSoonCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => toggleFilter("paid")}
          aria-pressed={activeFilter === "paid"}
          className={`flex min-h-[78px] flex-col items-start justify-between rounded-[var(--radius-md)] border p-3 text-left transition-all active:scale-[0.98] ${
            activeFilter === "paid"
              ? "border-brand bg-brand-subtle shadow-xs"
              : "border-line bg-surface hover:bg-subtle/60"
          }`}
        >
          <span className="text-[11px] font-bold tracking-[0.04em] text-ink-brand uppercase">
            Paid
          </span>
          <span className="text-[22px] font-extrabold tabular-nums text-ink">
            {paidCount}
          </span>
        </button>
      </div>
    </section>
  );
}
