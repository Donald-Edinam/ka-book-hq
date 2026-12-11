import type { SVGProps } from "react";

export type IconName =
  | "home"
  | "book"
  | "bag"
  | "settings"
  | "plus"
  | "arrow-left"
  | "arrow-right"
  | "check"
  | "clock"
  | "bell"
  | "phone"
  | "share"
  | "volume"
  | "volume-mute"
  | "play"
  | "pause"
  | "backspace"
  | "search"
  | "users"
  | "shield"
  | "wifi-off"
  | "x"
  | "gift"
  | "smartphone"
  | "wallet";

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 20, className, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={className}
      {...props}
    >
      <use href={`/icons/sprite.svg#icon-${name}`} />
    </svg>
  );
}
