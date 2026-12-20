import { expect, test } from "@playwright/test";
import { isApiHealthy, tapMoneyKeypad } from "./helpers";

test.describe("Flow 2, 3 & 4 — Credit Entry, Cash Payment, Reversal & Reminders", () => {
  test("home customer book, add credit, got paid, and reminders screens load cleanly", async ({
    page,
    request,
  }) => {
    const apiUp = await isApiHealthy(request);
    test.skip(!apiUp, "Ka Book API is not running on E2E_API_URL");

    // Home route redirects unauthenticated users cleanly or renders customer book when signed in
    await page.goto("/home");
    const customersHeading = page.getByRole("heading", { name: "Customers" });
    const isSignedIn = await customersHeading
      .isVisible({ timeout: 3000 })
      .catch(() => false);

    if (!isSignedIn) {
      await expect(page).toHaveURL(/\/(onboarding|unlock)/);
      return;
    }

    // Flow 2: Add credit (< 5 taps)
    await page.goto("/credit");
    await expect(page.locator("main")).toBeVisible();
    const key1 = page.getByRole("button", { name: "1", exact: true });
    if (await key1.isVisible()) {
      await tapMoneyKeypad(page, "25");
      await expect(page.getByText(/25/)).toBeVisible();
    }

    // Flow 3: Got paid cash
    await page.goto("/paid");
    await expect(page.locator("main")).toBeVisible();

    // Flow 4: Reminders preview & 24h cooldown protection
    await page.goto("/reminders");
    await expect(
      page.getByRole("heading", { name: /polite sms reminders/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /recent sms delivery/i }),
    ).toBeVisible();
  });
});
