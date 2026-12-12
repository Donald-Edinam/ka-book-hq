"use client";

import { formatMoney } from "@ka-book/shared";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import {
  type OverviewRange,
  useAdminOverview,
  useAdminShops,
} from "@/hooks/useAdminOps";

const RANGES: Array<{ key: OverviewRange; label: string }> = [
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
  { key: "all", label: "All time" },
];

export default function AdminOverviewPage() {
  const [range, setRange] = useState<OverviewRange>("7d");
  const { data: overview, isLoading } = useAdminOverview(range);
  const { data: flaggedShops } = useAdminShops({ flagged: true, limit: 5 });

  function handleExportSummary() {
    if (!overview) return;
    const blob = new Blob([JSON.stringify(overview, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kabook-overview-${range}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header — Figma 79:130 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.015em] text-[#14201A]">
            Overview
          </h1>
          <p className="mt-1 text-[15px] text-[#56625B]">
            How Ka Book is doing across all shops
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-0.5 rounded-[10px] bg-[#ECE4D3] p-[3px]">
            {RANGES.map((item) => {
              const active = range === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setRange(item.key)}
                  className={`rounded-[8px] px-3 py-1.5 text-[14px] transition-colors ${
                    active
                      ? "bg-[#FFFBF3] font-semibold text-[#14201A] shadow-2xs"
                      : "font-normal text-[#56625B] hover:text-[#14201A]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <Button
            variant="secondary"
            size="medium"
            disabled={!overview}
            onClick={handleExportSummary}
          >
            <Icon name="share" size={17} />
            <span>Export</span>
          </Button>
        </div>
      </div>

      {/* Systems Status Strip — Figma 79:152 */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[12px] border border-[#E2D7C2] bg-[#FFFBF3] px-4 py-2.5 text-[14px]">
        <span className="font-semibold text-[#14201A]">Systems</span>

        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#2FB675]" />
          <span className="font-semibold text-[#14201A]">Payments</span>
          <span className="text-[13px] font-medium text-[#56625B]">
            {overview?.providers.payment ?? "—"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#2FB675]" />
          <span className="font-semibold text-[#14201A]">SMS gateway</span>
          <span className="text-[13px] font-medium text-[#56625B]">
            {overview?.providers.sms ?? "—"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#2FB675]" />
          <span className="font-semibold text-[#14201A]">Ledger & API</span>
          <span className="text-[13px] font-medium text-[#56625B]">
            Working
          </span>
        </div>
      </div>

      {/* 4 KPI Stat Cards */}
      {isLoading || !overview ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-[116px] animate-pulse rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]"
            />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] px-5 py-4">
            <p className="text-[13px] font-medium text-[#56625B]">
              Active shops
            </p>
            <p className="mt-1.5 text-[26px] font-extrabold tracking-[-0.02em] text-[#14201A] tabular-nums">
              {overview.shops.active}
            </p>
            <p className="mt-1 text-[12.5px] font-medium text-[#56625B]">
              {overview.shops.paused} paused · {overview.shops.flagged} flagged
            </p>
          </div>

          <div className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] px-5 py-4">
            <p className="text-[13px] font-medium text-[#56625B]">
              Total owed across books
            </p>
            <p className="mt-1.5 text-[26px] font-extrabold tracking-[-0.02em] text-[#14201A] tabular-nums">
              {formatMoney(overview.ledger.totalOwedPesewas)}
            </p>
            <p className="mt-1 text-[12.5px] font-medium text-[#56625B]">
              Outstanding customer credit
            </p>
          </div>

          <div className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] px-5 py-4">
            <p className="text-[13px] font-medium text-[#56625B]">MoMo volume</p>
            <p className="mt-1.5 text-[26px] font-extrabold tracking-[-0.02em] text-[#1F6B4A] tabular-nums">
              {formatMoney(overview.momo.volumePesewas)}
            </p>
            <p className="mt-1 text-[12.5px] font-medium text-[#56625B]">
              {overview.momo.successfulCount} successful payments
            </p>
          </div>

          <div className="rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3] px-5 py-4">
            <p className="text-[13px] font-medium text-[#56625B]">
              SMS delivery rate
            </p>
            <p className="mt-1.5 text-[26px] font-extrabold tracking-[-0.02em] text-[#14201A] tabular-nums">
              {overview.sms.deliveryRatePercent}%
            </p>
            <p className="mt-1 text-[12.5px] font-medium text-[#56625B]">
              {overview.sms.deliveredOrSent} / {overview.sms.total} delivered
            </p>
          </div>
        </div>
      )}

      {/* Flagged Shops & Quick Links */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
          <div className="flex items-center justify-between border-b border-[#E2D7C2] bg-[#ECE4D3]/60 px-5 py-3">
            <h2 className="text-[15px] font-bold text-[#14201A]">
              Flagged shops needing review
            </h2>
            <Link
              href="/admin/shops?flagged=true"
              className="text-[13px] font-semibold text-[#1F6B4A] hover:underline"
            >
              View all
            </Link>
          </div>

          {!flaggedShops?.items.length ? (
            <div className="flex items-center gap-2.5 p-5 text-[14px] text-[#56625B]">
              <Icon name="check" size={17} className="text-[#1F6B4A]" />
              <span>No shops are currently flagged.</span>
            </div>
          ) : (
            <div className="divide-y divide-[#E2D7C2]">
              {flaggedShops.items.map((shop) => (
                <Link
                  key={shop.id}
                  href={`/admin/shops/${shop.id}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-[#FAF3E6]"
                >
                  <div>
                    <p className="font-semibold text-[#14201A]">{shop.name}</p>
                    <p className="text-[12.5px] text-[#56625B]">
                      {shop.area ?? "Ghana"} · {shop.customerCount} customers
                    </p>
                  </div>
                  <Badge variant="overdue">Flagged</Badge>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
          <div className="border-b border-[#E2D7C2] bg-[#ECE4D3]/60 px-5 py-3">
            <h2 className="text-[15px] font-bold text-[#14201A]">
              Operations shortcuts
            </h2>
          </div>
          <div className="grid gap-2.5 p-4 sm:grid-cols-2">
            <Link
              href="/admin/shops"
              className="flex items-center gap-3 rounded-[12px] border border-[#E2D7C2] bg-white p-3.5 transition-colors hover:bg-[#FAF3E6]"
            >
              <Icon name="bag" size={18} className="text-[#1F6B4A]" />
              <div>
                <p className="text-[14px] font-bold text-[#14201A]">Shops</p>
                <p className="text-[12px] text-[#56625B]">
                  Search, flag, or pause
                </p>
              </div>
            </Link>
            <Link
              href="/admin/customers"
              className="flex items-center gap-3 rounded-[12px] border border-[#E2D7C2] bg-white p-3.5 transition-colors hover:bg-[#FAF3E6]"
            >
              <Icon name="users" size={18} className="text-[#1F6B4A]" />
              <div>
                <p className="text-[14px] font-bold text-[#14201A]">
                  Customers
                </p>
                <p className="text-[12px] text-[#56625B]">
                  Reason-gated lookup
                </p>
              </div>
            </Link>
            <Link
              href="/admin/transactions"
              className="flex items-center gap-3 rounded-[12px] border border-[#E2D7C2] bg-white p-3.5 transition-colors hover:bg-[#FAF3E6]"
            >
              <Icon name="book" size={18} className="text-[#1F6B4A]" />
              <div>
                <p className="text-[14px] font-bold text-[#14201A]">
                  Transactions
                </p>
                <p className="text-[12px] text-[#56625B]">
                  Global ledger feed
                </p>
              </div>
            </Link>
            <Link
              href="/admin/audit"
              className="flex items-center gap-3 rounded-[12px] border border-[#E2D7C2] bg-white p-3.5 transition-colors hover:bg-[#FAF3E6]"
            >
              <Icon name="shield" size={18} className="text-[#1F6B4A]" />
              <div>
                <p className="text-[14px] font-bold text-[#14201A]">
                  Audit log
                </p>
                <p className="text-[12px] text-[#56625B]">
                  Immutable trail
                </p>
              </div>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
