"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { SyncStatusBar } from "@/components/SyncStatusBar";

const LAST_ACTIVE_KEY = "kb_owner_last_active_at";
const AUTO_LOCK_MS = 15 * 60 * 1000; // 15 minutes in background

export function OwnerShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const isAuthScreen =
    pathname.startsWith("/onboarding") || pathname.startsWith("/unlock");

  useEffect(() => {
    if (isAuthScreen) return;

    const recordActivity = () => {
      try {
        window.localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()));
      } catch {
        // Ignore storage errors in restricted environments
      }
    };

    const checkAutoLock = () => {
      try {
        const raw = window.localStorage.getItem(LAST_ACTIVE_KEY);
        if (!raw) {
          recordActivity();
          return;
        }
        const elapsed = Date.now() - Number(raw);
        if (Number.isFinite(elapsed) && elapsed >= AUTO_LOCK_MS) {
          window.localStorage.removeItem(LAST_ACTIVE_KEY);
          router.replace("/unlock?reason=timeout");
        }
      } catch {
        // Ignore storage errors
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        recordActivity();
      } else if (document.visibilityState === "visible") {
        checkAutoLock();
      }
    };

    recordActivity();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isAuthScreen, router]);

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      {!isAuthScreen && (
        <div className="sticky top-0 z-30 border-b border-line bg-canvas/95 px-4 py-2 backdrop-blur-xs">
          <div className="mx-auto max-w-2xl">
            <SyncStatusBar />
          </div>
        </div>
      )}
      <div className="flex-1">{children}</div>
    </div>
  );
}
