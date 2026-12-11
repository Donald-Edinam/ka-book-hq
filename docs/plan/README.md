# Ka Book · Decision-Driven Feature Build Plan

> Grounded in [*The unit of work in AI-assisted development is the decision, not the line of code*](https://donaldedinam.me/writing/the-unit-of-work-in-ai-assisted-development-is-the-decision) and the complete Ka Book engineering specs in [`docs/`](../README.md).

## How We Build Every Feature (The 5-Step Milestone Loop)

Instead of prompting *"build the ledger module"* or *"build the portal"* in one shot—which outsources architectural decisions to defaults and produces incoherent diffs—every feature in Ka Book is decomposed into **42 atomic Decision Milestones (`M01`–`M42`)**.

Each milestone is small enough to verify by eye (**1–4 files**), encodes one clear decision, and contains five interconnected sections:

1. **Prerequisites** — Named prior milestones that must be verified and committed first.
2. **Decision Brief** — Exact scope, file boundaries, and design choices already decided.
3. **Acceptance Criteria** — Concrete, testable checks that gate moving forward.
4. **Gotchas** — Invariants and failure modes that compound across milestones.
5. **Next Milestone** — Explicit handoff pointer + commit message template.

### Execution Loop

```text
[1. Context] Load docs/plan/00-session-context.md once per session
      ↓
[2. Brief]   Pick the next unblocked milestone (Mxx) from its track file
      ↓
[3. Build]   Implement strictly within the bounded files & decisions
      ↓
[4. Verify]  Run typecheck + tests + visual/spec check against every criterion
      ↓
[5. Commit]  1 milestone = 1 commit (git log becomes a narrative of decisions)
```

---

## Master Milestone Roadmap (`M01`–`M42`)

### Track 1 — Foundation, Data Model & Ledger Core (`WBS 1.3` · R1)
*File:* [01-foundation-and-data.md](./01-foundation-and-data.md)

| ID | Milestone | Scope (Target Files) | Status |
| --- | --- | --- | --- |
| `M01` | Full 10-entity Prisma schema & Neon migration config | `schema.prisma`, `.env.example` | `[x]` |
| `M02` | Shared Zod schemas, error codes & pesewa money helpers | `packages/shared/src/*` | `[x]` |
| `M03` | Pure ledger balance, overdue (>30d) & due-soon (≤14d) engine | `api/src/ledger/*`, unit tests | `[x]` |
| `M04` | Dev seed (2 shops, 40 customers) & balance reconciliation script | `prisma/seed.ts`, `src/ledger/reconcile.ts` | `[x]` |
| `M05` | API conventions: unified error shape, `validate(schema)` & cookies | `middleware/errors.ts`, `validate.ts`, `app.ts` | `[x]` |
| `M06` | Vitest + Supertest integration harness & DB-aware `/health` | `api/vitest.config.ts`, `test/setup.ts`, `routes/index.ts` | `[x]` |

### Track 2 — Owner Auth, Sessions & Shop Settings (`WBS 1.3` · R1)
*File:* [02-auth-and-shop.md](./02-auth-and-shop.md)

| ID | Milestone | Scope (Target Files) | Status |
| --- | --- | --- | --- |
| `M07` | OTP generation, hashing, rate limits & `/auth/otp` (+ voice call) | `routes/auth.ts`, `middleware/rateLimit.ts`, `services/otp.ts` | `[x]` |
| `M08` | OTP verification, owner provisioning & `HttpOnly` sliding session | `routes/auth.ts`, `services/session.ts` | `[x]` |
| `M09` | Argon2id 4-digit PIN set, unlock, reset & lockout counters | `routes/auth.ts`, `services/pin.ts` | `[x]` |
| `M10` | `requireOwner` + `shopScope` middleware & `/me`, `/logout(-all)` | `middleware/auth.ts`, `shopScope.ts`, `routes/auth.ts` | `[x]` |
| `M11` | Shop profile, credit terms, voice flag & MoMo setup/name-check | `routes/shop.ts`, `payments/nameCheck.ts` | `[x]` |
| `M12` | Shop CSV export, account closure & cross-shop isolation test suite | `routes/shop.ts`, `test/shop-isolation.test.ts` | `[x]` |

### Track 3 — Customers, Append-Only Ledger, Dashboard & Sync (`WBS 1.3` · R1)
*File:* [03-customers-ledger-sync.md](./03-customers-ledger-sync.md)

| ID | Milestone | Scope (Target Files) | Status |
| --- | --- | --- | --- |
| `M13` | Customers CRUD, status/search filtering & bulk contact import | `routes/customers.ts`, `services/customers.ts` | `[x]` |
| `M14` | Archive/restore, hashed 32-byte portal link reset & Act 843 anonymisation | `routes/customers.ts`, `utils/portalToken.ts` | `[x]` |
| `M15` | Ledger entries (`CREDIT`, `PAYMENT_CASH`) + `clientId` idempotency + SMS outbox | `routes/entries.ts`, `services/ledger.ts` | `[x]` |
| `M16` | Ledger entry reversal (`REVERSAL` + `reversesId` + `AuditEvent`) | `routes/entries.ts`, `services/ledger.ts` | `[x]` |
| `M17` | Owner dashboard aggregates & notification bell endpoints | `routes/dashboard.ts`, `routes/notifications.ts` | `[x]` |
| `M18` | Offline sync protocol (`POST /sync`: 50-batch push + cursor pull) | `routes/sync.ts`, `services/sync.ts` | `[x]` |
| `M19` | R1 backend integration & balance reconciliation gate suite | `test/r1-gate.test.ts`, `test/shop-isolation.test.ts` | `[x]` |

### Track 4 — Design System, Voice Guide & Owner PWA (`WBS 1.2 / 1.3` · R1)
*File:* [04-design-system-and-owner-app.md](./04-design-system-and-owner-app.md)

| ID | Milestone | Scope (Target Files) | Status |
| --- | --- | --- | --- |
| `M20` | Figma CSS tokens, `Manrope`/`Caveat` fonts & contrast-safe palette | `styles/tokens.css`, `globals.css`, `layout.tsx` | `[x]` |
| `M21` | Core UI primitives (`Button`, `Avatar`, `Badge`, `NavItem`, SVG sprite) | `apps/web/components/*` | `[x]` |
| `M22` | Money & interaction primitives (`Keypad`, `AmountField`, `CustomerRow`, `Sheet`, `Toast`) | `apps/web/components/*` | `[x]` |
| `M23` | `AudioGuide` player (Playing/Paused/Muted), `highlightAt` ring & clip manifest | `components/AudioGuide.tsx`, `lib/audio/*` | `[x]` |
| `M24` | Dexie schema, TanStack Query persistence, sync client & 3-state sync bar | `lib/offline/*`, `components/SyncStatusBar.tsx` | `[x]` |
| `M24.5` | Public Ka Book Landing Page (Figma `08 · Landing page` v2, interactive calculator & FAQ) | `app/page.tsx`, `components/landing/*` | `[x]` |
| `M25` | Owner onboarding (9 steps + voice guide) & Welcome Back PIN unlock | `app/(owner)/onboarding/*`, `app/(owner)/unlock/*` | `[ ]` |
| `M26` | Customers home/dashboard (overdue first, search, install prompt after 1st credit) | `app/(owner)/home/page.tsx`, `components/InstallPrompt.tsx` | `[ ]` |
| `M27` | Add Credit & Got Paid (cash) flows with check screen & offline outbox write | `app/(owner)/credit/*`, `app/(owner)/paid/*` | `[ ]` |
| `M28` | Customer detail, struck-through reversals & Remind preview/status screen | `app/(owner)/customers/[id]/*`, `reminders/*` | `[ ]` |
| `M29` | Owner Settings, Products catalogue & Orders accept/decline screens | `app/(owner)/settings/*`, `products/*`, `orders/*` | `[ ]` |

### Track 5 — Commerce, Gateways, Worker & Customer Portal (`WBS 1.4` · R2)
*File:* [05-commerce-portal-and-worker.md](./05-commerce-portal-and-worker.md)

| ID | Milestone | Scope (Target Files) | Status |
| --- | --- | --- | --- |
| `M30` | Week 1 gateway spike + Payment & SMS adapter interfaces + local mocks | `src/payments/*`, `src/sms/*` | `[x]` |
| `M31` | Products API & signed product photo upload URLs | `routes/products.ts`, `routes/uploads.ts` | `[x]` |
| `M32` | Credit orders API (list, detail, transactional accept → `CREDIT`, decline) | `routes/orders.ts`, `services/orders.ts` | `[x]` |
| `M33` | SMS templates (≤160 chars EN + TW stub) & reminder/retry APIs (24h cap) | `src/sms/templates.ts`, `routes/sms.ts`, `routes/customers.ts` | `[x]` |
| `M34` | Background worker: SMS queue (1/5/30m retries, 20:00–07:00 GMT quiet hours) & SMS webhook | `src/jobs/smsQueue.ts`, `routes/webhooks.ts` | `[x]` |
| `M35` | MoMo sandbox charge, signed payment webhook (`express.raw`) & reconciliation job | `routes/webhooks.ts`, `jobs/reconciliation.ts`, `routes/payments.ts` | `[x]` |
| `M36` | Customer portal API (`portalToken`, last-4-digit 15m pass, entries, orders, payments) | `middleware/portalToken.ts`, `routes/portal.ts` | `[x]` |
| `M37` | Customer portal SSR UI (`/p/[token]`, <100KB JS, `noindex`, MoMo poll, credit order) | `app/(portal)/p/[token]/*` | `[ ]` |
| `M38` | Recorded EN/TW voice clips (Opus/MP3 <300KB total) & Workbox precache verification | `public/audio/en/*`, `public/audio/tw/*`, SW config | `[ ]` |

### Track 6 — QA, CI/CD, Observability & Week 9 Pilot (`WBS 1.5` · R3)
*File:* [06-qa-ci-and-pilot.md](./06-qa-ci-and-pilot.md)

| ID | Milestone | Scope (Target Files) | Status |
| --- | --- | --- | --- |
| `M39` | Playwright E2E suite for all 7 core flows + offline 3-credit sync + voice mute | `tests/e2e/*.spec.ts` | `[ ]` |
| `M40` | GitHub Actions CI/CD (lint, typecheck, tests, reconciliation, staging & tagged prod) | `.github/workflows/ci.yml`, `deploy.yml` | `[ ]` |
| `M41` | Sentry error tracking, `/health` uptime, daily health digest & Neon restore drill | `apps/web/sentry.*`, `apps/api/src/utils/sentry.ts`, `jobs/digest.ts` | `[ ]` |
| `M42` | Accessibility audit (axe, 200% text, Twi +30%), slow-3G Android pass & Pilot gate | `tests/e2e/a11y.spec.ts`, pilot checklist | `[ ]` |

### Track 7 — Admin Portal (Core) & RBAC (`WBS 1.4.5` · Approved Change · R2/R3)
*File:* [07-admin-and-rbac.md](./07-admin-and-rbac.md) · *Spec:* [11-admin-and-rbac.md](../11-admin-and-rbac.md)

| ID | Milestone | Scope (Target Files) | Status |
| --- | --- | --- | --- |
| `M43` | Shared RBAC (`rbac.ts`), 8 Admin Prisma tables, `Shop.status/flagged` & `admin:create` CLI | `packages/shared/src/rbac.ts`, `schema.prisma`, `scripts/createAdmin.ts` | `[x]` |
| `M44` | Admin sign-in (Google OIDC + Argon2id), mandatory TOTP/WebAuthn MFA & 12h `kb_admin` cookie | `services/adminAuth.ts`, `adminMfa.ts`, `routes/admin/auth.ts` | `[x]` |
| `M45` | RBAC middleware (`requireAdmin`, `can`, `stepUp`, `needsReason`), phone masking & paused-shop guard | `middleware/adminAuth.ts`, `utils/adminMasking.ts`, `middleware/shopScope.ts` | `[x]` |
| `M46` | Admin Team & Roles (invite, role change, disable, `LAST_ADMIN`) & Audit Log APIs | `services/adminTeam.ts`, `routes/admin/team.ts`, `audit.ts` | `[x]` |
| `M47` | Admin Overview, Shops (pause/flag/sign-out-owner), Customer lookup ("Why you looked") & Transactions | `services/adminOps.ts`, `routes/admin/{overview,shops,customers,transactions}.ts` | `[x]` |
| `M48` | Admin Payments (recheck/settle), SMS, Settings, Exports, Privacy Requests & Scalar OpenAPI docs | `routes/admin/{payments,sms,settings,privacy}.ts`, `docs/openapi.ts` | `[x]` |
| `M49` | Automated RBAC Security Gate (30×6 matrix, `can()` router lint, phone-masking scan & step-up tests) | `test/admin-rbac-matrix.test.ts`, `test/admin-security.test.ts` | `[x]` |
| `M50` | Admin UI Step A: Desktop shell, `PermissionGate`, Sign-in/2FA, Team & Roles, Audit Log | `app/admin/*`, `components/admin/*` | `[ ]` |
| `M51` | Admin UI Step B: Overview, Shops (+ Pause), Customer Lookup ("Why you looked") & Transactions | `app/admin/{page,shops,customers,transactions}/*` | `[ ]` |
| `M52` | Admin UI Step C: MoMo Payments, SMS, Security/Privacy Settings & Playwright Admin E2E | `app/admin/{payments,sms,settings}/*`, `tests/e2e/admin-rbac.spec.ts` | `[ ]` |

### Track 8 — Shop Owner Mobile App — Expo / React Native (`M53`–`M59`)
*File:* [08-mobile-owner-app.md](./08-mobile-owner-app.md)

| ID | Milestone | Scope (Target Files) | Status |
| --- | --- | --- | --- |
| `M53` | Expo workspace scaffold (`apps/mobile`), theme tokens & mobile Bearer session support | `apps/mobile/*`, `apps/api/src/services/session.ts` | `[x]` |
| `M54` | Offline SQLite store, sync outbox engine (`/sync`) & `expo-secure-store` vault | `apps/mobile/src/lib/db.ts`, `sync.ts`, `auth.ts` | `[ ]` |
| `M55` | Mobile design system primitives (`MoneyKeypad`, `PinPad`, `CustomerRow`) & EN/TW audio | `apps/mobile/src/components/*` | `[ ]` |
| `M56` | Owner onboarding, OTP sign-in, 4-digit PIN lock & shop/MoMo setup | `apps/mobile/src/app/(auth)/*` | `[ ]` |
| `M57` | Home dashboard, overdue-first customer book & native `expo-contacts` import | `apps/mobile/src/app/(tabs)/*` | `[ ]` |
| `M58` | Fast offline-first Credit / Cash payment recording & entry reversal | `apps/mobile/src/app/customer/[id].tsx` | `[ ]` |
| `M59` | Products (camera → R2), Credit orders, Reminders & EAS Android APK build config | `apps/mobile/eas.json`, `products/*`, `orders/*` | `[ ]` |

---

## Release Gate Alignment

- **M1 / M2 (Discovery & R1 Foundation):** Complete `M01`–`M19` + `M20`–`M29` (plus `M30` Week 1 spike in parallel).
- **M3 (Critical Gate — end of Week 8):** Complete `M30`–`M38` (MoMo sandbox webhook + real SMS delivery verified on staging).
- **M4 / M5 (R3 QA & Week 9–10 Pilot):** Complete `M39`–`M42` and pass the [Milestone Gate Checklist](../10-delivery-and-decisions.md#milestone-gate-checklist).

---

## Pre-Code Decisions Required Before Hitting Blocked Milestones

Resolve these open questions from [10-delivery-and-decisions.md](../10-delivery-and-decisions.md) before starting the milestone that depends on them:

- **Before `M30` (Week 1):** Choose Payment gateway (Paystack vs. Hubtel) and SMS gateway (Arkesel vs. Hubtel vs. mNotify); submit Ka Book sender ID application.
- **Before `M25`:** Decide whether *"Photo of my paper book"* stays out of scope (remove from onboarding) or gets a formal change request.
- **Before `M28` / `M37`:** Finalise Figma screens for sync states, failed/pending MoMo payment, undelivered SMS, correcting an entry, and disputed balance.
- **Before `M38`:** Sign off fluent Twi captions (`ɛ`, `ɔ`) and voice recordings.
- **Before `M42` (Pilot):** Confirm real support phone number, verify MTN `*170#` help copy on a device, and complete legal review of Act 843 privacy notice and retention periods.
