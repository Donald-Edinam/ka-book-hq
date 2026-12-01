# API Reference (`/api/v1`)

> Source: Ka Book Engineering Documentation (Nov 30, 2026 · @Donald Edinam) — Section 7

An Express.js JSON REST API mounted at `/api/v1`, split into owner routes (session cookie), portal routes (customer link token), and webhook routes (provider signature).

**55 endpoints across 11 groups.**

Auth legend:
- **Public** — no session required
- **Owner** — session cookie + PIN unlocked
- **Token** — customer portal link token (`/p/:token`)
- **Token + pass** — portal link token + 15-minute last-4-digits action pass
- **Signed** — provider HMAC/webhook signature verified on raw request body

---

## 1. Auth and Session

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `POST /auth/otp` | Public | Send a 6-digit sign-in code by SMS |
| `POST /auth/otp/call` | Public | "Call me instead": read the code in a voice call |
| `POST /auth/verify` | Public | Check code; create the owner on first sign-up; start a session |
| `POST /auth/pin` | Owner | Set the 4-digit PIN (first time) |
| `POST /auth/pin/unlock` | Owner | Unlock a sleeping session with the PIN |
| `POST /auth/pin/reset` | Public | Forgot PIN: needs a fresh SMS code |
| `GET /auth/me` | Owner | Current owner, shop summary, plan flags |
| `POST /auth/logout` | Owner | End this session |
| `POST /auth/logout-all` | Owner | End sessions on all phones |

## 2. Shop and Settings

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `GET /shop` | Owner | Shop details and settings |
| `PATCH /shop` | Owner | Name, area, kind, language, voice guide on/off, credit terms (days) |
| `PUT /shop/momo` | Owner | Set MoMo number and network |
| `POST /shop/momo/name-check` | Owner | Look up the name on the MoMo number ("Is this you?") |
| `GET /shop/export` | Owner | Download the whole book as CSV |
| `DELETE /shop` | Owner | Close the account (needs a fresh SMS code) |

## 3. Customers

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `GET /customers` | Owner | List with balance and status; `?status=overdue\|due_soon\|paid&q=&cursor=` |
| `POST /customers` | Owner | Add one customer |
| `POST /customers/import` | Owner | Add many at once (onboarding "Pick from my contacts") |
| `GET /customers/:id` | Owner | Detail with balance, oldest unpaid, credit left |
| `PATCH /customers/:id` | Owner | Edit name, phone, credit limit |
| `POST /customers/:id/archive` | Owner | Hide from lists (balance must be 0, or confirm) |
| `POST /customers/:id/restore` | Owner | Bring back an archived customer |
| `POST /customers/:id/portal-link` | Owner | Reset the private link; old link stops working |
| `DELETE /customers/:id/personal-data` | Owner | Data deletion request: remove name and phone, keep anonymised totals |

## 4. Ledger

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `GET /customers/:id/entries` | Owner | History, newest first, paged |
| `POST /customers/:id/entries` | Owner | Add `CREDIT` or `PAYMENT_CASH` (idempotent on `clientId`) |
| `POST /entries/:id/reverse` | Owner | Correct a mistake with a `REVERSAL` (reason required) |

## 5. Dashboard and Notifications

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `GET /dashboard` | Owner | Owed total, overdue, due soon, paid this week |
| `GET /notifications` | Owner | New orders, MoMo payments, failed SMS (bell) |
| `POST /notifications/read` | Owner | Mark as read |

## 6. Reminders and SMS

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `POST /customers/:id/remind` | Owner | Send one reminder (1 per customer per day) |
| `POST /reminders/bulk` | Owner | Remind all overdue customers in one go (preview first) |
| `GET /sms` | Owner | Message history with delivery status; `?customerId=` |
| `POST /sms/:id/retry` | Owner | Resend a failed message |

## 7. Products

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `GET /products` | Owner | Catalogue, active and hidden |
| `POST /products` | Owner | Add a product |
| `PATCH /products/:id` | Owner | Edit, or hide with `active: false` |
| `POST /uploads/product-photo` | Owner | Get a signed upload URL for a photo |

## 8. Orders and Payments (Owner View)

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `GET /orders` | Owner | `?status=new\|accepted\|declined` |
| `GET /orders/:id` | Owner | Order lines and customer's credit left |
| `POST /orders/:id/accept` | Owner | Accept; writes a `CREDIT` entry and notifies the customer |
| `POST /orders/:id/decline` | Owner | Decline with an optional reason |
| `GET /payments` | Owner | MoMo payments and their status |

## 9. Offline Sync

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `POST /sync` | Owner | Push queued entries, pull changes since a cursor |

## 10. Customer Portal

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `GET /portal/:token` | Token | Shop, balance, oldest unpaid, credit left |
| `GET /portal/:token/entries` | Token | "Your book", paged |
| `POST /portal/:token/check` | Token | Last 4 phone digits → a 15-minute action pass |
| `GET /portal/:token/products` | Token | Products available to order |
| `POST /portal/:token/orders` | Token + pass | Place a credit order |
| `GET /portal/:token/orders/:id` | Token | Order status |
| `POST /portal/:token/payments` | Token + pass | Start a MoMo payment |
| `GET /portal/:token/payments/:id` | Token | Poll payment status |

## 11. Webhooks and System

| Method + path | Auth | Purpose |
| --- | --- | --- |
| `POST /webhooks/payments` | Signed | Payment result from the gateway |
| `POST /webhooks/sms` | Signed | Delivery report from the SMS gateway |
| `GET /health` | Public | Uptime check: API and database reachable |

---

## API Conventions

- **Idempotency:** Every write accepts an `Idempotency-Key` header (the entry's `clientId`); a repeat returns the first result.
- **Currency representation:** Amounts in requests and responses are **integer pesewas**; formatting (`GH₵ 120.00`) happens only in the UI.
- **Error shape:** All errors use one shape:
  ```json
  { "error": { "code": "AMOUNT_TOO_LARGE", "message": "…" } }
  ```
  Codes are stable; messages are plain English suitable for displaying in the UI.
- **Validation:** Zod validates every route using schemas from `@ka-book/shared` (`packages/shared`).
- **Rate limits:**
  - `5` OTP requests per phone per hour (`20` per IP per hour)
  - `30` writes per minute per shop
  - `60` portal reads per minute per token

---

## Express Structure (`apps/api`)

- [src/app.ts](../apps/api/src/app.ts) registers middleware in order: `helmet()`, `cors({ origin: WEB_ORIGIN, credentials: true })`, `express.json({ limit: '100kb' })` (webhooks use `express.raw()` so signatures can be verified against the exact body), `cookieParser()`, rate limiters, routers under `/api/v1`, then the central error handler.
- One router per domain under `apps/api/src/routes/`: `auth`, `shop`, `customers`, `entries`, `sync`, `products`, `orders`, `portal`, `webhooks`.
- Middleware under `apps/api/src/middleware/`:
  - `requireOwner` / `auth`: session cookie → `req.owner`
  - `shopScope`: sets `req.shopId`; every query scopes by it
  - `portalToken`: token → `req.customer`
  - `validate(schema)`: Zod validation on `body`, `params`, `query`
- Async handlers forward thrown errors to the single central error handler, which maps known errors to `{ error: { code, message } }` and hides stack traces in production.
- The worker (`apps/api/src/jobs`) runs as a second process (or scheduled tick) from the same codebase, sharing Prisma and gateway adapters.
