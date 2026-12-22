/**
 * Comprehensive fuzzy, multi-token, and Ghana-phone-aware search engine.
 * Shared across API, Web, and Mobile (including offline SQLite search).
 */

export interface SearchableFields {
  /** Primary display text (e.g. customer name, product name) — weighted highest */
  primary?: string | null;
  /** Phone numbers — automatically expanded across +233, 233, 0XX, and raw digits */
  phones?: ReadonlyArray<string | null | undefined>;
  /** Secondary text fields (category, status, note, formatted amount, etc.) */
  secondary?: ReadonlyArray<string | null | undefined>;
}

/**
 * Strips accents/diacritics, punctuation, and emojis; lowercases and collapses whitespace.
 */
export function normalizeSearchText(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s+]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extracts digits and generates Ghana-aware phone variants so searching
 * "024 555", "024555", "+23324555", "23324", or "0142" all match "+233245550142".
 */
export function expandPhoneSearchTokens(rawPhone: string): string[] {
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) return [];

  const variants = new Set<string>([digits]);

  if (digits.startsWith("233") && digits.length === 12) {
    const local = `0${digits.slice(3)}`;
    variants.add(local);
    variants.add(digits.slice(3)); // 9-digit core (e.g. 245550142)
  } else if (digits.startsWith("00233") && digits.length === 14) {
    const e164Digits = digits.slice(2);
    const local = `0${digits.slice(5)}`;
    variants.add(e164Digits);
    variants.add(local);
    variants.add(digits.slice(5));
  } else if (digits.startsWith("0") && digits.length === 10) {
    variants.add(`233${digits.slice(1)}`);
    variants.add(digits.slice(1));
  }

  return Array.from(variants);
}

/**
 * Normalizes a digit-heavy query token (e.g. "+233 24 555", "024-555")
 * into comparable digit forms.
 */
function normalizeQueryDigits(raw: string): string[] {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 2) return [];
  const out = new Set<string>([digits]);
  if (digits.startsWith("00233")) {
    out.add(digits.slice(2));
    out.add(`0${digits.slice(5)}`);
  } else if (digits.startsWith("233") && digits.length >= 5) {
    out.add(`0${digits.slice(3)}`);
  } else if (digits.startsWith("0") && digits.length >= 3) {
    out.add(`233${digits.slice(1)}`);
  }
  return Array.from(out);
}

/**
 * Optimal String Alignment (Damerau-Levenshtein) distance with early exit.
 * Handles typos, missing letters, extra letters, and adjacent swaps ("mlio" -> "milo").
 */
export function damerauLevenshtein(a: string, b: string, maxDist: number): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;

  for (let i = 1; i <= m; i += 1) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }

  return dp[m][n];
}

function getInitials(words: readonly string[]): string {
  return words.map((w) => w[0] ?? "").join("");
}

function scoreWordAgainstToken(token: string, word: string): number {
  if (!token || !word) return 0;
  if (word === token) return 100;
  if (word.startsWith(token)) return 90;
  if (word.includes(token)) return 78;

  // Typo tolerance for words of length >= 4
  if (token.length >= 4) {
    const maxDist = token.length >= 7 ? 2 : 1;
    // Compare against full word OR prefix of word of similar length (for partial typing with typo)
    const distFull = damerauLevenshtein(token, word, maxDist);
    if (distFull <= maxDist) {
      return distFull === 1 ? 68 : 56;
    }
    if (word.length > token.length) {
      const prefix = word.slice(0, token.length);
      const distPrefix = damerauLevenshtein(token, prefix, 1);
      if (distPrefix <= 1) {
        return 62;
      }
    }
  }

  return 0;
}

/**
 * Scores how well a single record matches `rawQuery`.
 * Returns `0` when it does not match, or a positive relevance score (higher = better).
 */
export function scoreSearchMatch(
  rawQuery: string,
  fields: SearchableFields,
): number {
  const trimmed = rawQuery.trim();
  if (!trimmed) return 1;

  const primaryNorm = normalizeSearchText(fields.primary ?? "");
  const primaryWords = primaryNorm ? primaryNorm.split(" ") : [];
  const primaryInitials = getInitials(primaryWords);

  const secondaryNorms = (fields.secondary ?? [])
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map(normalizeSearchText)
    .filter(Boolean);
  const secondaryWords = secondaryNorms.flatMap((s) => s.split(" "));

  const phoneVariants = (fields.phones ?? [])
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .flatMap(expandPhoneSearchTokens);

  // Fast path: full normalized query matches phone directly (handles "024 555 0142" or "+233 24 555")
  const fullQueryDigits = normalizeQueryDigits(trimmed);
  const queryHasLetters = /[a-z]/i.test(trimmed);
  if (!queryHasLetters && fullQueryDigits.length > 0) {
    for (const qDigits of fullQueryDigits) {
      for (const pv of phoneVariants) {
        if (pv === qDigits) return 120;
        if (pv.startsWith(qDigits)) return 105;
        if (pv.includes(qDigits)) return 92;
      }
    }
  }

  // Fast path: exact substring on primary text
  const queryNorm = normalizeSearchText(trimmed);
  if (!queryNorm) return 0;

  let bonus = 0;
  if (primaryNorm === queryNorm) {
    return 140;
  }
  if (primaryNorm.startsWith(queryNorm)) {
    bonus += 35;
  } else if (primaryNorm.includes(queryNorm)) {
    bonus += 20;
  } else if (
    queryNorm.length >= 2 &&
    queryNorm.length <= 5 &&
    !queryNorm.includes(" ") &&
    primaryInitials.startsWith(queryNorm)
  ) {
    // Acronym / initials match (e.g. "kb" -> "Kofi Bonsi")
    return 82;
  }

  // Multi-token AND matching (order-independent: "serwaa ama" or "ama 024")
  const tokens = queryNorm.split(" ").filter(Boolean);
  if (tokens.length === 0) return 0;

  let totalScore = 0;
  for (const token of tokens) {
    let bestTokenScore = 0;

    // 1. Check primary words (highest weight)
    for (const w of primaryWords) {
      const s = scoreWordAgainstToken(token, w);
      if (s > bestTokenScore) bestTokenScore = s;
    }

    // 2. Check initials for short alphabetic tokens
    if (
      bestTokenScore === 0 &&
      token.length >= 2 &&
      token.length <= 4 &&
      /^[a-z]+$/.test(token) &&
      primaryInitials.startsWith(token)
    ) {
      bestTokenScore = 72;
    }

    // 3. Check phone variants for digit tokens
    const tokenDigits = normalizeQueryDigits(token);
    if (tokenDigits.length > 0 && phoneVariants.length > 0) {
      for (const td of tokenDigits) {
        for (const pv of phoneVariants) {
          let phoneScore = 0;
          if (pv === td) phoneScore = 100;
          else if (pv.startsWith(td)) phoneScore = 90;
          else if (pv.includes(td)) phoneScore = 80;
          if (phoneScore > bestTokenScore) bestTokenScore = phoneScore;
        }
      }
    }

    // 4. Check secondary words (slightly lower weight than primary name)
    for (const w of secondaryWords) {
      const s = Math.round(scoreWordAgainstToken(token, w) * 0.85);
      if (s > bestTokenScore) bestTokenScore = s;
    }

    if (bestTokenScore === 0) {
      // Every token must match at least one field
      return 0;
    }
    totalScore += bestTokenScore;
  }

  return Math.round(totalScore / tokens.length) + bonus;
}

/**
 * Filters and ranks `items` by relevance to `query`.
 * When `query` is empty/whitespace, returns `items` in their original order.
 */
export function smartFilter<T>(
  items: readonly T[],
  query: string,
  getFields: (item: T) => SearchableFields,
): T[] {
  if (!query.trim()) {
    return items.slice();
  }

  const scored: Array<{ item: T; score: number; index: number }> = [];
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const score = scoreSearchMatch(query, getFields(item));
    if (score > 0) {
      scored.push({ item, score, index: i });
    }
  }

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));
  return scored.map((entry) => entry.item);
}
