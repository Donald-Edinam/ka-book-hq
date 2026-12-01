import { expect, test } from "@playwright/test";

test("owner dashboard loads", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "KaBook" })).toBeVisible();
});

test("customer portal route renders token", async ({ page }) => {
  await page.goto("/p/demo-token");
  await expect(
    page.getByRole("heading", { name: "Customer Portal" }),
  ).toBeVisible();
  await expect(page.getByText("demo-token")).toBeVisible();
});
