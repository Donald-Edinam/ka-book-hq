"use client";

import { formatGhs } from "@ka-book/shared";
import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import {
  usePortalOverview,
  type PortalOverviewResponse,
} from "@/hooks/usePortal";
import { OrderCreditSheet } from "./OrderCreditSheet";
import { PayMomoSheet } from "./PayMomoSheet";

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GH", {
    day: "numeric",
    month: "short",
  });
}

export function PortalClient({
  token,
  initialData,
}: {
  token: string;
  initialData: PortalOverviewResponse | null;
}) {
  const { data, isLoading, error } = usePortalOverview(token, initialData);
  const [actionPass, setActionPass] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);

  if (isLoading && !data) {
    return (
      <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-6">
        <div className="h-14 animate-pulse rounded-[var(--radius-md)] bg-surface" />
        <div className="h-44 animate-pulse rounded-[22px] bg-brand-strong/80" />
        <div className="h-56 animate-pulse rounded-[var(--radius-lg)] bg-surface" />
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-danger-subtle text-[#B8342A]">
          <Icon name="x" size={28} />
        </span>
        <h1 className="type-h2 text-ink">This link is no longer active</h1>
        <p className="text-[15px] text-ink-secondary">
          Ask your shop owner to send you a fresh Ka Book SMS link.
        </p>
      </main>
    );
  }

  const { shop, customer, recentEntries } = data;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-5 px-4 pb-10 pt-5">
      {/* Shop bar */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar name={shop.name || "Shop"} size="small" tone="gold" />
          <div>
            <p className="text-[16px] font-bold leading-tight text-ink">
              {shop.name || "Ka Book Shop"}
            </p>
            {shop.area && (
              <p className="text-[12px] font-medium text-ink-secondary">
                {shop.area}
              </p>
            )}
          </div>
        </div>
        <Avatar
          name={customer.firstName}
          size="small"
          tone={customer.balancePesewas > 0 ? "clay" : "green"}
        />
      </header>

      <h1 className="text-[22px] font-bold text-ink">
        Hello {customer.firstName}
      </h1>

      {/* Balance card */}
      <section className="rounded-[22px] bg-brand-strong p-5 text-[#FFFAF0] shadow-md">
        <p className="text-[13px] opacity-85">
          You owe {shop.name || "this shop"}
        </p>
        <p className="mt-1 text-[38px] font-extrabold leading-tight tracking-[-0.02em] tabular-nums">
          {formatGhs(customer.balancePesewas)}
        </p>

        {customer.oldestUnpaid && customer.balancePesewas > 0 && (
          <div className="mt-3 flex items-center gap-2 rounded-[var(--radius-sm)] bg-accent-subtle px-3 py-2 text-warning">
            <Icon name="clock" size={14} className="shrink-0" />
            <span className="text-[12.5px] font-semibold">
              {formatGhs(customer.oldestUnpaid.amountPesewas)} of it is from{" "}
              {formatShortDate(customer.oldestUnpaid.createdAt)}
            </span>
          </div>
        )}
      </section>

      {/* Primary actions */}
      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          disabled={customer.balancePesewas <= 0}
          onClick={() => setPayOpen(true)}
          className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[var(--radius-md)] bg-accent px-6 text-[16px] font-bold text-on-accent shadow-sm transition-opacity hover:opacity-95 disabled:opacity-45"
        >
          <Icon name="wallet" size={18} />
          <span>Pay with MoMo</span>
        </button>

        <button
          type="button"
          onClick={() => setOrderOpen(true)}
          className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[var(--radius-md)] border-[1.5px] border-line-strong bg-surface-raised px-6 text-[16px] font-bold text-ink transition-colors hover:bg-subtle"
        >
          <Icon name="bag" size={18} />
          <span>Order on credit</span>
        </button>

        {customer.creditLeftPesewas !== null && (
          <p className="text-center text-[13px] font-medium text-ink-secondary">
            You can still take{" "}
            <strong className="text-ink">
              {formatGhs(customer.creditLeftPesewas)}
            </strong>{" "}
            on credit.
          </p>
        )}
      </div>

      {/* History ("Your book") */}
      <section aria-label="Your book" className="flex flex-col gap-2.5">
        <p className="type-overline text-ink-secondary">YOUR BOOK</p>
        {recentEntries.length === 0 ? (
          <div className="rounded-[var(--radius-lg)] border border-line bg-surface p-5 text-center text-[14px] text-ink-secondary">
            No entries recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-line overflow-hidden rounded-[var(--radius-lg)] border border-line bg-surface">
            {recentEntries.map((entry) => {
              const isCredit = entry.type === "CREDIT";
              const isReversal = entry.type === "REVERSAL";
              return (
                <div
                  key={entry.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold text-ink">
                      {isCredit
                        ? "Took goods"
                        : entry.type === "PAYMENT_MOMO"
                          ? "You paid by MoMo"
                          : entry.type === "PAYMENT_CASH"
                            ? "You paid cash"
                            : "Entry reversed"}
                    </p>
                    <p className="truncate text-[12px] text-ink-secondary">
                      {entry.note ? `${entry.note} · ` : ""}
                      {formatShortDate(entry.createdAt)}
                    </p>
                  </div>
                  <p
                    className={`shrink-0 text-[14px] font-bold tabular-nums ${
                      isReversal
                        ? "text-[#B8342A]"
                        : isCredit
                          ? "text-ink"
                          : "text-success"
                    }`}
                  >
                    {isCredit
                      ? `+ ${formatGhs(Math.abs(entry.amountPesewas))}`
                      : `− ${formatGhs(Math.abs(entry.amountPesewas))}`}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Help & Powered by */}
      <footer className="mt-auto flex flex-col gap-3 pt-2">
        {shop.phone && (
          <a
            href={`tel:${shop.phone}`}
            className="flex items-center gap-2.5 rounded-[var(--radius-md)] bg-subtle px-4 py-3 text-[13px] font-medium text-ink-secondary"
          >
            <Icon name="phone" size={16} className="shrink-0" />
            <span>Something wrong? Call the shop: {shop.phone}</span>
          </a>
        )}
        <div className="flex items-center justify-center gap-1.5 text-[12px] font-medium text-ink-tertiary">
          <img
            src="/images/landing/app-icon-small.svg"
            alt=""
            width={18}
            height={18}
            className="h-4.5 w-4.5"
          />
          <span>Powered by Ka Book</span>
        </div>
      </footer>

      <PayMomoSheet
        open={payOpen}
        onClose={() => setPayOpen(false)}
        token={token}
        shopName={shop.name || "this shop"}
        balancePesewas={customer.balancePesewas}
        actionPass={actionPass}
        onActionPassIssued={setActionPass}
      />

      <OrderCreditSheet
        open={orderOpen}
        onClose={() => setOrderOpen(false)}
        token={token}
        shopName={shop.name || "this shop"}
        creditLeftPesewas={customer.creditLeftPesewas}
        actionPass={actionPass}
        onActionPassIssued={setActionPass}
      />
    </main>
  );
}
