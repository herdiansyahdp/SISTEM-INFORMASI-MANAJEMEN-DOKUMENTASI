import { AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";
import { Modal } from "./Modal";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary";
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Konfirmasi",
  cancelLabel = "Batal",
  variant = "danger",
  isPending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      title={title}
      size="sm"
      onClose={isPending ? () => {} : onCancel}
      footer={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onCancel}
            disabled={isPending}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={variant === "danger" ? "btn btn-danger" : "btn btn-primary"}
            onClick={onConfirm}
            disabled={isPending}
          >
            {isPending ? "Memproses..." : confirmLabel}
          </button>
        </>
      }
    >
      <div className="confirm-body">
        {variant === "danger" && (
          <span className="confirm-icon" aria-hidden="true">
            <AlertTriangle size={20} />
          </span>
        )}
        <div style={{ flex: 1 }}>{description}</div>
      </div>
    </Modal>
  );
}
