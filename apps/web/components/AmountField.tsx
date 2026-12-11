import { formatGhs } from "@ka-book/shared";

export interface AmountFieldProps {
  /** Amount in integer pesewas (GH₵ 1.00 = 100). */
  pesewas: number;
  /** Optional raw keypad string (preserves trailing "." or ".5" while typing). */
  rawInput?: string;
  label?: string;
  helperText?: string;
  errorText?: string;
  tone?: "default" | "brand" | "danger";
  className?: string;
}

function formatDisplay(pesewas: number, rawInput?: string): string {
  if (rawInput !== undefined && rawInput.includes(".")) {
    const [whole = "0", frac = ""] = rawInput.split(".");
    const wholeNum = Number.parseInt(whole || "0", 10);
    const formattedWhole = Number.isFinite(wholeNum)
      ? wholeNum.toLocaleString("en-GH")
      : "0";
    return `GH₵ ${formattedWhole}.${frac}`;
  }
  return formatGhs(pesewas);
}

const TONE_CLASSES = {
  default: "text-ink",
  brand: "text-ink-brand",
  danger: "text-danger",
} as const;

export function AmountField({
  pesewas,
  rawInput,
  label,
  helperText,
  errorText,
  tone = "default",
  className = "",
}: AmountFieldProps) {
  const display = formatDisplay(pesewas, rawInput);

  return (
    <div
      className={[
        "rounded-[var(--radius-lg)] border bg-surface px-5 py-4 text-center shadow-sm",
        errorText ? "border-line-danger" : "border-line",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {label ? (
        <p className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-ink-secondary">
          {label}
        </p>
      ) : null}
      <p
        aria-live="polite"
        className={[
          "tabular-nums font-extrabold tracking-tight",
          "text-[length:var(--type-amount-size)] leading-[var(--type-amount-line)]",
          errorText ? "text-danger" : TONE_CLASSES[tone],
        ].join(" ")}
      >
        {display}
      </p>
      {errorText ? (
        <p role="alert" className="mt-1.5 text-[13px] font-semibold text-danger">
          {errorText}
        </p>
      ) : helperText ? (
        <p className="mt-1.5 text-[13px] font-medium text-ink-secondary">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
