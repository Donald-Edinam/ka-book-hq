# Payments (MoMo Sandbox) & SMS Notifications

> Source: Ka Book Engineering Documentation (Nov 30, 2026 · @Donald Edinam) — Sections 10–11

## 1. Payments (Mobile Money — Sandbox Only)

A payment changes a customer's balance **only when the gateway's signed webhook confirms it**. The customer's tap, any redirect, and client polling are purely status indicators—never money.

### Payment Flow

1. Customer taps **Pay with MoMo**, enters an amount (at least GH₵ 1, at most their current balance), and verifies the last 4 digits of their phone.
2. Server creates a `Payment` record (`status: PENDING`) and calls the gateway's charge endpoint via `apps/api/src/payments/` using Ka Book's reference.
3. Gateway sends the approval prompt to the customer's phone. The portal displays *"Check your phone and enter your MoMo PIN"* and polls `GET /portal/:token/payments/:id` every **3 seconds**.
4. Gateway calls `POST /api/v1/webhooks/payments`. Server verifies the webhook signature on the raw request body, looks up the stored payment reference, and in **one database transaction** marks the payment `SUCCESS` and appends a `PAYMENT_MOMO` ledger entry.
5. Receipt SMS is queued to the customer; the owner sees the payment on the dashboard.
6. On failure, decline, or timeout (no response in 5 minutes): payment is marked `FAILED` or `EXPIRED`, nothing touches the ledger, and the portal explains what happened with a **Try again** button.

### Payment Rules

- **Idempotent webhooks:** Keyed on the provider's reference—duplicate webhook deliveries are safe no-ops.
- **Server-authoritative amounts:** Never trust a client-supplied amount after step 2; the webhook amount must match the stored `Payment.amount`, otherwise flag the record for review.
- **Reconciliation job:** A nightly job (`apps/api/src/jobs/reconciliation.ts`) queries the gateway for any payment still `PENDING` after 30 minutes and settles it.
- **Adapter boundary:** All provider-specific logic stays behind one interface (`createCharge`, `verifyWebhook`, `getStatus`) in `apps/api/src/payments/` so switching gateways touches one folder.
- **Sandbox only:** Live payment keys must **never** exist in any environment this semester (out of scope).

---

## 2. SMS and Notifications

Every SMS goes through one database-backed outbox queue that sends, retries, and tracks delivery reports so API requests never block on the SMS gateway and owners always see whether messages arrived.

### Templates (`apps/api/src/sms/templates.ts`)

All English templates stay within **160 characters** (1 SMS segment):

| Message | Trigger | Template (English, ≤ 160 chars) |
| --- | --- | --- |
| Sign-in code | `POST /auth/otp` | `Your Ka Book code is {code}. It expires in 10 minutes. Do not share it.` |
| Credit receipt | `CREDIT` entry saved | `{shop}: GH₵{amount} added to your book. You now owe GH₵{balance}. {link}` |
| Payment receipt | Cash or MoMo payment | `{shop}: thank you, GH₵{amount} received. You now owe GH₵{balance}. {link}` |
| Reminder | Owner taps Remind | `{shop}: a friendly reminder, you owe GH₵{balance}. Pay by MoMo here: {link}` |
| Order update | Owner accepts or declines | `{shop}: your order of GH₵{total} was {accepted/declined}. {link}` |

### Queue & Delivery Rules

- **Transactional outbox:** `SmsMessage` rows are inserted in the **same database transaction** as the triggering event; the worker (`apps/api/src/jobs/smsQueue.ts`) dispatches them asynchronously.
- **Retries:** Up to **3 attempts** with **1, 5, and 30 minute** backoff; after 3 failures, status becomes `FAILED` with a red indicator on the customer record.
- **Delivery reports:** `POST /api/v1/webhooks/sms` updates message status to `DELIVERED` or `UNDELIVERED`.
- **Quiet hours:** Reminders queued between **20:00 and 07:00 GMT** (Ghana time) wait until 07:00. OTP sign-in codes and transaction receipts are **never** delayed.
- **Frequency cap:** At most **1 reminder per customer per 24 hours**; the Remind button explains why when disabled.
- **Localization:** Templates keep a Twi column ready, but Twi SMS ships only once a fluent speaker has written and verified each message.
- **Sender ID:** Uses the registered Ka Book sender ID; the shop name always opens the message body so customers immediately recognise who sent it.
