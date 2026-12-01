# Testing, QA & DevOps

> Source: Ka Book Engineering Documentation (Nov 30, 2026 · @Donald Edinam) — Sections 16–17

## 1. Testing & QA Strategy

Money logic receives the heaviest test coverage: ledger and balance invariants must be verified automatically on every commit, and all seven core user flows must pass end-to-end before every milestone demo.

| Level | Tool | What it covers | When |
| --- | --- | --- | --- |
| Unit | Vitest | Money helpers, balance and overdue rules, SMS templates, Zod schemas | Every commit |
| Integration | Vitest + Supertest on Express + test Postgres | API routes, shop scoping, idempotency, webhook handling, sync | Every pull request |
| End-to-end | Playwright (`tests/e2e/`) on mobile viewport | All 7 core flows ([01-product-and-scope.md](./01-product-and-scope.md)), offline add-credit, voice guide mute | Before merge to `main` |
| Reconciliation | Automated script | For every customer, cached balance equals `SUM(amount)` | Every build + nightly |
| Accessibility | axe + manual screen-reader pass | Contrast, labels, focus rings, 200% text scaling | Each milestone |
| Device testing | Low-end Android phone, Chrome, slow 3G throttle | Load time, keypad ergonomics, audio playback | Each milestone |
| Shop pilot | Real Ghanaian shops | Timed tasks, owner feedback, SMS delivery | Week 9 |

### Must-Have Automated Test Cases

- Sending the same `clientId` twice creates **exactly one** ledger entry.
- Owner A cannot read or mutate Shop B data on **any** route.
- A payment webhook with an invalid signature, duplicate reference, or mismatched amount changes **nothing**.
- A `REVERSAL` plus a corrected entry yields the exact right balance and displays both entries in history.
- **Offline sync:** Add 3 credit entries offline, reconnect, verify all 3 sync once and SMS receipts send once.
- **Voice guide:** First clip plays only after user tap, mute persists across screens, captions stay visible.

### Week 9 Shop Pilot

- Run with **at least 3 real shops** for one week.
- Measure: time to add credit (target `< 30s`, `< 5 taps`), sync failure count, SMS delivery rate, and qualitative owner feedback.
- Log and triage all discovered bugs via the change log.

---

## 2. Environments, CI/CD & Operations

Three environments, one pipeline—nothing reaches pilot shops without passing the full test suite on staging first.

| Environment | Purpose | Data | Providers |
| --- | --- | --- | --- |
| Local | Day-to-day development | Seed script (2 shops, 40 customers) | Mock payment and SMS adapters |
| Staging | Demos, milestone checks | Seed + test entries | Gateway sandbox, SMS to team phones only |
| Pilot (production) | Real shops (Week 9) | Real shop data | Gateway sandbox, real SMS |

### Hosting Stack

- **Frontend (`apps/web`):** Vercel (root directory `apps/web`, config in [apps/web/vercel.json](../apps/web/vercel.json)).
- **Backend API (`apps/api`):** Koyeb (`fra` Frankfurt region, built from [apps/api/Dockerfile](../apps/api/Dockerfile)).
- **Database:** Neon PostgreSQL (`eu-central-1` Frankfurt, pooled `DATABASE_URL` + unpooled `DIRECT_URL`).

### CI/CD Pipeline (GitHub Actions)

1. **Every PR:** Type check, lint, unit & integration tests, Playwright E2E against a preview deploy.
2. **Merge to `main`:** Requires 1 peer review and green checks; auto-deploys to **staging**.
3. **Production deploys:** Manual, from a tagged release after passing the milestone gate.
4. **Database migrations:** Executed with Prisma in the deploy step; every migration must be **backwards compatible** with the previous release.

### Monitoring & Recovery

- **Error tracking:** Sentry on both `apps/web` and `apps/api`, tagged by release version.
- **Daily health digest:** Job failures, SMS failures, stuck pending payments, and sync errors posted to the team channel.
- **Uptime check:** Ping `GET /api/v1/health` every 5 minutes.
- **Backups:** Host daily automated backups (Neon) plus a weekly manual export; verify restore at least once before the pilot.
- **Budget guard:** Review SMS credits and hosting usage weekly against the **GH₵ 500** ceiling.

### Team Working Agreement

- One branch per task, named after its WBS code (e.g., `1.3-credit-ledger`).
- Keep pull requests small (**~400 lines or fewer**); attach UI screenshots compared side-by-side with Figma.
- **Definition of Done:** designed, coded, tested, peer-reviewed, deployed to staging, and demo-ready.
