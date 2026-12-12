"use client";

import { formatGhs, normalizeGhanaPhone } from "@ka-book/shared";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Badge } from "@/components/Badge";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { ReverseEntrySheet } from "@/components/ReverseEntrySheet";
import { Sheet } from "@/components/Sheet";
import {
  useArchiveCustomer,
  useCustomerDetail,
  useCustomerEntries,
  useDeleteCustomerPersonalData,
  useResetPortalLink,
  useUpdateCustomer,
  type ApiLedgerEntry,
} from "@/hooks/useCustomers";
import {
  useRetrySms,
  useSendCustomerReminder,
  useSmsMessages,
} from "@/hooks/useReminders";
import { WebApiError } from "@/lib/api/axios";

const COOLDOWN_MS = 24 * 60 * 60 * 1000;

function formatShortDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function entryLabel(entry: ApiLedgerEntry): string {
  if (entry.type === "CREDIT") return "Took goods";
  if (entry.type === "PAYMENT_CASH") return "Paid cash";
  if (entry.type === "PAYMENT_MOMO") return "Paid by MoMo";
  return "Reversal";
}

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const customerId = String(params.id ?? "");
  const router = useRouter();

  const {
    data: customer,
    isLoading: loadingCustomer,
    error: customerError,
  } = useCustomerDetail(customerId);
  const { data: entries = [], isLoading: loadingEntries } =
    useCustomerEntries(customerId);
  const { data: smsList = [] } = useSmsMessages(customerId);

  const sendReminder = useSendCustomerReminder(customerId);
  const retrySms = useRetrySms();
  const updateCustomer = useUpdateCustomer(customerId);
  const resetPortalLink = useResetPortalLink(customerId);
  const archiveCustomer = useArchiveCustomer(customerId);
  const deletePersonalData = useDeleteCustomerPersonalData(customerId);

  const [reverseTarget, setReverseTarget] = useState<ApiLedgerEntry | null>(
    null,
  );
  const [remindSheetOpen, setRemindSheetOpen] = useState(false);
  const [manageSheetOpen, setManageSheetOpen] = useState(false);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [portalSheetOpen, setPortalSheetOpen] = useState(false);
  const [archiveSheetOpen, setArchiveSheetOpen] = useState(false);
  const [deleteSheetOpen, setDeleteSheetOpen] = useState(false);

  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editLimitCedis, setEditLimitCedis] = useState("");
  const [portalUrlResult, setPortalUrlResult] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (customerError instanceof WebApiError && customerError.status === 401) {
      router.replace("/unlock");
    }
  }, [customerError, router]);

  const failedSms = useMemo(
    () =>
      smsList.filter(
        (m) => m.status === "FAILED" || m.status === "UNDELIVERED",
      ),
    [smsList],
  );

  const onCooldown = useMemo(() => {
    if (!customer?.lastReminderAt) return false;
    const diff = Date.now() - new Date(customer.lastReminderAt).getTime();
    return diff >= 0 && diff < COOLDOWN_MS;
  }, [customer?.lastReminderAt]);

  async function handleSendReminder() {
    try {
      const res = await sendReminder.mutateAsync();
      setRemindSheetOpen(false);
      setBanner({
        tone: "ok",
        text: res.delayedByQuietHours
          ? "Reminder queued for 7:00 AM GMT (quiet hours)."
          : "Reminder SMS sent to customer.",
      });
    } catch (err) {
      setRemindSheetOpen(false);
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError
            ? err.message
            : "Could not send reminder right now.",
      });
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeGhanaPhone(editPhone);
    if (!editName.trim() || !normalized) {
      setBanner({
        tone: "error",
        text: "Enter customer name and a valid Ghana phone number.",
      });
      return;
    }
    const parsedLimit = Number.parseFloat(editLimitCedis);
    const creditLimitPesewas =
      editLimitCedis.trim() === ""
        ? null
        : Number.isFinite(parsedLimit) && parsedLimit >= 0
          ? Math.round(parsedLimit * 100)
          : null;

    try {
      await updateCustomer.mutateAsync({
        name: editName.trim(),
        phone: normalized,
        creditLimitPesewas,
      });
      setEditSheetOpen(false);
      setBanner({ tone: "ok", text: "Customer details updated." });
    } catch (err) {
      setBanner({
        tone: "error",
        text:
          err instanceof WebApiError ? err.message : "Could not update customer.",
      });
    }
  }

  if (loadingCustomer) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
        <div className="h-8 w-32 animate-pulse rounded bg-surface" />
        <div className="h-44 animate-pulse rounded-[22px] bg-surface" />
        <div className="h-64 animate-pulse rounded-[18px] bg-surface" />
      </main>
    );
  }

  if (!customer) {
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 px-4 py-12 text-center">
        <h1 className="type-h1 text-ink">Customer not found</h1>
        <Link
          href="/home"
          className="inline-flex h-12 items-center justify-center rounded-md bg-brand px-6 font-bold text-on-brand"
        >
          Back to Customers
        </Link>
      </main>
    );
  }

  const badgeVariant =
    customer.status === "overdue"
      ? "overdue"
      : customer.status === "due_soon"
        ? "due-soon"
        : customer.status === "paid"
          ? "paid"
          : "current";

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-5">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/home"
          className="inline-flex h-11 items-center gap-1.5 rounded-md px-2 text-[14px] font-semibold text-ink hover:bg-subtle"
        >
          <Icon name="arrow-left" size={18} />
          <span>Customers</span>
        </Link>

        <Button
          variant="secondary"
          size="medium"
          onClick={() => setManageSheetOpen(true)}
        >
          <Icon name="settings" size={16} />
          <span>Manage</span>
        </Button>
      </div>

      {/* Inline status banner */}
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
            aria-label="Dismiss message"
            onClick={() => setBanner(null)}
          >
            <Icon name="x" size={16} />
          </button>
        </div>
      )}

      {/* Failed SMS red alert with one-tap Retry */}
      {failedSms.length > 0 && (
        <div
          role="alert"
          className="flex flex-col gap-2.5 rounded-[var(--radius-lg)] border border-line-danger bg-danger-subtle p-4"
        >
          <div className="flex items-center gap-2 text-[#B8342A]">
            <Badge variant="overdue">SMS failed</Badge>
            <span className="text-[14px] font-bold">
              {failedSms.length} message{failedSms.length === 1 ? "" : "s"} did
              not deliver
            </span>
          </div>
          {failedSms.slice(0, 2).map((msg) => (
            <div
              key={msg.id}
              className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] bg-surface px-3 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-ink">
                  {msg.body}
                </p>
                <p className="text-[12px] text-[#B8342A]">
                  {msg.lastError || "Delivery failed"}
                </p>
              </div>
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
          ))}
        </div>
      )}

      {/* Customer Summary Card */}
      <section className="rounded-[24px] bg-brand-strong p-5 text-[#FFFAF0] shadow-md">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Avatar
              name={customer.name}
              size="medium"
              tone={customer.status === "overdue" ? "clay" : "gold"}
            />
            <div>
              <h1 className="text-[20px] font-extrabold leading-tight">
                {customer.name}
              </h1>
              <p className="text-[13px] text-[#FFFAF0]/75">{customer.phone}</p>
            </div>
          </div>
          <Badge variant={badgeVariant}>
            {customer.status === "due_soon"
              ? "Due soon"
              : customer.status === "overdue"
                ? "Overdue"
                : customer.status === "paid"
                  ? "Paid"
                  : "Current"}
          </Badge>
        </div>

        <div className="mt-5">
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-accent">
            OWES YOU
          </p>
          <p className="mt-0.5 text-[36px] font-extrabold leading-tight tracking-[-0.02em] tabular-nums">
            {formatGhs(customer.balancePesewas)}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-[#FFFAF0]/80">
          {customer.oldestUnpaidAt && (
            <span>
              Oldest unpaid:{" "}
              <strong className="text-[#FFFAF0]">
                {formatShortDate(customer.oldestUnpaidAt)}
              </strong>
            </span>
          )}
          {customer.creditLeftPesewas !== null && (
            <span>
              Credit left:{" "}
              <strong className="text-[#FFFAF0]">
                {formatGhs(customer.creditLeftPesewas)}
              </strong>
            </span>
          )}
        </div>

        {/* Quick actions */}
        <div className="mt-5 grid grid-cols-3 gap-2">
          <Link
            href={`/credit?customerId=${customer.id}`}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-accent px-3 text-[13px] font-bold text-on-accent"
          >
            <Icon name="plus" size={16} />
            <span>Add credit</span>
          </Link>
          <Link
            href={`/paid?customerId=${customer.id}`}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-white/25 bg-white/10 px-3 text-[13px] font-bold text-[#FFFAF0]"
          >
            <Icon name="wallet" size={16} />
            <span>Got paid</span>
          </Link>
          <button
            type="button"
            disabled={customer.balancePesewas <= 0 || onCooldown}
            onClick={() => setRemindSheetOpen(true)}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-[var(--radius-md)] border border-white/25 bg-white/10 px-3 text-[13px] font-bold text-[#FFFAF0] disabled:opacity-45"
          >
            <Icon name="bell" size={16} />
            <span>Remind</span>
          </button>
        </div>

        {onCooldown && customer.balancePesewas > 0 && (
          <p className="mt-2.5 text-[12px] text-accent">
            Already reminded within the last 24 hours (1 reminder per 24h limit).
          </p>
        )}
      </section>

      {/* Ledger History (newest first, reversed entries struck through) */}
      <section aria-label="Ledger history" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="type-h3 text-ink">Book history</h2>
          <span className="text-[12px] text-ink-secondary">
            Tap any entry to reverse
          </span>
        </div>

        {loadingEntries ? (
          <div className="h-40 animate-pulse rounded-[var(--radius-lg)] bg-surface" />
        ) : entries.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-line bg-surface p-6 text-center text-[14px] text-ink-secondary">
            No entries yet. Tap Add credit above to record the first item.
          </div>
        ) : (
          <div className="divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
            {entries.map((entry) => {
              const isReversal = entry.type === "REVERSAL";
              const isReversed = Boolean(entry.reversedBy);
              const isCredit = entry.type === "CREDIT";
              const canReverse =
                !isReversal &&
                !isReversed &&
                (entry.type === "CREDIT" || entry.type === "PAYMENT_CASH");

              return (
                <button
                  key={entry.id}
                  type="button"
                  disabled={!canReverse}
                  onClick={() => {
                    if (canReverse) setReverseTarget(entry);
                  }}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors ${
                    canReverse
                      ? "hover:bg-subtle/60 active:bg-subtle"
                      : "cursor-default"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p
                        className={`text-[15px] font-semibold ${
                          isReversed
                            ? "text-ink-tertiary line-through"
                            : isReversal
                              ? "text-[#B8342A]"
                              : "text-ink"
                        }`}
                      >
                        {entryLabel(entry)}
                      </p>
                      {entry.synced === false && (
                        <Icon name="clock" size={14} className="text-warning" />
                      )}
                      {isReversed && (
                        <span className="rounded-full bg-subtle px-2 py-0.5 text-[11px] font-semibold text-ink-secondary">
                          Reversed
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-0.5 truncate text-[13px] ${
                        isReversed
                          ? "text-ink-tertiary line-through"
                          : "text-ink-secondary"
                      }`}
                    >
                      {entry.note ? `${entry.note} · ` : ""}
                      {formatShortDate(entry.createdAt)}
                    </p>
                  </div>

                  <p
                    className={`shrink-0 text-[15px] font-bold tabular-nums ${
                      isReversed
                        ? "text-ink-tertiary line-through"
                        : isReversal
                          ? "text-[#B8342A]"
                          : isCredit
                            ? "text-ink"
                            : "text-success"
                    }`}
                  >
                    {isCredit
                      ? `+ ${formatGhs(Math.abs(entry.amount))}`
                      : entry.amount < 0
                        ? `− ${formatGhs(Math.abs(entry.amount))}`
                        : `+ ${formatGhs(Math.abs(entry.amount))}`}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Reversal Sheet */}
      <ReverseEntrySheet
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        customerId={customer.id}
        customerName={customer.name}
        currentBalancePesewas={customer.balancePesewas}
        entry={reverseTarget}
        onReversed={() =>
          setBanner({ tone: "ok", text: "Entry reversed and balance updated." })
        }
      />

      {/* Remind Preview Sheet */}
      <Sheet
        open={remindSheetOpen}
        onClose={() => setRemindSheetOpen(false)}
        title="Send SMS reminder"
        description="Preview the polite SMS before sending."
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-[var(--radius-md)] border border-line bg-canvas p-4 text-[14px] leading-relaxed text-ink">
            Hello {customer.name.split(" ")[0]}, your balance is{" "}
            <strong>{formatGhs(customer.balancePesewas)}</strong>. Pay by MoMo
            using your link. Thank you!
          </div>
          <Button
            variant="accent"
            size="large"
            fullWidth
            loading={sendReminder.isPending}
            onClick={() => void handleSendReminder()}
          >
            Send SMS reminder
          </Button>
        </div>
      </Sheet>

      {/* Customer Management Menu Sheet */}
      <Sheet
        open={manageSheetOpen}
        onClose={() => setManageSheetOpen(false)}
        title={`Manage ${customer.name}`}
      >
        <div className="flex flex-col gap-2.5">
          <Button
            variant="secondary"
            size="large"
            fullWidth
            onClick={() => {
              setManageSheetOpen(false);
              setEditName(customer.name);
              setEditPhone(customer.phone);
              setEditLimitCedis(
                customer.creditLimit !== null
                  ? String(customer.creditLimit / 100)
                  : "",
              );
              setEditSheetOpen(true);
            }}
          >
            Edit customer details
          </Button>
          <Button
            variant="secondary"
            size="large"
            fullWidth
            onClick={() => {
              setManageSheetOpen(false);
              setPortalUrlResult(null);
              setPortalSheetOpen(true);
            }}
          >
            Reset customer portal link
          </Button>
          <Button
            variant="secondary"
            size="large"
            fullWidth
            onClick={() => {
              setManageSheetOpen(false);
              setArchiveSheetOpen(true);
            }}
          >
            Archive customer
          </Button>
          <Button
            variant="danger"
            size="large"
            fullWidth
            onClick={() => {
              setManageSheetOpen(false);
              setDeleteSheetOpen(true);
            }}
          >
            Delete personal data (Act 843)
          </Button>
        </div>
      </Sheet>

      {/* Edit Customer Sheet */}
      <Sheet
        open={editSheetOpen}
        onClose={() => setEditSheetOpen(false)}
        title="Edit customer"
      >
        <form onSubmit={handleSaveEdit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="edit-name" className="text-[14px] font-semibold">
              Name
            </label>
            <input
              id="edit-name"
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="edit-phone" className="text-[14px] font-semibold">
              Phone number
            </label>
            <input
              id="edit-phone"
              type="tel"
              required
              value={editPhone}
              onChange={(e) => setEditPhone(e.target.value)}
              className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="edit-limit" className="text-[14px] font-semibold">
              Credit limit (GH₵, optional)
            </label>
            <input
              id="edit-limit"
              type="number"
              min="0"
              step="1"
              placeholder="No limit"
              value={editLimitCedis}
              onChange={(e) => setEditLimitCedis(e.target.value)}
              className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            size="large"
            fullWidth
            loading={updateCustomer.isPending}
          >
            Save changes
          </Button>
        </form>
      </Sheet>

      {/* Reset Portal Link Sheet */}
      <Sheet
        open={portalSheetOpen}
        onClose={() => setPortalSheetOpen(false)}
        title="Reset customer portal link"
        description="Generates a fresh private link and stops the old link from working."
      >
        <div className="flex flex-col gap-4">
          {portalUrlResult ? (
            <div className="rounded-[var(--radius-md)] border border-line-brand bg-brand-subtle p-4 text-[14px]">
              <p className="font-bold text-ink">New link ready:</p>
              <p className="mt-1 break-all font-mono text-[13px] text-ink-brand">
                {portalUrlResult}
              </p>
            </div>
          ) : (
            <Button
              variant="primary"
              size="large"
              fullWidth
              loading={resetPortalLink.isPending}
              onClick={async () => {
                const res = await resetPortalLink.mutateAsync();
                setPortalUrlResult(
                  res.portalUrl ||
                    (res.portalToken ? `/p/${res.portalToken}` : "Link reset."),
                );
              }}
            >
              Generate new link
            </Button>
          )}
        </div>
      </Sheet>

      {/* Archive Customer Sheet */}
      <Sheet
        open={archiveSheetOpen}
        onClose={() => setArchiveSheetOpen(false)}
        title={`Archive ${customer.name}?`}
        description="Hides this customer from your main list. You can still restore them later."
      >
        <div className="flex flex-col gap-2.5">
          <Button
            variant="primary"
            size="large"
            fullWidth
            loading={archiveCustomer.isPending}
            onClick={async () => {
              await archiveCustomer.mutateAsync(true);
              router.replace("/home");
            }}
          >
            Yes, archive customer
          </Button>
          <Button
            variant="ghost"
            size="medium"
            fullWidth
            onClick={() => setArchiveSheetOpen(false)}
          >
            Cancel
          </Button>
        </div>
      </Sheet>

      {/* Act 843 Personal Data Deletion Sheet */}
      <Sheet
        open={deleteSheetOpen}
        onClose={() => setDeleteSheetOpen(false)}
        title="Delete personal data (Act 843)"
        description="Permanently removes this customer's name and phone number while keeping anonymized ledger totals."
      >
        <div className="flex flex-col gap-2.5">
          <Button
            variant="danger"
            size="large"
            fullWidth
            loading={deletePersonalData.isPending}
            onClick={async () => {
              await deletePersonalData.mutateAsync();
              router.replace("/home");
            }}
          >
            Permanently delete personal data
          </Button>
          <Button
            variant="ghost"
            size="medium"
            fullWidth
            onClick={() => setDeleteSheetOpen(false)}
          >
            Cancel
          </Button>
        </div>
      </Sheet>
    </main>
  );
}
