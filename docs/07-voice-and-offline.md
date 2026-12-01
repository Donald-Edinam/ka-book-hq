# Voice-Guided Onboarding & Offline Sync

> Source: Ka Book Engineering Documentation (Nov 30, 2026 · @Donald Edinam) — Sections 12–13

## 1. Voice-Guided Onboarding (Approved Change)

The voice guide plays one short recorded clip per setup step in **English** or **Twi**, with captions always visible on screen, and works offline because every clip is precached at install.

### Clip Manifest (`apps/web/lib/audio/manifest.ts`)

| Clip id | Screen | English caption | Twi |
| --- | --- | --- | --- |
| `welcome` | Language picker | Welcome! Let’s set up your book. | Akwaaba! *(rest to be written)* |
| `shop` | Your shop | Type your shop name here. Customers will see it in SMS. | Draft, needs a fluent speaker |
| `momo` | Get paid by MoMo | Add the MoMo number your customers should pay into. | To write |
| `customers` | First customers | Add a few customers you already give credit to. You can skip this and do it later. | To write |
| `ready` | Ready | Your book is ready. Tap the green button to see who owes you. | To write |

### Player Behaviour (`AudioGuide` component)

States matching Figma: **Playing**, **Paused**, **Muted**.

- Autoplays once when a setup step opens (if voice is enabled). Because browsers block audio before a user gesture, the first clip starts from the tap on a language card or **Continue**.
- **Replay** restarts the active clip; **Mute** switches to captions-only for the rest of setup and persists in `Shop.voiceGuide`.
- While a clip plays, the form field it describes receives the gold focus ring (timed via a `highlightAt` timestamp in the manifest).
- Ending a clip or tapping elsewhere stops playback—never play two clips simultaneously.
- Caption text acts as the built-in accessibility fallback and is readable by screen readers.

### Audio Assets (`apps/web/public/audio/en|tw/`)

- Recorded by real voices (one English speaker, one fluent Twi speaker) in a quiet room; **≤ 10 seconds** per clip.
- Exported as **Opus in WebM** with an **MP3 fallback**, mono, ~24 kbps (~30 KB per clip; under **300 KB** total for both languages).
- Precached by the service worker on PWA install.
- Twi captions and recordings must be signed off by a fluent speaker before release, using proper orthography (`ɛ`, `ɔ`).

---

## 2. Offline Support & Sync Protocol

Owners can record credit sales and cash payments with zero connectivity. Entries queue in an on-phone Dexie outbox (`apps/web/lib/offline/`) and sync safely once back online—because ledger entries are append-only, they cannot conflict.

### Offline Capability Matrix

| Works offline | Needs network |
| --- | --- |
| Customer list and balances (last synced) | Sign-up, sign-in on a new phone |
| Add credit, Got paid (cash), add customer | Sending SMS (queued server-side after sync) |
| Customer ledger history | MoMo payments, customer portal |
| Voice guide and app shell | Accepting orders (needs latest order state) |

### Sync Protocol (`POST /api/v1/sync`)

1. Each offline write receives a client-generated `clientId` (UUID), is written to the Dexie `outbox` table, and is optimistically reflected in the local UI immediately.
2. Whenever the browser comes online (and every **60 seconds** while online), the client sends queued outbox items in chronological order—up to **50 entries per request**—along with its last sync `cursor`.
3. The server inserts each entry; a duplicate `clientId` returns the existing stored record (guaranteeing no double credits). The response returns accepted IDs and all server-side changes since `cursor`.
4. The client removes accepted outbox items, merges server updates into Dexie, and stores the new `cursor`.

### Conflict & Error Rules

- **Ledger entries never conflict:** two devices adding entries both land cleanly.
- **Customer profile edits** (name, phone, credit limit): last write wins, recorded in `AuditEvent`.
- **Rejected entries** (e.g., customer archived on server): preserved in a **"Needs your attention"** list—never silently dropped.
- **Sync status indicator:** The app bar displays three states: **Saved on this phone**, **Syncing**, and **Sync failed** (with a **Retry** button).
