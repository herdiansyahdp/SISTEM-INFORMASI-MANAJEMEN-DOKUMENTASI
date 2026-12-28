import { Loader2 } from "lucide-react";

interface LoadingStateProps {
  message?: string;
}

export function LoadingState({ message = "Memuat data..." }: LoadingStateProps) {
  return (
    <div className="state-box" role="status" aria-live="polite">
      <Loader2 size={28} className="spinner" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
