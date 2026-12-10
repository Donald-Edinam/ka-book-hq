# Track 1 · Foundation, Data Model & Ledger Core (`M01`–`M06`)

> Load [00-session-context.md](./00-session-context.md) before starting any milestone in this track.  
> **WBS:** `1.3` (Release 1 Foundation) · **Spec refs:** [03-data-model.md](../03-data-model.md), [04-api-reference.md](../04-api-reference.md)

---

## `M01` — Full 10-Entity Prisma Schema & Neon Migration Setup

### 1. Prerequisites
- Monorepo scaffold merged (`apps/api/prisma/schema.prisma` exists with `DATABASE_URL` + `DIRECT_URL`).

### 2. Decision Brief
- **Target files (1–2 files):** `apps/api/prisma/schema.prisma`, `apps/api/src/db/prisma.ts`
- **Decisions encoded:**
  - Model all 10 entities from [03-data-model.md](../03-data-model.md): `Shop`, `Owner`, `Customer`, `LedgerEntry`, `Product`, `Order`, `Payment`, `SmsMessage`, `OtpCode`, `AuditEvent`, plus a `Session` model for 30-day sliding owner sessions (needed for `/auth/logout-all`).
  - `LedgerEntry.type` enum: `CREDIT`, `PAYMENT_CASH`, `PAYMENT_MOMO`, `REVERSAL`.
  - `LedgerEntry.amount` is a **signed integer** (`Int` in pesewas: `+` for `CREDIT`, `−` for payments, opposite sign for `REVERSAL`).
  - Enforce `@@unique([shopId, phone])` on `Customer` and `@@unique([shopId, clientId])` on `LedgerEntry`.
  - Store `Customer.portalTokenHash` (unique, never raw token).
  - Create singleton Prisma client helper in `apps/api/src/db/prisma.ts`.

### 3. Acceptance Criteria
- [ ] `prisma validate` and `prisma generate` succeed with zero warnings.
- [ ] All 10 domain entities + `Session` exist with appropriate foreign keys and indexes (`shopId`, `customerId`, `createdAt`, `status`).
- [ ] `bun --filter @ka-book/api typecheck` passes.

### 4. Gotchas
- Never make `LedgerEntry.amount` a `Float` or `Decimal`—integer pesewas prevent drift across JS/SQL.
- Keep `reversesId` nullable self-relation (`@unique` so one entry cannot be reversed twice!).
- Ensure `Shop.creditTermsDays` defaults to `30` and `Shop.language` defaults to `"en"`.

### 5. Next Milestone & Commit
- **Commit:** `feat(M01): define full 10-entity Prisma schema and singleton DB client`
- **Next:** `M02`

---

## `M02` — Shared Zod Schemas, Error Codes & Pesewa Money Helpers

### 1. Prerequisites
- `M01` committed.

### 2. Decision Brief
- **Target files (3–4 files):** `packages/shared/src/money.ts`, `packages/shared/src/errors.ts`, `packages/shared/src/schemas.ts`, `packages/shared/src/types.ts`
- **Decisions encoded:**
  - Define canonical money helpers: `toPesewas`, `fromPesewas`, `formatGhs(pesewas)` (outputs `"GH₵ 1,234.50"`), `assertIntegerPesewas`.
  - Define stable machine-readable error code enum (`ErrorCode`: `VALIDATION_ERROR`, `UNAUTHORIZED`, `PIN_REQUIRED`, `PIN_LOCKED`, `FORBIDDEN`, `NOT_FOUND`, `AMOUNT_TOO_LARGE`, `DUPLICATE_PHONE`, `RATE_LIMITED`, `PORTAL_LOCKED`, `REMINDER_COOLDOWN`, etc.).
  - Add Zod schemas matching API boundaries: E.164 Ghana phone validation (`+233...`), 6-digit OTP, 4-digit PIN, shop settings, customer create/update/import, ledger entry create/reversal, product, order, sync batch (max 50 mutations), portal check (last 4 digits).

### 3. Acceptance Criteria
- [ ] `bun --filter @ka-book/shared build` outputs clean `.js` + `.d.ts`.
- [ ] Both `apps/api` and `apps/web` import types/schemas from `@ka-book/shared` with zero TS errors.
- [ ] `formatGhs(123450)` produces `"GH₵ 1,234.50"` and rejects non-integers.

### 4. Gotchas
- Remember `packages/shared` compiles to CommonJS (`dist/`) so `apps/api`'s `tsc` `rootDir` never breaks.
- Never allow negative or zero amounts on user-facing create schemas (`amountPesewas > 0`); sign conversion happens inside the server ledger engine (`M03`).

### 5. Next Milestone & Commit
- **Commit:** `feat(M02): expand shared Zod schemas, error codes, and pesewa helpers`
- **Next:** `M03`

---

## `M03` — Pure Ledger Balance, Overdue & Due-Soon Domain Engine

### 1. Prerequisites
- `M02` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/ledger/balance.ts`, `apps/api/src/ledger/status.ts`, `apps/api/src/ledger/balance.test.ts`
- **Decisions encoded:**
  - Pure functions with zero DB dependency:
    - `toSignedAmount(type, positivePesewas)` (`CREDIT` → `+`, `PAYMENT_CASH`/`PAYMENT_MOMO` → `−`).
    - `computeBalance(entries)` → integer sum in pesewas.
    - `findOldestUnpaidCreditDate(entries)` using FIFO settlement (payments/reversals settle oldest credits first).
    - `classifyCustomerStatus({ balance, oldestUnpaidAt, creditTermsDays, now })` → `"paid"` | `"current"` | `"due_soon"` (due within 14 days) | `"overdue"` (past `creditTermsDays`, default 30).
    - `computeCreditLeft(creditLimit, balance)`.

### 3. Acceptance Criteria
- [ ] Vitest configured in `apps/api` and all unit tests pass (`bun --filter @ka-book/api test`).
- [ ] Tests cover: zero balance, partial payments, full settlement, overpayment/surplus, reversal + replacement entry, exact 14-day due-soon boundary, exact 30-day overdue boundary, and custom shop credit terms.

### 4. Gotchas
- Overdue is NOT just "oldest credit ever"—if a customer paid off an old credit and took a new one yesterday, FIFO settlement ensures they are NOT falsely marked overdue!
- Reversed credits must cancel out their original credit before FIFO aging.

### 5. Next Milestone & Commit
- **Commit:** `feat(M03): implement pure ledger balance, FIFO aging, and status rules`
- **Next:** `M04`

---

## `M04` — Dev Seed Script & Balance Reconciliation Script

### 1. Prerequisites
- `M01`, `M03` committed.

### 2. Decision Brief
- **Target files (2–3 files):** `apps/api/prisma/seed.ts`, `apps/api/src/ledger/reconcile.ts`, `apps/api/package.json`
- **Decisions encoded:**
  - `seed.ts`: idempotently seeds **2 shops** (e.g., Auntie Ama's Provision Shop in Madina + a second shop for cross-shop testing), **40 customers** distributed across `overdue`, `due_soon`, and `paid` states, products, and ledger entries (including reversals).
  - `reconcile.ts`: standalone CLI script (`bun --filter @ka-book/api reconcile`) that checks every customer in Postgres and exits non-zero if any cached balance diverges from SQL `SUM(amount)` or if any entry violates sign invariants.

### 3. Acceptance Criteria
- [ ] Running `db:seed` twice against a dev DB is idempotent (no duplicate constraint crashes).
- [ ] Running `reconcile` exits `0` on valid data and exits `1` with clear diagnostics when a mismatch is simulated.

### 4. Gotchas
- Never seed real phone numbers—use Ghana test/reserved prefixes (e.g., `+233200000001`–`+233200000040`).
- Reconciliation script must run cleanly in CI (`M40`).

### 5. Next Milestone & Commit
- **Commit:** `feat(M04): add deterministic dev seed and ledger reconciliation script`
- **Next:** `M05`

---

## `M05` — Express API Conventions: Error Shape, Zod `validate()` & Cookies

### 1. Prerequisites
- `M02` committed.

### 2. Decision Brief
- **Target files (4 files):** `apps/api/src/utils/ApiError.ts`, `apps/api/src/middleware/errors.ts`, `apps/api/src/middleware/validate.ts`, `apps/api/src/app.ts`
- **Decisions encoded:**
  - Standardize `ApiError(statusCode, code: ErrorCode, message)` and update `errorHandler` to return **strictly** `{ error: { code, message } }` (no stack traces outside development, map Prisma `P2002`/`P2025` and `ZodError` cleanly).
  - Add `validate({ body?, query?, params? })` middleware using `@ka-book/shared` Zod schemas.
  - Register `cookie-parser`, keep `express.json({ limit: '100kb' })`, and mount raw-body capture specifically for `/api/v1/webhooks/*` so webhook HMAC verification has exact raw bytes.

### 3. Acceptance Criteria
- [ ] Unknown routes return `404` with `{ error: { code: "NOT_FOUND", message: "..." } }`.
- [ ] Invalid request bodies return `400` with `{ error: { code: "VALIDATION_ERROR", message: "..." } }`.
- [ ] `apps/api` builds cleanly (`tsc && tsc-alias`).

### 4. Gotchas
- Express 5 automatically forwards rejected async route promises to error middleware—verify no unhandled rejections leak raw Express HTML pages.
- Do NOT register `express.json()` before the raw-body webhook route without preserving `rawBody` or mounting webhook raw parsing first.

### 5. Next Milestone & Commit
- **Commit:** `feat(M05): enforce unified error shape, Zod validate middleware, and cookie parser`
- **Next:** `M06`

---

## `M06` — Vitest + Supertest Integration Harness & DB-Aware `/health`

### 1. Prerequisites
- `M01`, `M05` committed.

### 2. Decision Brief
- **Target files (3–4 files):** `apps/api/vitest.config.ts`, `apps/api/src/test/helpers.ts`, `apps/api/src/routes/index.ts`, `apps/api/src/routes/health.test.ts`
- **Decisions encoded:**
  - Configure Vitest + Supertest against `app` (imported directly without binding a port) using a dedicated test database URL (`TEST_DATABASE_URL`).
  - Upgrade `GET /api/v1/health` to execute `SELECT 1` via Prisma and return `200 { status: "OK", db: "connected", timestamp }` or `503` if DB is unreachable.

### 3. Acceptance Criteria
- [ ] `GET /api/v1/health` integration test passes via Supertest.
- [ ] Test helper cleanly resets tables between integration suites without touching dev data.

### 4. Gotchas
- Guard test DB reset helper so it refuses to run unless `NODE_ENV === "test"` (prevents accidental wipe of dev/staging DB!).

### 5. Next Milestone & Commit
- **Commit:** `feat(M06): add Supertest integration harness and DB-aware health check`
- **Next:** Track 2 → `M07` in [02-auth-and-shop.md](./02-auth-and-shop.md)
