"use client";

import Link from "next/link";
import { useState } from "react";
import { PermissionGate } from "@/components/admin/PermissionGate";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { useAdminMe } from "@/hooks/useAdminAuth";
import {
  type AdminSmsItem,
  useAdminSms,
  useAdminSmsSummary,
  useRetryAdminSms,
} from "@/hooks/useAdminOps";
import { WebApiError } from "@/lib/api/axios";

type SmsStatusTab = "ALL" | AdminSmsItem["status"];
type SmsKindFilter = "ALL" | AdminSmsItem["kind"];

const STATUS_TABS: Array<{ key: SmsStatusTab; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "QUEUED", label: "Queued" },
  { key: "SENT", label: "Sent" },
  { key: "DELIVERED", label: "Delivered" },
  { key: "UNDELIVERED", label: "Undelivered" },
  { key: "FAILED", label: "Failed" },
];

export default function AdminSmsPage() {
  const { data: me } = useAdminMe();
  const [statusTab, setStatusTab] = useState<SmsStatusTab>("ALL");
  const [kindFilter, setKindFilter] = useState<SmsKindFilter>("ALL");
  const [cursor, setCursor] = useState<string | undefined>(undefined);
  const [banner, setBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const { data: summary } = useAdminSmsSummary();
  const { data, isLoading } = useAdminSms({
    status: statusTab === "ALL" ? undefined : statusTab,
    kind: kindFilter === "ALL" ? undefined : kindFilter,
    cursor,
    limit: 30,
  });
  const retrySms = useRetryAdminSms();

  const items = data?.items ?? [];

  async function handleRetry(smsId: string) {
    setBanner(null);
    try {
      await retrySms.mutateAsync(smsId);
      setBanner({
        tone: "ok",
        text: `Re-queued SMS ${smsId.slice(0, 8)} for delivery.`,
      });
    } catch (err) {
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError ? err.message : "Could not retry SMS.",
      });
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Page Header — Figma 120:1305 */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-[34px] tracking-[-0.015em] text-[#14201A]">
            SMS
          </h1>
          <p className="mt-1 text-[15px] text-[#56625B]">
            Every text Ka Book sends: receipts, reminders, sign-in codes and
            order replies
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-[#E2D7C2] bg-[#FFFBF3] px-3.5 py-1.5 text-[13px] font-semibold text-[#14201A]">
          <span className="h-2 w-2 rounded-full bg-[#2FB675]" />
          <span>Provider: {summary?.provider ?? "—"}</span>
        </div>
      </div>

      {/* Summary Counts */}
      <div className="grid gap-3 sm:grid-cols-5">
        <div className="rounded-[14px] border border-[#E2D7C2] bg-[#FFFBF3] px-4 py-3">
          <p className="text-[12px] font-medium text-[#56625B]">Queued</p>
          <p className="mt-1 text-[22px] font-extrabold text-[#14201A] tabular-nums">
            {summary?.counts.queued ?? 0}
          </p>
        </div>
        <div className="rounded-[14px] border border-[#E2D7C2] bg-[#FFFBF3] px-4 py-3">
          <p className="text-[12px] font-medium text-[#56625B]">Sent</p>
          <p className="mt-1 text-[22px] font-extrabold text-[#14201A] tabular-nums">
            {summary?.counts.sent ?? 0}
          </p>
        </div>
        <div className="rounded-[14px] border border-[#E2D7C2] bg-[#FFFBF3] px-4 py-3">
          <p className="text-[12px] font-medium text-[#56625B]">Delivered</p>
          <p className="mt-1 text-[22px] font-extrabold text-[#1F6B4A] tabular-nums">
            {summary?.counts.delivered ?? 0}
          </p>
        </div>
        <div className="rounded-[14px] border border-[#E2D7C2] bg-[#FFFBF3] px-4 py-3">
          <p className="text-[12px] font-medium text-[#56625B]">Undelivered</p>
          <p className="mt-1 text-[22px] font-extrabold text-[#7A4F0E] tabular-nums">
            {summary?.counts.undelivered ?? 0}
          </p>
        </div>
        <div className="rounded-[14px] border border-[#E2D7C2] bg-[#FFFBF3] px-4 py-3">
          <p className="text-[12px] font-medium text-[#56625B]">Failed</p>
          <p className="mt-1 text-[22px] font-extrabold text-[#B8342A] tabular-nums">
            {summary?.counts.failed ?? 0}
          </p>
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

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2D7C2]">
        <div className="flex flex-wrap gap-5">
          {STATUS_TABS.map((t) => {
            const active = statusTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setStatusTab(t.key);
                  setCursor(undefined);
                }}
                className={`border-b-2 px-0.5 py-2.5 text-[14.5px] transition-colors ${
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

        <select
          value={kindFilter}
          onChange={(e) => {
            setKindFilter(e.target.value as SmsKindFilter);
            setCursor(undefined);
          }}
          className="mb-2 min-h-[38px] rounded-[10px] border border-[#E2D7C2] bg-[#FFFBF3] px-3 text-[13.5px] font-semibold text-[#14201A]"
        >
          <option value="ALL">All kinds</option>
          <option value="OTP">OTP</option>
          <option value="CREDIT_ALERT">Credit alert</option>
          <option value="PAYMENT_RECEIPT">Payment receipt</option>
          <option value="REMINDER">Reminder</option>
          <option value="ORDER_UPDATE">Order update</option>
        </select>
      </div>

      {/* SMS Table */}
      <section className="overflow-hidden rounded-[16px] border border-[#E2D7C2] bg-[#FFFBF3]">
        {isLoading ? (
          <div className="h-48 animate-pulse bg-[#FFFBF3]" />
        ) : items.length === 0 ? (
          <p className="p-6 text-center text-[14px] text-[#56625B]">
            No SMS messages match your filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead className="bg-[#ECE4D3] text-[12px] font-bold uppercase tracking-[0.06em] text-[#56625B]">
                <tr>
                  <th className="px-5 py-2.5">When</th>
                  <th className="px-5 py-2.5">To phone</th>
                  <th className="px-5 py-2.5">Shop</th>
                  <th className="px-5 py-2.5">Kind</th>
                  <th className="px-5 py-2.5">Status</th>
                  <th className="px-5 py-2.5">Attempts / Error</th>
                  <th className="px-5 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2D7C2]">
                {items.map((sms) => (
                  <tr
                    key={sms.id}
                    className="transition-colors hover:bg-[#FAF3E6]"
                  >
                    <td className="whitespace-nowrap px-5 py-3 text-[12.5px] text-[#56625B]">
                      {new Date(sms.createdAt).toLocaleString("en-GH")}
                    </td>
                    <td className="px-5 py-3 font-mono text-[13px] font-semibold text-[#14201A]">
                      {sms.toPhoneMasked ?? "Masked"}
                    </td>
                    <td className="px-5 py-3">
                      {sms.shopId && sms.shopName ? (
                        <Link
                          href={`/admin/shops/${sms.shopId}`}
                          className="font-semibold text-[#1F6B4A] hover:underline"
                        >
                          {sms.shopName}
                        </Link>
                      ) : (
                        <span className="text-[#56625B]">System</span>
                      )}
                    </td>
                    <td className="px-5 py-3 font-mono text-[12px] font-bold text-[#14201A]">
                      {sms.kind}
                    </td>
                    <td className="px-5 py-3">
                      <Badge
                        variant={
                          sms.status === "DELIVERED" || sms.status === "SENT"
                            ? "paid"
                            : sms.status === "FAILED" ||
                                sms.status === "UNDELIVERED"
                              ? "overdue"
                              : "current"
                        }
                      >
                        {sms.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-[12.5px] text-[#56625B]">
                      <span>{sms.attempts} attempt(s)</span>
                      {sms.lastError && (
                        <p className="mt-0.5 max-w-[240px] truncate text-[#B8342A]">
                          {sms.lastError}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {(sms.status === "FAILED" ||
                        sms.status === "UNDELIVERED") && (
                        <PermissionGate role={me?.role} permission="sms.retry">
                          <Button
                            variant="secondary"
                            size="medium"
                            loading={retrySms.isPending}
                            onClick={() => void handleRetry(sms.id)}
                          >
                            Retry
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
