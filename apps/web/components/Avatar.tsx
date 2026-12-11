export type AvatarSize = "small" | "medium" | "large";
export type AvatarTone = "green" | "gold" | "clay";

export interface AvatarProps {
  name: string;
  size?: AvatarSize;
  tone?: AvatarTone;
  photoUrl?: string | null;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  small: "h-9 w-9 text-[13px]",
  medium: "h-11 w-11 text-[15px]",
  large: "h-14 w-14 text-[18px]",
};

const TONE_CLASSES: Record<AvatarTone, string> = {
  green: "bg-brand-subtle text-ink-brand border border-line",
  gold: "bg-accent-subtle text-warning border border-line",
  clay: "bg-danger-subtle text-danger border border-line",
};

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function Avatar({
  name,
  size = "medium",
  tone = "green",
  photoUrl,
  className = "",
}: AvatarProps) {
  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt={name}
        className={[
          "shrink-0 rounded-full object-cover border border-line",
          SIZE_CLASSES[size],
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={name}
      className={[
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold tracking-tight select-none",
        SIZE_CLASSES[size],
        TONE_CLASSES[tone],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {getInitials(name)}
    </span>
  );
}
