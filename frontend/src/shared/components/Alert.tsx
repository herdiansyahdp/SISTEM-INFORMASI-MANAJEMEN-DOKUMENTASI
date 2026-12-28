import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
} from "lucide-react";
import type { ReactNode } from "react";

export type AlertVariant = "success" | "warning" | "danger" | "info";

interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  actions?: ReactNode;
  className?: string;
}

const ICONS = {
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertCircle,
  info: Info,
};

export function Alert({
  variant = "info",
  title,
  children,
  actions,
  className,
}: AlertProps) {
  const Icon = ICONS[variant];

  return (
    <div
      className={["alert", `alert-${variant}`, className]
        .filter(Boolean)
        .join(" ")}
      role={variant === "danger" ? "alert" : "status"}
    >
      <Icon size={18} className="alert-icon" aria-hidden="true" />
      <div className="alert-content">
        {title && <strong className="alert-title">{title}</strong>}
        <div>{children}</div>
        {actions && <div className="alert-actions">{actions}</div>}
      </div>
    </div>
  );
}
