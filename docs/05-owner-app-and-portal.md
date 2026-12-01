# Owner App (PWA) & Customer Portal

> Source: Ka Book Engineering Documentation (Nov 30, 2026 · @Donald Edinam) — Sections 8–9

## 1. Owner App (`apps/web/app/(owner)/`)

The owner app is a mobile-first PWA built screen-for-screen from the Figma **"04 · Owner app"** page, with every write saved locally first so the shop never waits on the network.

| Screen group | Figma source | Key behaviour |
| --- | --- | --- |
| Customers (home) | Customer list | Owed total, overdue first, search, status badges (Overdue, Due soon, Paid) |
| Add credit | Add credit v2 | Big keypad, optional item pictures, check screen before save |
| Got paid | Got paid v2 | Amount keypad, cash only (MoMo arrives by webhook) |
| Customer detail | Customer page | Balance, history, Remind, correct an entry |
| Orders | Orders | New, accepted, declined; accept turns an order into credit |
| Products | Products | Add, edit, hide products; photo optional |
| Reminders | Reminders | Preview, send, delivery status |
| Settings | Settings | Shop, MoMo, language, voice guide, sign out |

### Client State

- Server data is managed via **TanStack Query**, backed by the IndexedDB copy (`apps/web/lib/offline/`) so lists open instantly offline.
- Writes go to the local outbox first ([07-voice-and-offline.md](./07-voice-and-offline.md)), then sync. Unsynced entries show a small clock icon.
- Forms validate with the shared Zod schemas in `packages/shared`, ensuring client and server reject the exact same invalid inputs.

### Interaction Rules from Design

- Touch targets at least **48 × 48 px**; keypad buttons larger.
- Amounts formatted as `GH₵ 1,234.50` — never scientific notation or raw pesewas.
- Every destructive or money action includes a confirmation/check screen; never use a browser `confirm()` dialog.
- Plain-English errors with a clear next step (e.g., *"No network. Saved on this phone, will send when you are back online."*).
- Show the PWA install prompt after the **first successful credit entry**, not on first visit.

---

## 2. Customer Portal (`apps/web/app/(portal)/p/[token]/`)

Customers never install an app or sign up: each SMS carries a private link (`kabook.app/p/<token>`) that opens their balance with one shop, light enough to load fast on a basic smartphone.

### What the Portal Shows (Figma "05 · Customer portal")

- Shop name and area, **"You owe"** balance, oldest unpaid amount and date.
- **Pay with MoMo**, **Order on credit**, and remaining credit before the shop's limit.
- **"Your book"**: the same ledger entries the owner sees, newest first.
- The shop's phone number for resolving disputes.

### Link Tokens & Portal Security

- **32 random bytes**, URL-safe; stored **hashed** in PostgreSQL so a database leak never exposes active portal links.
- One active token per customer per shop; the owner can reset it from the customer detail page (immediately invalidating old links).
- Displays only first name, balance, and ledger history — never exposes phone numbers or other customers.
- Before initiating a **payment** or **credit order**, the portal asks for the **last 4 digits of the customer's phone** (`POST /portal/:token/check`), issuing a 15-minute action pass to protect against forwarded SMS links. Five wrong attempts lock actions for 1 hour (read-only viewing continues working).
- HTTP responses include `noindex` and `Referrer-Policy: no-referrer` so private links cannot leak to search engines or third-party referrers.

### Performance Budget

- First load under **100 KB of JavaScript**.
- Server-rendered and readable within **3 seconds on a slow 3G profile**.
