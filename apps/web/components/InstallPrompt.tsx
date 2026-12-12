"use client";

import { useEffect, useState } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISSED_KEY = "kb_pwa_install_dismissed";
export const FIRST_CREDIT_FLAG_KEY = "kb_first_credit_saved";

export interface InstallPromptProps {
  /** Only show after the owner has saved at least 1 credit entry — never on first visit. */
  hasRecordedFirstCredit: boolean;
}

export function InstallPrompt({ hasRecordedFirstCredit }: InstallPromptProps) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(true);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    try {
      const wasDismissed = window.localStorage.getItem(DISMISSED_KEY) === "1";
      setDismissed(wasDismissed);
    } catch {
      setDismissed(false);
    }

    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;
    if (isStandalone) {
      setInstalled(true);
      return;
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (!hasRecordedFirstCredit || dismissed || installed || !deferredPrompt) {
    return null;
  }

  async function handleInstall() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstalled(true);
    }
    setDeferredPrompt(null);
  }

  function handleDismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // ignore
    }
  }

  return (
    <aside
      aria-label="Install Ka Book app"
      className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-line-brand bg-brand-subtle p-4 shadow-sm"
    >
      <img
        src="/images/landing/app-icon-small.svg"
        alt=""
        width={40}
        height={40}
        className="mt-0.5 h-10 w-10 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold text-ink">
          Put Ka Book on your home screen
        </p>
        <p className="mt-0.5 text-[13px] text-ink-secondary">
          Open your credit book in one tap, even with no internet.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <Button variant="primary" size="medium" onClick={handleInstall}>
            Install app
          </Button>
          <Button variant="ghost" size="medium" onClick={handleDismiss}>
            Not now
          </Button>
        </div>
      </div>
      <button
        type="button"
        aria-label="Dismiss install banner"
        onClick={handleDismiss}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-ink-secondary hover:bg-surface"
      >
        <Icon name="x" size={18} />
      </button>
    </aside>
  );
}
