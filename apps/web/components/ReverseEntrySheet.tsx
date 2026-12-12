"use client";

import { formatGhs } from "@ka-book/shared";
import { useState } from "react";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { useReverseEntry, type ApiLedgerEntry } from "@/hooks/useCustomers";
import { WebApiError } from "@/lib/api/axios";

export interface ReverseEntrySheetProps {
  open: boolean;
  onClose: () => void;
  customerId: string;
  customerName: string;
  currentBalancePesewas: number;
  entry: ApiLedgerEntry | null;
  onReversed?: () => void;
}

const QUICK_REASONS = [
  "Wrong amount typed",
  "Wrong customer",
  "Customer returned goods",
  "Duplicate entry",
];

export function ReverseEntrySheet({
  open,
  onClose,
  customerId,
  customerName,
  currentBalancePesewas,
  entry,
  onReversed,
}: ReverseEntrySheetProps) {
  const reverseMutation = useReverseEntry(customerId);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!entry) return null;

  const isCredit = entry.type === "CREDIT";
  const absAmount = Math.abs(entry.amount);
  const projectedBalance = isCredit
    ? Math.max(0, currentBalancePesewas - absAmount)
    : currentBalancePesewas + absAmount;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!entry) return;
    if (!reason.trim()) {
      setError("Please enter why you are reversing this entry.");
      return;
    }
    setError(null);
    try {
      await reverseMutation.mutateAsync({
        entryId: entry.id,
        reason: reason.trim(),
      });
      setReason("");
      onClose();
      onReversed?.();
    } catch (err) {
      setError(
        err instanceof WebApiError
          ? err.message
          : "Could not reverse entry. Please check your connection and try again.",
      );
    }
  }

  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!reverseMutation.isPending) {
          setError(null);
          onClose();
        }
      }}
      title="Reverse this entry"
      description="Reversing keeps your book honest — the original stays struck through with a reversal row."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="divide-y divide-line rounded-[var(--radius-md)] border border-line bg-surface">
          <div className="flex items-center justify-between px-4 py-3 text-[14px]">
            <span className="text-ink-secondary">Original entry</span>
            <span className="font-bold tabular-nums text-ink">
              {isCredit ? "+ " : "− "}
              {formatGhs(absAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between px-4 py-3 text-[14px]">
            <span className="text-ink-secondary">{customerName} now</span>
            <span className="font-semibold tabular-nums text-ink">
              {formatGhs(currentBalancePesewas)}
            </span>
          </div>
          <div className="flex items-center justify-between px-4 py-3 text-[15px]">
            <span className="font-bold text-ink">After reversal</span>
            <span className="font-extrabold tabular-nums text-ink-brand">
              {formatGhs(projectedBalance)}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label
            htmlFor="reverse-reason"
            className="text-[14px] font-semibold text-ink"
          >
            Why are you reversing this? *
          </label>
          <input
            id="reverse-reason"
            type="text"
            required
            placeholder="e.g. Wrong amount typed"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="min-h-[48px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px] text-ink outline-none focus:border-brand"
          />
          <div className="flex flex-wrap gap-1.5">
            {QUICK_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className="rounded-full border border-line bg-surface px-3 py-1 text-[12px] font-semibold text-ink-secondary hover:bg-subtle hover:text-ink"
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-3.5 py-2.5 text-[13px] font-medium text-[#B8342A]"
          >
            {error}
          </p>
        )}

        <div className="flex flex-col gap-2 pt-1">
          <Button
            type="submit"
            variant="danger"
            size="large"
            fullWidth
            loading={reverseMutation.isPending}
          >
            <Icon name="arrow-left" size={18} />
            <span>Confirm reversal</span>
          </Button>
          <Button
            variant="ghost"
            size="medium"
            fullWidth
            disabled={reverseMutation.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
