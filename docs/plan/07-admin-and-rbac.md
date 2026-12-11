# Track 7 · Admin Portal & Role-Based Access Control (`M43`–`M52`)

> Load [00-session-context.md](./00-session-context.md) and [11-admin-and-rbac.md](../11-admin-and-rbac.md) before starting any milestone in this track.  
> **WBS:** `1.4.5` (Admin Portal Core & RBAC) · **Figma Page:** `06 · Admin portal` (`node-id=79-2`)

---

## `M43` — Shared RBAC Definitions, Admin Prisma Schema & `admin:create` CLI

### 1. Prerequisites
- `M01`, `M02`, `M04` committed.

### 2. Decision Brief
- **Target files (4–5 files):** `packages/shared/src/rbac.ts`, `packages/shared/src/errors.ts`, `packages/shared/src/schemas.ts`, `apps/api/prisma/schema.prisma`, `apps/api/src/scripts/createAdmin.ts`
- **Decisions encoded:**
  - Define all 23 `PERMISSIONS` (18 active + 5 reserved), `ROLE_KEYS` (`admin`, `support`, `payments`, `risk`, `finance`, `read_only`), and `ROLES` map in `packages/shared/src/rbac.ts` (re-exported from `@ka-book/shared`).
  - Add error codes `STEP_UP_REQUIRED`, `LAST_ADMIN`, and `SHOP_PAUSED` to `ERROR_CODES`.
  - Add Admin & RBAC Zod schemas (invite, role change, pause/flag reason, customer lookup reason, phone reveal, security settings, privacy request completion).
  - Extend `apps/api/prisma/schema.prisma` with the 8 new tables (`AdminRole`, `AdminRolePermission`, `AdminUser`, `AdminMfaFactor`, `AdminBackupCode`, `AdminSession`, `AdminInvite`, `PrivacyRequest`), `Shop.status` (`ACTIVE`/`PAUSED`/`CLOSED`) + `flagged` + pause metadata, and `AuditEvent` (`shopId` optional, `actorType`, `reason`, `sensitive`, `ip`).
  - Seed `admin_roles` & `admin_role_permissions` in `prisma/seed.ts`, and add one-off CLI script `bun --filter @ka-book/api admin:create --email ...`.

### 3. Acceptance Criteria
- [ ] `prisma validate` and `prisma generate` succeed; `@ka-book/shared` builds cleanly.
- [ ] `ROLES` matrix in `packages/shared/src/rbac.ts` matches [11-admin-and-rbac.md](../11-admin-and-rbac.md) 100%.
- [ ] `admin:create` rejects non-`@kabook.app` emails and never exposes a public sign-up route.

### 4. Gotchas
- Making `AuditEvent.shopId` nullable (`String?`) allows platform-wide admin events (team invites, security settings) while preserving existing shop-scoped queries.
- Rebuild `@ka-book/shared` (`bun --filter @ka-book/shared build`) before testing `apps/api`.

### 5. Next Milestone & Commit
- **Commit:** `feat(M43): add shared RBAC definitions, admin Prisma models, and admin:create CLI`
- **Next:** `M44`

---

## `M44` — Admin Sign-In, Mandatory Two-Step MFA & `kb_admin` Sessions

### 1. Prerequisites
- `M43` committed.

### 2. Decision Brief
- **Target files (4–5 files):** `apps/api/src/services/adminAuth.ts`, `apps/api/src/services/adminMfa.ts`, `apps/api/src/routes/admin/auth.ts`, `apps/api/src/routes/admin/auth.test.ts`
- **Decisions encoded:**
  - Implement all 13 sign-in & account routes under `/api/v1/admin`:
    - `POST /admin/auth/password` (Argon2id, min 12 chars, `@kabook.app` domain check, 5 tries → 15m lock).
    - `GET /admin/auth/google` & `/callback` (OpenID Connect adapter with `hd=kabook.app` + server-side domain re-check + mock/test mode).
    - `POST /admin/auth/totp` (6-digit TOTP with ±1 30s drift window, secret encrypted at rest via `ADMIN_MFA_KEY`).
    - `POST /admin/auth/webauthn/options` & `/verify` (WebAuthn security key flow).
    - `POST /admin/auth/backup-code` (single-use hashed backup codes).
    - `POST /admin/invites/:token/accept` (48h token, sets password or links Google, requires MFA enrollment before turning `active`).
    - `POST /admin/me/mfa/totp`, `POST /admin/me/mfa/webauthn`, `DELETE /admin/me/mfa/:id` (cannot remove last active MFA factor).
    - `GET /admin/me` (returns name, role, permission list) & `POST /admin/auth/logout`.
  - Session cookie `kb_admin`: `HttpOnly`, `Secure`, `SameSite=Strict`, **12 hours non-sliding**. Step-up refreshes `mfaAt` without extending `expiresAt`.

### 3. Acceptance Criteria
- [ ] First-factor login alone cannot access any work route until two-step MFA completes (`mfaAt` set).
- [ ] 5 consecutive wrong passwords or MFA codes lock the account for 15 minutes (`429`).
- [ ] Backup code works once and fails on replay; non-`@kabook.app` Google logins are rejected.

### 4. Gotchas
- Never log TOTP secrets, backup codes, or `kb_admin` tokens.
- Encrypt TOTP secrets using AES-256-GCM keyed from `ADMIN_MFA_KEY` (with safe dev/test fallback only when `NODE_ENV !== 'production'`).

### 5. Next Milestone & Commit
- **Commit:** `feat(M44): implement admin sign-in, mandatory TOTP/WebAuthn MFA, and 12h sessions`
- **Next:** `M45`

---

## `M45` — Admin RBAC Middleware, Server-Side Phone Masking & Paused-Shop Enforcement

### 1. Prerequisites
- `M44` committed.

### 2. Decision Brief
- **Target files (4 files):** `apps/api/src/middleware/adminAuth.ts`, `apps/api/src/utils/adminMasking.ts`, `apps/api/src/middleware/shopScope.ts`, `apps/api/src/middleware/adminAuth.test.ts`
- **Decisions encoded:**
  - `requireAdmin`: verifies `kb_admin` cookie, active `AdminUser`, non-revoked/non-expired session, and `mfaAt !== null`; attaches `req.admin` (`id`, `email`, `role`, `perms`, `mfaAt`, `sessionId`).
  - `can(permission)`: denies by default (`403 FORBIDDEN`) and attaches metadata (`__requiredPermission = permission`) onto the middleware function so the build-time router-table lint test can inspect every route!
  - `stepUp(minutes = 15)`: rejects with `401 STEP_UP_REQUIRED` when `mfaAt` is older than 15 minutes.
  - `needsReason`: validates `body.reason` (5–300 chars) via Zod.
  - `maskGhanaPhone()` serializer (`+233241230199` → `024 ••• 0199`) used by all admin serializers unless explicit reveal endpoint is called.
  - **Paused-Shop enforcement:** Update `requireOwner` / `shopScope` / owner write middleware so a shop with `status === 'PAUSED'` allows owner **GET reads** (with `shop.status: 'PAUSED'` visible to render the read-only banner) but blocks owner write routes (`POST/PATCH/PUT/DELETE` on entries, customers, sync, products, orders, reminders) with `403 SHOP_PAUSED`, while keeping Customer Portal reads and MoMo payments working!

### 3. Acceptance Criteria
- [ ] Unauthenticated, MFA-incomplete, disabled, or expired admin sessions receive `401`.
- [ ] Missing permission returns `403 FORBIDDEN`; stale `mfaAt` (>15m) returns `401 STEP_UP_REQUIRED`.
- [ ] A paused shop allows owner read routes (`GET /dashboard`, `GET /customers`) and blocks owner writes (`403 SHOP_PAUSED`).

### 4. Gotchas
- Keep `CLOSED` shops returning `403 FORBIDDEN` on **all** owner routes (reads and writes), while `PAUSED` shops stay read-only (`GET` allowed, writes return `403 SHOP_PAUSED`).

### 5. Next Milestone & Commit
- **Commit:** `feat(M45): add admin RBAC middleware, phone masking, and paused-shop enforcement`
- **Next:** `M46`

---

## `M46` — Admin Team & Roles + Audit Log APIs

### 1. Prerequisites
- `M45` committed.

### 2. Decision Brief
- **Target files (4 files):** `apps/api/src/services/adminTeam.ts`, `apps/api/src/routes/admin/team.ts`, `apps/api/src/routes/admin/audit.ts`, `apps/api/src/routes/admin/team.test.ts`
- **Decisions encoded:**
  - `GET /admin/team` (`team.read`): lists active/disabled staff, pending invites, and seeded roles + permissions.
  - `POST /admin/team/invites` (`team.manage`, `stepUp()`): validates `@kabook.app` email, generates 48h hashed token, writes `sensitive: true` `AuditEvent`.
  - `POST /admin/team/invites/:id/resend` (`team.manage`): rotates token & extends 48h expiry.
  - `PATCH /admin/team/:id/role` (`team.manage`, `stepUp()`): forbids self-role change (`403`), forbids demoting the last active `admin` (`409 LAST_ADMIN`), logs before/after role in `AuditEvent` (`sensitive: true`).
  - `POST /admin/team/:id/disable` (`team.manage`, `stepUp()`): forbids self-disable and disabling last active `admin` (`409 LAST_ADMIN`), revokes all active `admin_sessions` in the same transaction.
  - `GET /admin/audit` (`audit.read`): cursor-paged audit log with `?who=`, `?area=`, `?from=`, `?to=`, `?sensitive=true` filters.

### 3. Acceptance Criteria
- [ ] Self role change fails; demoting or disabling the last active `admin` returns `409 LAST_ADMIN`.
- [ ] Disabling an admin immediately revokes all of their sessions.
- [ ] Every mutation writes an append-only `AuditEvent` with `actorType: 'admin'`, `sensitive`, and IP.

### 4. Gotchas
- Never return `passwordHash`, TOTP secrets, or raw invite tokens after creation in `GET /admin/team`.

### 5. Next Milestone & Commit
- **Commit:** `feat(M46): implement admin team management, separation-of-duties, and audit log APIs`
- **Next:** `M47`

---

## `M47` — Admin Overview, Shops (Pause/Flag), Customer Lookup & Read-Only Transactions APIs

### 1. Prerequisites
- `M45` committed.

### 2. Decision Brief
- **Target files (5 files):** `apps/api/src/services/adminOps.ts`, `apps/api/src/routes/admin/overview.ts`, `apps/api/src/routes/admin/shops.ts`, `apps/api/src/routes/admin/customers.ts`, `apps/api/src/routes/admin/transactions.ts`
- **Decisions encoded:**
  - `GET /admin/overview?range=` (`overview.read`): platform-wide totals (active/paused shops, total owed, MoMo volume, SMS delivery rate, provider health status).
  - `GET /admin/shops?status=&q=&cursor=` & `GET /admin/shops/:id` (`shops.read`): shop metrics (total credit, repayment rate, SMS usage, masked owner phone).
  - `POST /admin/shops/:id/pause` & `/unpause` (`shops.pause`, `stepUp()`, `needsReason`): updates `Shop.status`, writes `sensitive: true` `AuditEvent`.
  - `POST /admin/shops/:id/flag` & `DELETE /admin/shops/:id/flag` (`shops.pause`, `needsReason`).
  - `POST /admin/shops/:id/sign-out-owner` (`shops.reset_owner_sessions`, `needsReason`): revokes all owner `Session` rows for that shop + `AuditEvent`.
  - `GET /admin/customers?phone=&reason=` (`customers.read`): requires `reason` ("Why you looked", min 5 chars), logs sensitive lookup in `AuditEvent`, returns **masked phones** only.
  - `GET /admin/customers/:id` (`customers.read`): balances across shops, phones masked.
  - `POST /admin/customers/:id/phone` (`customers.read_phone`, `needsReason`): returns unmasked E.164 phone + writes `sensitive: true` `AuditEvent`.
  - `GET /admin/transactions?type=&paidBy=&from=&to=&q=&cursor=` (`ledger.read`): strictly read-only ledger stream with masked customer phones.

### 3. Acceptance Criteria
- [ ] `GET /admin/customers` rejects searches missing a `reason` (`400 VALIDATION_ERROR`) and never exposes full phone numbers.
- [ ] `POST /admin/customers/:id/phone` returns full phone only for `admin`, `support`, and `risk` and logs a `sensitive: true` `AuditEvent`.
- [ ] Zero admin endpoints create, update, or delete `LedgerEntry` rows.

### 4. Gotchas
- Always mask owner and customer phones through `maskGhanaPhone()` in `/admin/shops`, `/admin/customers`, and `/admin/transactions`.

### 5. Next Milestone & Commit
- **Commit:** `feat(M47): implement admin overview, shop pause/flag, customer lookup, and transactions APIs`
- **Next:** `M48`

---

## `M48` — Admin Payments, SMS, Settings, Exports, Privacy Requests & Scalar OpenAPI Docs

### 1. Prerequisites
- `M34`, `M35`, `M47` committed (or mocks wired to gateway adapters for `recheck`/`settle`/`retry`).

### 2. Decision Brief
- **Target files (5 files):** `apps/api/src/routes/admin/payments.ts`, `apps/api/src/routes/admin/sms.ts`, `apps/api/src/routes/admin/settings.ts`, `apps/api/src/routes/admin/privacy.ts`, `apps/api/src/docs/openapi.ts`
- **Decisions encoded:**
  - `GET /admin/payments` (`payments.read`), `POST /admin/payments/recheck` & `POST /admin/payments/:id/settle` (`payments.recheck` — delegates strictly to the same settlement function used by the verified MoMo webhook!).
  - `GET /admin/sms`, `GET /admin/sms/summary` (`sms.read`), `POST /admin/sms/:id/retry` (`sms.retry`).
  - `GET /admin/settings` (`settings.read` — provider keys masked to last 4 chars), `PATCH /admin/settings/security` (`settings.security.manage`, `stepUp()`).
  - `POST /admin/exports` (`data.export`, `stepUp()` — queues CSV export job / signed 24h download link + `sensitive: true` `AuditEvent`).
  - `GET /admin/privacy-requests` & `POST /admin/privacy-requests/:id/complete` (`privacy_requests.manage`, `stepUp()` — triggers Act 843 anonymisation or export).
  - Mount all admin sub-routers under `/api/v1/admin` in `apps/api/src/routes/index.ts` and document all **43 `/admin/*` endpoints** in Scalar OpenAPI (`apps/api/src/docs/openapi.ts`).

### 3. Acceptance Criteria
- [ ] `GET /admin/settings` never returns full API keys or webhook secrets (last 4 characters only).
- [ ] `POST /admin/payments/:id/settle` uses the exact same idempotent settlement code path as `POST /webhooks/payments`.
- [ ] All 43 admin routes appear cleanly under `Admin · *` tags in `/api/v1/docs`.

### 4. Gotchas
- Keep `/admin/auth/*` mounted separately from the `requireAdmin`-guarded work router so public sign-in works while every work route enforces `requireAdmin` + `can()`.

### 5. Next Milestone & Commit
- **Commit:** `feat(M48): implement admin payments, SMS, settings, exports, privacy APIs and OpenAPI docs`
- **Next:** `M49`

---

## `M49` — Automated RBAC Security Gate Suite (30×6 Matrix, `can()` Lint & Masking Scan)

### 1. Prerequisites
- `M46`, `M47`, `M48` committed.

### 2. Decision Brief
- **Target files (2 files):** `apps/api/src/test/admin-rbac-matrix.test.ts`, `apps/api/src/test/admin-security.test.ts`
- **Decisions encoded:**
  - **Generated Route × Role Matrix Test:** Iterates all 30 admin work endpoints × all 6 roles (180 test cases), asserting allowed roles pass authorization (`!== 403`) and disallowed roles strictly return `403 FORBIDDEN`.
  - **Router-Table Lint Check:** Walks Express `adminWorkRouter.stack` recursively and fails if **any** registered work route lacks a `can(...)` middleware (`__requiredPermission`).
  - **Phone Masking Leak Scan:** Calls every read endpoint as `read_only`, `payments`, and `finance` against seeded unmasked E.164 phones (`+23324...`) and asserts zero regex matches for full Ghana phone numbers anywhere in the serialized JSON bodies!
  - **Step-Up, Separation & Audit Gate:** Verifies stale `mfaAt` (>15m) returns `401 STEP_UP_REQUIRED`, self role change fails, last-admin removal returns `409 LAST_ADMIN`, disabled user sessions fail immediately, and every write/sensitive read writes an `AuditEvent` with reason.

### 3. Acceptance Criteria
- [ ] All 180 role × route matrix assertions pass automatically.
- [ ] Router-table `can()` lint gate catches an intentionally unguarded test route and passes on the real admin router.
- [ ] Full backend suite (`bun --filter @ka-book/api test`), `typecheck`, and `build` are 100% green.

### 4. Gotchas
- This is the **Admin Backend Security Gate** — do not build Admin UI until every assertion here is green.

### 5. Next Milestone & Commit
- **Commit:** `test(M49): add 30x6 RBAC matrix, can() router lint, and phone-masking security gate`
- **Next:** `M50`

---

## `M50` — Admin UI Step A: Layout Shell, Sign-In + Two-Step MFA, Team & Audit Log

### 1. Prerequisites
- `M21`, `M22`, `M49` committed.

### 2. Decision Brief
- **Target files (6–8 focused files):** `apps/web/app/admin/layout.tsx`, `apps/web/components/admin/{AdminProvider.tsx,PermissionGate.tsx,DataTable.tsx,ReasonDialog.tsx,StepUpDialog.tsx,MaskedPhone.tsx}`, `apps/web/app/admin/{sign-in,two-step,team,audit}/page.tsx`
- **Decisions encoded:**
  - Pull exact desktop layouts from Figma `06 · Admin portal` (`79:2`) via `figma-design-to-code`: 256px sidebar, environment badge (`Production` / `Staging`), global search (`Ctrl K`), permission-filtered nav, friendly "Your role can't open this" denied view.
  - Reusable admin primitives: `PermissionGate`, `DataTable`, `StatCard`, `ReasonDialog` (min 5 chars + ticket suggestions), `StepUpDialog` (auto-retries original request on `STEP_UP_REQUIRED`), `MaskedPhone`.
  - Step A screens: `/admin/sign-in`, `/admin/two-step`, `/admin/team`, `/admin/audit`.

### 3. Acceptance Criteria
- [ ] Side nav hides routes the signed-in role cannot open; deep links show friendly access-denied card.
- [ ] Sensitive actions trigger `ReasonDialog` → automatic `StepUpDialog` retry when `STEP_UP_REQUIRED` is returned.

### 4. Gotchas
- Admin always requires network (no offline outbox in `/admin/*`); hide `/admin/plans`, `/admin/risk`, `/admin/support` from nav.

### 5. Next Milestone & Commit
- **Commit:** `feat(M50): build admin shell, RBAC UI primitives, sign-in, team, and audit screens`
- **Next:** `M51`

---

## `M51` — Admin UI Step B: Overview, Shops (+ Pause), Customer Lookup & Transactions

### 1. Prerequisites
- `M50` committed.

### 2. Decision Brief
- **Target files (5 files):** `apps/web/app/admin/page.tsx`, `apps/web/app/admin/shops/page.tsx`, `apps/web/app/admin/shops/[id]/page.tsx`, `apps/web/app/admin/customers/page.tsx`, `apps/web/app/admin/transactions/page.tsx`
- **Decisions encoded:**
  - `/admin` (Overview): KPI stat cards, range switcher, provider health banner.
  - `/admin/shops` & `/admin/shops/[id]`: status filter chips (Active, Flagged, Paused), pause/unpause with `ReasonDialog` + `StepUpDialog`, sign owner out, CSV export button gated by `data.export`.
  - `/admin/customers`: mandatory "Why you looked" reason input before search executes, masked phone rows, `Show full number` button gated by `customers.read_phone` + `ReasonDialog`.
  - `/admin/transactions`: strictly read-only filterable ledger table.

### 3. Acceptance Criteria
- [ ] Pausing a shop from `/admin/shops/[id]` flips the owner app into read-only mode with a clear banner.
- [ ] Read-only role sees zero action buttons across Overview, Shops, Customers, and Transactions.

### 4. Gotchas
- Never show full phone numbers in browser state until the user explicitly clicks `Show full number` and completes `ReasonDialog`.

### 5. Next Milestone & Commit
- **Commit:** `feat(M51): build admin overview, shops pause flow, customer lookup, and transactions UI`
- **Next:** `M52`

---

## `M52` — Admin UI Step C: MoMo Payments, SMS, Settings & Playwright Admin E2E

### 1. Prerequisites
- `M51` committed.

### 2. Decision Brief
- **Target files (5 files):** `apps/web/app/admin/payments/page.tsx`, `apps/web/app/admin/sms/page.tsx`, `apps/web/app/admin/settings/security/page.tsx`, `apps/web/app/admin/settings/privacy/page.tsx`, `tests/e2e/admin-rbac.spec.ts`
- **Decisions encoded:**
  - `/admin/payments`: status/network filters, "Check stuck payments" & "Settle" gated by `payments.recheck`.
  - `/admin/sms`: delivery summary, credit balance, one-tap Retry gated by `sms.retry`.
  - `/admin/settings/security` & `/admin/settings/privacy` (plus read-only status tabs for MoMo connections, SMS provider, Languages, Developers).
  - Playwright E2E (`tests/e2e/admin-rbac.spec.ts`): Support looks up a customer with a reason; Risk pauses a shop and Owner app turns read-only; Read-only sees zero action buttons.

### 3. Acceptance Criteria
- [ ] All 3 Playwright Admin RBAC flows pass end-to-end.
- [ ] Secrets on read-only settings tabs display last 4 characters only.

### 4. Gotchas
- Per Section 10 of [11-admin-and-rbac.md](../11-admin-and-rbac.md), Step C is also a clean trade-out candidate if pilot deadlines tighten.

### 5. Next Milestone & Commit
- **Commit:** `feat(M52): build admin payments, SMS, security/privacy settings UI and Playwright E2E`
- **Next:** Track 6 QA & Pilot Gate (`M39`–`M42`)
