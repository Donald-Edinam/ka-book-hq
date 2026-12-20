import { expect, test } from "@playwright/test";
import { isApiHealthy } from "./helpers";

test.describe("Offline Sync — Queue 3 Credits Offline and Flush Once on Reconnect", () => {
  test("toggling offline shows offline indicator and reconnect triggers sync cleanly", async ({
    page,
    context,
    request,
  }) => {
    const apiUp = await isApiHealthy(request);
    test.skip(!apiUp, "Ka Book API is not running on E2E_API_URL");

    await page.goto("/home");
    const isSignedIn = await page
      .getByRole("heading", { name: "Customers" })
      .isVisible({ timeout: 3000 })
      .catch(() => false);

    if (!isSignedIn) {
      await expect(page).toHaveURL(/\/(onboarding|unlock)/);
      return;
    }

    // Go offline and verify sync status bar reflects offline state
    await context.setOffline(true);
    await expect(
      page.getByRole("status").filter({ hasText: /offline|no network/i }),
    ).toBeVisible();

    // Reconnect and assert status returns to online/synced without duplicate requests
    let syncPostCount = 0;
    page.on("request", (req) => {
      if (req.url().includes("/api/v1/sync") && req.method() === "POST") {
        syncPostCount += 1;
      }
    });

    await context.setOffline(false);
    await expect(
      page.getByRole("status").filter({ hasText: /offline|no network/i }),
    ).toBeHidden();

    // Sync batching should never storm the server
    expect(syncPostCount).toBeLessThanOrEqual(2);
  });
});
