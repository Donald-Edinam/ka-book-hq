export const DEFAULT_CURRENCY = "GHS";
export const PESEWAS_PER_CEDI = 100;

/**
 * Ensures a monetary value is a safe integer number of pesewas.
 * Throws RangeError on floats, NaN, or Infinity to prevent balance drift.
 */
export function assertIntegerPesewas(
  value: number,
  label: string = "amount",
): number {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(
      `${label} must be a safe integer number of pesewas; received ${String(value)}`,
    );
  }
  return value;
}

/**
 * Converts a cedi amount (string or number, e.g. "12.50" or 12.5) into integer pesewas.
 * String parsing avoids binary floating-point rounding errors.
 */
export function toPesewas(cedis: number | string): number {
  if (typeof cedis === "string") {
    const trimmed = cedis.trim().replace(/,/g, "");
    const match = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
    if (!match) {
      throw new RangeError(`Invalid cedi amount: "${cedis}"`);
    }
    const sign = match[1] ? -1 : 1;
    const whole = Number.parseInt(match[2], 10);
    const frac = Number.parseInt((match[3] ?? "").padEnd(2, "0"), 10);
    return assertIntegerPesewas(sign * (whole * PESEWAS_PER_CEDI + frac));
  }

  if (!Number.isFinite(cedis)) {
    throw new RangeError(`Invalid cedi amount: ${String(cedis)}`);
  }
  return assertIntegerPesewas(Math.round(cedis * PESEWAS_PER_CEDI));
}

/** Converts integer pesewas into major cedi units (for display calculations only). */
export function fromPesewas(pesewas: number): number {
  assertIntegerPesewas(pesewas, "pesewas");
  return pesewas / PESEWAS_PER_CEDI;
}

/**
 * Formats integer pesewas deterministically as "GH₵ 1,234.50" (or "-GH₵ 1,234.50").
 * Rejects non-integer inputs to uphold the integer-pesewas invariant.
 */
export function formatGhs(pesewas: number): string {
  assertIntegerPesewas(pesewas, "pesewas");
  const isNegative = pesewas < 0;
  const absPesewas = Math.abs(pesewas);
  const whole = Math.floor(absPesewas / PESEWAS_PER_CEDI);
  const frac = String(absPesewas % PESEWAS_PER_CEDI).padStart(2, "0");
  const formattedWhole = whole.toLocaleString("en-US");
  return `${isNegative ? "-" : ""}GH₵ ${formattedWhole}.${frac}`;
}

/** Backward-compatible aliases */
export const toMinorUnits = toPesewas;
export const toMajorUnits = fromPesewas;
export function formatMoney(
  pesewas: number,
  currency: string = DEFAULT_CURRENCY,
): string {
  if (currency === DEFAULT_CURRENCY) {
    return formatGhs(pesewas);
  }
  assertIntegerPesewas(pesewas, "pesewas");
  return new Intl.NumberFormat("en-GH", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(fromPesewas(pesewas));
}
