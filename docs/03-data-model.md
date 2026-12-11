# Data Model & Ledger Rules

> Source: Ka Book Engineering Documentation (Nov 30, 2026 · @Donald Edinam) — Section 6

The ledger is the single source of truth: every credit, payment, and correction is an append-only entry, and a customer's balance is always the sum of their entries—never a field someone directly edits.

## 1. Core Entities

| Entity | Key fields | Notes |
| --- | --- | --- |
| `Shop` | `id`, `name`, `area`, `kind`, `momoNumber`, `momoNetwork`, `language` (`en`/`tw`), `voiceGuide` (bool), `createdAt` | One owner per shop this semester |
| `Owner` | `id`, `shopId`, `phone` (E.164), `pinHash`, `lastSeenAt` | PIN hashed with Argon2id |
| `Customer` | `id`, `shopId`, `name`, `phone`, `creditLimit` (pesewas, nullable), `portalToken`, `createdAt`, `archivedAt` | Phone unique per shop |
| `LedgerEntry` | `id`, `shopId`, `customerId`, `type`, `amount` (pesewas, signed), `note`, `items` (json), `clientId`, `source`, `createdAt`, `createdBy`, `reversesId` | Append-only |
| `Product` | `id`, `shopId`, `name`, `category` (required), `price` (pesewas), `photoUrl`, `active` | Catalogue for credit orders |
| `Order` | `id`, `shopId`, `customerId`, `status`, `lines` (json), `total`, `decidedAt` | Accepted order creates a `LedgerEntry` |
| `Payment` | `id`, `shopId`, `customerId`, `amount`, `provider`, `providerRef`, `status`, `rawEvent` (json) | Confirmed payment creates a `LedgerEntry` |
| `SmsMessage` | `id`, `shopId`, `customerId`, `kind`, `body`, `providerId`, `status`, `attempts`, `sendAfter` | Receipt, reminder, sign-in code |
| `OtpCode` | `phone`, `codeHash`, `expiresAt`, `attempts` | 6 digits, 10-minute life, 5 tries |
| `AuditEvent` | `id`, `shopId`, `actor`, `action`, `targetId`, `at` | Who changed what |

---

## 2. Ledger Entry Types

| Type | Sign | Created by |
| --- | --- | --- |
| `CREDIT` | `+` | Owner adds credit, or an accepted credit order |
| `PAYMENT_CASH` | `−` | Owner records "Got paid" |
| `PAYMENT_MOMO` | `−` | Confirmed payment webhook |
| `REVERSAL` | Opposite of original | Owner corrects a mistake; points at `reversesId` |

---

## 3. Non-Negotiable Ledger Rules

Every engineer must enforce these invariants across API routes, database queries, and offline sync:

1. **Integer pesewas only:** Money is stored as integer pesewas (GH₵ 1 = 100 pesewas). Never use floating-point numbers for money calculations or storage.
2. **Append-only ledger:** Entries are never updated or deleted. A mistake is fixed by writing a `REVERSAL` pointing at `reversesId`, followed by a new correct entry. The UI renders both, with the reversed entry struck through.
3. **Derived balances:** `balance = SUM(amount)` per customer, computed in SQL. Any cached total may exist only as a read optimization and is continuously verified by the reconciliation check.
4. **Overdue & due soon definitions:**
   - **Overdue:** `balance > 0` and the oldest unpaid credit is older than the shop's credit terms (default: **30 days**).
   - **Due soon:** due within **14 days**.
5. **Idempotent offline writes:** `clientId` (a UUID generated on the phone) is unique per shop, guaranteeing that a retried offline save can never create a duplicate entry.

---

## 4. Schema Location

The Prisma schema lives at [apps/api/prisma/schema.prisma](../apps/api/prisma/schema.prisma) and uses both `DATABASE_URL` (pooled Neon runtime URL) and `DIRECT_URL` (unpooled URL for Prisma migrations).
