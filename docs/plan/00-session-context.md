# Ka Book · Session Context Brief (Load Once Per Session)

> **Methodology:** Based on [*The unit of work in AI-assisted development is the decision, not the line of code*](https://donaldedinam.me/writing/the-unit-of-work-in-ai-assisted-development-is-the-decision) (Donald Edinam).
>
> **How to use this file:** Load this brief **once** at the start of every coding session before handing a single milestone brief (`M01`–`M52`) to an AI coding agent or engineer. Never prompt for an entire module at once—execute one decision unit (1–4 files), verify every acceptance criterion, and commit with the milestone ID.

---

## 1. Product & Constraints

- **Product:** Ka Book — offline-first mobile web credit ledger (PWA) for Ghanaian shop owners + SMS-linked self-service portal for customers.
- **Budget & Timeline:** Built and piloted in 10 weeks under **GH₵ 500** total spend.
- **Strict Scope Boundary (DO NOT BUILD):** Live real-money payments (sandbox only), inventory/stock management, delivery/logistics, multiple staff accounts per shop, credit scoring/loans, USSD, native mobile apps, plan billing, risk-rules tuning, support tickets inbox, or refunds. *(Core Admin Portal with RBAC is approved under WBS `1.4.5` — see [11-admin-and-rbac.md](../11-admin-and-rbac.md)).*

---

## 2. Architecture & Tech Stack

- **Monorepo:** Bun workspaces (`apps/web`, `apps/api`, `packages/shared`, `tests/e2e`).
- **Frontend (`apps/web`):** Next.js 16 (App Router, TypeScript), Tailwind CSS (Figma CSS tokens), TanStack Query, Dexie (IndexedDB offline outbox), Workbox service worker. Hosted on **Vercel**.
- **Backend (`apps/api`):** Express.js 5 (TypeScript), Prisma ORM, `helmet`, `cors`, `express-rate-limit`, `cookie-parser`, Zod validation, central error handler. Hosted on **Koyeb (`fra`)** via [apps/api/Dockerfile](../../apps/api/Dockerfile).
- **Worker (`apps/api/src/jobs/`):** Background worker sharing Prisma and gateway adapters (`pg-boss` or scheduled tick) for SMS outbox, reminders, and payment reconciliation.
- **Database:** **Neon PostgreSQL** (`eu-central-1`), using pooled `DATABASE_URL` at runtime and unpooled `DIRECT_URL` for Prisma migrations.
- **Shared Package (`packages/shared`):** Single source of truth for Zod schemas, domain types, stable error codes, and money helpers. Must build cleanly (`bun --filter @ka-book/shared build`) before API/web builds.

---

## 3. Non-Negotiable Engineering Invariants

Every milestone **must** preserve these rules without exception:

1. **Money = Integer Pesewas Only:** `GH₵ 1 = 100 pesewas`. Never use floats in DB, API payloads, or math. Format (`GH₵ 1,234.50`) only in the UI.
2. **Append-Only Ledger:** Never `UPDATE` or `DELETE` a `LedgerEntry`. Fix mistakes only by appending a `REVERSAL` pointing to `reversesId`, plus a new entry if needed.
3. **Derived Balance:** `balance = SUM(amount)` per customer in SQL. Any cached total is checked by the reconciliation script.
4. **Overdue / Due Soon Rules:** Overdue = `balance > 0` and oldest unpaid credit older than shop terms (default 30 days). Due soon = due within 14 days.
5. **Idempotent Offline Writes:** Every write accepts `Idempotency-Key` / `clientId` (UUID unique per shop). Retries return the original record and never double-credit.
6. **Signed Webhooks Only for MoMo:** Only a verified `POST /api/v1/webhooks/payments` (verified against `express.raw()` body) may write a `PAYMENT_MOMO` ledger entry. Never trust client amounts after charge creation.
7. **Transactional Outbox for SMS:** Insert `SmsMessage` inside the **same DB transaction** as the ledger/order event that triggered it.
8. **Strict Shop Isolation:** Every owner query scopes by `req.shopId` from the authenticated session—never from request body/params.
9. **Single API Error Shape:** `{ "error": { "code": "STABLE_CODE", "message": "Plain English message." } }`. Never leak stack traces in production.
10. **Privacy & Log Redaction (Ghana Act 843):** Never log OTP codes, PINs, portal tokens, or full phone numbers (last 4 digits only). Store portal tokens hashed (32 random bytes, URL-safe).
11. **Design & A11y Discipline:** Minimum 48 × 48 px touch targets; never use browser `confirm()`; gold (`#F2A93B`) is never used as body text on cream (`#F6F0E4`)—use `--color-text-warning` (`#7A4F0E`).

---

## 4. Verification & Commit Protocol

Every milestone follows the **5-step decision loop**:

1. **Context:** Ensure this brief + relevant `docs/*.md` reference is loaded.
2. **Brief:** Select **one** milestone (`Mxx`) and confirm all prerequisites are merged.
3. **Build:** Implement strictly within the milestone's bounded file list (typically 1–4 files).
4. **Verify:** Run `bun run typecheck`, unit/integration/E2E tests for the milestone, and inspect the diff by eye against every acceptance criterion.
5. **Commit:** One milestone = one commit, named after the milestone and WBS:
   ```text
   <type>(Mxx): <concise decision summary>
   ```
   Example: `feat(M03): implement pure ledger balance and overdue rules with unit tests`

---

## 5. Key Operational Reference Docs

- **Figma Design System & UI:** `https://www.figma.com/design/PDbShnNtJn8XrnJBpwwsvf/Ka-Book-Design-System--amp--UI` (`fileKey: PDbShnNtJn8XrnJBpwwsvf`)
  - `0:1` — `01 · Foundations`
  - `6:2` — `02 · Components`
  - `20:51` — `03 · App icon`
  - `28:2` — `04 · Owner app`
  - `74:2` — `05 · Customer portal`
  - `80:2` — `07 · Auth and onboarding`
  - `152:2` — `08 · Landing page`
  - `79:2` — `06 · Admin portal` *(Core screens approved under WBS `1.4.5`; skip Plans/Billing, Risk rules, Support inbox)*
- [Product & Scope](../01-product-and-scope.md) · [Architecture & Stack](../02-architecture-and-stack.md) · [Data Model](../03-data-model.md)
- [API Reference (55 owner/portal endpoints)](../04-api-reference.md) · [Admin & RBAC (43 admin endpoints)](../11-admin-and-rbac.md) · [Owner App & Portal](../05-owner-app-and-portal.md) · [Payments & SMS](../06-payments-and-sms.md)
- [Voice & Offline](../07-voice-and-offline.md) · [Security & Design](../08-security-and-design.md) · [Testing & DevOps](../09-testing-and-devops.md) · [Delivery & Decisions](../10-delivery-and-decisions.md)
