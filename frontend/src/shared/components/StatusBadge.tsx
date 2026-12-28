import type { ReactNode } from "react";

export type BadgeVariant =
  | "success"
  | "warning"
  | "danger"
  | "neutral"
  | "gold"
  | "navy"
  | "cream";

interface StatusBadgeProps {
  variant?: BadgeVariant;
  icon?: ReactNode;
  children: ReactNode;
}

export function StatusBadge({
  variant = "neutral",
  icon,
  children,
}: StatusBadgeProps) {
  return (
    <span className={`badge badge-${variant}`}>
      {icon}
      <span>{children}</span>
    </span>
  );
}
