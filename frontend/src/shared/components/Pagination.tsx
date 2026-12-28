import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Pagination as PaginationMeta } from "../types/api";

interface PaginationProps {
  pagination: PaginationMeta;
  onPageChange: (page: number) => void;
  isFetching?: boolean;
}

export function Pagination({
  pagination,
  onPageChange,
  isFetching = false,
}: PaginationProps) {
  const { page, limit, total, totalPages } = pagination;
  if (total === 0) return null;

  const safeTotalPages = Math.max(1, totalPages);
  const startItem = (page - 1) * limit + 1;
  const endItem = Math.min(page * limit, total);

  return (
    <nav className="pagination" aria-label="Navigasi halaman">
      <span className="meta-text">
        Menampilkan <strong>{startItem}–{endItem}</strong> dari{" "}
        <strong>{total}</strong> data
      </span>

      <div className="pagination-controls">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1 || isFetching}
        >
          <ChevronLeft size={16} aria-hidden="true" />
          <span>Sebelumnya</span>
        </button>

        <span className="pagination-page">
          Hal. {page} / {safeTotalPages}
        </span>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= safeTotalPages || isFetching}
        >
          <span>Berikutnya</span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
