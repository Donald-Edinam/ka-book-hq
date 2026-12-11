import type { ReactNode } from "react";

export type BadgeVariant =
  | "overdue"
  | "due-soon"
  | "paid"
  | "current"
  | "syncing"
  | "offline"
  | "paused"
  | "neutral";

export interface BadgeProps {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  overdue: "bg-danger-subtle text-danger border-line-danger/30",
  "due-soon": "bg-accent-subtle text-warning border-focus/40",
  paid: "bg-brand-subtle text-success border-line-brand/30",
  current: "bg-info-subtle text-info border-info/25",
  syncing: "bg-info-subtle text-info border-info/25",
  offline: "bg-accent-subtle text-warning border-focus/40",
  paused: "bg-danger-subtle text-danger border-line-danger/30",
  neutral: "bg-subtle text-ink-secondary border-line",
};

export function Badge({
  variant = "neutral",
  children,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-[var(--radius-full)] border px-3 py-1",
        "text-[12px] font-bold leading-tight whitespace-nowrap",
        VARIANT_CLASSES[variant],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </span>
  );
}
