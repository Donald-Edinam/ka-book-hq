# Ka Book · Engineering Documentation

> **Last updated:** Nov 30, 2026 · **Author:** @Donald Edinam  
> **Course:** DCIT 323 — Group 19

This directory breaks down the complete Ka Book engineering reference into focused, topic-based documents.

## Reading Guide

| # | Document | Sections covered | What’s inside |
| --- | --- | --- | --- |
| 01 | [Product & Scope](./01-product-and-scope.md) | 1 – 3 | Objectives & metrics, in/out of scope, personas, and the 7 core user flows |
| 02 | [Architecture & Stack](./02-architecture-and-stack.md) | 4 – 5 | System diagram, tech stack choices, hosting strategy, and monorepo layout |
| 03 | [Data Model & Ledger Rules](./03-data-model.md) | 6 | Core entities, append-only ledger entry types, pesewa & overdue invariants |
| 04 | [API Reference (`/api/v1`)](./04-api-reference.md) | 7 | All 55 REST endpoints across 11 groups, conventions, rate limits, Express structure |
| 05 | [Owner App & Customer Portal](./05-owner-app-and-portal.md) | 8 – 9 | Owner PWA screens, TanStack Query + Dexie state, portal tokens & 3G perf budget |
| 06 | [Payments & SMS](./06-payments-and-sms.md) | 10 – 11 | MoMo sandbox webhook flow, reconciliation, SMS templates, quiet hours & retry queue |
| 07 | [Voice Guide & Offline Sync](./07-voice-and-offline.md) | 12 – 13 | EN/TW voice clip manifest & player rules, Dexie outbox & `POST /sync` protocol |
| 08 | [Security & Design System](./08-security-and-design.md) | 14 – 15 | Auth, PIN/Argon2id, shop scoping, Act 843 privacy, Figma CSS tokens & accessibility |
| 09 | [Testing & DevOps](./09-testing-and-devops.md) | 16 – 17 | Vitest/Supertest/Playwright suite, reconciliation, pilot, CI/CD, Vercel/Koyeb/Neon |
| 10 | [Delivery Plan & Decisions](./10-delivery-and-decisions.md) | 18 – 19 | 10-week WBS & milestone gates, change control, risks, open questions & decisions log |
| 11 | [Admin Portal & RBAC](./11-admin-and-rbac.md) | Admin & RBAC tab | Approved core Admin Portal (WBS 1.4.5): 6 roles, 23 permissions, 8 new tables, MFA, 43 endpoints & `/admin/*` UI |

## Decision-Driven Build Plan (`docs/plan/`)

Operational milestone briefs structured using [*The unit of work in AI-assisted development is the decision, not the line of code*](https://donaldedinam.me/writing/the-unit-of-work-in-ai-assisted-development-is-the-decision):

- [docs/plan/README.md](./plan/README.md) — 5-step milestone loop & master `M01`–`M52` roadmap
- [docs/plan/00-session-context.md](./plan/00-session-context.md) — Reusable Session Context Brief (load once per session)
- [Track 1 · Foundation & Data (`M01`–`M06`)](./plan/01-foundation-and-data.md)
- [Track 2 · Auth & Shop (`M07`–`M12`)](./plan/02-auth-and-shop.md)
- [Track 3 · Customers, Ledger & Sync (`M13`–`M19`)](./plan/03-customers-ledger-sync.md)
- [Track 4 · Design System & Owner PWA (`M20`–`M29`)](./plan/04-design-system-and-owner-app.md)
- [Track 5 · Commerce, Worker & Portal (`M30`–`M38`)](./plan/05-commerce-portal-and-worker.md)
- [Track 6 · QA, CI/CD & Pilot (`M39`–`M42`)](./plan/06-qa-ci-and-pilot.md)
- [Track 7 · Admin Portal & RBAC (`M43`–`M52`)](./plan/07-admin-and-rbac.md)
