"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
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
  const [totpCode, setTotpCode] = useState("");
  const [backupCode, setBackupCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const user = await passwordLogin.mutateAsync({ email, password });
      if (user.mfaVerified) {
        router.replace("/admin");
      } else {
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

  async function handleTotpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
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
    <main className="mx-auto flex min-h-screen w-full max-w-[440px] flex-col justify-center px-5 py-10">
      <div className="rounded-[24px] border border-line bg-surface p-7 shadow-md">
        <div className="flex items-center gap-3">
          <img
            src="/images/landing/app-icon-small.svg"
            alt=""
            width={36}
            height={36}
            className="h-9 w-9"
          />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-ink-brand">
              KA BOOK OPS
            </p>
            <h1 className="text-[22px] font-extrabold text-ink">
              {step === "credentials"
                ? "Admin sign in"
                : step === "totp"
                  ? "Two-factor verification"
                  : "Enter backup code"}
            </h1>
          </div>
        </div>

        {step === "credentials" && (
          <div className="mt-6 flex flex-col gap-5">
            <Button
              variant="secondary"
              size="large"
              fullWidth
              loading={googleAuth.isPending}
              onClick={() => void handleGoogleSignIn()}
            >
              <span>Continue with Google Workspace</span>
            </Button>

            <div className="flex items-center gap-3 text-[12px] font-semibold text-ink-tertiary">
              <div className="h-px flex-1 bg-line" />
              <span>OR EMAIL & PASSWORD</span>
              <div className="h-px flex-1 bg-line" />
            </div>

            <form
              onSubmit={handlePasswordSubmit}
              className="flex flex-col gap-3.5"
            >
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="admin-email"
                  className="text-[13px] font-semibold"
                >
                  Work email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ops@kabook.app"
                  className="min-h-[46px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="admin-password"
                  className="text-[13px] font-semibold"
                >
                  Password
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="min-h-[46px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-3.5 text-[15px]"
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-3.5 py-2.5 text-[13px] font-medium text-[#B8342A]"
                >
                  {error}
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
        )}

        {step === "totp" && (
          <form onSubmit={handleTotpSubmit} className="mt-6 flex flex-col gap-4">
            <p className="text-[14px] text-ink-secondary">
              Enter the 6-digit code from your authenticator app.
            </p>

            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              placeholder="123456"
              value={totpCode}
              onChange={(e) =>
                setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              className="min-h-[52px] rounded-[var(--radius-md)] border-2 border-line-strong bg-canvas px-4 text-center text-[22px] font-extrabold tracking-[0.25em] tabular-nums"
            />

            <label className="flex items-center gap-2 text-[13px] text-ink-secondary">
              <input
                type="checkbox"
                checked={trustDevice}
                onChange={(e) => setTrustDevice(e.target.checked)}
                className="h-4 w-4 accent-[#1F6B4A]"
              />
              <span>Trust this device for 12 hours</span>
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-3.5 py-2.5 text-[13px] font-medium text-[#B8342A]"
              >
                {error}
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              size="large"
              fullWidth
              disabled={totpCode.length !== 6}
              loading={verifyTotp.isPending}
            >
              <Icon name="shield" size={18} />
              <span>Verify & enter</span>
            </Button>

            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep("backup");
              }}
              className="text-center text-[13px] font-semibold text-ink-brand hover:underline"
            >
              Use a backup recovery code instead
            </button>
          </form>
        )}

        {step === "backup" && (
          <form
            onSubmit={handleBackupSubmit}
            className="mt-6 flex flex-col gap-4"
          >
            <p className="text-[14px] text-ink-secondary">
              Enter one of your single-use 8-character backup codes.
            </p>
            <input
              type="text"
              required
              placeholder="ABCD-1234"
              value={backupCode}
              onChange={(e) => setBackupCode(e.target.value.trim())}
              className="min-h-[50px] rounded-[var(--radius-md)] border border-line-strong bg-canvas px-4 text-center font-mono text-[18px] font-bold"
            />
            {error && (
              <p
                role="alert"
                className="rounded-[var(--radius-md)] border border-line-danger bg-danger-subtle px-3.5 py-2.5 text-[13px] font-medium text-[#B8342A]"
              >
                {error}
              </p>
            )}
            <Button
              type="submit"
              variant="primary"
              size="large"
              fullWidth
              loading={verifyBackup.isPending}
            >
              Verify backup code
            </Button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStep("totp");
              }}
              className="text-center text-[13px] font-semibold text-ink-brand hover:underline"
            >
              Back to authenticator code
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
