# Track 6 · QA, CI/CD, Observability & Week 9 Pilot (`M39`–`M42`)

> Load [00-session-context.md](./00-session-context.md) before starting any milestone in this track.  
> **WBS:** `1.5` (Release 3 QA, Staging/Production Pipeline & Shop Pilot) · **Spec refs:** [09-testing-and-devops.md](../09-testing-and-devops.md), [10-delivery-and-decisions.md](../10-delivery-and-decisions.md)

---

## `M39` — Playwright E2E Suite (All 7 Core Flows + Offline Sync + Voice Guide)

### 1. Prerequisites
- `M25`–`M29`, `M35`, `M37` committed (all 7 flows implemented end-to-end).

### 2. Decision Brief
- **Target files (4 files):** `tests/e2e/onboarding-and-auth.spec.ts`, `tests/e2e/credit-and-reversals.spec.ts`, `tests/e2e/offline-sync.spec.ts`, `tests/e2e/portal-momo-orders.spec.ts`
- **Decisions encoded:**
  - Run on Playwright **Pixel 5 mobile viewport** covering every core flow in [01-product-and-scope.md](../01-product-and-scope.md):
    1. Flow 1 & 7: Sign up + voice guide first-tap playback + mute persistence + Welcome Back PIN unlock.
    2. Flow 2 & 3: Add credit (< 5 taps) + Got paid cash + reversal with struck-through history.
    3. Flow 4: Remind preview + send + 24h cooldown notice.
    4. Flow 5: Customer portal `/p/[token]` → last-4 check → Pay with MoMo → signed test webhook → balance updates within 10s.
    5. Flow 6: Customer portal credit order → owner accepts → ledger entry created.
    6. **Offline sync test:** Toggle Playwright `context.setOffline(true)`, add 3 credits, reconnect, assert all 3 sync **once** and 3 receipts queue **once**.

### 3. Acceptance Criteria
- [ ] `bun run test:e2e` passes reliably on mobile Chrome viewport against local/staging.
- [ ] All 6 must-have test cases from [09-testing-and-devops.md](../09-testing-and-devops.md) are green.

### 4. Gotchas
- Avoid hardcoded `waitForTimeout()` sleeps—assert on visible state transitions (`Syncing` → synced, balance updated).

### 5. Next Milestone & Commit
- **Commit:** `test(M39): add Playwright mobile E2E suite for all 7 core flows and offline sync`
- **Next:** `M40`

---

## `M40` — GitHub Actions CI/CD Pipeline (Checks, Reconciliation & Staged Deploys)

### 1. Prerequisites
- `M04`, `M19`, `M39` committed.

### 2. Decision Brief
- **Target files (2 files):** `.github/workflows/ci.yml`, `.github/workflows/deploy.yml`
- **Decisions encoded:**
  - `ci.yml` on every PR and push to `main`:
    1. `bun install --frozen-lockfile`
    2. Build `@ka-book/shared`
    3. Typecheck & lint across all workspaces
    4. Run Vitest unit + Supertest integration tests (against ephemeral Postgres service container)
    5. Run Prisma `migrate deploy` + `seed` + **balance reconciliation check** (`reconcile`)
    6. Run Playwright E2E suite
  - `deploy.yml`:
    - Auto-deploy `main` to **staging** (Vercel preview/staging + Koyeb staging + Neon staging branch).
    - Manual deploy to **pilot (production)** only from a signed/tagged release (`v*`) after milestone gate sign-off, executing backwards-compatible `prisma migrate deploy` before traffic switchover.

### 3. Acceptance Criteria
- [ ] Opening a PR automatically runs all checks and blocks merge if any check or reconciliation test fails.
- [ ] Tagged release workflow runs cleanly and verifies `/api/v1/health` post-deploy.

### 4. Gotchas
- Never store live payment keys in GitHub Secrets—sandbox keys only across staging and pilot.
- Every Prisma migration merged after staging launch must be backwards-compatible with the currently running API container.

### 5. Next Milestone & Commit
- **Commit:** `ci(M40): add GitHub Actions CI pipeline with reconciliation gate and staged deploys`
- **Next:** `M41`

---

## `M41` — Observability, Uptime Monitoring, Backup Drill & Budget Guard

### 1. Prerequisites
- `M06`, `M34`, `M40` committed.

### 2. Decision Brief
- **Target files (3–4 files):** `apps/api/src/utils/sentry.ts`, `apps/web/instrumentation.ts`, `apps/api/src/jobs/healthDigest.ts`, `docs/runbooks/backup-and-budget.md`
- **Decisions encoded:**
  - Wire **Sentry** into both `apps/web` and `apps/api` with release tags and PII scrubbing (`beforeSend` stripping phone numbers, tokens, PINs, OTPs).
  - Configure 5-minute external uptime check against `GET /api/v1/health`.
  - Implement `healthDigest.ts`: daily summary (job failures, failed SMS count, stuck `PENDING` payments, sync errors) posted to the team channel.
  - Document and execute one **Neon backup + restore test** into a temporary branch before Week 9 pilot, plus weekly **GH₵ 500** SMS/hosting spend log.

### 3. Acceptance Criteria
- [ ] Test error thrown in staging appears in Sentry with release tag and zero leaked PII.
- [ ] Neon backup restore drill passes and is verified with `reconcile()`.

### 4. Gotchas
- Verify Sentry DSN is optional in local dev so local runs work offline with zero telemetry errors.

### 5. Next Milestone & Commit
- **Commit:** `feat(M41): wire Sentry with PII scrubbing, daily health digest, and restore runbook`
- **Next:** `M42`

---

## `M42` — Accessibility Audit, Low-End Android 3G Pass & Week 9 Shop Pilot Gate

### 1. Prerequisites
- `M38`, `M39`, `M40`, `M41` committed.
- **Open decisions resolved:** Real support phone number, MTN `*170#` help text verified on device, Act 843 privacy notice reviewed.

### 2. Decision Brief
- **Target files (2 files):** `tests/e2e/a11y.spec.ts`, `docs/runbooks/week-9-pilot-checklist.md`
- **Decisions encoded:**
  - Automated `@axe-core/playwright` audit across Owner App and Customer Portal asserting zero critical/serious WCAG AA violations (contrast ≥ 4.5:1, accessible names, visible focus rings).
  - Manual verification checklist:
    - 200% browser text scaling + Twi (+30% label width) without clipping.
    - Real low-end Android Chrome on slow-3G throttle: customer portal `< 100 KB` JS & `< 3s` readable, keypad responsiveness, offline audio guide playback.
    - Week 9 Pilot protocol for **≥ 3 real Ghanaian shops**: timed Add Credit task (`< 30s`, `< 5 taps`), sync failure log, SMS delivery rate tracking, and change-log triage for pilot bugs.

### 3. Acceptance Criteria
- [ ] `a11y.spec.ts` passes with zero serious/critical axe violations.
- [ ] Portal JS budget (`< 100 KB`) and slow-3G load (`< 3s`) confirmed in Lighthouse / Chrome DevTools.
- [ ] Full [Milestone Gate Checklist](../10-delivery-and-decisions.md#milestone-gate-checklist) signed off for M4/M5.

### 4. Gotchas
- Never turn on live MoMo keys during the pilot—the pilot uses **sandbox MoMo** + **real SMS** as specified in [09-testing-and-devops.md](../09-testing-and-devops.md).

### 5. Next Milestone & Commit
- **Commit:** `test(M42): add axe accessibility suite and Week 9 shop pilot readiness checklist`
- **Next:** Pilot launch (`M5` final presentation & report)
