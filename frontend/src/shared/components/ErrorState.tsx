import { AlertTriangle, RotateCw } from "lucide-react";

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = "Gagal memuat data",
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="state-box" role="alert">
      <span className="state-icon state-icon-danger" aria-hidden="true">
        <AlertTriangle size={22} />
      </span>
      <h3>{title}</h3>
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          <RotateCw size={15} aria-hidden="true" />
          <span>Coba Lagi</span>
        </button>
      )}
    </div>
  );
}
