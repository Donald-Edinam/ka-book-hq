# Product Overview, Scope, and Core Flows

> Source: Ka Book Engineering Documentation (Nov 30, 2026 · @Donald Edinam) — Sections 1–3

## 1. Overview

Ka Book replaces the paper credit book in Ghanaian shops with a mobile web app (PWA) for shop owners and an SMS-linked portal for their customers, built and piloted in 10 weeks on a budget under GH₵ 500.

This documentation turns the approved designs (Figma: owner app, customer portal, auth and onboarding, voice guide) and the project plan (scope, WBS, milestones, change control) into concrete engineering decisions the team can code against.

### Product Goals and Success Metrics

| Objective | Engineering target | Checked by |
| --- | --- | --- |
| Digitise credit records | A credit sale saved in under 30 seconds, under 5 taps | Timed task in the shop pilot |
| Keep balances accurate | Balance always equals the sum of the ledger; zero drift | Automated reconciliation test on every build |
| Enable online repayment | A test MoMo payment updates the balance within 10 seconds | Sandbox end-to-end test |
| Improve collection | A reminder sent in 2 taps; delivery status shown | SMS provider delivery reports |
| Deliver on time | All five milestones met by week 10 | Milestone gates ([10-delivery-and-decisions.md](./10-delivery-and-decisions.md)) |

Where a decision is a recommendation not yet agreed by the team, it is marked **Proposed**. Agreed decisions are logged in [10-delivery-and-decisions.md](./10-delivery-and-decisions.md).

---

## 2. Scope

We build seven things this semester and deliberately leave six out; anything new enters only through the change control route in [10-delivery-and-decisions.md](./10-delivery-and-decisions.md).

### In Scope

| In scope | Notes |
| --- | --- |
| Owner accounts and customer records | Phone number + SMS code sign-up, 4-digit PIN |
| Credit sales, repayments and balances | Append-only ledger; balance is derived, never typed |
| Dashboard with overdue debtors | Overdue first; Due soon = due within 14 days |
| SMS reminders and receipts | Owner-triggered reminders, automatic receipts |
| Customer portal with test MoMo payments | Opened from an SMS link; payments in sandbox only |
| Product catalogue and credit orders | Customer places an order; owner approves or declines |
| Voice-guided setup in English and Twi | **Approved change**: recorded clips, captions always on |
| Core Admin Portal with RBAC (`WBS 1.4.5`) | **Approved change**: 6 roles, mandatory 2FA, shop pause, customer lookup with reason, MoMo/SMS monitor, audit log ([11-admin-and-rbac.md](./11-admin-and-rbac.md)) |

### Out of Scope

| Out of scope | Why |
| --- | --- |
| Live, real-money payments | Licensing, risk and cost; sandbox proves the flow |
| Inventory and stock management | Separate product; would double the build |
| Delivery and logistics | Not part of the credit problem |
| Multiple staff accounts per shop | Designed for later (Business plan); one owner per shop now |
| Credit scoring and loans | Regulated activity |
| USSD and native mobile apps | We ship a mobile web app (PWA) instead |

**Designed but not built this semester:** staff accounts per shop, plan billing, risk-rules tuning, support tickets inbox, and live refunds. Core Admin Portal screens with RBAC are **approved** under WBS `1.4.5` ([11-admin-and-rbac.md](./11-admin-and-rbac.md)).

---

## 3. Users and Core Flows

Two users drive every requirement: the owner, who records and collects, and the customer, who checks and pays. Both may be new to apps, so every flow must work with large touch targets, plain words, and weak mobile networks.

| User | Example persona | Needs that shape the build |
| --- | --- | --- |
| Shop owner | Auntie Ama, provision shop in Madina, ~40 credit customers | Fast entry, polite reminders, works on a weak network, voice guide |
| Customer | Kofi, mechanic, buys weekly, paid irregularly | See balance any time, pay small amounts by MoMo, no app to install |
| Ka Book admin | Platform support, payments, risk & finance staff | Core Admin Portal with 6 RBAC roles (`WBS 1.4.5`, [11-admin-and-rbac.md](./11-admin-and-rbac.md)) |

### Core Flows (Each Covered by an E2E Test)

See [09-testing-and-devops.md](./09-testing-and-devops.md) for the Playwright verification suite covering all seven flows:

1. **Sign up and set up.** Pick language (English or Twi) → Welcome → phone number → SMS code → make PIN → shop details → MoMo number → first customers → Ready. The voice guide plays one clip per setup step.
2. **Add credit.** Customer → amount on the keypad (optional items) → check screen → save. Ledger entry written, balance updated, SMS receipt queued.
3. **Got paid (cash).** Customer → amount → save. Ledger entry written, receipt queued.
4. **Remind.** Dashboard or customer page → Remind → preview message → send. Delivery status shown on the customer.
5. **Customer pays by MoMo.** SMS link → portal → Pay with MoMo → amount → provider prompt on the phone → webhook confirms → balance and both parties updated.
6. **Credit order.** Customer portal → Order on credit → pick products → send. Owner sees the order, accepts or declines; an accepted order becomes a credit entry.
7. **Sign in again.** Welcome back → PIN (or SMS code on a new phone).
