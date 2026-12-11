# Admin Portal & Role-Based Access Control (RBAC)

> Source: Ka Book Engineering Documentation — Admin and RBAC tab (Nov 30, 2026 · @Donald Edinam)  
> **WBS:** `1.4.5` (Admin Portal Core) · **Figma Page:** `06 · Admin portal` (`node-id=79-2`)

---

## 1. Overview & Change Request

The admin portal lets the Ka Book team see and support every shop safely. We build a **core version** with role-based access control (RBAC) and leave billing, risk-rules, support tickets inbox, refunds, and live provider-key editing as future work.

### What It Is For
- Find a shop or customer fast when someone calls for help.
- Watch money and messages: stuck MoMo payments, SMS delivery, and credit balance.
- Pause a shop that looks unsafe, with a record of who did it and why.
- Control who on the team can see and do what, and record every action.

### Change Request Record

| Item | Detail |
| --- | --- |
| Request | Build the admin portal with RBAC (previously "designed but not built") |
| Reason | Running a pilot with real shops needs a safe way to support them and check payments |
| Effect on WBS | New work package `1.4.5` Admin portal (core); `1.5` QA grows by admin tests |
| Effect on time | ~2 developer-weeks for the core scope below, inside R2 and R3 |
| Effect on budget | None (same hosting and database) |
| Status | **Approved into build plan** (Track 7 · `M43`–`M52`); trade-out candidates listed in Section 10 if timeline pressure arises |

### Build Now (Core) vs. Later

| Build this semester | Figma screen |
| --- | --- |
| Sign in, two-step check | `Admin / Sign in`, `Two-step check` |
| Overview | `Admin / Overview` |
| Shops list and shop detail (with pause) | `Admin / Shops`, `Shop detail` |
| Customer lookup (with "why you looked") | `Admin / Customers` |
| Transactions | `Admin / Transactions` |
| MoMo payments (check, retry stuck) | `Admin / MoMo payments` |
| SMS (delivery, credit left) | `Admin / SMS` |
| Team and roles | `Admin / Team and roles` |
| Audit log | `Admin / Audit log` |
| Settings: Sign-in and security, Data and privacy (requests list) | Settings pages |

| Later (future work) | Why later |
| --- | --- |
| Plans and billing, Settings: Plans and prices | Billing is not built this semester |
| Risk and fraud, Settings: Money and safety (risk rules) | Needs real data to tune rules |
| Support tickets inbox | Needs WhatsApp and call integrations |
| Refunds | Only sandbox payments this semester |
| Settings: MoMo connections, SMS provider, Languages, Developers | Config stays in environment variables; screens show read-only status |

---

## 2. Roles & Permissions

Each staff member has **exactly one** of six roles. A role is a fixed list of permissions defined in code (`packages/shared/src/rbac.ts`) and seeded into the database so the audit log and Team screen can display them. Changing a role's permissions is a reviewed code change, not a UI click.

### Roles

| Role key | Display name | For | In one line |
| --- | --- | --- | --- |
| `admin` | Admin | Project lead, on-call | Everything, including team and security settings |
| `support` | Support | People answering shops and customers | Look things up, see full phone numbers with a reason, retry SMS |
| `payments` | Payments | Person watching MoMo | See and retry payments |
| `risk` | Risk | Person checking unusual shops | See everything, pause and unpause shops |
| `finance` | Finance | Person checking money and costs | See money, SMS costs, export reports |
| `read_only` | Read only | Lecturer, auditor, new staff | See everything except full phone numbers; change nothing |

### Permission Matrix (Active This Semester)

| Permission | `admin` | `support` | `payments` | `risk` | `finance` | `read_only` |
| --- | --- | --- | --- | --- | --- | --- |
| `overview.read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `shops.read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `customers.read` (phones masked) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `customers.read_phone` (full number) | ✓ | ✓ reason | | ✓ reason | | |
| `ledger.read` (transactions) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `payments.read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `payments.recheck` (ask gateway, settle stuck) | ✓ | | ✓ | | | |
| `sms.read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `sms.retry` | ✓ | ✓ | | | | |
| `shops.pause` (pause/unpause/flag) | ✓ | | | ✓ reason | | |
| `shops.reset_owner_sessions` | ✓ | ✓ reason | | ✓ | | |
| `data.export` | ✓ | | | | ✓ | |
| `privacy_requests.manage` | ✓ | | | | | |
| `audit.read` | ✓ | | | ✓ | ✓ | ✓ |
| `team.read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `team.manage` (invite, change role, disable) | ✓ | | | | | |
| `settings.read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `settings.security.manage` | ✓ | | | | | |

**Reserved for later** (defined in `PERMISSIONS` now so the matrix shape stays stable; no route uses them yet):
- `support.reply` (`admin`, `support`)
- `payments.refund` up to GH₵ 500 (`admin`, `payments`)
- `payments.refund_approve` above GH₵ 500 as second person (`admin`, `finance`)
- `risk.cases.close` (`admin`, `risk`)
- `billing.manage` (`admin`, `finance`)

**Owner app separation:** Shop owners are never admin users and receive zero admin permissions.

---

## 3. Admin Screens & Routes (`/admin/*`)

Desktop-first route group (`app/admin/*`) in `apps/web`, matching the 20 frames on Figma `06 · Admin portal`.

| Route | Figma screen | Permission to open | Action buttons & permissions |
| --- | --- | --- | --- |
| `/admin/sign-in` | Sign in | Public | n/a |
| `/admin/two-step` | Two-step check | First factor passed | n/a |
| `/admin` | Overview | `overview.read` | n/a |
| `/admin/shops` | Shops (Active, Trial, ID check, Flagged, Paused) | `shops.read` | Pause selected: `shops.pause` |
| `/admin/shops/[id]` | Shop detail | `shops.read` | Pause/Unpause: `shops.pause`; Sign owner out: `shops.reset_owner_sessions`; Export: `data.export` |
| `/admin/customers` | Customers (search + "Why you looked") | `customers.read` | Show full number: `customers.read_phone` |
| `/admin/transactions` | Transactions | `ledger.read` | Read-only (ledger cannot be altered from admin) |
| `/admin/payments` | MoMo payments | `payments.read` | Check stuck payments, Settle: `payments.recheck` |
| `/admin/sms` | SMS | `sms.read` | Retry failed: `sms.retry` |
| `/admin/team` | Team and roles | `team.read` | Invite, Change role, Remove, Resend invite: `team.manage` |
| `/admin/audit` | Audit log | `audit.read` | Export: `data.export` |
| `/admin/settings/security` | Settings / Sign-in and security | `settings.read` | Save: `settings.security.manage` |
| `/admin/settings/privacy` | Settings / Data and privacy | `settings.read` | Handle request: `privacy_requests.manage` |
| `/admin/settings/*` | MoMo connections, SMS provider, Languages, Developers | `settings.read` | Read-only status |
| `/admin/plans`, `/admin/risk`, `/admin/support` | Future screens | n/a | Hidden from side nav; "Coming later" placeholder |

---

## 4. Data Model Additions

Admin data lives in dedicated `admin_*` tables (plus `privacy_requests`), completely isolated from shop owners:

### New Tables (8)
1. `admin_roles` — `key` (`admin`, `support`, `payments`, `risk`, `finance`, `read_only`), `name`, `description`
2. `admin_role_permissions` — composite PK `(role_key, permission)`
3. `admin_users` — `id`, `email` (unique, `@kabook.app` only), `name`, `role_key`, `password_hash` (nullable for Google-only), `status` (`invited`, `active`, `disabled`), `failed_logins`, `locked_until`, `last_active_at`, `created_by`, `created_at` (no `shop_id`)
4. `admin_mfa_factors` — `id`, `admin_user_id`, `type` (`totp`, `webauthn`), encrypted secret or `credential_id` + `public_key`, `label`, `created_at`, `last_used_at` (at least one required before account turns `active`)
5. `admin_backup_codes` — `admin_user_id`, `code_hash`, `used_at` (10 one-time codes per user)
6. `admin_sessions` — `id`, `admin_user_id`, `token_hash`, `ip`, `user_agent`, `mfa_at`, `trusted_until`, `expires_at`, `revoked_at`
7. `admin_invites` — `id`, `email`, `role_key`, `token_hash`, `invited_by`, `expires_at` (48h), `accepted_at`
8. `privacy_requests` — `id`, `kind` (`export`, `delete`), `subject_type` (`customer`, `owner`), `subject_id`, `shop_id`, `received_via`, `status`, `handled_by`, `handled_at`

### Extensions to Existing Tables
- `shops`: `status` enum (`ACTIVE`, `PAUSED`, `CLOSED`) default `ACTIVE`, `status_reason`, `status_changed_by`, `status_changed_at`, `flagged` boolean default `false`.
- `audit_events`: `shopId` becomes optional (`String?` for platform-wide admin actions), plus `actor_type` (`owner`, `customer`, `admin`, `system`, `webhook`), `reason`, `sensitive` boolean default `false`, `ip`.

### Paused Shop Semantics (Enforced in API `shopScope` / write guards)
- Owner app opens **read-only** with a banner and support number: **no new credit, cash payments, reversals, reminders, products, or order approvals**.
- Customer portal still shows balances and **still accepts MoMo payments** (customers can always pay what they owe).

### Team Integrity Rules
- Always at least **one active `admin`** user (refuse removing or demoting the last one → `409 LAST_ADMIN`).
- Nobody can change their own role.
- Disabling a user revokes all of their active `admin_sessions` immediately.

---

## 5. Admin Sign-In & Two-Step MFA

1. **Invite & Bootstrap:** First admin created via one-off CLI (`bun --filter @ka-book/api admin:create --email ...`), never via public sign-up. Subsequent staff invited via 48-hour invite link; account stays `invited` until at least one MFA factor is enrolled.
2. **First Step:** `@kabook.app` Google OIDC (`hd=kabook.app`, re-verified server-side) or work email + password (Argon2id, min 12 chars, breached-password check).
3. **Two-Step Check (Mandatory):** TOTP (6 digits, 30s, ±1 drift window, secret encrypted at rest via `ADMIN_MFA_KEY`) or WebAuthn security key (`@simplewebauthn/server`), plus single-use backup codes.
4. **Session Cookie:** `kb_admin` (`HttpOnly`, `Secure`, `SameSite=Strict`, path `/`), **12-hour non-sliding** lifetime. "Trust this computer for 12h" only skips MFA within the same 12h window; never extends expiry.
5. **Lockout & Step-Up:** 5 wrong tries → 15-minute lock. Sensitive actions require `mfaAt` within the last **15 minutes** (`401 STEP_UP_REQUIRED`).

**Sensitive actions requiring step-up:** change role, invite/disable staff, update security settings, export data, pause/unpause a shop, complete a privacy request.

---

## 6. Authorization in Express & Data Masking

- Every `/api/v1/admin/*` work route uses `requireAdmin` + `can('<permission>')` (deny-by-default; a router-table lint test fails the build if any work route omits `can()`).
- Policy middlewares: `stepUp(15)` (checks `mfaAt` freshness) and `needsReason` (requires `reason` 5–300 chars).
- **Server-side phone masking:** Without `customers.read_phone` (or on normal list/detail views), phones serialize as `024 ••• 0199`. Full phone numbers are returned **only** by `POST /api/v1/admin/customers/:id/phone`, which requires `customers.read_phone` + `needsReason` and writes a `sensitive: true` `AuditEvent`.

---

## 7. Admin API Endpoints (`/api/v1/admin` — 43 Endpoints)

### Sign-In & Account (13 endpoints — session states only)
- `GET /admin/auth/google`, `GET /admin/auth/google/callback`
- `POST /admin/auth/password`
- `POST /admin/auth/totp`, `POST /admin/auth/webauthn/options`, `POST /admin/auth/webauthn/verify`, `POST /admin/auth/backup-code`
- `POST /admin/invites/:token/accept`
- `POST /admin/me/mfa/totp`, `POST /admin/me/mfa/webauthn`, `DELETE /admin/me/mfa/:id`
- `GET /admin/me`
- `POST /admin/auth/logout`

### Work Endpoints (30 endpoints — 1 permission each; zero ledger writes)
- **Overview:** `GET /admin/overview?range=` (`overview.read`)
- **Shops:** `GET /admin/shops`, `GET /admin/shops/:id` (`shops.read`); `POST /admin/shops/:id/pause`, `POST /admin/shops/:id/unpause` (`shops.pause` + step-up + reason); `POST /admin/shops/:id/flag`, `DELETE /admin/shops/:id/flag` (`shops.pause` + reason); `POST /admin/shops/:id/sign-out-owner` (`shops.reset_owner_sessions` + reason)
- **Customers:** `GET /admin/customers?phone=&reason=` (`customers.read` + reason); `GET /admin/customers/:id` (`customers.read`); `POST /admin/customers/:id/phone` (`customers.read_phone` + reason)
- **Transactions:** `GET /admin/transactions` (`ledger.read`, strictly read-only)
- **Payments:** `GET /admin/payments` (`payments.read`); `POST /admin/payments/recheck`, `POST /admin/payments/:id/settle` (`payments.recheck`, uses same settlement path as webhook)
- **SMS:** `GET /admin/sms`, `GET /admin/sms/summary` (`sms.read`); `POST /admin/sms/:id/retry` (`sms.retry`)
- **Team & Roles:** `GET /admin/team` (`team.read`); `POST /admin/team/invites` (`team.manage` + step-up); `POST /admin/team/invites/:id/resend` (`team.manage`); `PATCH /admin/team/:id/role` (`team.manage` + step-up, not self, not last admin); `POST /admin/team/:id/disable` (`team.manage` + step-up)
- **Audit & Exports:** `GET /admin/audit` (`audit.read`); `POST /admin/exports` (`data.export` + step-up)
- **Settings & Privacy:** `GET /admin/settings` (`settings.read`, secrets masked to last 4); `PATCH /admin/settings/security` (`settings.security.manage` + step-up); `GET /admin/privacy-requests`, `POST /admin/privacy-requests/:id/complete` (`privacy_requests.manage` + step-up)

**New Error Codes:** `FORBIDDEN` (403 — already present), `STEP_UP_REQUIRED` (401), `LAST_ADMIN` (409), `SHOP_PAUSED` (403).

---

## 8. Security Rules & Audit Trail

- **Deny by default**; least privilege (new staff default to `read_only`).
- **Admins cannot mutate `LedgerEntry`** directly; payment settlement reuses the verified webhook settlement function.
- **No impersonation** of shop owners.
- **Append-only `AuditEvent`**: every write and sensitive read writes an audit row in the same transaction with actor, role at time, action, target, reason, IP, before/after metadata (no secrets), and `sensitive` flag.
- **Monitoring alerts:** >20 phone reveals/person/hour, any role change, new-country sign-in, 5 consecutive failed MFA attempts.

---

## 9. Testing & Phased Rollout

- **Generated Route × Role Matrix Test:** Every one of the 30 work endpoints tested against all 6 roles (`200` vs `403` matching Section 2).
- **Router-Table Lint Check:** Fails build if any admin work route lacks `can()`.
- **Masking Scan:** Verifies roles without `customers.read_phone` never receive an unmasked phone in any JSON response.
- **Rollout Steps:**
  - **Step A:** Admin sign-in, two-step MFA, Team & Roles, Audit Log, RBAC tests.
  - **Step B:** Overview, Shops & Shop Detail (pause/unpause), Customer Lookup ("Why you looked"), Transactions.
  - **Step C:** MoMo Payments, SMS monitor/retry, Settings (Security, Privacy Requests).
- **Trade-out candidates if schedule slips:** *"Photo of my paper book"* onboarding option (already out of scope) → bulk reminders → product photos → Admin Step C.
