import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CalendarDays,
  Clock,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { assignmentsApi } from "./assignments.api";
import { membersApi } from "../members/members.api";
import { eventsApi } from "../events/events.api";
import { useToast } from "../../app/providers/ToastProvider";
import { PageHeader } from "../../shared/components/PageHeader";
import { LoadingState } from "../../shared/components/LoadingState";
import { ErrorState } from "../../shared/components/ErrorState";
import { EmptyState } from "../../shared/components/EmptyState";
import { StatusBadge } from "../../shared/components/StatusBadge";
import { Pagination } from "../../shared/components/Pagination";
import { Modal } from "../../shared/components/Modal";
import { ConfirmDialog } from "../../shared/components/ConfirmDialog";
import { FormField } from "../../shared/components/FormField";
import { Alert } from "../../shared/components/Alert";
import { getFieldErrors, parseApiError } from "../../shared/api/errors";
import { DEFAULT_LIMIT } from "../../shared/utils/auth";
import { formatDateTimeWIB } from "../../shared/utils/date";
import {
  getDivisionLabel,
  getEventSchedulePhase,
  parsePositiveInt,
} from "../../shared/utils/domain";
import type { AssignmentItem } from "../../shared/types/api";

function getConflictAlertTitle(code: string): string {
  switch (code) {
    case "ASSIGNMENT_SCHEDULE_CONFLICT":
      return "Bentrok Jadwal Anggota";
    case "ASSIGNMENT_ALREADY_EXISTS":
      return "Penugasan Duplikat";
    case "ASSIGNMENT_HAS_HISTORY":
      return "Penugasan Memiliki Riwayat";
    case "ASSIGNMENT_CONCURRENT_MODIFICATION":
      return "Perubahan Bersamaan";
    default:
      return "Gagal memproses penugasan";
  }
}

export function AssignmentsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const prefillEventId = searchParams.get("eventId");
  const validPrefillEventId = prefillEventId
    ? parsePositiveInt(prefillEventId)
    : null;

  const [page, setPage] = useState(1);

  // Modal buat / edit
  const [formOpen, setFormOpen] = useState(() => validPrefillEventId !== null);
  const [editingItem, setEditingItem] = useState<AssignmentItem | null>(null);
  const [memberId, setMemberId] = useState("");
  const [eventId, setEventId] = useState(() =>
    validPrefillEventId !== null ? String(validPrefillEventId) : "",
  );
  const [formError, setFormError] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Detail & hapus
  const [detailId, setDetailId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AssignmentItem | null>(null);
  const [deleteError, setDeleteError] = useState<{
    title: string;
    message: string;
  } | null>(null);

  const listQuery = useQuery({
    queryKey: ["assignments", page, DEFAULT_LIMIT],
    queryFn: () => assignmentsApi.list(page, DEFAULT_LIMIT),
  });

  const detailQuery = useQuery({
    queryKey: ["assignments", "detail", detailId],
    queryFn: () => assignmentsApi.getById(detailId!),
    enabled: detailId !== null,
  });

  const membersQuery = useQuery({
    queryKey: ["members", 1, 100],
    queryFn: () => membersApi.list(1, 100),
    enabled: formOpen,
  });

  const eventsQuery = useQuery({
    queryKey: ["events", 1, 100],
    queryFn: () => eventsApi.list(1, 100),
    enabled: formOpen,
  });

  // shortcut: cek bentrok UI memakai halaman penugasan pertama (maks 100); validasi final tetap di server (409)
  const conflictCheckQuery = useQuery({
    queryKey: ["assignments", 1, 100],
    queryFn: () => assignmentsApi.list(1, 100),
    enabled: formOpen,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["assignments"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const saveMutation = useMutation({
    mutationFn: (payload: { memberId: number; eventId: number }) =>
      editingItem
        ? assignmentsApi.update(editingItem.id, payload)
        : assignmentsApi.create(payload),
    onSuccess: () => {
      const isEdit = Boolean(editingItem);
      invalidateAll();
      closeForm();
      showToast(
        isEdit
          ? "Penugasan berhasil diperbarui."
          : "Penugasan berhasil disimpan.",
      );
    },
    onError: (rawError) => {
      const error = parseApiError(rawError);
      setFieldErrors(getFieldErrors(error));
      setFormError({
        title: getConflictAlertTitle(error.code),
        message: error.message,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: assignmentsApi.remove,
    onSuccess: () => {
      invalidateAll();
      setDeleteTarget(null);
      setDeleteError(null);
      showToast("Penugasan berhasil dihapus.");
    },
    onError: (rawError) => {
      const error = parseApiError(rawError);
      setDeleteError({
        title: getConflictAlertTitle(error.code),
        message: error.message,
      });
    },
  });

  const openCreateForm = () => {
    setEditingItem(null);
    setMemberId("");
    setEventId("");
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  };

  const openEditForm = (item: AssignmentItem) => {
    setEditingItem(item);
    setMemberId(String(item.memberId));
    setEventId(String(item.eventId));
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingItem(null);
    setMemberId("");
    setEventId("");
    setFormError(null);
    setFieldErrors({});
    if (searchParams.has("eventId")) {
      const next = new URLSearchParams(searchParams);
      next.delete("eventId");
      setSearchParams(next, { replace: true });
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saveMutation.isPending) return;

    setFormError(null);
    setFieldErrors({});

    const parsedMemberId = parsePositiveInt(memberId);
    const parsedEventId = parsePositiveInt(eventId);
    const localErrors: Record<string, string> = {};

    if (!parsedMemberId) {
      localErrors.memberId = "ID Anggota harus berupa bilangan bulat positif.";
    }
    if (!parsedEventId) {
      localErrors.eventId = "ID Kegiatan harus berupa bilangan bulat positif.";
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    // Kontrak P0: kirim hanya memberId dan eventId (tanpa status/eventTaskId)
    saveMutation.mutate({
      memberId: parsedMemberId!,
      eventId: parsedEventId!,
    });
  };

  const items = listQuery.data?.items ?? [];
  const pagination = listQuery.data?.pagination;

  const selectedEventIdNum = parsePositiveInt(eventId);
  const selectedEventObj =
    eventsQuery.data?.items.find((ev) => ev.id === selectedEventIdNum) ?? null;

  const getMemberConflictLabel = (candidateMemberId: number): string | null => {
    if (!selectedEventObj || !conflictCheckQuery.data) return null;
    const targetStart = Date.parse(selectedEventObj.startTime);
    const targetEnd = Date.parse(selectedEventObj.endTime);

    for (const existing of conflictCheckQuery.data.items) {
      if (editingItem && existing.id === editingItem.id) continue;
      if (existing.memberId !== candidateMemberId) continue;
      if (existing.eventId === selectedEventObj.id) {
        return "Sudah ditugaskan";
      }
      const exStart = Date.parse(existing.event.startTime);
      const exEnd = Date.parse(existing.event.endTime);
      if (targetStart < exEnd && targetEnd > exStart) {
        return `Bentrok: ${existing.event.name}`;
      }
    }
    return null;
  };

  const selectedMemberIdNum = parsePositiveInt(memberId);
  const selectedMemberConflict = selectedMemberIdNum
    ? getMemberConflictLabel(selectedMemberIdNum)
    : null;

  return (
    <section>
      <PageHeader
        caption="Operasional Tim"
        title="Manajemen Penugasan"
        description="Tugaskan anggota pada kegiatan. Sistem menolak duplikasi dan bentrok jadwal secara otomatis."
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
              onClick={openCreateForm}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Tugaskan Anggota</span>
            </button>
          </>
        }
      />

      <div className="card table-card">
        <div className="table-toolbar">
          <h2 className="section-title">Daftar Penugasan</h2>
          {pagination && (
            <span className="badge badge-cream">
              {pagination.total} penugasan
            </span>
          )}
        </div>

        {listQuery.isPending && (
          <LoadingState message="Memuat daftar penugasan..." />
        )}

        {listQuery.isError && (
          <ErrorState
            message={parseApiError(listQuery.error).message}
            onRetry={() => listQuery.refetch()}
          />
        )}

        {listQuery.data && items.length === 0 && (
          <EmptyState
            title="Belum ada penugasan"
            description="Tambahkan penugasan untuk menghubungkan anggota tim dengan kegiatan."
            action={
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openCreateForm}
              >
                <Plus size={15} aria-hidden="true" />
                <span>Tugaskan Anggota</span>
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
                    <th>Anggota</th>
                    <th>Kegiatan</th>
                    <th>Jadwal (WIB)</th>
                    <th>Status Waktu</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const phase = getEventSchedulePhase(item.event);

                    return (
                      <tr key={item.id}>
                        <td>
                          <span className="cell-primary">
                            {item.member.fullName}
                          </span>
                          <span className="cell-secondary">
                            #{item.memberId} ·{" "}
                            {getDivisionLabel(item.member.division)}
                          </span>
                        </td>
                        <td>
                          <span className="cell-primary">
                            {item.event.name}
                          </span>
                          <span className="cell-secondary">
                            ID Kegiatan #{item.eventId}
                          </span>
                        </td>
                        <td>
                          <span style={{ display: "block", fontSize: 13 }}>
                            {formatDateTimeWIB(item.event.startTime)}
                          </span>
                          <span className="cell-secondary">
                            s.d. {formatDateTimeWIB(item.event.endTime)}
                          </span>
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
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setDetailId(item.id)}
                            >
                              <Eye size={14} aria-hidden="true" />
                              <span>Detail</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => openEditForm(item)}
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

      {/* Modal Tambah / Ubah Penugasan */}
      <Modal
        open={formOpen}
        title={editingItem ? "Ubah Penugasan" : "Tugaskan Anggota"}
        description="Masukkan ID anggota dan ID kegiatan. Validasi duplikasi dan bentrok jadwal diperiksa oleh server."
        onClose={saveMutation.isPending ? () => {} : closeForm}
        footer={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={closeForm}
              disabled={saveMutation.isPending}
            >
              Batal
            </button>
            <button
              type="submit"
              form="assignment-form"
              className="btn btn-primary"
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Menyimpan..." : "Simpan Penugasan"}
            </button>
          </>
        }
      >
        <form
          id="assignment-form"
          onSubmit={handleSubmit}
          className="form-stack"
          noValidate
        >
          {formError && (
            <Alert variant="danger" title={formError.title}>
              {formError.message}
            </Alert>
          )}

          {eventsQuery.data ? (
            <div className="form-field">
              <label htmlFor="assignment-event-id" className="form-label">
                Kegiatan
                <span className="form-required" aria-hidden="true">
                  *
                </span>
              </label>
              <select
                id="assignment-event-id"
                className={[
                  "form-select",
                  fieldErrors.eventId ? "has-error" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                value={eventId}
                onChange={(event) => setEventId(event.target.value)}
                required
                disabled={saveMutation.isPending}
              >
                <option value="">— Pilih kegiatan —</option>
                {eventsQuery.data.items.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({formatDateTimeWIB(ev.startTime)})
                  </option>
                ))}
              </select>
              {fieldErrors.eventId && (
                <span className="form-error" role="alert">
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>{fieldErrors.eventId}</span>
                </span>
              )}
            </div>
          ) : (
            <FormField
              id="assignment-event-id"
              label="ID Kegiatan"
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="Contoh: 1"
              value={eventId}
              onChange={(event) => setEventId(event.target.value)}
              error={fieldErrors.eventId}
              hint={
                eventsQuery.isError
                  ? "Daftar kegiatan gagal dimuat; masukkan ID kegiatan secara manual."
                  : "Memuat daftar kegiatan..."
              }
              required
              disabled={saveMutation.isPending}
            />
          )}

          {membersQuery.data ? (
            <div className="form-field">
              <label htmlFor="assignment-member-id" className="form-label">
                Anggota
                <span className="form-required" aria-hidden="true">
                  *
                </span>
              </label>
              <select
                id="assignment-member-id"
                className={[
                  "form-select",
                  fieldErrors.memberId ? "has-error" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                value={memberId}
                onChange={(event) => setMemberId(event.target.value)}
                required
                disabled={saveMutation.isPending}
              >
                <option value="">— Pilih anggota —</option>
                {membersQuery.data.items.map((member) => {
                  const conflictLabel = getMemberConflictLabel(member.id);
                  return (
                    <option key={member.id} value={member.id}>
                      {member.fullName} ({getDivisionLabel(member.division)})
                      {conflictLabel ? ` — ${conflictLabel}` : ""}
                    </option>
                  );
                })}
              </select>
              {fieldErrors.memberId && (
                <span className="form-error" role="alert">
                  <AlertCircle size={14} aria-hidden="true" />
                  <span>{fieldErrors.memberId}</span>
                </span>
              )}
            </div>
          ) : (
            <FormField
              id="assignment-member-id"
              label="ID Anggota"
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="Contoh: 1"
              value={memberId}
              onChange={(event) => setMemberId(event.target.value)}
              error={fieldErrors.memberId}
              hint={
                membersQuery.isError
                  ? "Daftar anggota gagal dimuat; masukkan ID anggota secara manual."
                  : "Memuat daftar anggota..."
              }
              required
              disabled={saveMutation.isPending}
            />
          )}

          {selectedMemberConflict && !formError && (
            <Alert variant="danger" title="Peringatan Bentrok Jadwal">
              {selectedMemberConflict}. Validasi akhir tetap ditegakkan server
              saat menyimpan.
            </Alert>
          )}
        </form>
      </Modal>

      {/* Modal Detail Penugasan (GET /assignments/:id) */}
      <Modal
        open={detailId !== null}
        title="Detail Penugasan"
        description={detailId !== null ? `ID Penugasan #${detailId}` : undefined}
        onClose={() => setDetailId(null)}
        footer={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setDetailId(null)}
          >
            Tutup
          </button>
        }
      >
        {detailQuery.isPending && (
          <LoadingState message="Memuat detail penugasan..." />
        )}

        {detailQuery.isError && (
          <ErrorState
            message={parseApiError(detailQuery.error).message}
            onRetry={() => detailQuery.refetch()}
          />
        )}

        {detailQuery.data && (
          <dl className="info-grid" style={{ marginTop: 0, marginBottom: 0 }}>
            <div>
              <dt className="info-item-label">Anggota</dt>
              <dd className="info-item-value" style={{ margin: 0 }}>
                {detailQuery.data.member.fullName} (#{detailQuery.data.memberId})
              </dd>
            </div>
            <div>
              <dt className="info-item-label">Divisi</dt>
              <dd className="info-item-value" style={{ margin: 0 }}>
                {getDivisionLabel(detailQuery.data.member.division)}
              </dd>
            </div>
            <div>
              <dt className="info-item-label">Kegiatan</dt>
              <dd className="info-item-value" style={{ margin: 0 }}>
                {detailQuery.data.event.name} (#{detailQuery.data.eventId})
              </dd>
            </div>
            <div>
              <dt className="info-item-label">Dibuat</dt>
              <dd className="info-item-value" style={{ margin: 0 }}>
                {formatDateTimeWIB(detailQuery.data.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="info-item-label">Waktu Mulai</dt>
              <dd className="info-item-value" style={{ margin: 0 }}>
                {formatDateTimeWIB(detailQuery.data.event.startTime)}
              </dd>
            </div>
            <div>
              <dt className="info-item-label">Waktu Selesai</dt>
              <dd className="info-item-value" style={{ margin: 0 }}>
                {formatDateTimeWIB(detailQuery.data.event.endTime)}
              </dd>
            </div>
          </dl>
        )}
      </Modal>

      {/* Dialog Konfirmasi Hapus Penugasan (UT-02 & §4.4) */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title="Hapus Penugasan?"
        confirmLabel="Hapus Penugasan"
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
              <Alert variant="danger" title={deleteError.title}>
                {deleteError.message}
              </Alert>
            )}
            <p>
              Penugasan <strong>{deleteTarget?.member.fullName}</strong> pada
              kegiatan <strong>{deleteTarget?.event.name}</strong> akan dihapus
              secara permanen. Tindakan ini tidak dapat dibatalkan.
            </p>
          </div>
        }
      />
    </section>
  );
}
