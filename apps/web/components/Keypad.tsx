"use client";

import { Icon } from "./Icon";

export type KeypadKey =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | "."
  | "backspace";

/**
 * Converts a keypad decimal string (e.g. "12.50", "12.5", "0.05") into exact
 * integer pesewas without floating-point arithmetic.
 */
export function parseKeypadInputToPesewas(raw: string): number {
  const cleaned = raw.trim();
  if (!cleaned || cleaned === ".") return 0;
  const [wholePart = "0", fracPart = ""] = cleaned.split(".");
  const wholeDigits = wholePart.replace(/\D/g, "") || "0";
  const fracDigits = fracPart.replace(/\D/g, "").slice(0, 2).padEnd(2, "0");
  return Number.parseInt(wholeDigits, 10) * 100 + Number.parseInt(fracDigits, 10);
}

/**
 * Pure reducer for keypad presses (max 2 decimal places, max whole digits guard).
 */
export function applyKeypadKey(
  current: string,
  key: KeypadKey,
  maxWholeDigits = 7,
): string {
  if (key === "backspace") {
    return current.slice(0, -1);
  }

  if (key === ".") {
    if (current.includes(".")) return current;
    return current === "" ? "0." : `${current}.`;
  }

  const [wholePart = "", fracPart] = current.split(".");
  if (fracPart !== undefined) {
    if (fracPart.length >= 2) return current;
    return `${wholePart}.${fracPart}${key}`;
  }

  if (wholePart === "0") {
    return key;
  }

  if (wholePart.length >= maxWholeDigits) {
    return current;
  }

  return `${wholePart}${key}`;
}

export interface KeypadProps {
  value: string;
  onChange: (nextValue: string, pesewas: number) => void;
  allowDecimal?: boolean;
  maxWholeDigits?: number;
  disabled?: boolean;
  className?: string;
}

const ROWS: KeypadKey[][] = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  [".", "0", "backspace"],
];

export function Keypad({
  value,
  onChange,
  allowDecimal = true,
  maxWholeDigits = 7,
  disabled = false,
  className = "",
}: KeypadProps) {
  function handlePress(key: KeypadKey) {
    if (disabled) return;
    if (key === "." && !allowDecimal) return;
    const next = applyKeypadKey(value, key, maxWholeDigits);
    onChange(next, parseKeypadInputToPesewas(next));
  }

  return (
    <div
      role="group"
      aria-label="Amount keypad"
      className={["grid grid-cols-3 gap-2.5 select-none", className]
        .filter(Boolean)
        .join(" ")}
    >
      {ROWS.flat().map((key) => {
        if (key === "." && !allowDecimal) {
          return <span key="empty-decimal" aria-hidden="true" />;
        }

        const isBackspace = key === "backspace";
        return (
          <button
            key={key}
            type="button"
            disabled={disabled}
            aria-label={isBackspace ? "Delete last digit" : key === "." ? "Decimal point" : key}
            onClick={() => handlePress(key)}
            className={[
              "flex min-h-[56px] min-w-[56px] items-center justify-center rounded-[var(--radius-md)]",
              "border border-line bg-surface text-[22px] font-bold text-ink shadow-sm",
              "touch-manipulation transition-colors duration-100",
              "hover:bg-subtle active:bg-subtle active:scale-[0.98]",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
              "disabled:cursor-not-allowed disabled:opacity-50",
            ].join(" ")}
          >
            {isBackspace ? <Icon name="backspace" size={24} /> : key}
          </button>
        );
      })}
    </div>
  );
}
