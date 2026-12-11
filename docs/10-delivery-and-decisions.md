# Delivery Plan, Risks, Open Questions & Decisions Log

> Source: Ka Book Engineering Documentation (Nov 30, 2026 · @Donald Edinam) — Sections 18–19

## 1. Delivery Plan & WBS Mapping

The build spans **4 phases** and **5 milestones** across **10 weeks**. Each milestone is a gate reviewed and accepted by the lecturer and project manager before the next phase starts.

> **Critical Gate (M3):** If the MoMo sandbox flow and SMS delivery are not fully tested by the end of **Week 8**, the Week 9 shop pilot is at risk.

### WBS to Engineering Work

| WBS | Work package | Documentation reference | Phase |
| --- | --- | --- | --- |
| 1.1 | Project plan, change log, status reports | [10-delivery-and-decisions.md](./10-delivery-and-decisions.md) | All |
| 1.2 | Interviews, requirements, wireframes and UI | [01-product-and-scope.md](./01-product-and-scope.md), [08-security-and-design.md](./08-security-and-design.md) | Discovery |
| 1.3 | Auth & profile, credit ledger, dashboard, reminders | [03-data-model.md](./03-data-model.md), [04-api-reference.md](./04-api-reference.md), [05-owner-app-and-portal.md](./05-owner-app-and-portal.md), [07-voice-and-offline.md](./07-voice-and-offline.md), [08-security-and-design.md](./08-security-and-design.md) | R1 |
| 1.4 | Balance portal, MoMo payments, SMS service, credit orders | [05-owner-app-and-portal.md](./05-owner-app-and-portal.md), [06-payments-and-sms.md](./06-payments-and-sms.md) | R2 |
| 1.4.5 | Admin portal (core) & RBAC (approved change) | [11-admin-and-rbac.md](./11-admin-and-rbac.md) | R2 / R3 |
| 1.5 | QA testing, shop pilot, report and slides | [09-testing-and-devops.md](./09-testing-and-devops.md) | R3 |
| Change | Voice-guided setup (approved change) | [07-voice-and-offline.md](./07-voice-and-offline.md) | R1 player, R2 clips |

### Milestone Gate Checklist

Run before closing every milestone:

- [ ] All work packages for the phase meet the Definition of Done ([09-testing-and-devops.md](./09-testing-and-devops.md)).
- [ ] Core flows for the phase pass end-to-end on staging.
- [ ] Balance reconciliation check is green.
- [ ] Demo recorded; open bugs listed with assigned owners.
- [ ] Change log reviewed; any change that would push a milestone has traded out work of equal size.

### Change Control

Any new scope request must be logged with its reason, assessed for impact on timeline, budget, WBS, and requirements, and explicitly approved, deferred, or rejected. Approved changes update this documentation, the WBS, and the schedule **before any code is written**.

---

## 2. Risks & Mitigations

The highest technical risk is the commerce integration (payment and SMS gateways), so it is spiked in **Week 1** and verified well ahead of the Week 9 pilot.

| Risk | Likelihood | Impact | Mitigation plan |
| --- | --- | --- | --- |
| Payment gateway sandbox slow to approve or unclear | Medium | High | Week 1 spike on two gateways (Paystack, Hubtel); adapter allows easy switching |
| SMS sender ID registration takes weeks | Medium | Medium | Apply in Week 1; use gateway default sender ID in the meantime |
| Offline sync bugs cause wrong balances | Medium | High | Append-only ledger, idempotent `clientId` writes, automated reconciliation test |
| Twi captions and audio clips not ready on time | Medium | Low | Ship English voice first; Twi follows once signed off by a fluent speaker |
| Team members balancing other courses miss tasks | High | Medium | Weekly status updates, small PRs, milestone gate enforcement |
| Budget overrun on SMS | Low | Medium | Daily per-shop SMS cap, weekly cost review against GH₵ 500 cap |

---

## 3. Open Questions (Resolve Before M3 Gate)

- [ ] Finalise payment gateway and SMS gateway selection (Week 1 spike).
- [ ] Confirm final support phone number (`030 290 0000` is a placeholder).
- [ ] Verify MTN `*170#` steps shown in help content on a real phone.
- [ ] Obtain legal review of the privacy notice, Ghana Act 843 wording, and retention periods.
- [ ] Confirm offline and Twi claims in FAQ copy match what actually ships.
- [ ] Confirm future plan pricing copy (current numbers are suggestions; billing is not built this semester).
- [ ] Complete missing Figma screens: sync states, failed/pending MoMo payment, undelivered SMS, correcting an entry, disputed balance.
- [ ] Engage a fluent Twi speaker to write and record all five onboarding clips and verify captions (`ɛ`, `ɔ`).
- [ ] Onboarding includes *"Photo of my paper book: we help you copy it"* (requires image upload + OCR or manual transcription, which is out of scope). Decide: **remove** the option or **raise a change request**.
- [ ] *"Pick from my contacts"* uses the browser Contact Picker API (supported only on select Android browsers); ensure smooth fallback to manual entry.

---

## 4. Architecture & Product Decisions Log

| Decision | Rationale |
| --- | --- |
| Express.js backend API + Next.js front end | Team decision; simple, well-known Node/Bun stack with TypeScript end-to-end |
| Mobile web app (PWA), no native mobile app | Native apps are out of scope; one codebase, no app store gatekeeping |
| Append-only ledger with derived balance | Enforces accuracy goal, safe conflict-free offline sync, and full audit history |
| Money stored as integer pesewas | Eliminates floating-point rounding errors |
| Payments recorded only via signed webhooks | A customer balance never mutates on an unconfirmed payment |
| Voice-guided setup approved via change control | Helps shop owners new to apps; bounded effort (5 clips, 1 component) |
| Core Admin Portal with RBAC approved under WBS `1.4.5` ([11-admin-and-rbac.md](./11-admin-and-rbac.md)); staff accounts, billing, risk rules, support inbox & refunds remain future work | Needed to safely support real pilot shops, monitor MoMo/SMS, and enforce least-privilege auditing |
