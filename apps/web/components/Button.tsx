import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "accent" | "secondary" | "ghost" | "danger";
export type ButtonSize = "large" | "medium";

type BaseButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
};

type LabeledButtonProps = BaseButtonProps & {
  iconOnly?: false;
  children: ReactNode;
};

type IconOnlyButtonProps = BaseButtonProps & {
  iconOnly: true;
  "aria-label": string;
  children: ReactNode;
};

export type ButtonProps = LabeledButtonProps | IconOnlyButtonProps;

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-brand text-on-brand hover:bg-brand-strong active:bg-brand-strong shadow-sm",
  accent:
    "bg-accent text-on-accent hover:brightness-95 active:brightness-90 shadow-sm",
  secondary:
    "bg-surface text-ink border border-line hover:bg-subtle active:bg-subtle",
  ghost:
    "bg-transparent text-ink hover:bg-subtle active:bg-subtle",
  danger:
    "bg-danger text-white hover:brightness-95 active:brightness-90 shadow-sm",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  large: "min-h-[52px] min-w-[52px] px-7 py-3 text-[16px] font-bold rounded-[var(--radius-md)]",
  medium: "min-h-[48px] min-w-[48px] px-5 py-2.5 text-[15px] font-semibold rounded-[var(--radius-md)]",
};

export function Button({
  variant = "primary",
  size = "medium",
  fullWidth = false,
  loading = false,
  iconOnly = false,
  disabled,
  className = "",
  type = "button",
  children,
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={[
        "inline-flex items-center justify-center gap-2 whitespace-normal text-center leading-snug",
        "touch-manipulation select-none transition-colors duration-150",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        "disabled:cursor-not-allowed disabled:opacity-50",
        VARIANT_CLASSES[variant],
        iconOnly ? "min-h-[48px] min-w-[48px] p-3 rounded-[var(--radius-md)]" : SIZE_CLASSES[size],
        fullWidth ? "w-full" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : null}
      {children}
    </button>
  );
}
