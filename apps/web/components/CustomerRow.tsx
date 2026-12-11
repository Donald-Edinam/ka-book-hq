"use client";

import Link from "next/link";
import { formatGhs } from "@ka-book/shared";
import { Avatar, type AvatarTone } from "./Avatar";
import { Badge, type BadgeVariant } from "./Badge";
import { Icon } from "./Icon";

export type CustomerDueStatus = "overdue" | "due-soon" | "current" | "paid";

export interface CustomerRowProps {
  name: string;
  balancePesewas: number;
  status: CustomerDueStatus;
  subtitle?: string;
  unsynced?: boolean;
  href?: string;
  onClick?: () => void;
  className?: string;
}

const STATUS_META: Record<
  CustomerDueStatus,
  { label: string; badge: BadgeVariant; avatarTone: AvatarTone }
> = {
  overdue: { label: "Overdue", badge: "overdue", avatarTone: "clay" },
  "due-soon": { label: "Due soon", badge: "due-soon", avatarTone: "gold" },
  current: { label: "Current", badge: "current", avatarTone: "green" },
  paid: { label: "Paid", badge: "paid", avatarTone: "green" },
};

export function CustomerRow({
  name,
  balancePesewas,
  status,
  subtitle,
  unsynced = false,
  href,
  onClick,
  className = "",
}: CustomerRowProps) {
  const meta = STATUS_META[status];
  const content = (
    <>
      <Avatar name={name} size="medium" tone={meta.avatarTone} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-[16px] font-bold text-ink">{name}</p>
          {unsynced ? (
            <span
              title="Waiting to sync"
              aria-label="Waiting to sync"
              className="inline-flex shrink-0 text-warning"
            >
              <Icon name="clock" size={16} />
            </span>
          ) : null}
        </div>
        {subtitle ? (
          <p className="truncate text-[13px] font-medium text-ink-secondary">
            {subtitle}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <p className="tabular-nums text-[16px] font-extrabold text-ink">
          {formatGhs(balancePesewas)}
        </p>
        <Badge variant={meta.badge}>{meta.label}</Badge>
      </div>
    </>
  );

  const sharedClasses = [
    "flex min-h-[68px] w-full items-center gap-3 rounded-[var(--radius-md)] border border-line bg-surface px-4 py-3 text-left shadow-sm",
    "touch-manipulation transition-colors duration-150",
    "hover:bg-surface-raised active:bg-subtle",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  if (href) {
    return (
      <Link href={href} className={sharedClasses}>
        {content}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={sharedClasses}>
      {content}
    </button>
  );
}
