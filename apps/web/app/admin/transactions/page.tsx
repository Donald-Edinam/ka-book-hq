"use client";

import { formatMoney } from "@ka-book/shared";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { useAdminTransactions } from "@/hooks/useAdminOps";

type TxFilter =
  | "ALL"
  | "CREDIT"
  | "PAYMENT_MOMO"
  | "PAYMENT_CASH"
  | "REVERSAL";

const TYPE_FILTERS: Array<{ key: TxFilter; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "CREDIT", label: "Credit" },
  { key: "PAYMENT_MOMO", label: "MoMo" },
  { key: "PAYMENT_CASH", label: "Cash" },
  { key: "REVERSAL", label: "Undone" },
];

export default function AdminTransactionsPage() {
  const [typeFilter, setTypeFilter] = useState<TxFilter>("ALL");
  const [search, setSearch] = useState("");
  const [cursor, setCursor] = useState<string | undefined>(undefined);

  const { data, isLoading } = useAdminTransactions({
    type: typeFilter === "ALL" ? undefined : typeFilter,
    q: search.trim() || undefined,
    cursor,
    limit: 30,
  });

  const items = data?.items ?? [];

  function handleExportCsv() {
    if (items.length === 0) return;
    const header = [
      "id",
      "createdAt",
      "shopName",
      "customerName",
      "type",
      "amountPesewas",
      "note",
    ];
    const rows = items.map((e) =>
      [
        e.id,
        e.createdAt,
        e.shopName,
        e.customerName,
        e.type,
        String(e.amountPesewas),
        e.note ?? "",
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
    a.download = `kabook-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header — Figma 124:1004 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.015em] text-[#14201A]">
            Transactions
          </h1>
          <p className="mt-1 text-[15px] text-[#56625B]">
            Every credit and payment across all shops
          </p>
        </div>

        <Button
          variant="secondary"
          size="medium"
          disabled={items.length === 0}
          onClick={handleExportCsv}
        >
          <Icon name="share" size={17} />
          <span>Export CSV</span>
        </Button>
      </div>

      {/* Filters — Figma 124:1030 */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-h-[42px] w-full items-center gap-2 rounded-[10px] border border-[#E2D7C2] bg-[#FFFBF3] px-3 sm:w-[300px]">
          <Icon name="search" size={17} className="shrink-0 text-[#A39C8C]" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCursor(undefined);
            }}
            placeholder="Customer, shop, or note"
            className="w-full bg-transparent text-[14px] text-[#14201A] placeholder:text-[#A39C8C] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-0.5 rounded-[10px] bg-[#ECE4D3] p-[3px]">
          {TYPE_FILTERS.map((f) => {
            const active = typeFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setTypeFilter(f.key);
                  setCursor(undefined);
                }}
                className={`rounded-[8px] px-3 py-1.5 text-[14px] transition-colors ${
                  active
                    ? "bg-[#FFFBF3] font-semibold text-[#14201A] shadow-2xs"
                    : "font-normal text-[#56625B] hover:text-[#14201A]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Transactions Table */}
      <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
        {isLoading ? (
          <div className="h-48 animate-pulse bg-[#FFFBF3]" />
        ) : items.length === 0 ? (
          <p className="p-6 text-center text-[14px] text-[#56625B]">
            No transactions match your filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[#ECE4D3] text-[12px] font-bold uppercase tracking-[0.06em] text-[#56625B]">
                <tr>
                  <th className="px-5 py-2.5">When</th>
                  <th className="px-5 py-2.5">Shop</th>
                  <th className="px-5 py-2.5">Customer</th>
                  <th className="px-5 py-2.5">Type</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                  <th className="px-5 py-2.5">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2D7C2]">
                {items.map((tx) => (
                  <tr
                    key={tx.id}
                    className="transition-colors hover:bg-[#FAF3E6]"
                  >
                    <td className="whitespace-nowrap px-5 py-3 text-[12.5px] text-[#56625B]">
                      {new Date(tx.createdAt).toLocaleString("en-GH")}
                    </td>
                    <td className="px-5 py-3">
                      <Link
                        href={`/admin/shops/${tx.shopId}`}
                        className="font-semibold text-[#1F6B4A] hover:underline"
                      >
                        {tx.shopName}
                      </Link>
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-[#14201A]">
                        {tx.customerName}
                      </p>
                      <p className="font-mono text-[12px] text-[#56625B]">
                        {tx.customerPhoneMasked ?? "Masked"}
                      </p>
                    </td>
                    <td className="px-5 py-3">
                      <Badge
                        variant={
                          tx.type === "CREDIT"
                            ? "current"
                            : tx.type === "REVERSAL"
                              ? "overdue"
                              : "paid"
                        }
                      >
                        {tx.type}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-bold text-[#14201A] tabular-nums">
                      {formatMoney(tx.amountPesewas)}
                    </td>
                    <td className="px-5 py-3 text-[#56625B]">
                      {tx.note || "—"}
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
