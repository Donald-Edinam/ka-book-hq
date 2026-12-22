# Deploying `@ka-book/api` to Render or Koyeb

Both **Render** and **Koyeb** build the API from the same multi-stage Dockerfile ([apps/api/Dockerfile](../../apps/api/Dockerfile)) using the **monorepo root (`.`)** as the Docker build context.

---

## Option A — Render (1-Click Blueprint)

1. In Render Dashboard, click **New → Blueprint** and select this GitHub repository.
2. Render automatically detects [render.yaml](../../render.yaml) (`runtime: docker`, `region: frankfurt`, `healthCheckPath: /api/v1/health`).
3. Fill in the required secrets when prompted:
   - `CLIENT_URL` — your Vercel frontend URL(s), comma-separated if you want both production and staging (e.g. `https://kabook.app,https://ka-book.vercel.app`)
   - `DATABASE_URL` — Neon pooled connection string (`?sslmode=require`)
   - `DIRECT_URL` — Neon unpooled direct connection string (`?sslmode=require`)
   - Optional integrations: `PAYSTACK_SECRET_KEY` (must be `sk_test_...` sandbox key), `AGOOSMS_API_KEY` or `ARKESEL_API_KEY`, `R2_*`, `SENTRY_DSN`, `HEALTH_DIGEST_WEBHOOK_URL`.
4. Deploy. `RUN_MIGRATIONS_ON_START=true` runs `prisma migrate deploy` before booting `bun dist/server.js`.
5. Verify: `curl https://<your-render-service>.onrender.com/api/v1/health` → `{"status":"OK","db":"connected",...}`.

---

## Option B — Koyeb

1. In Koyeb Dashboard, click **Create Web Service → GitHub**, select this repo and branch `main`.
2. **Builder:** select **Dockerfile**:
   - **Dockerfile location:** `apps/api/Dockerfile`
   - **Docker build context (work directory):** `.` (monorepo root)
3. **Region:** `fra` (Frankfurt — colocated with Neon `eu-central-1`).
4. **Port & Health Check:**
   - **Port:** `8000`
   - **Health check path:** `/api/v1/health` (HTTP)
5. **Environment Variables:**

| Variable | Recommended Value | Notes |
| --- | --- | --- |
| `NODE_ENV` | `production` | Required |
| `APP_ENV` | `staging` or `pilot` | Controls SMS whitelist & environment tag |
| `HOST` | `0.0.0.0` | Required for container networking |
| `PORT` | `8000` | Matches Koyeb exposed port |
| `CLIENT_URL` | `https://your-web.vercel.app` | Comma-separated for multiple allowed origins |
| `COOKIE_SAMESITE` | `none` | Required when Web (`.vercel.app`) and API (`.koyeb.app` / `.onrender.com`) are on different domains |
| `DATABASE_URL` | Neon pooled URL | Must include `sslmode=require` |
| `DIRECT_URL` | Neon direct URL | Used by Prisma migrations |
| `OTP_SECRET` | 32+ char random string | Generate with `openssl rand -hex 32` |
| `WORKER_SECRET` | 32+ char random string | Protects `/api/v1/internal/worker/tick` |
| `PAYMENT_PROVIDER` | `mock` or `paystack` | |
| `PAYMENT_MODE` | `sandbox` | Live keys (`sk_live_`/`pk_live_`) are hard-blocked on startup |
| `SMS_PROVIDER` | `mock`, `agoosms`, or `arkesel` | |
| `ENABLE_IN_PROCESS_WORKER` | `true` | Runs SMS queue + reminders + reconciliation loop |
| `RUN_MIGRATIONS_ON_START` | `true` | Optional: auto-runs `prisma migrate deploy` on boot |

---

## Connecting Mobile & Web to the Hosted API

- **Web (`apps/web` on Vercel):** Set `NEXT_PUBLIC_API_URL=https://<your-api-host>/api/v1`.
- **Mobile (`apps/mobile`):** Set `EXPO_PUBLIC_API_URL=https://<your-api-host>/api/v1` in `apps/mobile/.env` (and in `eas.json` for preview APKs).
- **Important for free tiers:** Render Free spins down after 15 minutes of inactivity. Pair it with the 5-minute external uptime check on `GET /api/v1/health` (see [backup-and-budget.md](./backup-and-budget.md)) to keep it warm and monitored.
