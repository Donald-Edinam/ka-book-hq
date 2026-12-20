import { createHmac } from "node:crypto";
import type { APIRequestContext, Page } from "@playwright/test";

export const API_BASE_URL =
  process.env.E2E_API_URL || "http://localhost:4000/api/v1";

export const SEED_OWNER_PHONE =
  process.env.E2E_OWNER_PHONE || "+233200000101";

export const SEED_OWNER_PIN = process.env.E2E_OWNER_PIN || "1234";

/**
 * Generates a unique synthetic Ghana phone number (+23320XXXXXXX) for isolated E2E runs.
 */
export function uniqueGhanaPhone(seed = Date.now()): string {
  const suffix = String(seed % 10_000_000).padStart(7, "0");
  return `+23320${suffix}`;
}

/**
 * Signs a Paystack-compatible webhook payload using the configured webhook secret.
 */
export function signPaymentWebhookPayload(
  payload: Record<string, unknown>,
  secret = process.env.PAYSTACK_WEBHOOK_SECRET || "sandbox_webhook_secret",
): { rawBody: string; signature: string } {
  const rawBody = JSON.stringify(payload);
  const signature = createHmac("sha512", secret)
    .update(rawBody, "utf8")
    .digest("hex");
  return { rawBody, signature };
}

/**
 * Checks whether the local API is reachable before running stateful E2E flows.
 */
export async function isApiHealthy(
  request: APIRequestContext,
): Promise<boolean> {
  try {
    const res = await request.get(`${API_BASE_URL}/health`, { timeout: 3000 });
    return res.ok();
  } catch {
    return false;
  }
}

/**
 * Enters a 4-digit PIN using accessible keypad buttons on `/onboarding` or `/unlock`.
 */
export async function tapPinDigits(page: Page, pin: string): Promise<void> {
  for (const digit of pin) {
    await page.getByRole("button", { name: digit, exact: true }).click();
  }
}

/**
 * Enters an amount string on the Ka Book MoneyKeypad.
 */
export async function tapMoneyKeypad(page: Page, amount: string): Promise<void> {
  for (const ch of amount) {
    await page.getByRole("button", { name: ch, exact: true }).click();
  }
}
