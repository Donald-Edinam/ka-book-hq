"use client";

import { useState } from "react";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";

const BASE_OWED = 120;
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "Del"];

export function AddCreditInteractiveMockup() {
  const [raw, setRaw] = useState("50.00");
  const [saved, setSaved] = useState(false);

  const parsed = Number.parseFloat(raw) || 0;
  const newTotal = (BASE_OWED + parsed).toFixed(2);

  function handleKey(key: string) {
    setSaved(false);
    if (key === "Del") {
      setRaw((prev) => (prev.length <= 1 ? "0" : prev.slice(0, -1)));
      return;
    }
    setRaw((prev) => {
      if (prev === "50.00" && key !== ".") return key;
      if (prev === "0" && key !== ".") return key;
      if (key === "." && prev.includes(".")) return prev;
      if (prev.length >= 6) return prev;
      return prev + key;
    });
  }

  return (
    <div
      aria-label="Interactive Ka Book Add Credit screen preview"
      className="w-[290px] rounded-[42px] bg-[#0A0F0D] p-[10px] shadow-lg transition-transform duration-300 hover:-translate-y-1"
    >
      <div className="relative overflow-hidden rounded-[32px] bg-[#787D75] pt-12">
        <span className="absolute left-4 top-2.5 text-[11px] font-semibold text-ink">
          9:41
        </span>
        <div className="rounded-t-[18px] bg-surface px-3.5 pb-4 pt-2">
          <div className="mx-auto h-1 w-8 rounded-full bg-line-strong" />

          <div className="mt-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setRaw("50.00");
                setSaved(false);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-ink-brand transition-opacity hover:opacity-75"
            >
              <Icon name="x" size={13} />
              Reset
            </button>
            <span className="rounded-full bg-subtle px-2.5 py-0.5 text-[10px] font-medium text-ink-secondary">
              Try tapping keys
            </span>
          </div>

          <div className="mt-3 flex items-center gap-2.5">
            <Avatar
              name="Kofi Mensah"
              size="small"
              tone="clay"
              className="h-8 w-8 shrink-0"
            />
            <div>
              <p className="text-[13px] font-semibold leading-tight text-ink">
                Kofi Mensah
              </p>
              <p className="text-[11px] font-medium text-ink-secondary">
                Owes GH₵ {BASE_OWED.toFixed(2)}
              </p>
            </div>
          </div>

          <p className="mt-3 text-[15px] font-bold text-ink">
            How much did Kofi take?
          </p>

          <div className="mt-2 flex items-center gap-1.5 rounded-md border-[1.5px] border-focus bg-surface px-3.5 py-2.5 transition-shadow focus-within:shadow-sm">
            <span className="text-[15px] font-bold text-ink-tertiary">GH₵</span>
            <span className="text-[24px] font-extrabold tabular-nums text-ink">
              {raw}
            </span>
            <span className="h-6 w-[2px] animate-pulse rounded-full bg-brand" />
          </div>

          <p
            aria-live="polite"
            className="mt-1.5 text-[11px] font-medium text-ink-secondary"
          >
            After this, Kofi will owe{" "}
            <strong className="font-bold tabular-nums text-ink">
              GH₵ {newTotal}
            </strong>
          </p>

          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handleKey(key)}
                className="flex h-10 items-center justify-center rounded-sm border border-line bg-surface text-[14px] font-bold text-ink transition-all duration-100 hover:bg-subtle active:scale-95 active:bg-brand-subtle"
              >
                {key === "Del" ? (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-ink-secondary">
                    <Icon name="arrow-left" size={12} />
                    Del
                  </span>
                ) : (
                  key
                )}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSaved(true)}
            className={`mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-md text-[12px] font-bold transition-all duration-200 active:scale-[0.97] ${
              saved
                ? "bg-brand-strong text-accent"
                : "bg-brand text-on-brand hover:opacity-95"
            }`}
          >
            {saved ? (
              <>
                <Icon name="check" size={14} />
                <span>Saved! SMS receipt sent</span>
              </>
            ) : (
              <span>Next</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
