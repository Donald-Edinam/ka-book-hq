"use client";

import { formatGhs } from "@ka-book/shared";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";

export interface EntryCheckSheetProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  submitting: boolean;
  mode: "CREDIT" | "PAYMENT_CASH";
  customerName: string;
  customerPhone: string;
  currentBalancePesewas: number;
  amountPesewas: number;
  note: string;
}

export function EntryCheckSheet({
  open,
  onClose,
  onConfirm,
  submitting,
  mode,
  customerName,
  customerPhone,
  currentBalancePesewas,
  amountPesewas,
  note,
}: EntryCheckSheetProps) {
  const isCredit = mode === "CREDIT";
  const projectedBalancePesewas = isCredit
    ? currentBalancePesewas + amountPesewas
    : Math.max(0, currentBalancePesewas - amountPesewas);

  return (
    <Sheet
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={isCredit ? "Check credit entry" : "Check cash payment"}
      description={
        isCredit
          ? "Check the amount before adding it to the book."
          : "Check the cash amount before marking it paid."
      }
    >
      <div className="flex flex-col gap-4">
        {/* Highlighted summary card */}
        <div className="rounded-[var(--radius-lg)] bg-brand-strong p-5 text-center text-[#FFFAF0]">
          <p className="text-[12px] font-bold tracking-[0.06em] text-accent uppercase">
            {isCredit ? "ADDING TO CREDIT" : "CASH RECEIVED"}
          </p>
          <p className="mt-1 text-[34px] font-extrabold leading-tight tracking-[-0.02em] tabular-nums">
            {isCredit ? "+ " : "− "}
            {formatGhs(amountPesewas)}
          </p>
          <p className="mt-1 text-[15px] font-semibold text-[#FFFAF0]/90">
            {customerName}
          </p>
          <p className="text-[13px] text-[#FFFAF0]/70">{customerPhone}</p>
        </div>

        {/* Balance breakdown */}
        <div className="divide-y divide-line rounded-[var(--radius-md)] border border-line bg-surface">
          <div className="flex items-center justify-between px-4 py-3 text-[14px]">
            <span className="text-ink-secondary">Owes right now</span>
            <span className="font-semibold tabular-nums text-ink">
              {formatGhs(currentBalancePesewas)}
            </span>
          </div>
          {note.trim() ? (
            <div className="flex items-start justify-between gap-4 px-4 py-3 text-[14px]">
              <span className="shrink-0 text-ink-secondary">Note</span>
              <span className="text-right font-medium text-ink">
                {note.trim()}
              </span>
            </div>
          ) : null}
          <div className="flex items-center justify-between px-4 py-3 text-[15px]">
            <span className="font-bold text-ink">New balance</span>
            <span className="text-[17px] font-extrabold tabular-nums text-ink-brand">
              {formatGhs(projectedBalancePesewas)}
            </span>
          </div>
        </div>

        {!isCredit && (
          <p className="rounded-[var(--radius-md)] bg-subtle px-3.5 py-2.5 text-[13px] text-ink-secondary">
            Recording <strong>cash</strong> received at the shop. MoMo payments
            arrive automatically — no need to enter them here.
          </p>
        )}

        <div className="flex flex-col gap-2.5 pt-1">
          <Button
            variant={isCredit ? "primary" : "accent"}
            size="large"
            fullWidth
            loading={submitting}
            disabled={submitting}
            onClick={onConfirm}
          >
            <Icon name="check" size={20} />
            <span>{isCredit ? "Save credit" : "Save cash payment"}</span>
          </Button>
          <Button
            variant="ghost"
            size="medium"
            fullWidth
            disabled={submitting}
            onClick={onClose}
          >
            Change amount
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
