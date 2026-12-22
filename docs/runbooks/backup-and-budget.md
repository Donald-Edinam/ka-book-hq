# Ka Book — Backup Restore Drill, Uptime & Budget Guard Runbook

> **Spec refs:** [09-testing-and-devops.md](../09-testing-and-devops.md), [06-qa-ci-and-pilot.md](../plan/06-qa-ci-and-pilot.md) (`M41`)

---

## 1. External Uptime Monitoring (5-Minute Check)

Configure an external monitor (UptimeRobot free tier or Better Stack) against both staging and pilot:

- **Endpoint:** `GET https://<api-host>/api/v1/health`
- **Interval:** Every **5 minutes**
- **Expected status:** `200 OK`
- **Keyword assertion:** `"ok"`
- **Alert channel:** Team WhatsApp / Slack / Email after 2 consecutive failures (10 minutes).

---

## 2. Error Tracking & Daily Health Digest

- **Sentry (`apps/api` & `apps/web`):**
  - Set `SENTRY_DSN` and `SENTRY_RELEASE` in Koyeb (`apps/api`) and Vercel (`apps/web`).
  - Both apps scrub Ghana phone numbers, portal tokens (`/p/[token]`), `Authorization` / `Cookie` headers, PINs, and OTPs before sending events (`beforeSendSentryEvent` in `apps/api/src/utils/sentry.ts` and `onRequestError` in `apps/web/instrumentation.ts`).
  - Leave `SENTRY_DSN` unset locally so local/offline development runs with zero telemetry errors.
- **Daily Health Digest (`apps/api/src/jobs/healthDigest.ts`):**
  - Set `HEALTH_DIGEST_WEBHOOK_URL` (Slack or Discord incoming webhook) on staging/pilot.
  - Runs automatically once per UTC day inside the worker loop, or manually via:
    ```bash
    bun --filter @ka-book/api health:digest
    ```
  - Reports: ledger reconciliation status, SMS sent vs. failed/undelivered, stuck `PENDING` payments (`> 15m`), `REVIEW_REQUIRED` payments, and sync/worker errors.

---

## 3. Neon PostgreSQL Backup & Restore Drill (Required Before Week 9 Pilot)

Neon maintains automated continuous point-in-time recovery (PITR). Execute this restore drill into a **temporary Neon branch** at least once before onboarding pilot shops, and record the result below.

### Drill Steps

1. **Create a temporary restore branch** in the Neon Console (or Neon CLI) branched from `main` at a timestamp 1 hour earlier:
   ```bash
   neonctl branches create \
     --project-id "$NEON_PROJECT_ID" \
     --name "restore-drill-$(date +%Y%m%d)" \
     --parent main
   ```
2. **Fetch the connection strings** for the temporary branch (`RESTORE_DATABASE_URL` and `RESTORE_DIRECT_URL`).
3. **Verify schema status** against the restored branch:
   ```bash
   cd apps/api
   DATABASE_URL="$RESTORE_DATABASE_URL" DIRECT_URL="$RESTORE_DIRECT_URL" bunx prisma migrate status
   ```
4. **Verify ledger integrity & zero balance drift** using the reconciliation script:
   ```bash
   DATABASE_URL="$RESTORE_DATABASE_URL" DIRECT_URL="$RESTORE_DIRECT_URL" bun --filter @ka-book/api reconcile
   ```
   - Pass criteria: exit code `0` and `issues: []`.
5. **Run a manual weekly SQL export** (archived encrypted off-host):
   ```bash
   pg_dump "$RESTORE_DIRECT_URL" --format=custom --file="kabook-backup-$(date +%Y%m%d).dump"
   ```
6. **Delete the temporary branch** after verification:
   ```bash
   neonctl branches delete "restore-drill-$(date +%Y%m%d)" --project-id "$NEON_PROJECT_ID"
   ```

### Restore Drill Log

| Date | Operator | Source Branch | `prisma migrate status` | `reconcile` Result | Notes |
| --- | --- | --- | --- | --- | --- |
| _TBD (pre-Week 9)_ | | `main` | Pending | Pending | Run before pilot launch |

---

## 4. Weekly Budget Guard (GH₵ 500 Ceiling)

Review actual spend every **Monday morning** against the project's **GH₵ 500** total ceiling:

| Service | Plan / Provider | Expected Cost | Check Where |
| --- | --- | --- | --- |
| Frontend Hosting | Vercel Hobby | GH₵ 0 | Vercel Usage Dashboard |
| API Hosting | Koyeb Free / Starter | GH₵ 0 | Koyeb Billing |
| PostgreSQL | Neon Free Tier | GH₵ 0 | Neon Usage (compute hrs & storage) |
| Product Photos | Cloudflare R2 (10 GB free) | GH₵ 0 | Cloudflare R2 Metrics |
| SMS Credits (Pilot) | AgooSMS / Arkesel | ~GH₵ 0.03–0.05 / SMS | Provider credit balance |
| Sandbox MoMo | Paystack Test Mode | GH₵ 0 | Must stay `PAYMENT_MODE=sandbox` |

### Weekly Spend Log

| Week Ending | SMS Sent | SMS Spend (GH₵) | Hosting Spend (GH₵) | Cumulative Total (GH₵) | Remaining of GH₵ 500 |
| --- | --- | --- | --- | --- | --- |
| _Week 9 Pilot_ | 0 | 0.00 | 0.00 | 0.00 | 500.00 |
