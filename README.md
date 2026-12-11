# Ka Book (`group-19-KaBook`)

> **DCIT 323 — Group 19** · Course Ref: `CDC6-FE5E`

**Ka Book** replaces the paper credit book in Ghanaian shops with an offline-first mobile web app (PWA) for shop owners and an SMS-linked self-service portal for their customers—built and piloted over 10 weeks on a budget under **GH₵ 500**.

---

## Product Goals

| Objective | Target | Verification |
| --- | --- | --- |
| Digitise credit records | Save a credit sale in **< 30 seconds**, **< 5 taps** | Timed task in Week 9 shop pilot |
| Zero balance drift | Customer balance always equals `SUM(ledger_entries)` | Automated reconciliation check on every build |
| Online repayment | Sandbox MoMo payment updates balance in **< 10 seconds** | Sandbox E2E webhook test |
| Faster collection | Send a polite SMS reminder in **2 taps** with delivery status | SMS provider delivery webhooks |
| On-time delivery | All 5 milestones passed by Week 10 | Phase gate checklists |

---

## Core Architecture

```mermaid
flowchart LR
  Web["apps/web\nNext.js 16 PWA + Dexie Outbox"] -->|HTTPS /api/v1 & /sync| Api["apps/api\nExpress.js + Prisma"]
  Portal["apps/web\nCustomer Portal /p/[token]"] -->|HTTPS /api/v1/portal| Api
  Api --> Db[("Neon PostgreSQL")]
  Api --> Pay["MoMo Sandbox Gateway"]
  Pay -->|Signed Webhook| Api
  Worker["apps/api/src/jobs\nSMS, Reminders, Reconciliation"] <--> Db
  Worker --> Sms["Ghana SMS Gateway"]
  Sms -->|Delivery Report| Api
```

### Non-Negotiable Engineering Rules

- **Append-only ledger:** Entries are never updated or deleted; corrections use a `REVERSAL` entry referencing `reversesId` plus a new entry.
- **Integer pesewas everywhere:** GH₵ 1 = `100` pesewas. No floats for money in DB, API, or calculations; format (`GH₵ 1,234.50`) only in the UI.
- **Signed webhooks only:** A MoMo payment updates a customer's balance *only* after verifying the payment gateway's webhook signature on the raw body.
- **Offline-first & idempotent:** Owner writes queue locally in Dexie with a client UUID (`clientId`) so retries never double-credit.
- **Shop isolation & Act 843 privacy:** Every owner query scopes strictly by session `shopId`; portal links use hashed 32-byte tokens with last-4-digit verification for payments and orders.

---

## Repository Structure

```text
group-19-KaBook/
├── apps/
│   ├── web/                       Next.js 16 front end (PWA)
│   │   ├── app/(owner)/           Owner dashboard, keypad, customers, orders, settings
│   │   ├── app/(portal)/p/[token] Token-gated customer balance & MoMo portal
│   │   ├── components/            Design-system UI components (Figma tokens)
│   │   ├── lib/offline/           Dexie IndexedDB schema & sync outbox
│   │   ├── lib/audio/             Voice-guided onboarding player & clip manifest
│   │   ├── public/audio/en|tw/    English & Twi voice clips (precached)
│   │   └── vercel.json            Vercel monorepo build config
│   └── api/                       Express.js TypeScript backend
│       ├── Dockerfile             Multi-stage production image for Koyeb
│       ├── src/app.ts             Express app, security middleware, `/api/v1` routers
│       ├── src/routes/            auth, shop, customers, entries, sync,
│       │                          products, orders, portal, webhooks
│       ├── src/middleware/        auth, shopScope, rateLimit, errors
│       ├── src/ledger/            Balance computation & money helpers
│       ├── src/payments/          MoMo sandbox gateway adapter
│       ├── src/sms/               SMS gateway adapter & <=160-char templates
│       ├── src/jobs/              Worker: SMS queue, reminders, reconciliation
│       └── prisma/                schema.prisma (Neon pooled + direct), migrations, seed
├── packages/
│   └── shared/                    Shared Zod schemas, TypeScript types & money helpers
├── tests/
│   └── e2e/                       Playwright end-to-end suite (mobile & desktop)
└── docs/                          Full broken-down engineering documentation
```

---

## Engineering Documentation

All specifications from the Ka Book Engineering Reference are organized under [`docs/`](./docs/README.md):

| # | Document | Summary |
| --- | --- | --- |
| 01 | [Product & Scope](./docs/01-product-and-scope.md) | Objectives, in/out of scope, personas, and the 7 core user flows |
| 02 | [Architecture & Stack](./docs/02-architecture-and-stack.md) | System diagram, tech stack decisions, hosting, and repo layout |
| 03 | [Data Model & Ledger Rules](./docs/03-data-model.md) | Entities, entry types, pesewa storage, overdue/due-soon rules |
| 04 | [API Reference (`/api/v1`)](./docs/04-api-reference.md) | All 55 endpoints across 11 groups, conventions, rate limits, middleware |
| 05 | [Owner App & Customer Portal](./docs/05-owner-app-and-portal.md) | PWA screens, client state, portal token security, 3G performance budget |
| 06 | [Payments & SMS](./docs/06-payments-and-sms.md) | MoMo sandbox webhook flow, reconciliation, SMS templates & quiet hours |
| 07 | [Voice Guide & Offline Sync](./docs/07-voice-and-offline.md) | English/Twi voice onboarding clips, Dexie outbox & `POST /sync` protocol |
| 08 | [Security & Design System](./docs/08-security-and-design.md) | OTP + Argon2id PIN auth, Act 843 compliance, Figma tokens & accessibility |
| 09 | [Testing & DevOps](./docs/09-testing-and-devops.md) | Vitest/Supertest/Playwright suite, Week 9 pilot, CI/CD & monitoring |
| 10 | [Delivery Plan & Decisions](./docs/10-delivery-and-decisions.md) | 10-week WBS, milestone gates, change control, risks & open questions |

### Decision-Driven Feature Build Plan (`M01`–`M42`)

Every feature in Ka Book is broken into 1–4 file decision milestones (Prerequisites → Decision Brief → Acceptance Criteria → Gotchas → 1 Commit) under [`docs/plan/`](./docs/plan/README.md), anchored by a single reusable [Session Context Brief](./docs/plan/00-session-context.md).

---

## Getting Started

### Prerequisites

- [Bun](https://bun.sh/) `>= 1.4`
- PostgreSQL database (local Postgres or a free [Neon](https://neon.tech/) branch)

### 1. Install Dependencies

```bash
bun install
```

### 2. Configure Environment Variables

Copy the API environment template and fill in your Neon / local PostgreSQL URLs:

```bash
cp apps/api/.env.example apps/api/.env
```

Key variables in `apps/api/.env`:

- `DATABASE_URL` — Pooled Neon PostgreSQL URL (`-pooler` host) for Prisma Client runtime queries
- `DIRECT_URL` — Direct (unpooled) PostgreSQL URL for `prisma migrate`
- `CLIENT_URL` — Frontend origin for CORS (default `http://localhost:3000`)

### 3. Build Shared Package & Run Dev Servers

```bash
# Build @ka-book/shared first
bun --filter @ka-book/shared build

# Generate Prisma client (after setting DATABASE_URL / DIRECT_URL)
bun --filter @ka-book/api db:generate

# Start Express API (http://localhost:4000/api/v1/health · Scalar docs at /api/v1/docs)
bun run dev:api

# Start Next.js PWA (http://localhost:3000)
bun run dev:web
```

### Useful Workspace Scripts

```bash
bun run build          # Build all workspaces
bun run typecheck      # Typecheck all workspaces
bun run test:e2e       # Run Playwright E2E tests (tests/e2e/)
```

---

## Hosting & Deployment

| Component | Host | Region / Config |
| --- | --- | --- |
| Frontend (`apps/web`) | **Vercel** | Root directory `apps/web` ([apps/web/vercel.json](./apps/web/vercel.json)) |
| Backend API (`apps/api`) | **Koyeb** | Frankfurt (`fra`), Docker build from [apps/api/Dockerfile](./apps/api/Dockerfile), health check `/api/v1/health` |
| Database | **Neon PostgreSQL** | AWS Europe Frankfurt (`eu-central-1`), co-located with Koyeb |

---

## Branching & Contributing

- Create one branch per task named after its WBS code (e.g. `1.3-credit-ledger`).
- Keep pull requests small (`<= 400` lines) and include screenshots compared against Figma for UI changes.
- Every PR must pass typecheck, lint, unit/integration tests, and Playwright E2E checks before merging to `main`.
