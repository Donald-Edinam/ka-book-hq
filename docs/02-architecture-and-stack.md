# System Architecture, Tech Stack, and Repo Structure

> Source: Ka Book Engineering Documentation (Nov 30, 2026 · @Donald Edinam) — Sections 4–5

## 1. System Architecture

A Next.js front end serves both the owner app and the customer portal, and an Express.js API behind it owns all data. PostgreSQL is the single source of truth, and all slow or unreliable work (SMS delivery, reminders, payment reconciliation) runs in a background worker.

```mermaid
flowchart LR
  Owner["Owner App (PWA)\nNext.js + Dexie Outbox"] -->|HTTPS /api/v1 & /sync| API["Express.js API\nNode/Bun + Prisma"]
  Customer["Customer Portal\n/p/[token]"] -->|HTTPS /api/v1/portal| API
  API --> DB[("PostgreSQL\n(Neon)")]
  API -->|Charge Request| PayGW["Payment Gateway\n(MoMo Sandbox)"]
  PayGW -->|Signed Webhook| API
  Worker["Background Worker\n(src/jobs)"] <-->|SMS Outbox / Reconciliation| DB
  Worker -->|Send SMS| SmsGW["SMS Gateway\n(Ghana Local)"]
  SmsGW -->|Delivery Report Webhook| API
  SmsGW -.->|SMS Link & Receipts| Customer
```

### How Data Flows

- Owners sync their on-phone outbox to the Express API; customers arrive via SMS links.
- The API writes to PostgreSQL and asks the payment gateway to initiate a charge; the gateway's **signed webhook** is the only thing that records a MoMo payment in the ledger.
- The worker reads the SMS outbox from PostgreSQL and delivers messages through the SMS gateway.

### Why This Shape

- Two small deployables in one repo (Next.js front end; Express API with its worker) keep hosting free and the team on one language (TypeScript).
- The **outbox pattern** (writing the SMS row in the same transaction as the ledger entry) means a receipt is never lost and never sent for an entry that failed.
- External gateways sit behind adapter interfaces, so swapping a provider touches one folder.

---

## 2. Tech Stack

**Proposed / Agreed:** one TypeScript monorepo with a Next.js mobile web app (PWA), an Express.js API, PostgreSQL, and two Ghanaian-market providers (payments and SMS), all on free or near-free tiers to stay under GH₵ 500.

| Layer | Choice | Why |
| --- | --- | --- |
| Owner app + customer portal | Next.js (React, TypeScript), PWA | Installs to the home screen; no app store (native apps are out of scope) |
| Styling | Tailwind CSS with Figma tokens as theme variables | Tokens map one-to-one ([08-security-and-design.md](./08-security-and-design.md)) |
| Offline store | IndexedDB via Dexie, service worker via Workbox | Works on weak networks ([07-voice-and-offline.md](./07-voice-and-offline.md)) |
| **Backend API** | **Express.js (Node/Bun, TypeScript)** | **Team decision.** Simple, well known, one language end-to-end |
| API middleware | `helmet`, `cors`, `express-rate-limit`, `cookie-parser`, Zod validation, central error handler | Security headers, limits, and one consistent error shape |
| Database | PostgreSQL (managed free tier: Neon) with Prisma ORM | Relational ledger, transactions, migrations, DB branching |
| Background jobs | `pg-boss` queue / worker process beside the API | SMS sends, retries, reminder schedules, payment reconciliation |
| Payments | Mobile Money via gateway sandbox (candidates: Paystack, Hubtel) | Test mode only; choose in week 1 spike |
| SMS | Ghanaian SMS gateway (candidates: Arkesel, Hubtel, mNotify) | Local sender ID, delivery reports |
| Audio | Pre-recorded clips (Opus/MP3), cached by the service worker | Voice guide works offline |
| Hosting | Front end on **Vercel**; Express API on **Koyeb** (`fra`); managed Postgres on **Neon** (`eu-central-1`) | Always-on Node/Bun container for Express, co-located EU Frankfurt regions |
| Monitoring | Sentry (front end and Express), provider dashboards | Errors and failed sends visible |

Provider choices are confirmed by a one-day sandbox spike in week 1: pick whichever gateway gives a working MoMo test payment and webhook first. Confirm pricing and features on the providers' sites before committing.

---

## 3. Repository Layout

```text
group-19-KaBook/
├── apps/
│   ├── web/                       Next.js front end (PWA)
│   │   ├── app/(owner)/           Owner app screens
│   │   ├── app/(portal)/p/[token] Customer portal
│   │   ├── components/            Design-system components
│   │   ├── lib/offline/           Dexie schema, sync outbox
│   │   ├── lib/audio/             Voice guide player, clip manifest
│   │   ├── public/audio/en|tw/    Voice clips (English & Twi)
│   │   └── vercel.json            Vercel monorepo build config
│   └── api/                       Express.js backend
│       ├── Dockerfile             Multi-stage Koyeb production container
│       ├── src/app.ts             express(), middleware, routers
│       ├── src/routes/            auth, shop, customers, entries, sync,
│       │                          products, orders, portal, webhooks
│       ├── src/middleware/        auth, shopScope, rateLimit, errors
│       ├── src/ledger/            Balance rules, money helpers
│       ├── src/payments/          Gateway adapter
│       ├── src/sms/               Gateway adapter, templates
│       ├── src/jobs/              Worker: SMS queue, reminders, reconciliation
│       └── prisma/                schema.prisma, migrations, seed
├── packages/
│   └── shared/                    Zod schemas, types, money helpers (web + api)
├── tests/
│   └── e2e/                       Playwright E2E tests
└── docs/                          Engineering documentation
```
