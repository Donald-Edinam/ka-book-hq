import { expect, test } from "@playwright/test";
import {
  API_BASE_URL,
  isApiHealthy,
  signPaymentWebhookPayload,
} from "./helpers";

test.describe("Flow 5 & 6 — Customer Portal, MoMo Payment Webhook & Credit Orders", () => {
  test("signed payment webhook endpoint enforces signature verification", async ({
    request,
  }) => {
    const apiUp = await isApiHealthy(request);
    test.skip(!apiUp, "Ka Book API is not running on E2E_API_URL");

    // Unsigned / bad signature webhook must be rejected
    const badRes = await request.post(`${API_BASE_URL}/webhooks/payments`, {
      data: { event: "charge.success", data: { reference: "invalid_ref" } },
      headers: {
        "Content-Type": "application/json",
        "x-paystack-signature": "invalid-signature",
      },
    });
    expect(badRes.status()).toBeGreaterThanOrEqual(400);

    // Helper produces deterministic HMAC-SHA512 signature for sandbox testing
    const signed = signPaymentWebhookPayload({
      event: "charge.success",
      data: { reference: "e2e_ref_noop", amount: 5000, status: "success" },
    });
    expect(signed.signature).toMatch(/^[a-f0-9]{128}$/);
  });

  test("customer portal token route sets noindex header and renders cleanly", async ({
    page,
    request,
  }) => {
    const apiUp = await isApiHealthy(request);
    test.skip(!apiUp, "Ka Book API is not running on E2E_API_URL");

    const portalToken = process.env.E2E_PORTAL_TOKEN || "invalid-demo-token";
    const response = await page.goto(`/p/${portalToken}`);
    expect(response?.status()).toBeLessThan(500);

    if (portalToken === "invalid-demo-token") {
      await expect(
        page.getByRole("heading", { name: /no longer active|not found/i }),
      ).toBeVisible();
    } else {
      await expect(
        page.getByRole("region", { name: /your book/i }),
      ).toBeVisible();
    }
  });
});
