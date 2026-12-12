"use client";

import { normalizeGhanaPhone } from "@ka-book/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { Keypad } from "@/components/Keypad";
import { WebApiError } from "@/lib/api/client";
import {
  fetchOwnerMe,
  requestOtp,
  resetPinWithOtp,
  unlockWithPin,
  type OwnerMeResponse,
} from "@/lib/api/ownerAuth";

type Mode = "pin" | "forgot-phone" | "forgot-reset";

function maskPhone(phone: string): string {
  if (phone.length < 6) return phone;
  return `${phone.slice(0, 4)} ••• ${phone.slice(-4)}`;
}

export default function UnlockPage() {
  const router = useRouter();
  const [me, setMe] = useState<OwnerMeResponse | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [noSession, setNoSession] = useState(false);

  const [mode, setMode] = useState<Mode>("pin");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockedOut, setLockedOut] = useState(false);

  // Forgot PIN state
  const [resetPhone, setResetPhone] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPin, setNewPin] = useState("");

  useEffect(() => {
    let active = true;
    fetchOwnerMe()
      .then((res) => {
        if (!active) return;
        setMe(res);
        setResetPhone(res.owner.phone);
        if (!res.owner.hasPin) {
          router.replace("/onboarding");
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof WebApiError && err.status === 401) {
          setNoSession(true);
        }
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function handlePinChange(nextRaw: string) {
    const clean = nextRaw.replace(/\D/g, "").slice(0, 4);
    setPin(clean);
    setError(null);

    if (clean.length === 4) {
      setLoading(true);
      try {
        await unlockWithPin(clean);
        try {
          window.localStorage.setItem(
            "kb_owner_last_active_at",
            String(Date.now()),
          );
        } catch {
          // ignore
        }
        router.replace("/home");
      } catch (err) {
        setPin("");
        if (err instanceof WebApiError) {
          setError(err.message);
          if (err.code === "PIN_LOCKED" || err.status === 401) {
            setLockedOut(true);
          }
        } else {
          setError("Could not unlock your book. Please try again.");
        }
      } finally {
        setLoading(false);
      }
    }
  }

  async function handleSendResetOtp(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeGhanaPhone(resetPhone);
    if (!normalized) {
      setError("Enter a valid Ghana phone number (e.g. 024 123 4567).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await requestOtp(normalized);
      setResetPhone(normalized);
      setMode("forgot-reset");
    } catch (err) {
      setError(
        err instanceof WebApiError
          ? err.message
          : "Could not send code. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPinSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(resetCode)) {
      setError("Enter the 6-number code from your SMS.");
      return;
    }
    if (!/^\d{4}$/.test(newPin)) {
      setError("New PIN must be 4 digits.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await resetPinWithOtp(resetPhone, resetCode, newPin);
      router.replace("/home");
    } catch (err) {
      setError(
        err instanceof WebApiError
          ? err.message
          : "Could not reset PIN. Check your code and try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[440px] flex-col px-5 pb-10 pt-6">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex h-11 items-center gap-2 text-[15px] font-extrabold text-ink"
        >
          <img
            src="/images/landing/app-icon-small.svg"
            alt=""
            width={28}
            height={28}
            className="h-7 w-7"
          />
          <span>Ka Book</span>
        </Link>
        {mode !== "pin" && !noSession && (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setMode("pin");
            }}
            className="min-h-[44px] text-[14px] font-semibold text-ink-brand"
          >
            Back to PIN
          </button>
        )}
      </div>

      {/* Loading session check */}
      {checkingSession ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-line border-t-brand" />
          <p className="text-[14px] font-medium text-ink-secondary">
            Opening your book...
          </p>
        </div>
      ) : noSession && mode === "pin" ? (
        /* No active cookie — direct sign-in or forgot PIN */
        <div className="flex flex-1 flex-col justify-center gap-5">
          <div className="rounded-[24px] bg-brand-strong p-6 text-[#FFFAF0]">
            <p className="text-[12px] font-bold tracking-[0.06em] text-accent uppercase">
              WELCOME BACK
            </p>
            <h1 className="mt-2 text-[26px] font-extrabold leading-tight">
              Sign in to your credit book
            </h1>
            <p className="mt-2 text-[15px] text-[#FFFAF0]/80">
              We’ll send a 6-number SMS code to your phone so you can open your
              shop right away.
            </p>
          </div>

          <Link
            href="/onboarding"
            className="inline-flex h-[52px] w-full items-center justify-center rounded-[var(--radius-md)] bg-accent px-6 text-[16px] font-bold text-on-accent shadow-sm transition-opacity hover:opacity-95"
          >
            Sign in with phone number
          </Link>

          <button
            type="button"
            onClick={() => {
              setError(null);
              setMode("forgot-phone");
            }}
            className="min-h-[44px] text-center text-[14px] font-semibold text-ink-brand"
          >
            Forgot your PIN? Reset it by SMS
          </button>
        </div>
      ) : mode === "pin" ? (
        /* Returning owner PIN unlock */
        <div className="flex flex-1 flex-col gap-5">
          <div className="text-center">
            <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand-subtle text-ink-brand">
              <Icon name="shield" size={24} />
            </span>
            <h1 className="type-h1 mt-3 text-ink">
              {me?.shop.name
                ? `Welcome back to ${me.shop.name}`
                : "Welcome back"}
            </h1>
            <p className="mt-1 text-[15px] text-ink-secondary">
              Enter your 4-number PIN to unlock your book
              {me?.owner.phone ? ` (${maskPhone(me.owner.phone)})` : ""}.
            </p>
          </div>

          {/* 4 PIN dots */}
          <div
            className="flex items-center justify-center gap-4 py-3"
            aria-label={`${pin.length} of 4 PIN digits entered`}
          >
            {[0, 1, 2, 3].map((i) => {
              const filled = i < pin.length;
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

          {error && (
            <div
              role="alert"
              className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-4 py-3 text-center text-[14px] font-medium text-[#B8342A]"
            >
              <p>{error}</p>
              {lockedOut && (
                <div className="mt-3 flex flex-col gap-2">
                  <Button
                    variant="primary"
                    size="medium"
                    fullWidth
                    onClick={() => {
                      setError(null);
                      setMode("forgot-phone");
                    }}
                  >
                    Reset PIN with SMS
                  </Button>
                </div>
              )}
            </div>
          )}

          <Keypad
            value={pin}
            onChange={(next) => void handlePinChange(next)}
            allowDecimal={false}
            maxWholeDigits={4}
            disabled={loading || lockedOut}
          />

          <button
            type="button"
            onClick={() => {
              setError(null);
              setMode("forgot-phone");
            }}
            className="mt-2 min-h-[44px] text-center text-[14px] font-semibold text-ink-brand"
          >
            Forgot PIN?
          </button>
        </div>
      ) : mode === "forgot-phone" ? (
        /* Forgot PIN — Step 1: Request SMS code */
        <form onSubmit={handleSendResetOtp} className="flex flex-col gap-5">
          <div>
            <p className="type-overline text-ink-brand">RESET PIN</p>
            <h1 className="type-h1 mt-1.5 text-ink">
              Let’s reset your PIN by SMS
            </h1>
            <p className="mt-1.5 text-[15px] text-ink-secondary">
              Enter your shop phone number and we will send a 6-number code.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="reset-phone" className="text-[14px] font-semibold text-ink">
              Phone number
            </label>
            <input
              id="reset-phone"
              type="tel"
              inputMode="tel"
              placeholder="024 123 4567"
              value={resetPhone}
              onChange={(e) => setResetPhone(e.target.value)}
              className="min-h-[50px] rounded-[var(--radius-md)] border border-line-strong bg-surface px-4 text-[17px] font-semibold text-ink outline-none focus:border-brand"
            />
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
            disabled={!normalizeGhanaPhone(resetPhone)}
          >
            Send SMS code
          </Button>
        </form>
      ) : (
        /* Forgot PIN — Step 2: Code + New 4-digit PIN */
        <form onSubmit={handleResetPinSubmit} className="flex flex-col gap-5">
          <div>
            <p className="type-overline text-ink-brand">RESET PIN</p>
            <h1 className="type-h1 mt-1.5 text-ink">
              Enter SMS code & new PIN
            </h1>
            <p className="mt-1.5 text-[15px] text-ink-secondary">
              Sent to <strong className="text-ink">{resetPhone}</strong>
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="reset-code" className="text-[14px] font-semibold text-ink">
              6-number SMS code
            </label>
            <input
              id="reset-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              placeholder="123456"
              value={resetCode}
              onChange={(e) =>
                setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              className="min-h-[50px] rounded-[var(--radius-md)] border border-line-strong bg-surface px-4 text-[20px] font-bold tracking-[0.2em] tabular-nums text-ink outline-none focus:border-brand"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="new-pin" className="text-[14px] font-semibold text-ink">
              New 4-number PIN
            </label>
            <input
              id="new-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="••••"
              value={newPin}
              onChange={(e) =>
                setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
              className="min-h-[50px] rounded-[var(--radius-md)] border border-line-strong bg-surface px-4 text-[22px] font-bold tracking-[0.35em] text-ink outline-none focus:border-brand"
            />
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
            variant="accent"
            size="large"
            fullWidth
            loading={loading}
            disabled={resetCode.length !== 6 || newPin.length !== 4}
          >
            Save new PIN & open book
          </Button>
        </form>
      )}
    </main>
  );
}
