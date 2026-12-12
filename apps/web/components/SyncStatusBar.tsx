"use client";

import { useEffect, useState } from "react";
import {
  flushSyncOutbox,
  getSyncSnapshot,
  startSyncListeners,
  subscribeSyncStatus,
  type SyncStatusSnapshot,
} from "../lib/offline/syncEngine";
import { Button } from "./Button";
import { Icon } from "./Icon";

export interface SyncStatusBarProps {
  onOpenRejected?: () => void;
  className?: string;
}

export function SyncStatusBar({
  onOpenRejected,
  className = "",
}: SyncStatusBarProps) {
  const [mounted, setMounted] = useState(false);
  const [snapshot, setSnapshot] = useState<SyncStatusSnapshot>(() =>
    getSyncSnapshot(),
  );

  useEffect(() => {
    setMounted(true);
    const stopListeners = startSyncListeners();
    const unsubscribe = subscribeSyncStatus(setSnapshot);
    return () => {
      unsubscribe();
      stopListeners();
    };
  }, []);

  if (
    !mounted ||
    (snapshot.state === "idle" &&
      snapshot.pendingCount === 0 &&
      snapshot.rejectedCount === 0 &&
      snapshot.isOnline)
  ) {
    return null;
  }

  if (snapshot.state === "syncing") {
    return (
      <div
        role="status"
        aria-live="polite"
        className={[
          "flex min-h-[44px] items-center justify-between gap-2 rounded-[var(--radius-md)] border border-info/30 bg-info-subtle px-3.5 py-2 text-[13px] font-bold text-info",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
          />
          Syncing
          {snapshot.pendingCount > 0
            ? ` ${snapshot.pendingCount} change${snapshot.pendingCount === 1 ? "" : "s"}…`
            : "…"}
        </span>
      </div>
    );
  }

  if (snapshot.state === "failed" || snapshot.rejectedCount > 0) {
    return (
      <div
        role="alert"
        className={[
          "flex min-h-[48px] flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-line-danger/40 bg-danger-subtle px-3.5 py-2 text-[13px] font-bold text-danger",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span className="flex items-center gap-2">
          <Icon name="clock" size={16} />
          {snapshot.rejectedCount > 0
            ? `${snapshot.rejectedCount} item${snapshot.rejectedCount === 1 ? "" : "s"} need your attention`
            : snapshot.lastError || "Sync failed. Tap Retry when online."}
        </span>
        <div className="flex items-center gap-1.5">
          {snapshot.rejectedCount > 0 && onOpenRejected ? (
            <Button variant="secondary" size="medium" onClick={onOpenRejected}>
              Review
            </Button>
          ) : null}
          <Button
            variant="danger"
            size="medium"
            onClick={() => void flushSyncOutbox()}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={[
        "flex min-h-[44px] items-center justify-between gap-2 rounded-[var(--radius-md)] border border-focus/40 bg-accent-subtle px-3.5 py-2 text-[13px] font-bold text-warning",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span className="flex items-center gap-2">
        <Icon name={snapshot.isOnline ? "clock" : "wifi-off"} size={16} />
        Saved on this phone
        {snapshot.pendingCount > 0
          ? ` (${snapshot.pendingCount} waiting)`
          : " · Offline"}
      </span>
      {snapshot.isOnline && snapshot.pendingCount > 0 ? (
        <Button
          variant="secondary"
          size="medium"
          onClick={() => void flushSyncOutbox()}
        >
          Sync now
        </Button>
      ) : null}
    </div>
  );
}
