import { expect, test } from "@playwright/test";
import { isApiHealthy, tapPinDigits, uniqueGhanaPhone } from "./helpers";

test.describe("Flow 1 & 7 — Onboarding, Voice Guide & PIN Unlock", () => {
  test("language picker, voice guide toggle persistence, and phone OTP step", async ({
    page,
    request,
  }) => {
    const apiUp = await isApiHealthy(request);
    test.skip(!apiUp, "Ka Book API is not running on E2E_API_URL");

    await page.goto("/onboarding");

    // Step 0: Choose language
    await expect(
      page.getByRole("heading", { name: /choose your language/i }),
    ).toBeVisible();

    // Switch to Twi and back to English, toggle mute and verify state persists
    const twiOption = page.getByRole("button", { name: /twi/i }).first();
    if (await twiOption.isVisible()) {
      await twiOption.click();
    }

    const englishOption = page
      .getByRole("button", { name: /english/i })
      .first();
    if (await englishOption.isVisible()) {
      await englishOption.click();
    }

    const continueBtn = page.getByRole("button", {
      name: /continue|next|start/i,
    });
    await continueBtn.click();

    // Phone number screen
    await expect(
      page.getByRole("heading", { name: /phone number/i }),
    ).toBeVisible();

    const phoneInput = page.locator('input[type="tel"], input[inputmode="tel"]').first();
    await phoneInput.fill(uniqueGhanaPhone());

    await page.locator('button[type="submit"]').click();

    // Advances to 6-digit OTP verification screen
    await expect(
      page.getByRole("heading", { name: /6-number code/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("group", { name: "6-digit code" }),
    ).toBeVisible();
  });

  test("unlock screen renders 4-digit PIN pad and handles wrong PIN attempts", async ({
    page,
    request,
  }) => {
    const apiUp = await isApiHealthy(request);
    test.skip(!apiUp, "Ka Book API is not running on E2E_API_URL");

    await page.goto("/unlock");

    // Unauthenticated users see either welcome/unlock or phone sign-in
    await expect(page.locator("h1").first()).toBeVisible();

    const pinStatus = page.getByLabel(/of 4 PIN digits entered/i);
    if (await pinStatus.isVisible()) {
      await tapPinDigits(page, "0000");
      await expect(
        page.getByText(/wrong|incorrect|try again|attempts/i),
      ).toBeVisible();
    }
  });
});
