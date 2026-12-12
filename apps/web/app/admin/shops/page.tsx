"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { useAdminShops } from "@/hooks/useAdminOps";

type ShopTab = "all" | "ACTIVE" | "PAUSED" | "flagged" | "CLOSED";

const TABS: Array<{ key: ShopTab; label: string }> = [
  { key: "all", label: "All" },
  { key: "ACTIVE", label: "Active" },
  { key: "PAUSED", label: "Paused" },
  { key: "flagged", label: "Flagged" },
  { key: "CLOSED", label: "Closed" },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "SH";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function AdminShopsPage() {
  const [tab, setTab] = useState<ShopTab>("all");
  const [search, setSearch] = useState("");
  const [cursor, setCursor] = useState<string | undefined>(undefined);

  const { data, isLoading } = useAdminShops({
    status:
      tab === "ACTIVE" || tab === "PAUSED" || tab === "CLOSED" ? tab : undefined,
    flagged: tab === "flagged" ? true : undefined,
    q: search.trim() || undefined,
    cursor,
    limit: 25,
  });

  const shops = data?.items ?? [];

  function handleExportCsv() {
    if (shops.length === 0) return;
    const header = [
      "id",
      "name",
      "area",
      "kind",
      "status",
      "flagged",
      "customerCount",
      "entryCount",
      "createdAt",
    ];
    const rows = shops.map((s) =>
      [
        s.id,
        s.name,
        s.area ?? "",
        s.kind ?? "",
        s.status,
        String(s.flagged),
        String(s.customerCount),
        String(s.entryCount),
        s.createdAt,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kabook-shops-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header — Figma 84:506 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.015em] text-[#14201A]">
            Shops
          </h1>
          <p className="mt-1 text-[15px] text-[#56625B]">
            {shops.length} shops shown
          </p>
        </div>

        <Button
          variant="secondary"
          size="medium"
          disabled={shops.length === 0}
          onClick={handleExportCsv}
        >
          <Icon name="share" size={17} />
          <span>Export CSV</span>
        </Button>
      </div>

      {/* Status Tabs — Figma 84:526 */}
      <div className="flex flex-wrap gap-6 border-b border-[#E2D7C2]">
        {TABS.map((item) => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setTab(item.key);
                setCursor(undefined);
              }}
              className={`border-b-2 px-0.5 py-2.5 text-[15px] transition-colors ${
                active
                  ? "border-[#1F6B4A] font-semibold text-[#14201A]"
                  : "border-transparent font-normal text-[#56625B] hover:text-[#14201A]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-h-[42px] w-full items-center gap-2.5 rounded-[10px] border border-[#E2D7C2] bg-[#FFFBF3] px-3 sm:w-[320px]">
          <Icon name="search" size={17} className="shrink-0 text-[#A39C8C]" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCursor(undefined);
            }}
            placeholder="Shop name or area"
            className="w-full bg-transparent text-[14px] text-[#14201A] placeholder:text-[#A39C8C] focus:outline-none"
          />
        </div>
      </div>

      {/* Shops Table */}
      <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
        {isLoading ? (
          <div className="h-48 animate-pulse bg-[#FFFBF3]" />
        ) : shops.length === 0 ? (
          <p className="p-6 text-center text-[14px] text-[#56625B]">
            No shops match your current filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="bg-[#ECE4D3] text-[12px] font-bold uppercase tracking-[0.06em] text-[#56625B]">
                <tr>
                  <th className="px-5 py-2.5">Shop</th>
                  <th className="px-5 py-2.5">Owner phone</th>
                  <th className="px-5 py-2.5">Customers</th>
                  <th className="px-5 py-2.5">Entries</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2D7C2]">
                {shops.map((shop) => (
                  <tr
                    key={shop.id}
                    className="transition-colors hover:bg-[#FAF3E6]"
                  >
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EAF3EE] text-[12.5px] font-bold text-[#1F6B4A]">
                          {getInitials(shop.name)}
                        </div>
                        <div>
                          <Link
                            href={`/admin/shops/${shop.id}`}
                            className="font-semibold text-[#14201A] hover:text-[#1F6B4A] hover:underline"
                          >
                            {shop.name}
                          </Link>
                          <p className="text-[12.5px] text-[#56625B]">
                            {shop.area ?? "Ghana"}
                            {shop.kind ? ` · ${shop.kind}` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 font-mono text-[13px] text-[#56625B]">
                      {shop.ownerPhoneMasked ?? "—"}
                    </td>
                    <td className="px-5 py-3 font-medium text-[#14201A] tabular-nums">
                      {shop.customerCount}
                    </td>
                    <td className="px-5 py-3 font-medium text-[#56625B] tabular-nums">
                      {shop.entryCount}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            shop.status === "ACTIVE" ? "paid" : "paused"
                          }
                        >
                          {shop.status}
                        </Badge>
                        {shop.flagged && <Badge variant="overdue">Flagged</Badge>}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`/admin/shops/${shop.id}`}
                        className="text-[13px] font-bold text-[#1F6B4A] hover:underline"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {data?.nextCursor && (
        <div className="flex justify-center">
          <Button
            variant="secondary"
            size="medium"
            onClick={() => setCursor(data.nextCursor ?? undefined)}
          >
            Next page
          </Button>
        </div>
      )}
    </div>
  );
}
