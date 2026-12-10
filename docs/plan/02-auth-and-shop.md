# Track 2 · Owner Auth, Sessions & Shop Settings (`M07`–`M12`)

> Load [00-session-context.md](./00-session-context.md) before starting any milestone in this track.  
> **WBS:** `1.3` (Release 1 Auth & Shop) · **Spec refs:** [04-api-reference.md](../04-api-reference.md), [08-security-and-design.md](../08-security-and-design.md)

---

## `M07` — OTP Request (`POST /auth/otp`, `/auth/otp/call`) & Abuse Limits

### 1. Prerequisites
- `M05`, `M06` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/services/otp.ts`, `apps/api/src/middleware/rateLimit.ts`, `apps/api/src/routes/auth.ts`
- **Decisions encoded:**
  - Generate cryptographically random 6-digit OTP, hash with SHA-256 + server pepper (or Argon2id), store in `OtpCode` with `expiresAt = now + 10 min`, `attempts = 0`.
  - Enqueue `SmsMessage` (`kind: "OTP"`) inside the same transaction (never subject to quiet hours).
  - Implement `POST /api/v1/auth/otp` and `POST /api/v1/auth/otp/call` ("Call me instead" stubbed behind SMS/voice adapter).
  - Rate limit: **5 requests per phone per hour**, **20 per IP per hour**.

### 3. Acceptance Criteria
- [ ] Integration tests verify OTP record created hashed, 6th request for same phone within 1 hour returns `429 RATE_LIMITED`.
- [ ] Logger never outputs the raw OTP code or full phone number (mask to last 4 digits).

### 4. Gotchas
- Normalize Ghanaian phone numbers (`024...` → `+23324...`) before hashing/rate-limiting so users can't bypass limits with alternate formatting.
- Invalidate prior active OTP codes for the same phone when issuing a new one.

### 5. Next Milestone & Commit
- **Commit:** `feat(M07): implement hashed SMS OTP endpoints with phone and IP rate limits`
- **Next:** `M08`

---

## `M08` — OTP Verification, Owner Provisioning & Sliding Session Cookie

### 1. Prerequisites
- `M07` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/services/session.ts`, `apps/api/src/routes/auth.ts`, `apps/api/src/routes/auth.test.ts`
- **Decisions encoded:**
  - `POST /api/v1/auth/verify`: validates phone + 6-digit code, enforces max **5 tries** and 10-minute expiry, marks OTP consumed.
  - On first sign-up: creates `Shop` + `Owner` in one transaction; on returning owner: loads existing owner.
  - Creates DB `Session` row (hashed opaque token, 30-day sliding expiry, `pinUnlockedAt` timestamp) and sets `HttpOnly`, `Secure` (in prod), `SameSite=Lax` cookie.

### 3. Acceptance Criteria
- [ ] First-time verification creates Shop + Owner and sets session cookie; returning owner reuses existing Shop.
- [ ] 5 failed OTP guesses permanently invalidate that OTP code (`400`/`429`).
- [ ] Expired OTP (>10 min) is rejected.

### 4. Gotchas
- Use timing-safe comparison when checking OTP hashes.
- Cross-domain Vercel ↔ Koyeb note: set `SameSite=None; Secure` only when cross-site cookie mode is explicitly configured via env, defaulting to `SameSite=Lax` when under a shared root domain (`kabook.app` + `api.kabook.app`).

### 5. Next Milestone & Commit
- **Commit:** `feat(M08): implement OTP verify, owner provisioning, and sliding session cookie`
- **Next:** `M09`

---

## `M09` — Argon2id 4-Digit PIN (`set`, `unlock`, `reset`) & Lockouts

### 1. Prerequisites
- `M08` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/services/pin.ts`, `apps/api/src/routes/auth.ts`, `apps/api/src/routes/auth-pin.test.ts`
- **Decisions encoded:**
  - Hash 4-digit PINs with **Argon2id** (`@node-rs/argon2` or `Bun.password` / `argon2` consistent across Node/Bun).
  - `POST /api/v1/auth/pin`: set PIN on initial setup.
  - `POST /api/v1/auth/pin/unlock`: unlocks a sleeping session (after 15-min background timeout) and refreshes `pinUnlockedAt`.
  - Lockout policy: **5 consecutive wrong PINs** → lock for **15 minutes** (`PIN_LOCKED`); **10 consecutive wrong PINs** → revoke session & force fresh SMS OTP.
  - `POST /api/v1/auth/pin/reset`: requires fresh verified SMS OTP, resets PIN hash and clears lockout counters.

### 3. Acceptance Criteria
- [ ] Correct PIN unlocks session and resets failure counter to 0.
- [ ] 5th wrong PIN locks unlock endpoint for 15 minutes; 10th revokes active sessions.
- [ ] PIN reset succeeds only with a valid fresh OTP.

### 4. Gotchas
- Never log PIN inputs in error logs or request loggers (`morgan` / `pino`).
- Reject trivial non-4-digit strings at Zod boundary before hashing.

### 5. Next Milestone & Commit
- **Commit:** `feat(M09): implement Argon2id PIN setup, unlock, reset, and lockout rules`
- **Next:** `M10`

---

## `M10` — `requireOwner`, `shopScope` Middleware & Session Lifecycle

### 1. Prerequisites
- `M08`, `M09` committed.

### 2. Decision Brief
- **Target files (4 files):** `apps/api/src/middleware/auth.ts`, `apps/api/src/middleware/shopScope.ts`, `apps/api/src/types/express.d.ts`, `apps/api/src/routes/auth.ts`
- **Decisions encoded:**
  - `requireOwner`: reads session cookie, validates DB session, extends 30-day sliding expiry, verifies PIN unlock freshness (15-min window for sensitive/active routes unless `/auth/pin` or `/auth/pin/unlock`), attaches `req.owner`.
  - `shopScope`: attaches `req.shopId = req.owner.shopId` and rejects if missing.
  - Endpoints: `GET /api/v1/auth/me` (owner + shop summary + plan flags), `POST /api/v1/auth/logout` (current session), `POST /api/v1/auth/logout-all` (delete all sessions for owner).

### 3. Acceptance Criteria
- [ ] `/auth/me` returns owner + shop summary; returns `401 UNAUTHORIZED` without cookie or after logout.
- [ ] `/auth/logout-all` invalidates cookies on all simulated devices simultaneously.

### 4. Gotchas
- Never accept `shopId` from `req.body`, `req.query`, or `req.params` on any owner route.

### 5. Next Milestone & Commit
- **Commit:** `feat(M10): wire requireOwner, shopScope, auth/me, and multi-device logout`
- **Next:** `M11`

---

## `M11` — Shop Profile, Settings & MoMo Number Setup

### 1. Prerequisites
- `M10` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/routes/shop.ts`, `apps/api/src/payments/nameCheck.ts`, `apps/api/src/routes/shop.test.ts`
- **Decisions encoded:**
  - `GET /api/v1/shop`: returns shop profile (`name`, `area`, `kind`, `momoNumber`, `momoNetwork`, `language`, `voiceGuide`, `creditTermsDays`).
  - `PATCH /api/v1/shop`: updates shop settings (`language: "en" | "tw"`, `voiceGuide`, `creditTermsDays`, etc.) and writes an `AuditEvent`.
  - `PUT /api/v1/shop/momo`: validates and saves MoMo number + network (`MTN`, `TELECEL`, `AT`).
  - `POST /api/v1/shop/momo/name-check`: calls gateway adapter (or mock locally) to resolve account name for *"Is this you?"* confirmation.

### 3. Acceptance Criteria
- [ ] Integration tests cover `GET /shop`, `PATCH /shop`, `PUT /shop/momo`, and `POST /shop/momo/name-check`.
- [ ] Settings updates emit `AuditEvent` rows.

### 4. Gotchas
- Validate `creditTermsDays` within sensible bounds (e.g., `1`–`365`) so overdue math never divides or breaks on negative days.

### 5. Next Milestone & Commit
- **Commit:** `feat(M11): implement shop profile, settings, and MoMo setup endpoints`
- **Next:** `M12`

---

## `M12` — Shop CSV Export, Account Closure & Cross-Shop Isolation Suite

### 1. Prerequisites
- `M11` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/api/src/routes/shop.ts`, `apps/api/src/services/exportCsv.ts`, `apps/api/src/test/shop-isolation.test.ts`
- **Decisions encoded:**
  - `GET /api/v1/shop/export`: streams CSV of the shop's customer book & ledger entries (formatted safely against CSV formula injection `=`, `+`, `-`, `@`).
  - `DELETE /api/v1/shop`: requires a fresh SMS OTP verification, records audit event, and closes/soft-deletes account + revokes all sessions.
  - Create reusable `shop-isolation.test.ts` asserting Owner A receives `404`/`403` when accessing Shop B's resources (extended as every new route lands).

### 3. Acceptance Criteria
- [ ] CSV export returns `Content-Type: text/csv`, escapes commas/quotes/formula prefixes, and contains only `req.shopId` records.
- [ ] `DELETE /shop` fails without a fresh OTP and succeeds with one.
- [ ] Cross-shop isolation tests pass.

### 4. Gotchas
- Always sanitize user-entered names/notes starting with `=`, `+`, `-`, `@` in CSV exports so Excel doesn't execute formulas.

### 5. Next Milestone & Commit
- **Commit:** `feat(M12): add shop CSV export, OTP-gated account closure, and isolation suite`
- **Next:** Track 3 → `M13` in [03-customers-ledger-sync.md](./03-customers-ledger-sync.md)
