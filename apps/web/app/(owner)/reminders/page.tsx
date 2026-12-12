"use client";

import { formatGhs } from "@ka-book/shared";
import Link from "next/link";
import { useState } from "react";
import { Badge, type BadgeVariant } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import {
  useBulkRemindersPreview,
  useRetrySms,
  useSendBulkReminders,
  useSmsMessages,
} from "@/hooks/useReminders";
import { WebApiError } from "@/lib/api/axios";

function smsStatusToBadge(status: string): {
  variant: BadgeVariant;
  label: string;
} {
  if (status === "DELIVERED") return { variant: "paid", label: "Delivered" };
  if (status === "FAILED" || status === "UNDELIVERED")
    return { variant: "overdue", label: "Failed" };
  if (status === "SENT") return { variant: "current", label: "Sent" };
  return { variant: "offline", label: "Queued" };
}

export default function RemindersPage() {
  const { data: preview, isLoading: loadingPreview } =
    useBulkRemindersPreview(true);
  const { data: messages = [], isLoading: loadingMessages } = useSmsMessages();
  const sendBulk = useSendBulkReminders();
  const retrySms = useRetrySms();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [banner, setBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  async function handleConfirmBulkSend() {
    try {
      const res = await sendBulk.mutateAsync(undefined);
      setConfirmOpen(false);
      setBanner({
        tone: "ok",
        text: res.delayedByQuietHours
          ? `${res.queuedCount} reminders queued for 7:00 AM GMT (quiet hours).`
          : `${res.queuedCount} reminder${res.queuedCount === 1 ? "" : "s"} queued to send now.`,
      });
    } catch (err) {
      setConfirmOpen(false);
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError
            ? err.message
            : "Could not send reminders right now.",
      });
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-5">
      <div>
        <p className="type-overline text-ink-brand">REMINDERS</p>
        <h1 className="type-h1 mt-1 text-ink">Polite SMS reminders</h1>
        <p className="mt-1 text-[14px] text-ink-secondary">
          Remind overdue customers in 2 taps. Limited to 1 reminder per customer
          every 24 hours.
        </p>
      </div>

      {banner && (
        <div
          role={banner.tone === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-2 rounded-[var(--radius-md)] border px-4 py-3 text-[14px] font-medium ${
            banner.tone === "error"
              ? "border-line-danger bg-danger-subtle text-[#B8342A]"
              : "border-line-brand bg-brand-subtle text-ink"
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

      {/* Overdue Bulk Remind Card */}
      <section className="rounded-[22px] bg-brand-strong p-5 text-[#FFFAF0] shadow-md">
        {loadingPreview ? (
          <div className="h-24 animate-pulse rounded bg-white/10" />
        ) : !preview || preview.willSendCount === 0 ? (
          <div className="flex flex-col gap-2">
            <p className="text-[17px] font-bold">
              No overdue customers waiting right now
            </p>
            <p className="text-[14px] text-[#FFFAF0]/75">
              {preview && preview.skippedCooldownCount > 0
                ? `${preview.skippedCooldownCount} overdue customer(s) were already reminded within the last 24 hours.`
                : "Everyone is up to date or already reminded today."}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-accent">
                READY TO REMIND
              </p>
              <p className="mt-1 text-[24px] font-extrabold leading-tight">
                {preview.willSendCount} overdue customer
                {preview.willSendCount === 1 ? "" : "s"}
              </p>
              {preview.skippedCooldownCount > 0 && (
                <p className="mt-1 text-[13px] text-[#FFFAF0]/75">
                  {preview.skippedCooldownCount} skipped (24-hour cooldown)
                </p>
              )}
            </div>

            {preview.sampleMessages?.[0] && (
              <div className="rounded-[var(--radius-md)] bg-white/10 p-3.5 text-[13px] text-[#FFFAF0]/90">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.05em] text-accent">
                  SAMPLE SMS PREVIEW
                </p>
                <p>{preview.sampleMessages[0].body}</p>
              </div>
            )}

            <Button
              variant="accent"
              size="large"
              fullWidth
              onClick={() => setConfirmOpen(true)}
            >
              <Icon name="bell" size={18} />
              <span>
                Remind {preview.willSendCount} overdue customer
                {preview.willSendCount === 1 ? "" : "s"}
              </span>
            </Button>
          </div>
        )}
      </section>

      {/* SMS Delivery Log */}
      <section aria-label="Recent SMS messages" className="flex flex-col gap-3">
        <h2 className="type-h3 text-ink">Recent SMS delivery</h2>

        {loadingMessages ? (
          <div className="h-40 animate-pulse rounded-[var(--radius-lg)] bg-surface" />
        ) : messages.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-line bg-surface p-6 text-center text-[14px] text-ink-secondary">
            No SMS messages sent yet.
          </div>
        ) : (
          <div className="divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
            {messages.map((msg) => {
              const badge = smsStatusToBadge(msg.status);
              const isFailed =
                msg.status === "FAILED" || msg.status === "UNDELIVERED";
              return (
                <div
                  key={msg.id}
                  className="flex flex-col gap-2 px-4 py-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      <span className="text-[13px] font-semibold text-ink">
                        {msg.toPhone}
                      </span>
                    </div>
                    {msg.customerId && (
                      <Link
                        href={`/customers/${msg.customerId}`}
                        className="text-[12px] font-semibold text-ink-brand hover:underline"
                      >
                        Open book
                      </Link>
                    )}
                  </div>
                  <p className="text-[13px] leading-snug text-ink-secondary">
                    {msg.body}
                  </p>
                  {isFailed && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[12px] font-medium text-[#B8342A]">
                        {msg.lastError || "Delivery failed"}
                      </span>
                      <Button
                        variant="danger"
                        size="medium"
                        loading={retrySms.isPending}
                        onClick={async () => {
                          try {
                            await retrySms.mutateAsync(msg.id);
                            setBanner({
                              tone: "ok",
                              text: "SMS queued for retry.",
                            });
                          } catch (err) {
                            setBanner({
                              tone: "error",
                              text:
                                err instanceof WebApiError
                                  ? err.message
                                  : "Retry failed.",
                            });
                          }
                        }}
                      >
                        Retry
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bulk Confirm Sheet (Tap 2 of 2) */}
      <Sheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirm SMS reminders"
        description={`Send polite payment reminders to ${preview?.willSendCount ?? 0} overdue customers.`}
      >
        <div className="flex flex-col gap-3">
          {preview?.sampleMessages?.slice(0, 5).map((item) => (
            <div
              key={item.customerId}
              className="flex items-center justify-between rounded-[var(--radius-md)] border border-line bg-canvas px-3.5 py-2.5 text-[14px]"
            >
              <span className="font-semibold text-ink">{item.customerName}</span>
              <span className="font-bold tabular-nums text-[#B8342A]">
                {formatGhs(item.balancePesewas)}
              </span>
            </div>
          ))}
          {(preview?.willSendCount ?? 0) > 5 && (
            <p className="text-center text-[13px] text-ink-secondary">
              + {(preview?.willSendCount ?? 0) - 5} more customers
            </p>
          )}

          <Button
            variant="accent"
            size="large"
            fullWidth
            loading={sendBulk.isPending}
            onClick={() => void handleConfirmBulkSend()}
          >
            Send reminders now
          </Button>
        </div>
      </Sheet>
    </main>
  );
}
