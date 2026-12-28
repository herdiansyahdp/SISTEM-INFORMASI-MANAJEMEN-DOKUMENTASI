import { useState } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Clock,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { eventsApi } from "./events.api";
import { EventFormModal } from "./EventFormModal";
import { useToast } from "../../app/providers/ToastProvider";
import { PageHeader } from "../../shared/components/PageHeader";
import { LoadingState } from "../../shared/components/LoadingState";
import { ErrorState } from "../../shared/components/ErrorState";
import { EmptyState } from "../../shared/components/EmptyState";
import { StatusBadge } from "../../shared/components/StatusBadge";
import { Pagination } from "../../shared/components/Pagination";
import { ConfirmDialog } from "../../shared/components/ConfirmDialog";
import { Alert } from "../../shared/components/Alert";
import { parseApiError } from "../../shared/api/errors";
import { DEFAULT_LIMIT } from "../../shared/utils/auth";
import { formatDateTimeWIB } from "../../shared/utils/date";
import {
  getDivisionLabel,
  getEventSchedulePhase,
} from "../../shared/utils/domain";
import type { EventItem } from "../../shared/types/api";

export function EventsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EventItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ["events", page, DEFAULT_LIMIT],
    queryFn: () => eventsApi.list(page, DEFAULT_LIMIT),
  });

  const deleteMutation = useMutation({
    mutationFn: eventsApi.remove,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setDeleteTarget(null);
      setDeleteError(null);
      showToast("Kegiatan berhasil dihapus.");
    },
    onError: (rawError) => {
      setDeleteError(parseApiError(rawError).message);
    },
  });

  const items = listQuery.data?.items ?? [];
  const pagination = listQuery.data?.pagination;

  return (
    <section>
      <PageHeader
        caption="Jadwal Kegiatan"
        title="Manajemen Kegiatan"
        description="Kelola jadwal kegiatan dokumentasi, layanan terkait, dan buka detail untuk alokasi peralatan."
        actions={
          <>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => listQuery.refetch()}
              disabled={listQuery.isFetching}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>Muat Ulang</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingItem(null);
                setFormOpen(true);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Tambah Kegiatan</span>
            </button>
          </>
        }
      />

      <div className="card table-card">
        <div className="table-toolbar">
          <h2 className="section-title">Daftar Kegiatan</h2>
          {pagination && (
            <span className="badge badge-cream">
              {pagination.total} kegiatan
            </span>
          )}
        </div>

        {listQuery.isPending && (
          <LoadingState message="Memuat daftar kegiatan..." />
        )}

        {listQuery.isError && (
          <ErrorState
            message={parseApiError(listQuery.error).message}
            onRetry={() => listQuery.refetch()}
          />
        )}

        {listQuery.data && items.length === 0 && (
          <EmptyState
            title="Belum ada kegiatan terjadwal"
            description="Buat kegiatan baru dan pilih layanan dokumentasi yang dibutuhkan."
            action={
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setEditingItem(null);
                  setFormOpen(true);
                }}
              >
                <Plus size={15} aria-hidden="true" />
                <span>Tambah Kegiatan</span>
              </button>
            }
          />
        )}

        {listQuery.data && items.length > 0 && (
          <>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Kegiatan</th>
                    <th>Jadwal (WIB)</th>
                    <th>Layanan</th>
                    <th>Status Waktu</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const phase = getEventSchedulePhase(item);

                    return (
                      <tr key={item.id}>
                        <td>
                          <Link
                            to={`/admin/events/${item.id}`}
                            className="cell-primary"
                            style={{ textDecoration: "none" }}
                          >
                            {item.name}
                          </Link>
                          <span className="cell-secondary">ID #{item.id}</span>
                        </td>
                        <td>
                          <span style={{ display: "block", fontSize: 13 }}>
                            {formatDateTimeWIB(item.startTime)}
                          </span>
                          <span className="cell-secondary">
                            s.d. {formatDateTimeWIB(item.endTime)}
                          </span>
                        </td>
                        <td>
                          <div className="service-badges">
                            {item.services.map((service) => (
                              <StatusBadge key={service.id} variant="neutral">
                                {getDivisionLabel(service.name)}
                              </StatusBadge>
                            ))}
                          </div>
                        </td>
                        <td>
                          <StatusBadge
                            variant={
                              phase === "berlangsung"
                                ? "success"
                                : phase === "mendatang"
                                  ? "cream"
                                  : "neutral"
                            }
                            icon={
                              phase === "berlangsung" ? (
                                <Clock size={12} aria-hidden="true" />
                              ) : (
                                <CalendarDays size={12} aria-hidden="true" />
                              )
                            }
                          >
                            {phase === "berlangsung"
                              ? "Berlangsung"
                              : phase === "mendatang"
                                ? "Mendatang"
                                : "Selesai"}
                          </StatusBadge>
                        </td>
                        <td>
                          <div className="row-actions">
                            <Link
                              to={`/admin/events/${item.id}`}
                              className="btn btn-ghost btn-sm"
                            >
                              <Eye size={14} aria-hidden="true" />
                              <span>Detail</span>
                            </Link>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                setEditingItem(item);
                                setFormOpen(true);
                              }}
                            >
                              <Pencil size={14} aria-hidden="true" />
                              <span>Ubah</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(item);
                              }}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pagination && (
              <Pagination
                pagination={pagination}
                onPageChange={setPage}
                isFetching={listQuery.isFetching}
              />
            )}
          </>
        )}
      </div>

      <EventFormModal
        open={formOpen}
        editingItem={editingItem}
        onClose={() => {
          setFormOpen(false);
          setEditingItem(null);
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Hapus Kegiatan?"
        confirmLabel="Hapus Kegiatan"
        variant="danger"
        isPending={deleteMutation.isPending}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          if (!deleteTarget) return;
          setDeleteError(null);
          deleteMutation.mutate(deleteTarget.id);
        }}
        description={
          <div className="form-stack" style={{ gap: 12 }}>
            {deleteError && (
              <Alert variant="danger" title="Tidak dapat menghapus kegiatan">
                {deleteError}
              </Alert>
            )}
            <p>
              Kegiatan <strong>{deleteTarget?.name}</strong> akan dihapus secara
              permanen jika belum memiliki penugasan maupun alokasi peralatan.
            </p>
          </div>
        }
      />
    </section>
  );
}
