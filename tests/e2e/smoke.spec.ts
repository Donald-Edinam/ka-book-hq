import { expect, test } from "@playwright/test";

test("landing page renders Ka Book hero and CTAs", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Ka Book").first()).toBeVisible();
  await expect(
    page.getByRole("link", { name: /start|open|book/i }).first(),
  ).toBeVisible();
});

test("invalid customer portal token shows friendly expired state", async ({
  page,
}) => {
  await page.goto("/p/invalid-demo-token");
  await expect(
    page.getByRole("heading", { name: /no longer active|not found/i }),
  ).toBeVisible();
});
