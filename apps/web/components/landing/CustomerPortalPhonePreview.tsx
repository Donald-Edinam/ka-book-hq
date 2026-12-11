"use client";

import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";

const INITIAL_BALANCE = 385.5;
const INITIAL_HEADROOM = 114.5;

const PORTAL_HISTORY = [
  {
    emoji: "🛒",
    bg: "bg-subtle",
    title: "Took goods",
    sub: "Sugar, Milk · 20 Nov",
    amount: "+ GH₵ 32.00",
    amountColor: "text-ink",
  },
  {
    emoji: "🛒",
    bg: "bg-subtle",
    title: "Took goods",
    sub: "Rice ×2, Cooking oil · 3 Nov",
    amount: "+ GH₵ 120.00",
    amountColor: "text-ink",
  },
  {
    emoji: "💵",
    bg: "bg-brand-subtle",
    title: "You paid by MoMo",
    sub: "17 Oct",
    amount: "− GH₵ 100.00",
    amountColor: "text-success",
  },
  {
    emoji: "🛒",
    bg: "bg-subtle",
    title: "Took goods",
    sub: "Bread, Eggs, Toffee · 9 Oct",
    amount: "+ GH₵ 48.50",
    amountColor: "text-ink",
  },
];

export function CustomerPortalPhonePreview() {
  const [paidAmount, setPaidAmount] = useState(0);
  const [ordered, setOrdered] = useState(false);

  const balance = Math.max(0, INITIAL_BALANCE - paidAmount);
  const headroom = INITIAL_HEADROOM + paidAmount;

  return (
    <div
      data-gsap="customers-phone"
      aria-label="Interactive customer portal preview for Ama Provisions"
      className="mx-auto w-full max-w-[312px] rounded-[46px] bg-[#121A14] p-2.5 shadow-lg transition-transform duration-300 will-change-transform hover:-translate-y-1"
    >
      <div className="relative h-[590px] overflow-hidden rounded-[37px] bg-canvas">
        {/* Status bar */}
        <div className="flex items-center justify-between px-5 py-2 text-[11px] font-semibold text-ink">
          <span>9:41</span>
          <span className="h-1.5 w-10 rounded-full bg-ink/15" />
        </div>

        {/* Browser address bar */}
        <div className="px-3.5 pb-1.5">
          <div className="rounded-sm bg-subtle px-3 py-1 text-center text-[10.5px] font-medium text-ink-secondary">
            kabook.app/ama-provisions
          </div>
        </div>

        {/* Shop bar */}
        <div className="flex items-center gap-2 px-3.5 py-1.5">
          <Avatar
            name="Ama Provisions"
            size="small"
            tone="gold"
            className="h-8 w-8 shrink-0 text-[11px]"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold leading-4 text-ink">
              Ama Provisions
            </p>
            <p className="text-[10.5px] font-medium text-ink-secondary">
              Madina, Accra
            </p>
          </div>
          <Avatar
            name="Ama Serwaa"
            size="small"
            tone="clay"
            className="h-7 w-7 shrink-0 text-[10.5px]"
          />
        </div>

        {/* Portal body */}
        <div className="mt-1 flex flex-col gap-3 px-3.5">
          <div className="flex items-center justify-between">
            <p className="text-[16px] font-bold text-ink">Hello Ama</p>
            {(paidAmount > 0 || ordered) && (
              <button
                type="button"
                onClick={() => {
                  setPaidAmount(0);
                  setOrdered(false);
                }}
                className="text-[10.5px] font-semibold text-ink-brand hover:underline"
              >
                Reset demo
              </button>
            )}
          </div>

          {/* Balance card */}
          <div className="rounded-lg bg-brand-strong p-3.5 text-on-brand transition-all duration-300">
            <p className="text-[11px] opacity-85">You owe Ama Provisions</p>
            <p
              aria-live="polite"
              className="mt-0.5 text-[25px] font-extrabold leading-tight tracking-[-0.02em] tabular-nums transition-all duration-300"
            >
              GH₵ {balance.toFixed(2)}
            </p>
            <div className="mt-2 flex items-center gap-1.5 rounded-sm bg-accent-subtle px-2.5 py-1 text-warning">
              <Icon name={paidAmount > 0 ? "check" : "clock"} size={12} className="shrink-0" />
              <span className="text-[10.5px] font-semibold">
                {paidAmount > 0
                  ? `GH₵ ${paidAmount.toFixed(2)} paid by MoMo just now`
                  : "GH₵ 120.00 of it is from 3 Nov"}
              </span>
            </div>
          </div>

          {/* Interactive Action buttons */}
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setPaidAmount((prev) => Math.min(INITIAL_BALANCE, prev + 50))}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-accent text-[12.5px] font-bold text-on-accent transition-all duration-150 hover:brightness-95 active:scale-[0.97]"
            >
              <Icon name="wallet" size={14} />
              <span>{paidAmount > 0 ? "Pay another GH₵ 50" : "Pay with MoMo"}</span>
            </button>
            <button
              type="button"
              onClick={() => setOrdered((v) => !v)}
              className={`flex h-10 w-full items-center justify-center gap-2 rounded-md border-[1.5px] text-[12.5px] font-bold transition-all duration-150 active:scale-[0.97] ${
                ordered
                  ? "border-brand bg-brand-subtle text-ink-brand"
                  : "border-line-strong bg-surface-raised text-ink hover:bg-subtle"
              }`}
            >
              <Icon name={ordered ? "check" : "bag"} size={14} />
              <span>{ordered ? "Order sent to shop!" : "Order on credit"}</span>
            </button>
            <p className="text-center text-[10.5px] font-medium text-ink-secondary">
              You can still take GH₵ {headroom.toFixed(2)} on credit.
            </p>
          </div>

          {/* History list */}
          <div>
            <p className="text-[9.5px] font-bold tracking-[0.06em] text-ink-secondary uppercase">
              YOUR BOOK
            </p>
            <div className="mt-1.5 overflow-hidden rounded-md border border-line bg-surface">
              {paidAmount > 0 && (
                <div className="flex items-center gap-2 border-b border-line bg-brand-subtle/60 px-2.5 py-2">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-subtle text-[13px]"
                  >
                    💵
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-semibold text-ink">
                      You paid by MoMo
                    </p>
                    <p className="truncate text-[10px] font-medium text-ink-secondary">
                      Just now
                    </p>
                  </div>
                  <span className="shrink-0 text-[11.5px] font-bold tabular-nums text-success">
                    − GH₵ {paidAmount.toFixed(2)}
                  </span>
                </div>
              )}
              {PORTAL_HISTORY.map((row, idx) => (
                <div
                  key={`${row.title}-${idx}`}
                  className={`flex items-center gap-2 px-2.5 py-2 transition-colors hover:bg-subtle/40 ${
                    idx > 0 ? "border-t border-line" : ""
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] ${row.bg}`}
                  >
                    {row.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11.5px] font-semibold text-ink">
                      {row.title}
                    </p>
                    <p className="truncate text-[10px] font-medium text-ink-secondary">
                      {row.sub}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-[11.5px] font-bold tabular-nums ${row.amountColor}`}
                  >
                    {row.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Subtle bottom viewport fade */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-canvas via-canvas/75 to-transparent"
        />
      </div>
    </div>
  );
}
