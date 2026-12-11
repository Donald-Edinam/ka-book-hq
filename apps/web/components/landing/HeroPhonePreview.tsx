"use client";

import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";

const MINI_CUSTOMERS = [
  {
    name: "Ama Serwaa",
    tone: "clay" as const,
    status: "Overdue",
    statusStyle: "bg-danger-subtle text-[#B8342A]",
    amount: "GH₵ 385.50",
    amountStyle: "text-[#B8342A]",
  },
  {
    name: "Kwame Asante",
    tone: "green" as const,
    status: "Overdue",
    statusStyle: "bg-danger-subtle text-[#B8342A]",
    amount: "GH₵ 212.00",
    amountStyle: "text-[#B8342A]",
  },
  {
    name: "Kofi Mensah",
    tone: "gold" as const,
    status: "Due soon",
    statusStyle: "bg-accent-subtle text-warning",
    amount: "GH₵ 120.00",
    amountStyle: "text-ink",
  },
  {
    name: "Akosua Darko",
    tone: "green" as const,
    status: "Due soon",
    statusStyle: "bg-accent-subtle text-warning",
    amount: "GH₵ 96.00",
    amountStyle: "text-ink",
  },
  {
    name: "Yaw Boateng",
    tone: "green" as const,
    status: "Paid",
    statusStyle: "bg-brand-subtle text-ink-brand",
    amount: "GH₵ 0.00",
    amountStyle: "text-ink",
  },
];

export function HeroPhonePreview() {
  const [remindedName, setRemindedName] = useState<string | null>(null);

  return (
    <div
      data-gsap="hero-phone"
      aria-label="Ka Book mobile app preview showing GH₵ 2,450.00 owed across 38 customers"
      className="relative z-10 w-[280px] -rotate-2 rounded-[42px] border border-white/15 bg-[#0A0F0D] p-[10px] shadow-[0_18px_44px_rgba(0,0,0,0.45)] transition-transform duration-500 ease-out will-change-transform hover:rotate-0 sm:absolute sm:right-2 sm:top-4 sm:-rotate-3 lg:right-0"
    >
      <div className="overflow-hidden rounded-[33px] bg-canvas px-3.5 pb-3.5 pt-3">
        {/* Status */}
        <div className="flex items-center justify-between text-[12px] font-semibold text-ink">
          <span>9:41</span>
          <span className="h-1.5 w-10 rounded-full bg-ink/15" />
        </div>

        <div className="mt-2 flex items-center justify-between">
          <p className="text-[18px] font-bold tracking-[-0.01em] text-ink">
            Customers
          </p>
          <span className="text-[10px] font-semibold text-ink-tertiary">
            Tap a row
          </span>
        </div>

        {/* Owed summary card */}
        <div className="mt-2.5 rounded-lg bg-brand-strong px-3.5 py-3 text-on-brand transition-transform duration-200 hover:scale-[1.01]">
          <p className="text-[12px] font-medium opacity-75">Owed to you</p>
          <p className="mt-0.5 text-[20px] font-extrabold tracking-[-0.02em] tabular-nums">
            GH₵ 2,450.00
          </p>
          <p className="mt-1 text-[12px] font-medium">
            <span>38 customers</span>
            <span className="ml-1.5 text-accent">· 6 overdue</span>
          </p>
        </div>

        {/* Interactive customer rows */}
        <div className="mt-3 overflow-hidden rounded-lg border border-line bg-surface">
          {MINI_CUSTOMERS.map((c, idx) => {
            const isReminded = remindedName === c.name;
            return (
              <button
                key={c.name}
                type="button"
                onClick={() =>
                  setRemindedName((prev) => (prev === c.name ? null : c.name))
                }
                className={`group flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors duration-150 hover:bg-subtle/60 active:scale-[0.99] ${
                  idx > 0 ? "border-t border-line" : ""
                } ${isReminded ? "bg-brand-subtle/70" : ""}`}
              >
                <Avatar
                  name={c.name}
                  size="small"
                  tone={c.tone}
                  className="h-8 w-8 shrink-0 transition-transform duration-200 group-hover:scale-105"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold leading-5 text-ink">
                    {c.name}
                  </p>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    {isReminded ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[10.5px] font-semibold leading-4 text-on-brand">
                        <Icon name="check" size={10} />
                        SMS queued
                      </span>
                    ) : (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4 ${c.statusStyle}`}
                      >
                        {c.status}
                      </span>
                    )}
                    <span
                      className={`text-[13px] font-bold tabular-nums ${c.amountStyle}`}
                    >
                      {c.amount}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
