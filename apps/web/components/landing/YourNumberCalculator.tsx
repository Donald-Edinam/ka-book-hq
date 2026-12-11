"use client";

import Link from "next/link";
import { useState } from "react";

export function YourNumberCalculator() {
  const [customers, setCustomers] = useState(38);
  const [averageOwed, setAverageOwed] = useState(64);

  const total = customers * averageOwed;
  const formattedTotal = total.toLocaleString("en-GH");

  return (
    <section
      aria-labelledby="your-number-heading"
      className="bg-canvas px-5 py-14 sm:px-8 md:px-12 lg:px-16 lg:py-20"
    >
      <div
        data-gsap="calc-card"
        className="mx-auto w-full max-w-[1200px] rounded-[28px] border border-line bg-surface p-6 shadow-sm will-change-transform sm:p-10 lg:p-12"
      >
        <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto] lg:gap-12">
          {/* Left: Interactive sliders */}
          <div className="flex flex-col gap-6">
            <div>
              <p className="type-overline text-ink-brand">YOUR NUMBER</p>
              <h2
                id="your-number-heading"
                className="mt-2 text-[24px] font-extrabold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]"
              >
                How much is sitting in your paper book right now?
              </h2>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              {/* Customers slider */}
              <div className="rounded-lg border border-line bg-canvas/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="calc-customers"
                    className="text-[14px] font-semibold text-ink-secondary"
                  >
                    Customers who owe you
                  </label>
                  <span className="text-[20px] font-extrabold tabular-nums text-ink">
                    {customers}
                  </span>
                </div>
                <input
                  id="calc-customers"
                  type="range"
                  min={5}
                  max={200}
                  step={1}
                  value={customers}
                  onChange={(e) => setCustomers(Number(e.target.value))}
                  className="mt-3 h-2 w-full cursor-pointer accent-[#1F6B4A]"
                />
                <div className="mt-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomers((v) => Math.max(5, v - 5))}
                    className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-md border border-line bg-surface px-3 text-[14px] font-bold text-ink hover:bg-subtle"
                    aria-label="Decrease customers by 5"
                  >
                    −5
                  </button>
                  <span className="text-[12px] font-medium text-ink-secondary">
                    Slide or tap
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomers((v) => Math.min(200, v + 5))}
                    className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-md border border-line bg-surface px-3 text-[14px] font-bold text-ink hover:bg-subtle"
                    aria-label="Increase customers by 5"
                  >
                    +5
                  </button>
                </div>
              </div>

              {/* Average owed slider */}
              <div className="rounded-lg border border-line bg-canvas/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="calc-average"
                    className="text-[14px] font-semibold text-ink-secondary"
                  >
                    They owe on average
                  </label>
                  <span className="text-[20px] font-extrabold tabular-nums text-ink">
                    GH₵ {averageOwed}
                  </span>
                </div>
                <input
                  id="calc-average"
                  type="range"
                  min={10}
                  max={500}
                  step={2}
                  value={averageOwed}
                  onChange={(e) => setAverageOwed(Number(e.target.value))}
                  className="mt-3 h-2 w-full cursor-pointer accent-[#1F6B4A]"
                />
                <div className="mt-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setAverageOwed((v) => Math.max(10, v - 10))}
                    className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-md border border-line bg-surface px-3 text-[14px] font-bold text-ink hover:bg-subtle"
                    aria-label="Decrease average amount by 10 cedis"
                  >
                    −10
                  </button>
                  <span className="text-[12px] font-medium text-ink-secondary">
                    In Ghana cedis
                  </span>
                  <button
                    type="button"
                    onClick={() => setAverageOwed((v) => Math.min(500, v + 10))}
                    className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-md border border-line bg-surface px-3 text-[14px] font-bold text-ink hover:bg-subtle"
                    aria-label="Increase average amount by 10 cedis"
                  >
                    +10
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Live result */}
          <div className="flex flex-col items-start justify-center rounded-[22px] bg-brand-strong p-6 text-on-brand sm:p-8 lg:w-[380px]">
            <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-accent">
              ALREADY YOURS
            </p>
            <p
              aria-live="polite"
              className="mt-2 text-[40px] font-extrabold leading-[1.08] tracking-[-0.025em] tabular-nums text-[#FFFAF0] sm:text-[46px]"
            >
              GH₵ {formattedTotal}
            </p>
            <p className="mt-2 text-[16px] font-semibold text-[#FFFAF0]">
              is already yours.
            </p>
            <p className="mt-1 text-[14px] text-[#FFFAF0]/75">
              Ka Book helps it come home — without chasing anyone or losing a
              page.
            </p>
            <Link
              href="/onboarding"
              className="mt-6 inline-flex h-[48px] w-full items-center justify-center rounded-md bg-accent px-5 text-[15px] font-bold text-on-accent transition-opacity hover:opacity-95"
            >
              Start your book, it’s free
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
