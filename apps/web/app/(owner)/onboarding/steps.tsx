"use client";

import { normalizeGhanaPhone, type Language, type MomoNetwork } from "@ka-book/shared";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AudioGuide } from "@/components/AudioGuide";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Keypad } from "@/components/Keypad";

export interface OnboardingDraft {
  language: Language;
  voiceGuide: boolean;
  phone: string;
  normalizedPhone: string;
  shopName: string;
  shopArea: string;
  shopKind: string;
  momoNetwork: MomoNetwork;
  momoNumber: string;
  momoAccountName: string | null;
  momoSaved: boolean;
  addedCustomers: Array<{ id: string; name: string; phone: string }>;
}

const SHOP_KINDS = [
  "Provisions",
  "Pharmacy",
  "Hardware",
  "Boutique",
  "Wholesale",
  "Other",
];

const MOMO_NETWORKS: Array<{ id: MomoNetwork; label: string; hint: string }> = [
  { id: "MTN", label: "MTN MoMo", hint: "024 / 054 / 055 / 059" },
  { id: "TELECEL", label: "Telecel Cash", hint: "020 / 050" },
  { id: "AT", label: "AT Money", hint: "026 / 027 / 056 / 057" },
];

function highlightRing(activeId: string | null, targetId: string) {
  return activeId === targetId
    ? "ring-[3px] ring-focus ring-offset-2 ring-offset-canvas transition-shadow"
    : "";
}

/* ── Step 1: Language ── */
export function StepLanguage({
  draft,
  onSelectLanguage,
  onToggleVoice,
  onNext,
}: {
  draft: OnboardingDraft;
  onSelectLanguage: (lang: Language) => void;
  onToggleVoice: (enabled: boolean) => void;
  onNext: () => void;
}) {
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [tapped, setTapped] = useState(false);

  return (
    <div className="flex flex-col gap-5">
      <AudioGuide
        clipId="welcome"
        locale={draft.language}
        autoPlayAfterTap={tapped && draft.voiceGuide}
        onHighlightField={setHighlighted}
        onMuteChange={(muted) => onToggleVoice(!muted)}
      />

      <div>
        <p className="type-overline text-ink-brand">STEP 1 OF 9</p>
        <h1 className="type-h1 mt-1.5 text-ink">Choose your language</h1>
        <p className="mt-1.5 text-[15px] text-ink-secondary">
          You can switch between English and Twi any time in Settings.
        </p>
      </div>

      <div
        id="language-picker"
        className={`grid grid-cols-2 gap-3 rounded-[var(--radius-lg)] p-1 ${highlightRing(
          highlighted,
          "language-picker",
        )}`}
      >
        {(
          [
            { id: "en", title: "English", sub: "Clear & simple" },
            { id: "tw", title: "Twi", sub: "Asante Twi" },
          ] as const
        ).map((opt) => {
          const active = draft.language === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setTapped(true);
                onSelectLanguage(opt.id);
              }}
              className={`flex min-h-[96px] flex-col items-start justify-between rounded-[var(--radius-lg)] border-2 p-4 text-left transition-all active:scale-[0.98] ${
                active
                  ? "border-brand bg-brand-subtle shadow-sm"
                  : "border-line bg-surface hover:border-line-strong"
              }`}
            >
              <span
                className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${
                  active
                    ? "bg-brand text-on-brand"
                    : "border border-line-strong bg-canvas"
                }`}
              >
                {active && <Icon name="check" size={14} />}
              </span>
              <div>
                <p className="text-[17px] font-bold text-ink">{opt.title}</p>
                <p className="text-[13px] text-ink-secondary">{opt.sub}</p>
              </div>
            </button>
          );
        })}
      </div>

      <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3">
        <span className="flex items-center gap-2.5 text-[15px] font-medium text-ink">
          <Icon name="volume" size={18} className="text-ink-brand" />
          <span>Voice guide reads screens aloud</span>
        </span>
        <input
          type="checkbox"
          checked={draft.voiceGuide}
          onChange={(e) => onToggleVoice(e.target.checked)}
          className="h-5 w-5 accent-[#1F6B4A]"
        />
      </label>

      <Button variant="primary" size="large" fullWidth onClick={onNext}>
        Continue
      </Button>
    </div>
  );
}

/* ── Step 2: Welcome ── */
export function StepWelcome({
  draft,
  onNext,
}: {
  draft: OnboardingDraft;
  onNext: () => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-[24px] bg-brand-strong p-6 text-[#FFFAF0] shadow-md">
        <div className="flex items-center gap-3">
          <img
            src="/images/landing/app-icon-small.svg"
            alt=""
            width={40}
            height={40}
            className="h-10 w-10"
          />
          <div>
            <p className="text-[12px] font-bold tracking-[0.06em] text-accent uppercase">
              KA BOOK
            </p>
            <p className="text-[18px] font-extrabold">
              Your credit book, safe on your phone
            </p>
          </div>
        </div>

        <ul className="mt-5 flex flex-col gap-3 text-[14px] text-[#FFFAF0]/90">
          {[
            "Takes 3 minutes — no password to remember",
            "Works even when your network is slow or off",
            "Customers get polite SMS receipts and pay by MoMo",
          ].map((line) => (
            <li key={line} className="flex items-start gap-2.5">
              <Icon name="check" size={16} className="mt-0.5 shrink-0 text-accent" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>

      <AudioGuide clipId="welcome" locale={draft.language} />

      <Button variant="accent" size="large" fullWidth onClick={onNext}>
        Start setup
      </Button>

      <p className="text-center text-[14px] text-ink-secondary">
        Already have a book?{" "}
        <Link href="/unlock" className="font-bold text-ink-brand underline">
          Sign in with PIN
        </Link>
      </p>
    </div>
  );
}

/* ── Step 3: Phone Number ── */
export function StepPhone({
  phone,
  loading,
  error,
  onChangePhone,
  onSubmit,
}: {
  phone: string;
  loading: boolean;
  error: string | null;
  onChangePhone: (v: string) => void;
  onSubmit: () => void;
}) {
  const valid = Boolean(normalizeGhanaPhone(phone));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !loading) onSubmit();
      }}
      className="flex flex-col gap-5"
    >
      <div>
        <p className="type-overline text-ink-brand">STEP 3 OF 9</p>
        <h1 className="type-h1 mt-1.5 text-ink">What is your phone number?</h1>
        <p className="mt-1.5 text-[15px] text-ink-secondary">
          We will send a 6-number code by SMS to open your book.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="owner-phone" className="text-[14px] font-semibold text-ink">
          Ghana phone number
        </label>
        <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-line-strong bg-surface px-4 py-3 focus-within:border-focus focus-within:ring-2 focus-within:ring-focus/40">
          <span className="shrink-0 text-[16px] font-bold text-ink-secondary">
            +233
          </span>
          <input
            id="owner-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="024 123 4567"
            value={phone}
            onChange={(e) => onChangePhone(e.target.value)}
            className="min-h-[32px] w-full bg-transparent text-[18px] font-semibold text-ink outline-none placeholder:text-ink-tertiary"
          />
        </div>
        <p className="text-[13px] text-ink-secondary">
          Example: 024 123 4567 or 050 987 6543
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-4 py-3 text-[14px] font-medium text-[#B8342A]"
        >
          {error}
        </p>
      )}

      <Button
        type="submit"
        variant="primary"
        size="large"
        fullWidth
        loading={loading}
        disabled={!valid}
      >
        Send code
      </Button>
    </form>
  );
}

/* ── Step 4: 6-digit OTP (+ Call me instead) ── */
export function StepOtp({
  phone,
  loading,
  calling,
  error,
  cooldown,
  onVerify,
  onResendSms,
  onCallInstead,
}: {
  phone: string;
  loading: boolean;
  calling: boolean;
  error: string | null;
  cooldown: number;
  onVerify: (code: string) => void;
  onResendSms: () => void;
  onCallInstead: () => void;
}) {
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);

  const code = digits.join("");

  useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  function updateDigit(idx: number, raw: string) {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[idx] = "";
      setDigits(next);
      return;
    }

    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      pasted.forEach((d, i) => {
        next[i] = d;
      });
      setDigits(next);
      const focusIdx = Math.min(5, pasted.length);
      inputsRef.current[focusIdx]?.focus();
      if (pasted.length === 6) {
        onVerify(next.join(""));
      }
      return;
    }

    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    if (idx < 5) {
      inputsRef.current[idx + 1]?.focus();
    }
    const joined = next.join("");
    if (joined.length === 6) {
      onVerify(joined);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="type-overline text-ink-brand">STEP 4 OF 9</p>
        <h1 className="type-h1 mt-1.5 text-ink">Enter the 6-number code</h1>
        <p className="mt-1.5 text-[15px] text-ink-secondary">
          Sent by SMS to <strong className="text-ink">{phone}</strong>
        </p>
      </div>

      <div className="grid grid-cols-6 gap-2" role="group" aria-label="6-digit code">
        {digits.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputsRef.current[idx] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete={idx === 0 ? "one-time-code" : "off"}
            maxLength={6}
            value={digit}
            aria-label={`Digit ${idx + 1}`}
            onChange={(e) => updateDigit(idx, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !digits[idx] && idx > 0) {
                inputsRef.current[idx - 1]?.focus();
              }
            }}
            className="h-14 w-full rounded-[var(--radius-md)] border-2 border-line-strong bg-surface text-center text-[22px] font-extrabold tabular-nums text-ink outline-none transition-colors focus:border-brand"
          />
        ))}
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-4 py-3 text-[14px] font-medium text-[#B8342A]"
        >
          {error}
        </p>
      )}

      <Button
        variant="primary"
        size="large"
        fullWidth
        loading={loading}
        disabled={code.length !== 6}
        onClick={() => onVerify(code)}
      >
        Verify code
      </Button>

      <div className="flex flex-col gap-2.5 pt-1">
        <Button
          variant="secondary"
          size="medium"
          fullWidth
          loading={calling}
          disabled={cooldown > 0}
          onClick={onCallInstead}
        >
          <Icon name="phone" size={18} />
          <span>
            {cooldown > 0 ? `Call me instead (${cooldown}s)` : "Call me instead"}
          </span>
        </Button>

        <button
          type="button"
          disabled={cooldown > 0}
          onClick={onResendSms}
          className="min-h-[44px] text-center text-[14px] font-semibold text-ink-brand disabled:opacity-50"
        >
          {cooldown > 0 ? `Resend SMS in ${cooldown}s` : "Resend SMS code"}
        </button>
      </div>
    </div>
  );
}

/* ── Step 5: Create 4-digit PIN ── */
export function StepCreatePin({
  loading,
  error,
  onCompletePin,
}: {
  loading: boolean;
  error: string | null;
  onCompletePin: (pin: string) => void;
}) {
  const [phase, setPhase] = useState<"create" | "confirm">("create");
  const [firstPin, setFirstPin] = useState("");
  const [value, setValue] = useState("");
  const [mismatch, setMismatch] = useState<string | null>(null);

  function handleChange(next: string) {
    const clean = next.replace(/\D/g, "").slice(0, 4);
    setValue(clean);
    setMismatch(null);

    if (clean.length === 4) {
      if (phase === "create") {
        setFirstPin(clean);
        setValue("");
        setPhase("confirm");
      } else {
        if (clean !== firstPin) {
          setMismatch("Those two PINs do not match. Let’s try again.");
          setFirstPin("");
          setValue("");
          setPhase("create");
        } else {
          onCompletePin(clean);
        }
      }
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="type-overline text-ink-brand">STEP 5 OF 9</p>
        <h1 className="type-h1 mt-1.5 text-ink">
          {phase === "create"
            ? "Create your 4-number PIN"
            : "Type your PIN one more time"}
        </h1>
        <p className="mt-1.5 text-[15px] text-ink-secondary">
          {phase === "create"
            ? "This locks your credit book so only you can open it on this phone."
            : "Confirm your 4 numbers so we know you remember them."}
        </p>
      </div>

      {/* 4 PIN dots */}
      <div
        className="flex items-center justify-center gap-4 py-3"
        aria-label={`${value.length} of 4 PIN digits entered`}
      >
        {[0, 1, 2, 3].map((i) => {
          const filled = i < value.length;
          return (
            <span
              key={i}
              className={`h-4 w-4 rounded-full border-2 transition-all duration-150 ${
                filled
                  ? "scale-110 border-brand bg-brand"
                  : "border-line-strong bg-surface"
              }`}
            />
          );
        })}
      </div>

      {(mismatch || error) && (
        <p
          role="alert"
          className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-4 py-3 text-center text-[14px] font-medium text-[#B8342A]"
        >
          {mismatch || error}
        </p>
      )}

      <Keypad
        value={value}
        onChange={(next) => handleChange(next)}
        allowDecimal={false}
        maxWholeDigits={4}
        disabled={loading}
      />
    </div>
  );
}

/* ── Step 6: Shop Details ── */
export function StepShopDetails({
  draft,
  loading,
  error,
  onUpdate,
  onSubmit,
}: {
  draft: OnboardingDraft;
  loading: boolean;
  error: string | null;
  onUpdate: (patch: Partial<OnboardingDraft>) => void;
  onSubmit: () => void;
}) {
  const [highlighted, setHighlighted] = useState<string | null>(null);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.shopName.trim() && !loading) onSubmit();
      }}
      className="flex flex-col gap-5"
    >
      <AudioGuide
        clipId="shop"
        locale={draft.language}
        onHighlightField={setHighlighted}
      />

      <div>
        <p className="type-overline text-ink-brand">STEP 6 OF 9</p>
        <h1 className="type-h1 mt-1.5 text-ink">Tell us about your shop</h1>
        <p className="mt-1.5 text-[15px] text-ink-secondary">
          This name appears on your customers’ SMS receipts and balance page.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="shop-name" className="text-[14px] font-semibold text-ink">
            Shop name *
          </label>
          <input
            id="shop-name"
            type="text"
            required
            placeholder="e.g. Ama Provisions"
            value={draft.shopName}
            onChange={(e) => onUpdate({ shopName: e.target.value })}
            className={`min-h-[50px] rounded-[var(--radius-md)] border border-line-strong bg-surface px-4 text-[16px] font-medium text-ink outline-none focus:border-brand ${highlightRing(
              highlighted,
              "shop-name",
            )}`}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="shop-area" className="text-[14px] font-semibold text-ink">
            Area or market
          </label>
          <input
            id="shop-area"
            type="text"
            placeholder="e.g. Madina, Accra"
            value={draft.shopArea}
            onChange={(e) => onUpdate({ shopArea: e.target.value })}
            className="min-h-[50px] rounded-[var(--radius-md)] border border-line-strong bg-surface px-4 text-[16px] font-medium text-ink outline-none focus:border-brand"
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[14px] font-semibold text-ink">
            What do you sell?
          </span>
          <div className="flex flex-wrap gap-2">
            {SHOP_KINDS.map((kind) => {
              const active = draft.shopKind === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => onUpdate({ shopKind: kind })}
                  className={`min-h-[42px] rounded-full px-4 text-[14px] font-semibold transition-colors ${
                    active
                      ? "bg-brand text-on-brand"
                      : "border border-line bg-surface text-ink hover:bg-subtle"
                  }`}
                >
                  {kind}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-4 py-3 text-[14px] font-medium text-[#B8342A]"
        >
          {error}
        </p>
      )}

      <Button
        type="submit"
        variant="primary"
        size="large"
        fullWidth
        loading={loading}
        disabled={!draft.shopName.trim()}
      >
        Save shop details
      </Button>
    </form>
  );
}

/* ── Step 7: MoMo Number + "Is this you?" Name Check ── */
export function StepMomo({
  draft,
  checking,
  saving,
  error,
  onUpdate,
  onCheckName,
  onConfirmSave,
  onSkip,
}: {
  draft: OnboardingDraft;
  checking: boolean;
  saving: boolean;
  error: string | null;
  onUpdate: (patch: Partial<OnboardingDraft>) => void;
  onCheckName: () => void;
  onConfirmSave: () => void;
  onSkip: () => void;
}) {
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const validPhone = Boolean(normalizeGhanaPhone(draft.momoNumber));

  return (
    <div className="flex flex-col gap-5">
      <AudioGuide
        clipId="momo"
        locale={draft.language}
        onHighlightField={setHighlighted}
      />

      <div>
        <p className="type-overline text-ink-brand">STEP 7 OF 9</p>
        <h1 className="type-h1 mt-1.5 text-ink">Where should MoMo payments go?</h1>
        <p className="mt-1.5 text-[15px] text-ink-secondary">
          Customers can pay you straight to this Mobile Money number.
        </p>
      </div>

      {/* Network selector */}
      <div className="grid grid-cols-3 gap-2">
        {MOMO_NETWORKS.map((net) => {
          const active = draft.momoNetwork === net.id;
          return (
            <button
              key={net.id}
              type="button"
              onClick={() =>
                onUpdate({ momoNetwork: net.id, momoAccountName: null })
              }
              className={`flex min-h-[60px] flex-col items-center justify-center rounded-[var(--radius-md)] border-2 px-2 py-2 text-center transition-colors ${
                active
                  ? "border-brand bg-brand-subtle text-ink"
                  : "border-line bg-surface text-ink-secondary hover:bg-subtle"
              }`}
            >
              <span className="text-[13px] font-bold">{net.label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="momo-number" className="text-[14px] font-semibold text-ink">
          Mobile Money number
        </label>
        <input
          id="momo-number"
          type="tel"
          inputMode="tel"
          placeholder="024 555 0199"
          value={draft.momoNumber}
          onChange={(e) =>
            onUpdate({ momoNumber: e.target.value, momoAccountName: null })
          }
          className={`min-h-[50px] rounded-[var(--radius-md)] border border-line-strong bg-surface px-4 text-[17px] font-semibold text-ink outline-none focus:border-brand ${highlightRing(
            highlighted,
            "momo-number",
          )}`}
        />
      </div>

      {/* "Is this you?" name confirmation box */}
      {draft.momoAccountName && (
        <div className="rounded-[var(--radius-lg)] border-2 border-brand bg-brand-subtle p-4">
          <p className="text-[12px] font-bold tracking-[0.06em] text-ink-brand uppercase">
            IS THIS YOU?
          </p>
          <p className="mt-1 text-[19px] font-extrabold text-ink">
            {draft.momoAccountName}
          </p>
          <p className="mt-0.5 text-[13px] text-ink-secondary">
            {draft.momoNetwork} · {draft.momoNumber}
          </p>
          <div className="mt-4 flex gap-2.5">
            <Button
              variant="accent"
              size="medium"
              fullWidth
              loading={saving}
              onClick={onConfirmSave}
            >
              Yes, that’s me
            </Button>
            <Button
              variant="secondary"
              size="medium"
              onClick={() => onUpdate({ momoAccountName: null })}
            >
              Change
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-4 py-3 text-[14px] font-medium text-[#B8342A]"
        >
          {error}
        </p>
      )}

      {!draft.momoAccountName && (
        <Button
          variant="primary"
          size="large"
          fullWidth
          loading={checking}
          disabled={!validPhone}
          onClick={onCheckName}
        >
          Check account name
        </Button>
      )}

      <button
        type="button"
        onClick={onSkip}
        className="min-h-[44px] text-center text-[14px] font-semibold text-ink-secondary hover:text-ink"
      >
        Skip for now — I’ll add MoMo later
      </button>
    </div>
  );
}

/* ── Step 8: First Customers (Contact Picker + Manual Fallback) ── */
interface BrowserContact {
  name?: string[];
  tel?: string[];
}

export function StepFirstCustomers({
  draft,
  saving,
  error,
  onAddCustomer,
  onNext,
}: {
  draft: OnboardingDraft;
  saving: boolean;
  error: string | null;
  onAddCustomer: (payload: {
    name: string;
    phone: string;
    openingBalancePesewas?: number;
  }) => Promise<boolean>;
  onNext: () => void;
}) {
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [openingCedis, setOpeningCedis] = useState("");
  const [supportsContacts, setSupportsContacts] = useState(false);

  useEffect(() => {
    const nav = navigator as Navigator & {
      contacts?: { select?: (props: string[], opts?: { multiple?: boolean }) => Promise<BrowserContact[]> };
    };
    setSupportsContacts(Boolean(nav.contacts && typeof nav.contacts.select === "function"));
  }, []);

  async function handlePickContact() {
    const nav = navigator as Navigator & {
      contacts?: { select: (props: string[], opts?: { multiple?: boolean }) => Promise<BrowserContact[]> };
    };
    if (!nav.contacts?.select) return;
    try {
      const picked = await nav.contacts.select(["name", "tel"], {
        multiple: false,
      });
      const first = picked[0];
      if (first?.name?.[0]) setName(first.name[0]);
      if (first?.tel?.[0]) setPhone(first.tel[0]);
    } catch {
      // User dismissed picker — fall back silently to manual form
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !normalizeGhanaPhone(phone)) return;
    const parsed = Number.parseFloat(openingCedis);
    const openingBalancePesewas =
      Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) : undefined;
    const ok = await onAddCustomer({
      name: name.trim(),
      phone,
      openingBalancePesewas,
    });
    if (ok) {
      setName("");
      setPhone("");
      setOpeningCedis("");
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <AudioGuide
        clipId="customers"
        locale={draft.language}
        onHighlightField={setHighlighted}
      />

      <div>
        <p className="type-overline text-ink-brand">STEP 8 OF 9</p>
        <h1 className="type-h1 mt-1.5 text-ink">Add your first customers</h1>
        <p className="mt-1.5 text-[15px] text-ink-secondary">
          Add a regular customer now, or skip and add them when they buy.
        </p>
      </div>

      {supportsContacts && (
        <Button
          variant="secondary"
          size="medium"
          fullWidth
          onClick={handlePickContact}
        >
          <Icon name="users" size={18} />
          <span>Pick from phone contacts</span>
        </Button>
      )}

      <form
        id="customer-import"
        onSubmit={handleSubmit}
        className={`flex flex-col gap-3.5 rounded-[var(--radius-lg)] border border-line bg-surface p-4 ${highlightRing(
          highlighted,
          "customer-import",
        )}`}
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="cust-name" className="text-[13px] font-semibold text-ink">
            Customer name *
          </label>
          <input
            id="cust-name"
            type="text"
            placeholder="e.g. Kofi Mensah"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[46px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px] text-ink outline-none focus:border-brand"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="cust-phone" className="text-[13px] font-semibold text-ink">
            Phone number *
          </label>
          <input
            id="cust-phone"
            type="tel"
            inputMode="tel"
            placeholder="024 000 0000"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="min-h-[46px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px] text-ink outline-none focus:border-brand"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="cust-opening" className="text-[13px] font-semibold text-ink">
            Already owes from paper book (optional, GH₵)
          </label>
          <input
            id="cust-opening"
            type="number"
            inputMode="decimal"
            min="0"
            step="0.50"
            placeholder="0.00"
            value={openingCedis}
            onChange={(e) => setOpeningCedis(e.target.value)}
            className="min-h-[46px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px] tabular-nums text-ink outline-none focus:border-brand"
          />
        </div>

        {error && (
          <p role="alert" className="text-[13px] font-medium text-[#B8342A]">
            {error}
          </p>
        )}

        <Button
          type="submit"
          variant="secondary"
          size="medium"
          fullWidth
          loading={saving}
          disabled={!name.trim() || !normalizeGhanaPhone(phone)}
        >
          <Icon name="plus" size={18} />
          <span>Add customer</span>
        </Button>
      </form>

      {draft.addedCustomers.length > 0 && (
        <div className="rounded-[var(--radius-lg)] border border-line bg-surface p-3.5">
          <p className="text-[12px] font-bold tracking-[0.06em] text-ink-brand uppercase">
            ADDED ({draft.addedCustomers.length})
          </p>
          <ul className="mt-2 divide-y divide-line">
            {draft.addedCustomers.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between py-2 text-[14px]"
              >
                <span className="font-semibold text-ink">{c.name}</span>
                <span className="text-ink-secondary">{c.phone}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Button variant="primary" size="large" fullWidth onClick={onNext}>
        {draft.addedCustomers.length > 0 ? "Continue" : "Skip for now"}
      </Button>
    </div>
  );
}

/* ── Step 9: Ready ── */
export function StepReady({
  draft,
  onFinish,
}: {
  draft: OnboardingDraft;
  onFinish: () => void;
}) {
  const [highlighted, setHighlighted] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-center rounded-[24px] bg-brand-strong px-6 py-8 text-center text-[#FFFAF0] shadow-md">
        <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-accent text-on-accent shadow-md">
          <Icon name="check" size={32} />
        </span>
        <h1 className="mt-4 text-[26px] font-extrabold leading-tight">
          {draft.shopName || "Your shop"} is ready!
        </h1>
        <p className="mt-2 text-[15px] text-[#FFFAF0]/80">
          Your credit book is set up and locked with your PIN.
        </p>

        <div className="mt-5 grid w-full grid-cols-2 gap-2.5 text-left">
          <div className="rounded-lg bg-white/8 px-3.5 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#FFFAF0]/60">
              MoMo
            </p>
            <p className="mt-0.5 text-[14px] font-bold">
              {draft.momoSaved ? draft.momoNetwork : "Add later"}
            </p>
          </div>
          <div className="rounded-lg bg-white/8 px-3.5 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#FFFAF0]/60">
              Customers
            </p>
            <p className="mt-0.5 text-[14px] font-bold">
              {draft.addedCustomers.length} added
            </p>
          </div>
        </div>
      </div>

      <AudioGuide
        clipId="ready"
        locale={draft.language}
        onHighlightField={setHighlighted}
      />

      <Button
        id="go-home"
        variant="accent"
        size="large"
        fullWidth
        onClick={onFinish}
        className={highlightRing(highlighted, "go-home")}
      >
        Go to my book
      </Button>
    </div>
  );
}
