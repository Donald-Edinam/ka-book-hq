"use client";

import { formatMoney } from "@ka-book/shared";
import Link from "next/link";
import { useState } from "react";
import { PermissionGate } from "@/components/admin/PermissionGate";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { useAdminMe } from "@/hooks/useAdminAuth";
import {
  type AdminPaymentItem,
  useAdminPayments,
  useRecheckAdminPayments,
  useSettleAdminPayment,
} from "@/hooks/useAdminOps";
import { WebApiError } from "@/lib/api/axios";

type PaymentTab = "ALL" | AdminPaymentItem["status"];

const TABS: Array<{ key: PaymentTab; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "PENDING", label: "Pending" },
  { key: "SUCCESS", label: "Success" },
  { key: "REVIEW_REQUIRED", label: "Review required" },
  { key: "FAILED", label: "Failed" },
  { key: "EXPIRED", label: "Expired" },
];

export default function AdminPaymentsPage() {
  const { data: me } = useAdminMe();
  const [tab, setTab] = useState<PaymentTab>("ALL");
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [banner, setBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const { data, isLoading } = useAdminPayments({
    status: tab === "ALL" ? undefined : tab,
    cursor,
    limit: 30,
  });

  const recheck = useRecheckAdminPayments();
  const settle = useSettleAdminPayment();

  const items = data?.items ?? [];

  async function handleRecheck() {
    setBanner(null);
    try {
      const summary = await recheck.mutateAsync();
      setBanner({
        tone: "ok",
        text: `Reconciliation complete: ${JSON.stringify(summary)}`,
      });
    } catch (err) {
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError
            ? err.message
            : "Could not run payment reconciliation.",
      });
    }
  }

  async function handleSettle(paymentId: string) {
    setBanner(null);
    try {
      const res = await settle.mutateAsync(paymentId);
      setBanner({
        tone: "ok",
        text: `Payment ${paymentId.slice(0, 8)} result: ${res.outcome}`,
      });
    } catch (err) {
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError
            ? err.message
            : "Could not settle payment.",
      });
    }
  }

  function handleExportCsv() {
    if (items.length === 0) return;
    const header = [
      "id",
      "createdAt",
      "shopName",
      "customerName",
      "provider",
      "providerRef",
      "amountPesewas",
      "status",
    ];
    const rows = items.map((p) =>
      [
        p.id,
        p.createdAt,
        p.shopName,
        p.customerName,
        p.provider,
        p.providerRef,
        String(p.amountPesewas),
        p.status,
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
    a.download = `kabook-momo-payments-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header — Figma 87:874 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.015em] text-[#14201A]">
            MoMo payments
          </h1>
          <p className="mt-1 text-[15px] text-[#56625B]">
            Money customers pay shops through Ka Book
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PermissionGate role={me?.role} permission="payments.recheck">
            <Button
              variant="primary"
              size="medium"
              loading={recheck.isPending}
              onClick={() => void handleRecheck()}
            >
              <Icon name="clock" size={17} />
              <span>Recheck pending</span>
            </Button>
          </PermissionGate>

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
      </div>

      {banner && (
        <div
          role={banner.tone === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-2 rounded-[12px] border px-4 py-3 text-[14px] font-medium ${
            banner.tone === "error"
              ? "border-line-danger bg-danger-subtle text-[#B8342A]"
              : "border-line-brand bg-brand-subtle text-[#14201A]"
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setBanner(null)}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      )}

      {/* Status Tabs */}
      <div className="flex flex-wrap gap-6 border-b border-[#E2D7C2]">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key);
                setCursor(undefined);
              }}
              className={`border-b-2 px-0.5 py-2.5 text-[15px] transition-colors ${
                active
                  ? "border-[#1F6B4A] font-semibold text-[#14201A]"
                  : "border-transparent font-normal text-[#56625B] hover:text-[#14201A]"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Payments Table */}
      <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
        {isLoading ? (
          <div className="h-48 animate-pulse bg-[#FFFBF3]" />
        ) : items.length === 0 ? (
          <p className="p-6 text-center text-[14px] text-[#56625B]">
            No MoMo payments match this filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[#ECE4D3] text-[12px] font-bold uppercase tracking-[0.06em] text-[#56625B]">
                <tr>
                  <th className="px-5 py-2.5">When</th>
                  <th className="px-5 py-2.5">Shop</th>
                  <th className="px-5 py-2.5">Customer</th>
                  <th className="px-5 py-2.5">Provider / Ref</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2D7C2]">
                {items.map((p) => (
                  <tr
                    key={p.id}
                    className="transition-colors hover:bg-[#FAF3E6]"
                  >
                    <td className="whitespace-nowrap px-5 py-3 text-[12.5px] text-[#56625B]">
                      {new Date(p.createdAt).toLocaleString("en-GH")}
                    </td>
                    <td className="px-5 py-3">
                      <Link
                        href={`/admin/shops/${p.shopId}`}
                        className="font-semibold text-[#1F6B4A] hover:underline"
                      >
                        {p.shopName}
                      </Link>
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-[#14201A]">
                        {p.customerName}
                      </p>
                      <p className="font-mono text-[12px] text-[#56625B]">
                        {p.customerPhoneMasked ?? "Masked"}
                      </p>
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-semibold uppercase text-[#14201A]">
                        {p.provider}
                      </p>
                      <p className="font-mono text-[12px] text-[#56625B]">
                        {p.providerRef}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-bold text-[#14201A] tabular-nums">
                      {formatMoney(p.amountPesewas)}
                    </td>
                    <td className="px-5 py-3">
                      <Badge
                        variant={
                          p.status === "SUCCESS"
                            ? "paid"
                            : p.status === "FAILED" ||
                                p.status === "REVIEW_REQUIRED"
                              ? "overdue"
                              : "current"
                        }
                      >
                        {p.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {p.status !== "SUCCESS" && (
                        <PermissionGate
                          role={me?.role}
                          permission="payments.recheck"
                        >
                          <Button
                            variant="secondary"
                            size="medium"
                            loading={settle.isPending}
                            onClick={() => void handleSettle(p.id)}
                          >
                            Settle
                          </Button>
                        </PermissionGate>
                      )}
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
