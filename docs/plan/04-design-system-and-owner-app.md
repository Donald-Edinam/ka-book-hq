# Track 4 · Design System, Voice Guide & Owner PWA (`M20`–`M29`)

> Load [00-session-context.md](./00-session-context.md) before starting any milestone in this track.  
> **WBS:** `1.2 / 1.3` (Design System, Owner App & Voice Guide Player) · **Spec refs:** [05-owner-app-and-portal.md](../05-owner-app-and-portal.md), [07-voice-and-offline.md](../07-voice-and-offline.md), [08-security-and-design.md](../08-security-and-design.md)

---

## `M20` — Figma Design Tokens, Self-Hosted Fonts & Theme Wiring

### 1. Prerequisites
- Monorepo scaffold merged (`apps/web` builds cleanly).

### 2. Decision Brief
- **Target files (3 files):** `apps/web/styles/tokens.css`, `apps/web/app/globals.css`, `apps/web/app/layout.tsx`
- **Decisions encoded:**
  - Export exact Figma color & responsive tokens into `styles/tokens.css`:
    - `--color-bg-canvas: #F6F0E4`, `--color-bg-surface: #FFFBF3`, `--color-bg-brand: #1F6B4A`, `--color-bg-brand-strong: #0E1F17`, `--color-bg-accent: #F2A93B`, `--color-text-primary: #14201A`, `--color-text-secondary: #56625B`, `--color-text-danger: #B8342A`, `--color-text-warning: #7A4F0E`, `--color-border-default: #E2D7C2`, `--color-border-focus: #F2A93B`.
  - Load `Manrope` (weights 400–800) and `Caveat` (handwritten accents only) via `next/font/google` (self-hosted by Next.js) and map to Tailwind theme variables.
  - Respect `prefers-reduced-motion` globally.

### 3. Acceptance Criteria
- [x] All Figma token variables resolve in Tailwind utilities and render canvas `#F6F0E4` + primary ink `#14201A`.
- [x] `@ka-book/web typecheck` passes.

### 4. Gotchas
- Never use gold (`#F2A93B`) as body text on cream (`#F6F0E4`)—it fails WCAG 4.5:1 contrast. Always use `--color-text-warning` (`#7A4F0E`) for warning copy.

### 5. Next Milestone & Commit
- **Commit:** `feat(M20): add Figma CSS tokens, Manrope/Caveat fonts, and contrast-safe palette`
- **Next:** `M21`

---

## `M21` — Core UI Primitives (`Button`, `Avatar`, `Badge`, `NavItem`, Icon Sprite)

### 1. Prerequisites
- `M20` committed.

### 2. Decision Brief
- **Target files (4–5 files):** `apps/web/components/Button.tsx`, `Avatar.tsx`, `Badge.tsx`, `NavItem.tsx`, `public/icons/sprite.svg`
- **Decisions encoded:**
  - Match exact Figma component names & props:
    - `Button`: variants `primary | accent | secondary | ghost | danger` × sizes `large | medium`, min height `48px`.
    - `Avatar`: sizes `small | medium | large` × tones `green | gold | clay`.
    - `Badge`: status pills (`Overdue`, `Due soon`, `Paid`, sync states).
    - `NavItem`: bottom nav item with `48×48px` minimum tap area and accessible label.

### 3. Acceptance Criteria
- [x] Every interactive control enforces `min-h-[48px] min-w-[48px]` touch targets and visible gold focus ring (`--color-border-focus`).
- [x] Icon-only buttons require `aria-label` via TypeScript props.

### 4. Gotchas
- Allow ~30% extra horizontal breathing room in buttons/badges so Twi labels and 200% font scaling never clip.

### 5. Next Milestone & Commit
- **Commit:** `feat(M21): build Button, Avatar, Badge, NavItem, and SVG icon sprite`
- **Next:** `M22`

---

## `M22` — Money & Interaction Primitives (`Keypad`, `AmountField`, `CustomerRow`, `Sheet`, `Toast`)

### 1. Prerequisites
- `M02`, `M21` committed.

### 2. Decision Brief
- **Target files (5 small focused files):** `apps/web/components/Keypad.tsx`, `AmountField.tsx`, `CustomerRow.tsx`, `Sheet.tsx`, `Toast.tsx`
- **Decisions encoded:**
  - `Keypad`: oversized mobile numeric keypad (`0–9`, `.`, backspace) returning integer pesewas safely (max 2 decimal places, no float drift).
  - `AmountField`: renders formatted `"GH₵ 1,234.50"` using `formatGhs()` from `@ka-book/shared`.
  - `CustomerRow`: displays avatar, name, formatted balance, status badge, and optional unsynced clock icon.
  - `Sheet` & `Toast`: accessible bottom confirmation sheet (replaces browser `confirm()` everywhere) and polite `aria-live` toast.

### 3. Acceptance Criteria
- [x] Typing `1`, `2`, `.`, `5`, `0` on `Keypad` produces exact integer `1250` pesewas.
- [x] `Sheet` traps focus, closes on Escape/backdrop, and requires explicit button tap for destructive/money confirmations.

### 4. Gotchas
- Handle rapid taps on low-end Android without double-tap zoom (`touch-action: manipulation`).
- Never use `parseFloat(str) * 100` directly—parse whole cedis and pesewa digits as strings into integers!

### 5. Next Milestone & Commit
- **Commit:** `feat(M22): add Keypad, AmountField, CustomerRow, Sheet, and Toast primitives`
- **Next:** `M23`

---

## `M23` — Voice-Guided Onboarding Player (`AudioGuide`) & Clip Manifest

### 1. Prerequisites
- `M21` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/web/lib/audio/manifest.ts`, `apps/web/lib/audio/player.ts`, `apps/web/components/AudioGuide.tsx`
- **Decisions encoded:**
  - Update `manifest.ts` to the 5 approved setup clips (`welcome`, `shop`, `momo`, `customers`, `ready`) with English captions, Twi placeholders, WebM/Opus + MP3 fallback sources, and `highlightAt` millisecond cue for the target form field.
  - `AudioGuide` component with Figma states: `playing`, `paused`, `muted`.
  - First clip starts only after a user tap (language card / Continue) to respect browser autoplay rules.
  - Only one clip plays at a time; tapping elsewhere or navigating stops playback; Mute persists to local storage & `Shop.voiceGuide`.
  - Exposes active highlight field ID so the referenced input receives the gold focus ring.

### 3. Acceptance Criteria
- [x] Captions are always visible on screen and readable by screen readers even when muted or if audio fails to load.
- [x] Replay restarts from `0s`; Mute persists across steps; reduced-motion disables wave animation.

### 4. Gotchas
- Gracefully handle missing audio files during early dev (before `M38` recordings land) by keeping captions visible without crashing the UI.

### 5. Next Milestone & Commit
- **Commit:** `feat(M23): build AudioGuide player, highlightAt cues, and EN/TW clip manifest`
- **Next:** `M24`

---

## `M24` — Dexie Offline Store, TanStack Query Persistence & Sync Status Bar

### 1. Prerequisites
- `M02`, `M18`, `M21` committed.

### 2. Decision Brief
- **Target files (4 files):** `apps/web/lib/offline/db.ts`, `apps/web/lib/offline/syncEngine.ts`, `apps/web/lib/api/client.ts`, `apps/web/components/SyncStatusBar.tsx`
- **Decisions encoded:**
  - Upgrade Dexie schema (`customers`, `entries`, `outbox`, `rejected`, `syncMeta` storing `cursor`).
  - Typed fetch wrapper (`lib/api/client.ts`) sending `credentials: "include"` and `Idempotency-Key`, parsing `{ error: { code, message } }`.
  - Sync engine: flushes up to 50 outbox items in order to `POST /api/v1/sync` on browser `online` event and every 60 seconds while online; preserves rejected items in `"Needs your attention"` list (`rejected` table).
  - `SyncStatusBar`: renders the 3 states (`Saved on this phone`, `Syncing`, `Sync failed` + Retry button).

### 3. Acceptance Criteria
- [ ] Offline writes persist across page reload in IndexedDB and sync automatically once `online` fires.
- [ ] Rejected mutations surface cleanly with plain-English reason and never silently vanish.

### 4. Gotchas
- Guard Dexie access so it never runs during Next.js SSR (`typeof window !== "undefined"`).
- Prevent overlapping concurrent sync flushes with an in-flight lock.

### 5. Next Milestone & Commit
- **Commit:** `feat(M24): wire Dexie outbox sync engine, API client, and 3-state SyncStatusBar`
- **Next:** `M25`

---

## `M25` — Owner Onboarding Flow (9 Steps + Voice) & Welcome Back PIN Unlock

### 1. Prerequisites
- `M10`, `M11`, `M23`, `M24` committed.

### 2. Decision Brief
- **Target files (4 files):** `apps/web/app/(owner)/onboarding/page.tsx`, `apps/web/app/(owner)/onboarding/steps.tsx`, `apps/web/app/(owner)/unlock/page.tsx`, `apps/web/app/(owner)/layout.tsx`
- **Decisions encoded:**
  - Implement Flow 1 (Sign up & set up): Language (`en`/`tw`) → Welcome → Phone → 6-digit OTP (+ "Call me instead") → Create 4-digit PIN → Shop details → MoMo number (+ "Is this you?" name check) → First customers (Contact Picker with manual typing fallback) → Ready.
  - Embed `AudioGuide` on each setup step with `highlightAt` gold focus ring on the active field.
  - Implement Flow 7 (Welcome back → 4-digit PIN unlock, plus "Forgot PIN" SMS code flow, and automatic lock after 15 min background).

### 3. Acceptance Criteria
- [ ] Complete new-owner onboarding finishes in sequence and lands on Customer list with active session.
- [ ] Returning owner unlocks with 4-digit PIN; wrong PIN shows remaining attempts and lockout message plainly.

### 4. Gotchas
- Contact Picker (`navigator.contacts`) exists only on select Android Chrome browsers—feature-detect and fall back silently to the manual add form.
- Check open decision in [10-delivery-and-decisions.md](../10-delivery-and-decisions.md) before adding *"Photo of my paper book"* (omit unless change request approved).

### 5. Next Milestone & Commit
- **Commit:** `feat(M25): implement voice-guided onboarding flow and PIN unlock screen`
- **Next:** `M26`

---

## `M26` — Customers Home / Dashboard & Deferred PWA Install Prompt

### 1. Prerequisites
- `M13`, `M17`, `M22`, `M24` committed.

### 2. Decision Brief
- **Target files (3 files):** `apps/web/app/(owner)/page.tsx`, `apps/web/components/DashboardSummary.tsx`, `apps/web/components/InstallPrompt.tsx`
- **Decisions encoded:**
  - Home screen renders: Total owed, Overdue / Due soon / Paid summary cards, search input, status filter chips, and `CustomerRow` list sorted **overdue first**.
  - Reads instantly from Dexie cache offline, refreshed via TanStack Query when online.
  - Captures `beforeinstallprompt` and displays `InstallPrompt` **only after the owner's first successful credit entry**—never on first visit.

### 3. Acceptance Criteria
- [ ] Home screen opens instantaneously offline showing last synced balances and status badges.
- [ ] Search filters by name or phone; status chips filter `Overdue`, `Due soon`, `Paid`.
- [ ] Install prompt remains hidden until at least 1 credit entry has been saved.

### 4. Gotchas
- Ensure empty states guide Auntie Ama cleanly to *"Add your first customer"* with a single primary CTA.

### 5. Next Milestone & Commit
- **Commit:** `feat(M26): build offline-ready Customers dashboard and post-first-credit PWA prompt`
- **Next:** `M27`

---

## `M27` — Add Credit & Got Paid (Cash) Flows

### 1. Prerequisites
- `M15`, `M22`, `M24`, `M26` committed.

### 2. Decision Brief
- **Target files (3–4 files):** `apps/web/app/(owner)/credit/page.tsx`, `apps/web/app/(owner)/paid/page.tsx`, `apps/web/components/EntryCheckSheet.tsx`
- **Decisions encoded:**
  - **Add Credit (Flow 2):** Select customer → enter amount on `Keypad` (+ optional note/item pictures) → check screen (`EntryCheckSheet`) → Save. Target: **< 30 seconds, < 5 taps**.
  - **Got Paid — Cash (Flow 3):** Select customer → enter amount → check screen → Save. Clearly notes that MoMo payments arrive automatically.
  - Both flows write to Dexie + outbox immediately with UUID `clientId`, update local customer balance optimistically, show unsynced clock icon until synced, and trigger background sync.

### 3. Acceptance Criteria
- [ ] Add credit works in airplane mode and shows *"No network. Saved on this phone, will send when you are back online."*
- [ ] Check screen displays formatted `GH₵` amount, customer name, and new projected balance before committing.

### 4. Gotchas
- Disable Save button during submission to prevent accidental double taps, backed by `clientId` idempotency.

### 5. Next Milestone & Commit
- **Commit:** `feat(M27): build Add Credit and Got Paid cash flows with check sheet and offline outbox`
- **Next:** `M28`

---

## `M28` — Customer Detail, Reversals & Reminders Screens

### 1. Prerequisites
- `M14`, `M16`, `M27` committed.

### 2. Decision Brief
- **Target files (3–4 files):** `apps/web/app/(owner)/customers/[id]/page.tsx`, `apps/web/components/ReverseEntrySheet.tsx`, `apps/web/app/(owner)/reminders/page.tsx`
- **Decisions encoded:**
  - Customer detail: Balance, oldest unpaid date, credit left, quick actions (**Add credit**, **Got paid**, **Remind**), ledger history newest-first with reversed entries rendered **struck through** alongside their `REVERSAL` row.
  - Reversal flow: tap entry → `ReverseEntrySheet` (requires reason, confirms impact on balance) → `POST /entries/:id/reverse`.
  - Customer management menu: Edit customer, Reset portal link, Archive, Act 843 personal-data deletion (each via `Sheet`, never `confirm()`).
  - Reminders screen (Flow 4): preview exact SMS text, send single or bulk overdue reminder in 2 taps, show delivery status (`QUEUED`, `DELIVERED`, `FAILED` with Retry button) and 24-hour cooldown explanation when disabled.

### 3. Acceptance Criteria
- [ ] Reversed entry and its `REVERSAL` both appear in history with the original struck through.
- [ ] Remind button shows clear explanation when disabled due to the 1-per-24h limit.

### 4. Gotchas
- Include failed-SMS red badge and one-tap Retry (`POST /sms/:id/retry`) directly on the customer detail and reminders views.

### 5. Next Milestone & Commit
- **Commit:** `feat(M28): build customer detail, struck-through reversals, and reminders UI`
- **Next:** `M29`

---

## `M29` — Owner Settings, Products Catalogue & Credit Orders Screens

### 1. Prerequisites
- `M11`, `M12`, `M22`, `M26` committed.

### 2. Decision Brief
- **Target files (3–4 files):** `apps/web/app/(owner)/settings/page.tsx`, `apps/web/app/(owner)/products/page.tsx`, `apps/web/app/(owner)/orders/page.tsx`
- **Decisions encoded:**
  - Settings: Shop name/area/kind, MoMo number, credit terms days, Language (`en`/`tw`), Voice guide toggle, CSV book download, Sign out, Sign out all devices, Close account.
  - Products: List active & hidden products, add/edit product (price in pesewas via `Keypad`/`AmountField`, optional photo upload), hide (`active: false`).
  - Orders (owner side of Flow 6): Tabs for `New`, `Accepted`, `Declined`; shows order lines and customer's credit left; **Accept** (via check sheet) turns order into a `CREDIT` entry; **Decline** accepts an optional reason.

### 3. Acceptance Criteria
- [ ] All 8 Owner App screen groups from [05-owner-app-and-portal.md](../05-owner-app-and-portal.md) are navigable and wired to `@ka-book/shared` schemas.
- [ ] Accepting/declining an order requires online connectivity and displays a plain-English offline notice if offline.

### 4. Gotchas
- Never show plan billing or staff account management controls—keep strictly within semester scope.

### 5. Next Milestone & Commit
- **Commit:** `feat(M29): build owner settings, products catalogue, and credit orders screens`
- **Next:** Track 5 → `M30` in [05-commerce-portal-and-worker.md](./05-commerce-portal-and-worker.md)
