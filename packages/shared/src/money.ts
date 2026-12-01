export const DEFAULT_CURRENCY = "GHS";

/** Convert major units (e.g. 12.50 GHS) to integer minor units (1250 pesewas). */
export function toMinorUnits(majorAmount: number): number {
  return Math.round(majorAmount * 100);
}

/** Convert integer minor units (1250 pesewas) to major units (12.5). */
export function toMajorUnits(minorAmount: number): number {
  return minorAmount / 100;
}

/** Format integer minor units as localized currency string. */
export function formatMoney(
  minorAmount: number,
  currency: string = DEFAULT_CURRENCY,
  locale: string = "en-GH",
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(toMajorUnits(minorAmount));
}
