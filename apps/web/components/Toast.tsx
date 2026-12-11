"use client";

import { useEffect } from "react";
import { Icon } from "./Icon";

export type ToastTone = "success" | "warning" | "danger" | "info";

export interface ToastProps {
  open: boolean;
  message: string;
  tone?: ToastTone;
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
}

const TONE_CLASSES: Record<ToastTone, string> = {
  success: "bg-brand-strong text-on-brand border-line-brand",
  warning: "bg-accent-subtle text-warning border-focus",
  danger: "bg-danger text-white border-line-danger",
  info: "bg-surface text-ink border-line-strong",
};

export function Toast({
  open,
  message,
  tone = "success",
  durationMs = 4000,
  actionLabel,
  onAction,
  onDismiss,
}: ToastProps) {
  useEffect(() => {
    if (!open || durationMs <= 0) return;
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [open, durationMs, onDismiss]);

  if (!open) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-1/2 z-50 w-[calc(100%-32px)] max-w-md -translate-x-1/2"
    >
      <div
        className={[
          "flex min-h-[52px] items-center justify-between gap-3 rounded-[var(--radius-md)] border px-4 py-3 shadow-lg",
          TONE_CLASSES[tone],
        ].join(" ")}
      >
        <p className="text-[14px] font-semibold leading-snug">{message}</p>
        <div className="flex shrink-0 items-center gap-1">
          {actionLabel && onAction ? (
            <button
              type="button"
              onClick={onAction}
              className="min-h-[40px] rounded-[var(--radius-sm)] px-3 text-[13px] font-bold underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-focus"
            >
              {actionLabel}
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={onDismiss}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[var(--radius-sm)] focus-visible:outline-2 focus-visible:outline-focus"
          >
            <Icon name="x" size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
