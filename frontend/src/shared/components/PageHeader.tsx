import type { ReactNode } from "react";

interface PageHeaderProps {
  caption?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}

export function PageHeader({
  caption,
  title,
  description,
  actions,
}: PageHeaderProps) {
  return (
    <header className="page-header">
      <div>
        {caption && <span className="page-header-caption">{caption}</span>}
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-header-desc">{description}</p>}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}
