# Track 5 · Commerce, Gateways, Worker & Customer Portal (`M30`–`M38`)

> Load [00-session-context.md](./00-session-context.md) before starting any milestone in this track.  
> **WBS:** `1.4` (Release 2 — **M3 Critical Gate by end of Week 8**) · **Spec refs:** [04-api-reference.md](../04-api-reference.md), [05-owner-app-and-portal.md](../05-owner-app-and-portal.md), [06-payments-and-sms.md](../06-payments-and-sms.md), [07-voice-and-offline.md](../07-voice-and-offline.md)

---

## `M30` — Week 1 Gateway Spike & Payment / SMS Adapter Interfaces

### 1. Prerequisites
- `M05` committed (can be run in parallel during Week 1 before `M29`!).
- **Open decision resolved:** Paystack vs. Hubtel (payments) and Arkesel vs. Hubtel vs. mNotify (SMS); sender ID registration submitted.

### 2. Decision Brief
- **Target files (4 files):** `apps/api/src/payments/adapter.ts`, `apps/api/src/payments/mock.ts`, `apps/api/src/sms/adapter.ts`, `apps/api/src/sms/mock.ts`
- **Decisions encoded:**
  - Payment adapter interface: `createCharge`, `verifyWebhook(rawBody, headers)`, `getStatus(providerRef)`, `checkMomoName(phone, network)`.
  - SMS adapter interface: `send(to, body, senderId)`, `verifyDeliveryWebhook(rawBody, headers)`.
  - Factory selects **Mock** adapter in `local`/`test`, **Sandbox** adapter in `staging`/`pilot`, and hard-fails on boot if a live payment key prefix is ever detected!

### 3. Acceptance Criteria
- [x] Startup guard throws immediately if live payment credentials are detected in any environment.
- [x] Selected sandbox provider adapter verified with a real sandbox MoMo test charge + webhook receipt.

### 4. Gotchas
- Keep all provider HTTP calls strictly inside `src/payments/` and `src/sms/`—never leak provider payloads into routes or ledger services.

### 5. Next Milestone & Commit
- **Commit:** `feat(M30): define payment and SMS gateway adapters with sandbox safety guard`
- **Next:** `M31`

---

## `M31` — Products API & Signed Product Photo Uploads

### 1. Prerequisites
- `M10`, `M13` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/routes/products.ts`, `apps/api/src/routes/uploads.ts`, `apps/api/src/routes/products.test.ts`
- **Decisions encoded:**
  - `GET /api/v1/products`: returns active and hidden products for `req.shopId`.
  - `POST /api/v1/products`: creates product (`name`, integer `price` in pesewas, optional `photoUrl`).
  - `PATCH /api/v1/products/:id`: edits product or hides with `active: false` (never hard-delete products referenced by historical orders).
  - `POST /api/v1/uploads/product-photo`: returns a short-lived signed upload URL (type-restricted to JPEG/PNG/WebP, max 2 MB).

### 3. Acceptance Criteria
- [x] Cross-shop product edit returns `404`.
- [x] Signed upload rejects non-image MIME types and oversized requests.

### 4. Gotchas
- Do NOT track inventory/stock quantities—stock management is explicitly out of scope.

### 5. Next Milestone & Commit
- **Commit:** `feat(M31): implement shop products CRUD and signed photo upload endpoint`
- **Next:** `M32`

---

## `M32` — Credit Orders API (`GET`, `accept` → `CREDIT`, `decline`)

### 1. Prerequisites
- `M15`, `M31` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/services/orders.ts`, `apps/api/src/routes/orders.ts`, `apps/api/src/routes/orders.test.ts`
- **Decisions encoded:**
  - `GET /api/v1/orders?status=new|accepted|declined` and `GET /api/v1/orders/:id` (includes lines + customer's live credit left).
  - `POST /api/v1/orders/:id/accept`: inside **one transaction**, verifies status is `NEW`, updates status → `ACCEPTED` (`decidedAt = now`), appends a `CREDIT` `LedgerEntry` for `order.total` (`source: "ORDER"`), and inserts an `ORDER_UPDATE` `SmsMessage` outbox row.
  - `POST /api/v1/orders/:id/decline`: updates status → `DECLINED` with optional reason and queues `ORDER_UPDATE` SMS.

### 3. Acceptance Criteria
- [ ] Accepting an order twice is idempotent/rejected (`409 ORDER_ALREADY_DECIDED`) and never creates two `CREDIT` entries.
- [ ] Declining an order never touches `LedgerEntry`.
- [ ] Snapshot product unit prices inside `Order.lines` JSON so future product price edits never alter past orders.

### 4. Gotchas
- Re-verify `order.total` equals the sum of its snapshot lines before writing the `CREDIT` entry.

### 5. Next Milestone & Commit
- **Commit:** `feat(M32): implement credit orders review and transactional accept-to-ledger flow`
- **Next:** `M33`

---

## `M33` — SMS Templates (≤ 160 Chars) & Reminder / Retry APIs

### 1. Prerequisites
- `M13`, `M30` committed.

### 2. Decision Brief
- **Target files (4 files):** `apps/api/src/sms/templates.ts`, `apps/api/src/sms/templates.test.ts`, `apps/api/src/routes/sms.ts`, `apps/api/src/routes/customers.ts`
- **Decisions encoded:**
  - Implement all 5 English templates from [06-payments-and-sms.md](../06-payments-and-sms.md) (Sign-in code, Credit receipt, Payment receipt, Reminder, Order update) opening with `{shop}` and staying `<= 160` characters, with a Twi column stubbed for future verified copy.
  - `POST /api/v1/customers/:id/remind`: enforces **1 reminder per customer per 24 hours** (`429 REMINDER_COOLDOWN`) and shop daily SMS cap; queues `SmsMessage` respecting quiet hours (`sendAfter`).
  - `POST /api/v1/reminders/bulk`: queues reminders for all eligible overdue customers (returns skipped count for those on 24h cooldown).
  - `GET /api/v1/sms?customerId=` and `POST /api/v1/sms/:id/retry` (requeues a `FAILED` message).

### 3. Acceptance Criteria
- [ ] Unit tests assert every rendered English template with realistic shop names and URLs stays `<= 160` characters.
- [ ] Sending two reminders to the same customer within 24 hours returns `429 REMINDER_COOLDOWN`.

### 4. Gotchas
- Quiet hours (`20:00`–`07:00 GMT`) apply **only** to reminders—never delay OTP codes or transaction receipts!
- Calculate `sendAfter` explicitly in UTC/GMT (`Africa/Accra` has no DST).

### 5. Next Milestone & Commit
- **Commit:** `feat(M33): add 160-char SMS templates, reminder cooldowns, and retry routes`
- **Next:** `M34`

---

## `M34` — Background Worker (SMS Outbox, Backoff Retries) & SMS Webhook

### 1. Prerequisites
- `M30`, `M33` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/jobs/smsQueue.ts`, `apps/api/src/jobs/worker.ts`, `apps/api/src/routes/webhooks.ts`
- **Decisions encoded:**
  - Worker polls/consumes `SmsMessage` rows where `status = 'QUEUED'` and `sendAfter <= now()` (using row locking / `FOR UPDATE SKIP LOCKED` or `pg-boss`).
  - Retry schedule on provider failure: **3 attempts** with **1, 5, and 30 minute** backoff; after 3rd failure mark `FAILED`.
  - `POST /api/v1/webhooks/sms`: verifies provider signature on raw body, updates `SmsMessage.status` to `DELIVERED` or `UNDELIVERED`.
  - Expose optional secret-header-protected internal tick route (`POST /api/v1/internal/worker-tick`) for free-tier Koyeb + Vercel Cron if a dedicated second worker container isn't running yet.

### 3. Acceptance Criteria
- [ ] Simulated transient SMS failure retries at +1m, +5m, +30m and marks `FAILED` after attempt 3.
- [ ] Signed SMS delivery webhook updates message status; unsigned/tampered webhook returns `401`.

### 4. Gotchas
- Staging environment must restrict outbound SMS to whitelisted team test numbers only!

### 5. Next Milestone & Commit
- **Commit:** `feat(M34): implement transactional SMS worker with backoff retries and delivery webhook`
- **Next:** `M35`

---

## `M35` — MoMo Sandbox Payments, Signed Payment Webhook & Reconciliation Job

### 1. Prerequisites
- `M15`, `M30`, `M34` committed.

### 2. Decision Brief
- **Target files (4 files):** `apps/api/src/services/payments.ts`, `apps/api/src/routes/webhooks.ts`, `apps/api/src/routes/payments.ts`, `apps/api/src/jobs/reconciliation.ts`
- **Decisions encoded:**
  - Charge creation: validates `100 <= amount <= currentBalance`, creates `Payment` (`PENDING`), calls gateway `createCharge`.
  - `POST /api/v1/webhooks/payments`:
    1. Verify provider signature on `express.raw()` body.
    2. Look up `Payment` by `providerRef`; if already settled (`SUCCESS`), return `200` no-op (idempotent).
    3. Verify webhook amount **exactly equals** stored `Payment.amount` (if mismatched, mark `REVIEW_REQUIRED` and do NOT touch ledger!).
    4. In **one transaction**: mark `Payment.status = 'SUCCESS'`, append `PAYMENT_MOMO` `LedgerEntry` (`-amount`), and enqueue `PAYMENT_RECEIPT` `SmsMessage`.
    5. On failed/declined/5-min expired: mark `FAILED` / `EXPIRED`, leave ledger untouched.
  - `GET /api/v1/payments` (owner view).
  - `reconciliation.ts` nightly job: queries gateway `getStatus` for any `Payment` still `PENDING` after 30 minutes and settles it.

### 3. Acceptance Criteria
- [ ] Bad signature, duplicate `providerRef`, or tampered amount changes **nothing** in `LedgerEntry`.
- [ ] Valid sandbox webhook updates balance and queues SMS receipt in one transaction (< 10s end-to-end target).
- [ ] Reconciliation job settles stale `PENDING` payments cleanly.

### 4. Gotchas
- Never update a balance in the charge initiation endpoint or polling endpoint—**only** in verified webhook settlement or gateway-verified reconciliation.

### 5. Next Milestone & Commit
- **Commit:** `feat(M35): implement MoMo sandbox payments, signed webhook settlement, and reconciliation`
- **Next:** `M36`

---

## `M36` — Customer Portal API (`portalToken` + Last-4-Digit Action Pass)

### 1. Prerequisites
- `M14`, `M31`, `M32`, `M35` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/middleware/portalToken.ts`, `apps/api/src/routes/portal.ts`, `apps/api/src/routes/portal.test.ts`
- **Decisions encoded:**
  - `portalToken` middleware: hashes `:token` with SHA-256, looks up `Customer.portalTokenHash`, enforces `60 req/min` per token.
  - Read endpoints (token only, first name + balance + history only—zero phone numbers):
    - `GET /portal/:token`, `GET /portal/:token/entries`, `GET /portal/:token/products`, `GET /portal/:token/orders/:id`, `GET /portal/:token/payments/:id`.
  - Action gate: `POST /portal/:token/check` verifies last 4 digits of customer's phone → returns signed **15-minute action pass**; **5 wrong tries** lock actions for **1 hour** (`PORTAL_LOCKED`) while read-only viewing keeps working.
  - Write endpoints (token + action pass): `POST /portal/:token/orders` and `POST /portal/:token/payments`.

### 3. Acceptance Criteria
- [ ] Portal responses never expose full phone numbers or other customers' records.
- [ ] 5 failed last-4-digit checks return `429 PORTAL_LOCKED` for 1 hour, while `GET /portal/:token` still returns `200`.
- [ ] Resetting the portal link (`M14`) immediately returns `404` for the old token.

### 4. Gotchas
- Never log the raw `:token` path segment in `morgan` or `pino` logs (redact `/portal/:token` → `/portal/[REDACTED]`).

### 5. Next Milestone & Commit
- **Commit:** `feat(M36): implement token-gated customer portal API with last-4-digit action pass`
- **Next:** `M37`

---

## `M37` — Customer Portal SSR UI (`/p/[token]`)

### 1. Prerequisites
- `M20`, `M22`, `M36` committed.

### 2. Decision Brief
- **Target files (4 files):** `apps/web/app/(portal)/p/[token]/page.tsx`, `apps/web/app/(portal)/p/[token]/PayMomoSheet.tsx`, `OrderCreditSheet.tsx`, `apps/web/app/(portal)/layout.tsx`
- **Decisions encoded:**
  - Server-rendered page with `<meta name="robots" content="noindex, nofollow">` and `Referrer-Policy: no-referrer` header.
  - Displays: Shop name & area, **"You owe"** balance, oldest unpaid amount & date, credit left, **"Your book"** history (newest first), shop phone for disputes.
  - **Pay with MoMo (Flow 5):** Amount keypad (`GH₵ 1` to balance) → last-4-digit check → *"Check your phone and enter your MoMo PIN"* → polls `/portal/:token/payments/:id` every **3 seconds** → shows confirmed balance or plain-English error + **Try again**.
  - **Order on credit (Flow 6):** Browse active products → pick quantities → last-4-digit check → submit order → show order status.

### 3. Acceptance Criteria
- [ ] First-load client JS bundle for `/p/[token]` is **< 100 KB** and readable in **< 3s** on Chrome slow-3G throttle.
- [ ] Response headers include `X-Robots-Tag: noindex` and `Referrer-Policy: no-referrer`.

### 4. Gotchas
- Keep the customer portal lean—do NOT import Dexie or heavy owner-app bundles into `(portal)` routes!

### 5. Next Milestone & Commit
- **Commit:** `feat(M37): build lightweight SSR customer portal with MoMo polling and credit ordering`
- **Next:** `M38`

---

## `M38` — Voice Clips Production (EN & TW) & Service Worker Precaching

### 1. Prerequisites
- `M23` committed.
- **Open decision resolved:** Fluent Twi speaker sign-off on all 5 captions (`ɛ`, `ɔ`) and studio/quiet-room recordings.

### 2. Decision Brief
- **Target files (3 areas):** `apps/web/public/audio/en/*`, `apps/web/public/audio/tw/*`, `apps/web/lib/audio/manifest.ts` + Workbox SW precache config
- **Decisions encoded:**
  - Add all 5 clips (`welcome`, `shop`, `momo`, `customers`, `ready`) in **Opus (WebM)** + **MP3 fallback**, mono, ~24 kbps, ≤ 10 seconds each (**< 300 KB total** across both languages).
  - Populate final signed-off Twi captions and exact `highlightAt` timestamps in `manifest.ts`.
  - Precache all clips via Workbox service worker at PWA install so onboarding voice works fully offline.

### 3. Acceptance Criteria
- [ ] Total size of `public/audio/en/` + `public/audio/tw/` is `< 300 KB`.
- [ ] All 5 clips play cleanly offline in Chrome Android after install with accurate captions and field highlights.

### 4. Gotchas
- If Twi recordings slip past M3, ship English clips first and keep Twi captions-only until the fluent speaker signs off (documented risk mitigation).

### 5. Next Milestone & Commit
- **Commit:** `feat(M38): add EN/TW onboarding voice clips and Workbox offline precaching`
- **Next:** Track 6 → `M39` in [06-qa-ci-and-pilot.md](./06-qa-ci-and-pilot.md)
