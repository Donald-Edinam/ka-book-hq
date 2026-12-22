"use client";

import { formatGhs, smartFilter } from "@ka-book/shared";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AmountField } from "@/components/AmountField";
import { Avatar } from "@/components/Avatar";
import { Button } from "@/components/Button";
import { EntryCheckSheet } from "@/components/EntryCheckSheet";
import { Icon } from "@/components/Icon";
import { Keypad } from "@/components/Keypad";
import {
  useCustomers,
  useRecordLedgerEntry,
  type ApiCustomerSummary,
} from "@/hooks/useCustomers";
import { WebApiError } from "@/lib/api/axios";

const QUICK_NOTES = [
  "Rice",
  "Cooking oil",
  "Sugar",
  "Bread & eggs",
  "Milk",
  "Soap",
];

export interface LedgerEntryFlowProps {
  mode: "CREDIT" | "PAYMENT_CASH";
}

export function LedgerEntryFlow({ mode }: LedgerEntryFlowProps) {
  const isCredit = mode === "CREDIT";
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCustomerId = searchParams.get("customerId");

  const {
    data: customers = [],
    isLoading: loadingCustomers,
    error: customersError,
  } = useCustomers();
  const recordEntry = useRecordLedgerEntry();

  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<ApiCustomerSummary | null>(null);
  const [rawAmount, setRawAmount] = useState("");
  const [pesewas, setPesewas] = useState(0);
  const [note, setNote] = useState("");
  const [checkOpen, setCheckOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState<{
    offline: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (customersError instanceof WebApiError && customersError.status === 401) {
      router.replace("/unlock");
    }
  }, [customersError, router]);

  useEffect(() => {
    if (!initialCustomerId || selected) return;
    const match = customers.find((c) => c.id === initialCustomerId);
    if (match) setSelected(match);
  }, [initialCustomerId, customers, selected]);

  const filteredCustomers = useMemo(() => {
    const sorted = [...customers].sort(
      (a, b) => b.balancePesewas - a.balancePesewas,
    );
    if (!search.trim()) return sorted;
    return smartFilter(sorted, search, (c) => ({
      primary: c.name,
      phones: [c.phone],
      secondary: [
        c.status?.replace("_", " "),
        (c.balancePesewas / 100).toFixed(2),
      ],
    }));
  }, [customers, search]);

  const projectedBalancePesewas = useMemo(() => {
    if (!selected) return 0;
    return isCredit
      ? selected.balancePesewas + pesewas
      : Math.max(0, selected.balancePesewas - pesewas);
  }, [selected, isCredit, pesewas]);

  async function handleConfirmSave() {
    if (!selected || pesewas <= 0 || recordEntry.isPending) return;

    const result = await recordEntry.mutateAsync({
      customerId: selected.id,
      mode,
      amountPesewas: pesewas,
      projectedBalancePesewas,
      note: note.trim() || null,
    });

    setCheckOpen(false);
    setSavedNotice({
      offline: result.offline,
      message: result.offline
        ? "No network. Saved on this phone, will send when you are back online."
        : isCredit
          ? `Added ${formatGhs(pesewas)} to ${selected.name}’s book.`
          : `Recorded ${formatGhs(pesewas)} cash from ${selected.name}.`,
    });
  }

  /* ── Success screen after save ── */
  if (savedNotice) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-col gap-5 px-4 py-10">
        <div className="flex flex-col items-center rounded-[24px] bg-brand-strong px-6 py-8 text-center text-[#FFFAF0] shadow-md">
          <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-accent text-on-accent">
            <Icon name={savedNotice.offline ? "clock" : "check"} size={32} />
          </span>
          <h1 className="mt-4 text-[24px] font-extrabold leading-tight">
            {savedNotice.offline ? "Saved on this phone" : "Saved to your book"}
          </h1>
          <p className="mt-2 text-[15px] text-[#FFFAF0]/85">
            {savedNotice.message}
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <Button
            variant="primary"
            size="large"
            fullWidth
            onClick={() => router.replace("/home")}
          >
            Back to Customers
          </Button>
          <Button
            variant="secondary"
            size="medium"
            fullWidth
            onClick={() => {
              setSavedNotice(null);
              setSelected(null);
              setRawAmount("");
              setPesewas(0);
              setNote("");
            }}
          >
            {isCredit ? "Add another credit" : "Record another cash payment"}
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-5 px-4 py-5">
      {/* Top header */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            if (selected && !initialCustomerId) {
              setSelected(null);
            } else {
              router.back();
            }
          }}
          className="inline-flex h-11 items-center gap-1.5 rounded-md px-2 text-[14px] font-semibold text-ink hover:bg-subtle"
        >
          <Icon name="arrow-left" size={18} />
          <span>
            {selected && !initialCustomerId ? "Change customer" : "Back"}
          </span>
        </button>

        <span className="rounded-full bg-subtle px-3 py-1 text-[12px] font-bold text-ink-secondary">
          {selected ? "Step 2 of 2" : "Step 1 of 2"}
        </span>
      </div>

      {/* Step 1: Select Customer */}
      {!selected ? (
        <div className="flex flex-col gap-4">
          <div>
            <p className="type-overline text-ink-brand">
              {isCredit ? "ADD CREDIT" : "GOT PAID (CASH)"}
            </p>
            <h1 className="type-h1 mt-1 text-ink">
              {isCredit ? "Who took goods?" : "Who paid you cash?"}
            </h1>
            {!isCredit && (
              <p className="mt-1 text-[14px] text-ink-secondary">
                MoMo payments arrive automatically. Use this for cash at the
                shop.
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-line-strong bg-surface px-3.5 py-2.5 focus-within:border-brand">
            <Icon
              name="search"
              size={18}
              className="shrink-0 text-ink-secondary"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name or phone..."
              className="min-h-[28px] w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-tertiary"
            />
          </div>

          {loadingCustomers ? (
            <div className="flex flex-col gap-2">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-[var(--radius-md)] border border-line bg-surface/70"
                />
              ))}
            </div>
          ) : filteredCustomers.length === 0 ? (
            <div className="rounded-[var(--radius-lg)] border border-line bg-surface p-6 text-center">
              <p className="text-[15px] font-semibold text-ink">
                No customers found
              </p>
              <p className="mt-1 text-[14px] text-ink-secondary">
                Add a customer from your Customers home screen first.
              </p>
              <Link
                href="/home"
                className="mt-4 inline-flex h-11 items-center justify-center rounded-md bg-brand px-5 text-[14px] font-bold text-on-brand"
              >
                Go to Customers
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {filteredCustomers.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelected(c)}
                  className="flex min-h-[64px] w-full items-center gap-3 rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3 text-left transition-colors hover:bg-subtle/60 active:scale-[0.99]"
                >
                  <Avatar
                    name={c.name}
                    size="small"
                    tone={c.balancePesewas > 0 ? "gold" : "green"}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold text-ink">
                      {c.name}
                    </p>
                    <p className="truncate text-[13px] text-ink-secondary">
                      {c.phone}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[14px] font-extrabold tabular-nums text-ink">
                      {formatGhs(c.balancePesewas)}
                    </p>
                    <p className="text-[11px] text-ink-secondary">Owes</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Step 2: Enter Amount via Keypad + Optional Note */
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3 rounded-[var(--radius-md)] border border-line bg-surface px-3.5 py-2.5">
            <Avatar
              name={selected.name}
              size="small"
              tone={selected.balancePesewas > 0 ? "clay" : "green"}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold text-ink">
                {selected.name}
              </p>
              <p className="text-[13px] text-ink-secondary">
                Owes {formatGhs(selected.balancePesewas)}
              </p>
            </div>
          </div>

          <h1 className="type-h2 text-ink">
            {isCredit
              ? `How much did ${selected.name.split(" ")[0]} take?`
              : `How much cash did ${selected.name.split(" ")[0]} pay?`}
          </h1>

          <AmountField
            pesewas={pesewas}
            rawInput={rawAmount}
            label={isCredit ? "Credit amount" : "Cash amount"}
            tone={isCredit ? "default" : "brand"}
            helperText={
              pesewas > 0
                ? `After this, ${selected.name.split(" ")[0]} will owe ${formatGhs(
                    projectedBalancePesewas,
                  )}`
                : isCredit
                  ? "Tap the numbers below"
                  : "MoMo payments arrive automatically"
            }
          />

          <div className="flex flex-col gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isCredit
                  ? "What did they take? (optional, e.g. Rice ×2)"
                  : "Optional note (e.g. Paid at counter)"
              }
              aria-label="Optional note"
              className="min-h-[46px] rounded-[var(--radius-md)] border border-line-strong bg-surface px-3.5 text-[14px] text-ink outline-none focus:border-brand"
            />
            {isCredit && (
              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                {QUICK_NOTES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() =>
                      setNote((prev) =>
                        prev.trim() ? `${prev.trim()}, ${item}` : item,
                      )
                    }
                    className="shrink-0 rounded-full border border-line bg-surface px-3 py-1 text-[12px] font-semibold text-ink-secondary hover:bg-subtle hover:text-ink"
                  >
                    + {item}
                  </button>
                ))}
              </div>
            )}
          </div>

          <Keypad
            value={rawAmount}
            onChange={(nextRaw, nextPesewas) => {
              setRawAmount(nextRaw);
              setPesewas(nextPesewas);
            }}
          />

          <Button
            variant={isCredit ? "primary" : "accent"}
            size="large"
            fullWidth
            disabled={pesewas <= 0}
            onClick={() => setCheckOpen(true)}
          >
            Check & save
          </Button>
        </div>
      )}

      {selected && (
        <EntryCheckSheet
          open={checkOpen}
          onClose={() => setCheckOpen(false)}
          onConfirm={() => void handleConfirmSave()}
          submitting={recordEntry.isPending}
          mode={mode}
          customerName={selected.name}
          customerPhone={selected.phone}
          currentBalancePesewas={selected.balancePesewas}
          amountPesewas={pesewas}
          note={note}
        />
      )}
    </main>
  );
}
