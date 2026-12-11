# Security, Privacy & Design System

> Source: Ka Book Engineering Documentation (Nov 30, 2026 · @Donald Edinam) — Sections 14–15

## 1. Security and Privacy

Ka Book stores people's debts and phone numbers, so we collect the bare minimum, strictly isolate every shop's records, and treat Ghana's **Data Protection Act, 2012 (Act 843)** as a first-class engineering requirement (with final legal wording reviewed by counsel).

### Authentication

- **Sign-in:** Phone number + 6-digit SMS OTP code (hashed in `OtpCode`, 10-minute lifetime, max 5 tries), followed by a 4-digit PIN for daily access.
- **PIN security:** Hashed with **Argon2id**. 5 wrong PIN attempts lock the app for **15 minutes**; 10 wrong attempts force a fresh SMS OTP code.
- **Sessions:** `HttpOnly`, `Secure`, `SameSite=Lax` cookie (`kabook_session`); 30-day sliding expiry; PIN re-prompted after 15 minutes in the background.
- **Session revocation:** Owners can sign out on all devices from Settings (`POST /api/v1/auth/logout-all`).
- **Why Opaque Server-Side Sessions Over JWTs:**
  - Ka Book uses **opaque 32-byte random tokens** (SHA-256 hashed in PostgreSQL `Session` and `AdminSession`) instead of stateless JWTs for both Owner (`kabook_session`) and Admin (`kb_admin`) authentication:
    1. **Instant revocation:** Lost/stolen phones (`POST /auth/logout-all`), admin *"Sign owner out"* (`POST /admin/shops/:id/sign-out-owner`), and staff offboarding (`POST /admin/team/:id/disable`) set `revokedAt` and terminate access on the **next request**—no waiting for a JWT to expire and no separate blacklist store.
    2. **Live authorization state:** Every request reads current `Shop.status` (`ACTIVE`/`PAUSED`/`CLOSED`), `Session.pinUnlockedAt`, `AdminUser.status`, `AdminUser.roleKey`, and `AdminSession.mfaAt` directly from PostgreSQL, preventing stale claims.
    3. **2G/3G & offline-sync reliability:** Avoids client-side refresh-token rotation races and `localStorage` XSS exposure (`HttpOnly` cookies only).
    4. **Single-API + single-DB topology:** One indexed `WHERE tokenHash = $1` lookup adds negligible latency compared to the request's domain query.
  - **Customer Portal exception:** Read-only portal access uses a rotatable SHA-256-hashed `:token` (`Customer.portalTokenHash`); only the short-lived **15-minute `x-portal-pass`** (issued after verifying the last 4 phone digits) uses a stateless HMAC-SHA256 signed token scoped to `(customerId, shopId)`.

### Authorisation

- **Shop scoping:** Every owner database query is scoped by `req.shopId` derived from the authenticated session—**never** trusted from the request body. A shared middleware helper enforces this, and integration tests verify cross-shop isolation on every route.
- **Portal links:** Portal tokens grant read access to one customer at one shop, plus the two last-4-digit-gated actions (`POST /orders`, `POST /payments`).
- **Webhooks:** Accepted only with a valid provider signature verified against the raw request payload.

### Data Protection

- **Transport & storage:** HTTPS everywhere (HSTS); PostgreSQL encrypted at rest by the managed host (Neon).
- **Secrets:** Stored only in environment variables—never committed to Git or bundled into client JS.
- **Data minimisation:** Collect only owner phone, shop details, customer name + phone, and ledger entries. No government ID numbers, no GPS locations beyond area name.
- **Customer rights:** Every SMS identifies the shop holding the customer's record. Archiving hides a customer; a data deletion request (`DELETE /customers/:id/personal-data`) strips personal details (name, phone) while retaining anonymised ledger totals for shop accounting.
- Retention periods and final privacy notice wording are tracked in [10-delivery-and-decisions.md](./10-delivery-and-decisions.md).

### Abuse Limits & Redaction

- **OTP rate limits:** 5 per phone per hour, 20 per IP per hour.
- **SMS protection:** Max 1 reminder per customer per 24 hours; daily SMS spend cap per shop.
- **Log scrubbing:** Logs must never contain OTP codes, PINs, portal tokens, or full phone numbers (log last 4 digits only).

---

## 2. Design System to Code

Figma variables, text styles, and components map 1:1 to a single CSS token file and component library (`apps/web/components/`), using identical names so designers and engineers speak the same language.

### Colour Tokens (`styles/tokens.css`)

Exported from Figma `Color` and `Responsive` collections:

| Figma variable | CSS variable | Light value |
| --- | --- | --- |
| `color/bg/canvas` | `--color-bg-canvas` | `#F6F0E4` |
| `color/bg/surface` | `--color-bg-surface` | `#FFFBF3` |
| `color/bg/brand` | `--color-bg-brand` | `#1F6B4A` |
| `color/bg/brand-strong` | `--color-bg-brand-strong` | `#0E1F17` |
| `color/bg/accent` | `--color-bg-accent` | `#F2A93B` |
| `color/text/primary` | `--color-text-primary` | `#14201A` |
| `color/text/secondary` | `--color-text-secondary` | `#56625B` |
| `color/text/danger` | `--color-text-danger` | `#B8342A` |
| `color/border/default` | `--color-border-default` | `#E2D7C2` |
| `color/border/focus` | `--color-border-focus` | `#F2A93B` |

- **Responsive spacing & typography:** Driven by CSS custom properties switched by media queries (Mobile, Tablet, Desktop modes).
- **Typefaces:** `Manrope` (self-hosted, weights 400–800) for UI text; `Caveat` only for handwritten accents.

### Core Components (Build First — Match Figma Names & Props)

- `Button` — variants: `Primary`, `Accent`, `Secondary`, `Ghost`, `Danger` × sizes: `Large`, `Medium`
- `Avatar` — sizes: `Small`, `Medium`, `Large` × tones: `Green`, `Gold`, `Clay`
- `Badge`, `NavItem`, `Keypad`, `AmountField`, `CustomerRow`
- `AudioGuide` — states: `Playing`, `Paused`, `Muted`
- `Sheet`, `Toast`, plus one unified SVG icon sprite

### Accessibility Checklist (Pre-Release)

- Text contrast at least **4.5:1**. Gold (`#F2A93B`) on cream fails contrast, so use gold only for fills and large numerals; warning body text on cream must use `--color-text-warning` (`#7A4F0E`).
- Layouts must hold cleanly at **200% text scaling** and with longer Twi strings (allow ~30% extra horizontal room).
- Every icon-only button must have an accessible name (`aria-label`); visible focus ring on all interactive controls.
- Respect `prefers-reduced-motion` for the audio waveform animation and screen transitions.
