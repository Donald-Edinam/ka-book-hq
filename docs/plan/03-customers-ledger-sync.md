# Track 3 · Customers, Append-Only Ledger, Dashboard & Sync (`M13`–`M19`)

> Load [00-session-context.md](./00-session-context.md) before starting any milestone in this track.  
> **WBS:** `1.3` (Release 1 Core Ledger & Offline Sync) · **Spec refs:** [03-data-model.md](../03-data-model.md), [04-api-reference.md](../04-api-reference.md), [07-voice-and-offline.md](../07-voice-and-offline.md)

---

## `M13` — Customer CRUD, Status Filtering & Contact Import

### 1. Prerequisites
- `M03`, `M10` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/services/customers.ts`, `apps/api/src/routes/customers.ts`, `apps/api/src/routes/customers.test.ts`
- **Decisions encoded:**
  - `GET /api/v1/customers`: returns customers scoped to `req.shopId` with SQL-computed balance, oldest unpaid date, and derived status (`overdue` | `due_soon` | `paid`). Supports `?status=`, `?q=` (name/phone search), and cursor pagination. Default sort puts **overdue first**.
  - `POST /api/v1/customers`: creates one customer (enforcing unique phone per shop, generating initial hashed portal token).
  - `POST /api/v1/customers/import`: bulk-imports contacts from onboarding (skips or reports duplicates cleanly without crashing whole batch).
  - `GET /api/v1/customers/:id` & `PATCH /api/v1/customers/:id`: detail (with credit left) and edit (`name`, `phone`, `creditLimit`) + `AuditEvent`.

### 3. Acceptance Criteria
- [ ] Overdue customers always sort ahead of due-soon and paid customers.
- [ ] Duplicate phone within the same shop returns `409 DUPLICATE_PHONE`; same phone in a *different* shop succeeds.
- [ ] Cross-shop customer access returns `404`.

### 4. Gotchas
- Exclude archived customers (`archivedAt IS NOT NULL`) from default `GET /customers` list unless explicitly requested.
- Return `creditLimit` and `creditLeft` in integer pesewas (`null` when no limit set).

### 5. Next Milestone & Commit
- **Commit:** `feat(M13): implement customer CRUD, overdue-first listing, and contact import`
- **Next:** `M14`

---

## `M14` — Customer Archive, Portal Token Reset & Act 843 Data Deletion

### 1. Prerequisites
- `M13` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/utils/portalToken.ts`, `apps/api/src/routes/customers.ts`, `apps/api/src/routes/customers-privacy.test.ts`
- **Decisions encoded:**
  - `portalToken.ts`: generates 32 random URL-safe bytes and SHA-256 hash helper (DB stores hash only; raw token returned/sent via SMS once).
  - `POST /api/v1/customers/:id/archive`: archives customer; rejects if `balance > 0` unless `confirmWithBalance: true` is passed.
  - `POST /api/v1/customers/:id/restore`: clears `archivedAt`.
  - `POST /api/v1/customers/:id/portal-link`: rotates `portalTokenHash` immediately invalidating old links.
  - `DELETE /api/v1/customers/:id/personal-data`: Ghana Act 843 anonymisation—strips `name` (e.g. `"Deleted customer"`), `phone`, and invalidates portal link while preserving anonymised `LedgerEntry` totals for shop books + writes `AuditEvent`.

### 3. Acceptance Criteria
- [ ] Archiving a debtor with balance > 0 fails unless explicitly confirmed.
- [ ] Portal link rotation invalidates the previous token hash immediately.
- [ ] Personal data deletion removes PII while leaving SQL sum of shop ledger entries 100% intact.

### 4. Gotchas
- On personal-data deletion, replace `phone` with a unique anonymised placeholder (e.g., `deleted:<customerId>`) so the `@@unique([shopId, phone])` constraint doesn't collide if multiple customers request deletion.

### 5. Next Milestone & Commit
- **Commit:** `feat(M14): add customer archive, hashed portal link reset, and Act 843 anonymisation`
- **Next:** `M15`

---

## `M15` — Append-Only Ledger Entries (`CREDIT`, `PAYMENT_CASH`) & Transactional SMS Outbox

### 1. Prerequisites
- `M03`, `M13` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/services/ledger.ts`, `apps/api/src/routes/entries.ts`, `apps/api/src/routes/entries.test.ts`
- **Decisions encoded:**
  - `GET /api/v1/customers/:id/entries`: newest-first cursor-paged ledger history (including reversal links).
  - `POST /api/v1/customers/:id/entries`: accepts `CREDIT` or `PAYMENT_CASH`, positive integer `amountPesewas`, optional `note`/`items`, and `clientId` (also read from `Idempotency-Key` header).
  - Inside **one Prisma `$transaction`**:
    1. Check existing `(shopId, clientId)` → if found, return original entry with `200` (idempotent, no duplicate SMS).
    2. Insert signed `LedgerEntry`.
    3. Compute updated balance and insert `SmsMessage` receipt (`CREDIT_RECEIPT` or `PAYMENT_RECEIPT`) in the same transaction.

### 3. Acceptance Criteria
- [ ] Sending the exact same `clientId` twice creates **1** ledger entry and **1** `SmsMessage`.
- [ ] `CREDIT` stores positive pesewas; `PAYMENT_CASH` stores negative pesewas.
- [ ] Rejects `PAYMENT_MOMO` or `REVERSAL` via this route (those have dedicated paths).
- [ ] Rate-limited to `30` writes/min per shop.

### 4. Gotchas
- Reject writes to an archived customer (`409 CUSTOMER_ARCHIVED`) so offline sync can place them in *"Needs your attention"* (`M18`).
- Never send SMS directly inside the HTTP handler—only write the `SmsMessage` outbox row!

### 5. Next Milestone & Commit
- **Commit:** `feat(M15): implement idempotent ledger entries with transactional SMS receipt outbox`
- **Next:** `M16`

---

## `M16` — Ledger Reversals (`POST /entries/:id/reverse`)

### 1. Prerequisites
- `M15` committed.

### 2. Decision Brief
- **Target files (2–3 files):** `apps/api/src/services/ledger.ts`, `apps/api/src/routes/entries.ts`, `apps/api/src/routes/entries-reversal.test.ts`
- **Decisions encoded:**
  - `POST /api/v1/entries/:id/reverse`: requires non-empty `reason`.
  - Verifies original entry belongs to `req.shopId`, is not itself a `REVERSAL`, and has not already been reversed.
  - Inserts a `REVERSAL` entry with `amount = -original.amount` and `reversesId = original.id`, plus an `AuditEvent` in one transaction.

### 3. Acceptance Criteria
- [ ] Reversing a `+5000` credit appends a `-5000` reversal, bringing net effect to `0`.
- [ ] Attempting to reverse the same entry twice returns `409 ALREADY_REVERSED`.
- [ ] Original entry row is never mutated or deleted.

### 4. Gotchas
- Reversing a `PAYMENT_MOMO` should either be disallowed or flagged—confirm in domain rules: owners correct manual `CREDIT`/`PAYMENT_CASH` entries; guard against accidentally reversing a settled webhook payment without audit visibility.

### 5. Next Milestone & Commit
- **Commit:** `feat(M16): implement append-only ledger reversals with audit trail`
- **Next:** `M17`

---

## `M17` — Owner Dashboard Aggregates & Notification Bell

### 1. Prerequisites
- `M15` committed.

### 2. Decision Brief
- **Target files (3–4 files):** `apps/api/src/routes/dashboard.ts`, `apps/api/src/routes/notifications.ts`, `apps/api/src/routes/index.ts`, `apps/api/src/routes/dashboard.test.ts`
- **Decisions encoded:**
  - `GET /api/v1/dashboard`: computes `totalOwedPesewas`, `overdueCount`, `overdueTotalPesewas`, `dueSoonCount`, `paidThisWeekPesewas` (GMT week boundary), and overdue customer preview list.
  - `GET /api/v1/notifications`: aggregates unread events (new orders, confirmed MoMo payments, failed SMS messages).
  - `POST /api/v1/notifications/read`: marks notification IDs (or all) as read.

### 3. Acceptance Criteria
- [ ] Dashboard totals exactly match the sum of customer balances for `req.shopId` only.
- [ ] Paid-this-week total counts both `PAYMENT_CASH` and `PAYMENT_MOMO` (net of any reversals).

### 4. Gotchas
- Do not include customers with negative balances (overpaid surplus) as reducing other customers' owed totals unless explicitly netted—`totalOwed` = sum of `MAX(balance, 0)` across active customers.

### 5. Next Milestone & Commit
- **Commit:** `feat(M17): implement owner dashboard aggregates and notification bell endpoints`
- **Next:** `M18`

---

## `M18` — Offline Sync Protocol (`POST /api/v1/sync`)

### 1. Prerequisites
- `M13`, `M15` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/services/sync.ts`, `apps/api/src/routes/sync.ts`, `apps/api/src/routes/sync.test.ts`
- **Decisions encoded:**
  - `POST /api/v1/sync`: accepts `{ cursor?: string, mutations: SyncMutation[] }` (max **50 mutations** per request).
  - Processes mutations in client chronological order:
    - Ledger entries (`CREDIT`, `PAYMENT_CASH`): idempotent on `(shopId, clientId)`. Duplicate `clientId` returns accepted with existing server ID.
    - Customer create/edit: last-write-wins + `AuditEvent`.
    - Rejected mutations (e.g., customer archived or validation failure): returned in `rejected: [{ clientId, code, message }]`—never abort the rest of the batch and never silently drop.
  - Returns `{ accepted, rejected, changes: { customers, entries }, nextCursor }`.

### 3. Acceptance Criteria
- [ ] Pushing 3 offline credits twice results in 3 ledger entries total and 3 receipts total.
- [ ] One invalid/archived-customer mutation in a batch lands in `rejected` while the other valid mutations succeed.
- [ ] Pulling with `nextCursor` returns only subsequent changes.

### 4. Gotchas
- Use monotonic server timestamp + tie-breaker ID for `cursor` so clock skew on cheap Android phones never causes missed server changes!
- Reject batches > 50 items with `400 VALIDATION_ERROR`.

### 5. Next Milestone & Commit
- **Commit:** `feat(M18): implement batch offline sync push/pull protocol with cursor`
- **Next:** `M19`

---

## `M19` — R1 Backend Integration & Balance Reconciliation Gate Suite

### 1. Prerequisites
- `M04`, `M12`, `M14`, `M16`, `M17`, `M18` committed.

### 2. Decision Brief
- **Target files (2 files):** `apps/api/src/test/r1-gate.test.ts`, `apps/api/src/test/shop-isolation.test.ts`
- **Decisions encoded:**
  - End-to-end API scenario covering: sign up → PIN → shop setup → add customers → offline sync 3 credits → partial cash payment → reversal + replacement → dashboard check → cross-shop probe on every R1 route → run `reconcile()`.

### 3. Acceptance Criteria
- [ ] Entire backend test suite passes (`bun --filter @ka-book/api test`).
- [ ] Cross-shop isolation verified on every single R1 route.
- [ ] `reconcile()` confirms zero balance drift across all seeded and test customers.

### 4. Gotchas
- This is the **R1 Backend Gate**—do not proceed to R2 backend work until every test here is green.

### 5. Next Milestone & Commit
- **Commit:** `test(M19): add R1 backend integration, isolation, and reconciliation gate suite`
- **Next:** Track 4 → `M20` in [04-design-system-and-owner-app.md](./04-design-system-and-owner-app.md)
