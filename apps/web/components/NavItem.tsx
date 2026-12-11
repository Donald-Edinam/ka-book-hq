"use client";

import Link from "next/link";
import { Icon, type IconName } from "./Icon";

export interface NavItemProps {
  href: string;
  label: string;
  icon: IconName;
  active?: boolean;
  badgeCount?: number;
}

export function NavItem({
  href,
  label,
  icon,
  active = false,
  badgeCount,
}: NavItemProps) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={[
        "relative flex min-h-[52px] min-w-[56px] flex-1 flex-col items-center justify-center gap-1 px-2 py-1.5",
        "rounded-[var(--radius-md)] touch-manipulation transition-colors duration-150",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        active
          ? "bg-brand-subtle text-ink-brand font-bold"
          : "text-ink-secondary hover:bg-subtle/70 hover:text-ink font-medium",
      ].join(" ")}
    >
      <span className="relative inline-flex items-center justify-center">
        <Icon name={icon} size={22} />
        {typeof badgeCount === "number" && badgeCount > 0 ? (
          <span
            aria-label={`${badgeCount} unread`}
            className="absolute -right-2.5 -top-1.5 inline-flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white"
          >
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        ) : null}
      </span>
      <span className="text-[12px] leading-tight text-center">{label}</span>
    </Link>
  );
}
