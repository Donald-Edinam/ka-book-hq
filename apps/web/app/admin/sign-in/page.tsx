"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/Button";
import {
  useAdminGoogleAuthUrl,
  useAdminPasswordLogin,
  useAdminVerifyBackupCode,
  useAdminVerifyTotp,
} from "@/hooks/useAdminAuth";
import { WebApiError } from "@/lib/api/axios";

type Step = "credentials" | "totp" | "backup";

export default function AdminSignInPage() {
  const router = useRouter();
  const passwordLogin = useAdminPasswordLogin();
  const googleAuth = useAdminGoogleAuthUrl();
  const verifyTotp = useAdminVerifyTotp();
  const verifyBackup = useAdminVerifyBackupCode();

  const [step, setStep] = useState<Step>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [backupCode, setBackupCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [infoNote, setInfoNote] = useState<string | null>(null);

  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);
  const totpCode = digits.join("");

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoNote(null);
    try {
      const user = await passwordLogin.mutateAsync({ email, password });
      if (user.mfaVerified) {
        router.replace("/admin");
      } else {
        setDigits(["", "", "", "", "", ""]);
        setStep("totp");
      }
    } catch (err) {
      setError(
        err instanceof WebApiError
          ? err.message
          : "Invalid email or password.",
      );
    }
  }

  async function handleGoogleSignIn() {
    setError(null);
    setInfoNote(null);
    try {
      const { authorizeUrl } = await googleAuth.mutateAsync();
      window.location.href = authorizeUrl;
    } catch (err) {
      setError(
        err instanceof WebApiError
          ? err.message
          : "Could not start Google Workspace sign-in.",
      );
    }
  }

  function handleDigitChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      chars.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setDigits(next);
      const focusIdx = Math.min(chars.length, 5);
      digitRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);
    if (index < 5) {
      digitRefs.current[index + 1]?.focus();
    }
  }

  function handleDigitKeyDown(
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = "";
      setDigits(next);
      digitRefs.current[index - 1]?.focus();
    }
  }

  async function handleTotpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoNote(null);
    try {
      await verifyTotp.mutateAsync({ code: totpCode, trustDevice });
      router.replace("/admin");
    } catch (err) {
      setError(
        err instanceof WebApiError
          ? err.message
          : "Invalid 6-digit authenticator code.",
      );
    }
  }

  async function handleBackupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoNote(null);
    try {
      await verifyBackup.mutateAsync({ code: backupCode, trustDevice });
      router.replace("/admin");
    } catch (err) {
      setError(
        err instanceof WebApiError ? err.message : "Invalid backup code.",
      );
    }
  }

  return (
    <main className="flex min-h-screen w-full flex-col bg-[#FBF7EF] p-4 sm:p-6 lg:flex-row lg:items-stretch lg:gap-10 lg:p-10">
      {/* Left illustration card — Figma 80:364 / 80:413 */}
      <section className="relative hidden min-h-[540px] w-full overflow-hidden rounded-[24px] bg-[#0E1F17] lg:flex lg:w-[600px] xl:w-[640px] lg:shrink-0">
        <img
          src="/images/admin/signin-illustration.png"
          alt="Ka Book shopkeeper at work"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0E1F17] via-[#0E1F17]/45 to-[#0E1F17]/30" />

        <div className="relative z-10 flex h-full w-full flex-col justify-between p-10">
          <div className="flex items-center gap-3">
            <img
              src="/images/landing/app-icon-small.svg"
              alt=""
              width={36}
              height={36}
              className="h-9 w-9"
            />
            <span className="text-[22px] font-extrabold tracking-[-0.02em] text-[#FFFAF0]">
              Ka Book
            </span>
            <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-bold tracking-[0.08em] text-[#E6A43A]">
              ADMIN
            </span>
          </div>

          <div className="max-w-[440px]">
            <h2 className="text-[36px] font-extrabold leading-[1.15] tracking-[-0.025em] text-[#FFFAF0]">
              Every shop&apos;s book, kept safe.
            </h2>
            <p className="mt-3 text-[15px] leading-[1.55] text-[#FFFAF0]/80">
              Internal operations portal for shop onboarding, MoMo
              reconciliation, customer support, and ledger oversight.
            </p>
          </div>
        </div>
      </section>

      {/* Right auth form */}
      <section className="flex flex-1 items-center justify-center px-2 py-8 sm:px-6">
        <div className="w-full max-w-[420px]">
          {/* Mobile compact brand header */}
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <img
              src="/images/landing/app-icon-small.svg"
              alt=""
              width={32}
              height={32}
              className="h-8 w-8"
            />
            <span className="text-[19px] font-extrabold text-[#142019]">
              Ka Book
            </span>
            <span className="rounded-full bg-[#0E1F17] px-2.5 py-0.5 text-[11px] font-bold tracking-[0.08em] text-[#E6A43A]">
              ADMIN
            </span>
          </div>

          {step === "credentials" && (
            <div>
              <h1 className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.02em] text-[#142019]">
                Sign in to Ka Book Admin
              </h1>
              <p className="mt-2 text-[14px] text-[#5C665E]">
                Use your @kabook.app Google account or admin credentials.
              </p>

              <div className="mt-7 flex flex-col gap-5">
                <button
                  type="button"
                  disabled={googleAuth.isPending}
                  onClick={() => void handleGoogleSignIn()}
                  className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-[12px] border border-[#D8D0C2] bg-white px-4 text-[15px] font-semibold text-[#142019] shadow-xs transition-colors hover:bg-[#FAF5EB] disabled:opacity-60"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>
                    {googleAuth.isPending
                      ? "Connecting to Google..."
                      : "Continue with Google"}
                  </span>
                </button>

                <div className="flex items-center gap-3 text-[12px] font-medium text-[#7A847C]">
                  <div className="h-px flex-1 bg-[#E5DEC9]" />
                  <span>or with email</span>
                  <div className="h-px flex-1 bg-[#E5DEC9]" />
                </div>

                <form
                  onSubmit={handlePasswordSubmit}
                  className="flex flex-col gap-4"
                >
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="admin-email"
                      className="text-[13px] font-semibold text-[#142019]"
                    >
                      Work email
                    </label>
                    <input
                      id="admin-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@kabook.app"
                      className="min-h-[46px] rounded-[10px] border border-[#D8D0C2] bg-white px-3.5 text-[15px] text-[#142019] placeholder:text-[#9CA39B] focus:border-[#1F6B4A] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="admin-password"
                        className="text-[13px] font-semibold text-[#142019]"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setInfoNote(
                            "Contact an Admin to reset your password, or sign in with Google Workspace.",
                          )
                        }
                        className="text-[12px] font-semibold text-[#1F6B4A] hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        id="admin-password"
                        type={showPassword ? "text" : "password"}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••••"
                        className="min-h-[46px] w-full rounded-[10px] border border-[#D8D0C2] bg-white pl-3.5 pr-11 text-[15px] text-[#142019] placeholder:text-[#9CA39B] focus:border-[#1F6B4A] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-[#5C665E] hover:text-[#142019]"
                      >
                        {showPassword ? (
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                            <line x1="1" y1="1" x2="23" y2="23" />
                          </svg>
                        ) : (
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-[10px] border border-line-danger bg-danger-subtle px-3.5 py-2.5 text-[13px] font-medium text-[#B8342A]"
                    >
                      {error}
                    </p>
                  )}

                  {infoNote && (
                    <p className="rounded-[10px] border border-[#D8D0C2] bg-[#F3EDE0] px-3.5 py-2.5 text-[13px] text-[#3E4841]">
                      {infoNote}
                    </p>
                  )}

                  <Button
                    type="submit"
                    variant="primary"
                    size="large"
                    fullWidth
                    loading={passwordLogin.isPending}
                  >
                    Sign in
                  </Button>
                </form>
              </div>

              <div className="mt-6 flex items-start gap-2.5 rounded-[12px] bg-[#F3EDE0] px-3.5 py-3 text-[12px] leading-[1.45] text-[#5C665E]">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="mt-0.5 shrink-0 text-[#8A6D2F]"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>
                  Accounts lock for 15 minutes after 5 failed sign-in attempts.
                  All admin logins are recorded in the audit log.
                </span>
              </div>
            </div>
          )}

          {step === "totp" && (
            <form onSubmit={handleTotpSubmit} className="flex flex-col">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setInfoNote(null);
                  setStep("credentials");
                }}
                className="mb-5 inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold text-[#5C665E] hover:text-[#142019]"
              >
                <span aria-hidden="true">&larr;</span>
                <span>Back to sign in</span>
              </button>

              <h1 className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.02em] text-[#142019]">
                Two-step check
              </h1>
              <p className="mt-2 text-[14px] text-[#5C665E]">
                Enter the 6-digit code from your authenticator app.
              </p>

              <div className="mt-6 grid grid-cols-6 gap-2.5">
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      digitRefs.current[index] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={index === 0 ? "one-time-code" : "off"}
                    maxLength={6}
                    aria-label={`Digit ${index + 1}`}
                    value={digit}
                    onChange={(e) => handleDigitChange(index, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(index, e)}
                    className="h-[64px] w-full rounded-[10px] border-2 border-[#D8D0C2] bg-white text-center text-[24px] font-extrabold tabular-nums text-[#142019] focus:border-[#1F6B4A] focus:outline-none"
                  />
                ))}
              </div>

              <label className="mt-5 flex items-center gap-2.5 text-[14px] text-[#3E4841]">
                <input
                  type="checkbox"
                  checked={trustDevice}
                  onChange={(e) => setTrustDevice(e.target.checked)}
                  className="h-4 w-4 rounded border-[#D8D0C2] accent-[#1F6B4A]"
                />
                <span>Trust this computer for 12 hours</span>
              </label>

              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-[10px] border border-line-danger bg-danger-subtle px-3.5 py-2.5 text-[13px] font-medium text-[#B8342A]"
                >
                  {error}
                </p>
              )}

              {infoNote && (
                <p className="mt-4 rounded-[10px] border border-[#D8D0C2] bg-[#F3EDE0] px-3.5 py-2.5 text-[13px] text-[#3E4841]">
                  {infoNote}
                </p>
              )}

              <div className="mt-6">
                <Button
                  type="submit"
                  variant="primary"
                  size="large"
                  fullWidth
                  disabled={totpCode.length !== 6}
                  loading={verifyTotp.isPending}
                >
                  Verify and continue
                </Button>
              </div>

              <div className="mt-5 flex items-center justify-between text-[13px] font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfoNote(null);
                    setStep("backup");
                  }}
                  className="text-[#1F6B4A] hover:underline"
                >
                  Use a backup code
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setInfoNote(
                      "Hardware security keys are verified through your Google Workspace login.",
                    )
                  }
                  className="text-[#5C665E] hover:text-[#142019] hover:underline"
                >
                  Use a security key
                </button>
              </div>
            </form>
          )}

          {step === "backup" && (
            <form onSubmit={handleBackupSubmit} className="flex flex-col">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setInfoNote(null);
                  setStep("totp");
                }}
                className="mb-5 inline-flex w-fit items-center gap-1.5 text-[13px] font-semibold text-[#5C665E] hover:text-[#142019]"
              >
                <span aria-hidden="true">&larr;</span>
                <span>Back to 6-digit code</span>
              </button>

              <h1 className="text-[28px] font-extrabold leading-[1.2] tracking-[-0.02em] text-[#142019]">
                Use a backup code
              </h1>
              <p className="mt-2 text-[14px] text-[#5C665E]">
                Enter one of your single-use recovery codes.
              </p>

              <input
                type="text"
                required
                placeholder="KABOOK-1111"
                value={backupCode}
                onChange={(e) => setBackupCode(e.target.value.trim())}
                className="mt-6 min-h-[54px] rounded-[10px] border-2 border-[#D8D0C2] bg-white px-4 text-center font-mono text-[18px] font-bold tracking-[0.08em] text-[#142019] focus:border-[#1F6B4A] focus:outline-none"
              />

              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-[10px] border border-line-danger bg-danger-subtle px-3.5 py-2.5 text-[13px] font-medium text-[#B8342A]"
                >
                  {error}
                </p>
              )}

              <div className="mt-6">
                <Button
                  type="submit"
                  variant="primary"
                  size="large"
                  fullWidth
                  loading={verifyBackup.isPending}
                >
                  Verify backup code
                </Button>
              </div>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
