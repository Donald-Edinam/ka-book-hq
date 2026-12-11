# Track 8 · Shop Owner Mobile App — Expo / React Native (`M53`–`M59`)

> **Why Mobile (`apps/mobile`):** Shop owners operate rapidly during peak hours on unstable mobile networks. A native Expo app with SQLite offline storage, hardware-backed secure token storage, native phonebook contact import, and bundled EN/TW voice clips delivers instant startup and reliable offline-first sync via `/api/v1/sync`.
> **Web Split:** `apps/web` hosts the Customer Portal (`/p/[token]`), Admin Portal (`/admin/*`), and optional web owner access.

---

## `M53` — Expo Workspace Scaffold, Theme Tokens & Mobile Bearer Auth
- **Status:** `[x]`
- **Scope:**
  - Scaffold `apps/mobile` (`@ka-book/mobile`) with Expo Router + TypeScript linked to `@ka-book/shared`.
  - Add Ka Book Figma color/spacing tokens (`apps/mobile/src/theme/tokens.ts`) and typed API client (`apps/mobile/src/lib/api.ts`).
  - Support `Authorization: Bearer <opaque-token>` + `x-client-type: mobile` in `apps/api/src/services/session.ts` & `routes/auth.ts` (preserving revocable DB sessions; no JWT).

## `M54` — Offline SQLite Store, Sync Outbox Engine & Secure Session Storage
- **Status:** `[ ]`
- **Scope:** `expo-sqlite` schema (customers, entries, outbox mutations, sync cursor), `expo-secure-store` token vault, background & foreground flush to `POST /api/v1/sync` and `GET /api/v1/sync`.

## `M55` — Mobile Design System Primitives & EN/TW Voice Guide Player
- **Status:** `[ ]`
- **Scope:** Native `BigNumber`, `MoneyKeypad`, `PinPad`, `CustomerRow`, `StatusBadge`, `ActionSheet`, `Toast`, `AudioGuideButton` (`expo-audio` + `expo-haptics`).

## `M56` — Owner Onboarding, OTP Sign-In & 4-Digit PIN Lock Screen
- **Status:** `[ ]`
- **Scope:** Phone input (`+233`), 6-digit OTP verify, 4-digit PIN setup & 15-minute idle lock screen, Shop profile & MoMo setup.

## `M57` — Home Dashboard, Customer Book & One-Tap Native Contacts Import
- **Status:** `[ ]`
- **Scope:** Overdue-first customer list, Home summary ("Owed to you", Overdue, Due soon, Paid this week), `expo-contacts` native phonebook import, Customer detail + WhatsApp/SMS portal link share.

## `M58` — Fast Credit / Cash Payment Recording (Offline-First) & Reversals
- **Status:** `[ ]`
- **Scope:** 3-tap "+ Give Credit" and "Record Payment" sheets writing instantly to SQLite outbox with optimistic balance updates + sync indicator, plus entry reversal.

## `M59` — Products (Camera/R2 Upload), Credit Orders, Reminders & EAS Android APK Build
- **Status:** `[ ]`
- **Scope:** Products list + `expo-image-picker` direct R2 PUT upload, Pending Credit Orders accept/decline, Reminders/SMS status, and `eas.json` preview profile for sideloadable Android pilot APKs.
