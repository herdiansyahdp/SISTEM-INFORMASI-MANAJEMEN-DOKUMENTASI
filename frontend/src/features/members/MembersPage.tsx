import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { membersApi } from "./members.api";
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
import {
  DIVISION_OPTIONS,
  getDivisionLabel,
  getMemberStatusMeta,
} from "../../shared/utils/domain";
import type { Division, MemberItem } from "../../shared/types/api";

export function MembersPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MemberItem | null>(null);
  const [fullName, setFullName] = useState("");
  const [division, setDivision] = useState<Division>("FOTOGRAFI");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<MemberItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ["members", page, DEFAULT_LIMIT],
    queryFn: () => membersApi.list(page, DEFAULT_LIMIT),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["members"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["accounts"] });
  };

  const saveMutation = useMutation({
    mutationFn: (payload: { fullName: string; division: Division }) =>
      editingItem
        ? membersApi.update(editingItem.id, payload)
        : membersApi.create(payload),
    onSuccess: () => {
      const isEdit = Boolean(editingItem);
      invalidateAll();
      closeForm();
      showToast(
        isEdit
          ? "Data anggota berhasil diperbarui."
          : "Anggota baru berhasil ditambahkan.",
      );
    },
    onError: (rawError) => {
      const error = parseApiError(rawError);
      setFieldErrors(getFieldErrors(error));
      setFormError(error.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: membersApi.remove,
    onSuccess: () => {
      invalidateAll();
      setDeleteTarget(null);
      setDeleteError(null);
      showToast("Anggota berhasil dihapus.");
    },
    onError: (rawError) => {
      setDeleteError(parseApiError(rawError).message);
    },
  });

  const openCreateForm = () => {
    setEditingItem(null);
    setFullName("");
    setDivision("FOTOGRAFI");
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  };

  const openEditForm = (item: MemberItem) => {
    setEditingItem(item);
    setFullName(item.fullName);
    setDivision(item.division);
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingItem(null);
    setFullName("");
    setDivision("FOTOGRAFI");
    setFormError(null);
    setFieldErrors({});
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saveMutation.isPending) return;

    setFormError(null);
    setFieldErrors({});

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setFieldErrors({ fullName: "Nama lengkap wajib diisi." });
      return;
    }
    if (trimmedName.length > 150) {
      setFieldErrors({ fullName: "Nama lengkap maksimal 150 karakter." });
      return;
    }

    saveMutation.mutate({ fullName: trimmedName, division });
  };

  const items = listQuery.data?.items ?? [];
  const pagination = listQuery.data?.pagination;

  return (
    <section>
      <PageHeader
        caption="Direktori Tim"
        title="Manajemen Anggota"
        description="Kelola data anggota tim dokumentasi. Status ketersediaan dihitung otomatis oleh backend berdasarkan jadwal."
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
              <span>Tambah Anggota</span>
            </button>
          </>
        }
      />

      <div className="card table-card">
        <div className="table-toolbar">
          <h2 className="section-title">Daftar Anggota</h2>
          {pagination && (
            <span className="badge badge-cream">{pagination.total} anggota</span>
          )}
        </div>

        {listQuery.isPending && (
          <LoadingState message="Memuat daftar anggota..." />
        )}

        {listQuery.isError && (
          <ErrorState
            message={parseApiError(listQuery.error).message}
            onRetry={() => listQuery.refetch()}
          />
        )}

        {listQuery.data && items.length === 0 && (
          <EmptyState
            title="Belum ada anggota terdaftar"
            description="Tambahkan anggota tim multimedia agar dapat dibuatkan akun dan ditugaskan pada kegiatan."
            action={
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openCreateForm}
              >
                <Plus size={15} aria-hidden="true" />
                <span>Tambah Anggota</span>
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
                    <th>Divisi</th>
                    <th>Status Ketersediaan</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((member) => {
                    const statusMeta = getMemberStatusMeta(member.status);
                    return (
                      <tr key={member.id}>
                        <td>
                          <span className="cell-primary">
                            {member.fullName}
                          </span>
                          <span className="cell-secondary">ID #{member.id}</span>
                        </td>
                        <td>
                          <StatusBadge variant="cream">
                            {getDivisionLabel(member.division)}
                          </StatusBadge>
                        </td>
                        <td>
                          <StatusBadge variant={statusMeta.variant}>
                            {statusMeta.label}
                          </StatusBadge>
                        </td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => openEditForm(member)}
                            >
                              <Pencil size={14} aria-hidden="true" />
                              <span>Ubah</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(member);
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

      {/* Modal Tambah / Ubah Anggota */}
      <Modal
        open={formOpen}
        title={editingItem ? "Ubah Data Anggota" : "Tambah Anggota"}
        description="Status ketersediaan tidak diisi manual karena dihitung otomatis dari jadwal kegiatan."
        size="sm"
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
              form="member-form"
              className="btn btn-primary"
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Menyimpan..." : "Simpan Anggota"}
            </button>
          </>
        }
      >
        <form
          id="member-form"
          onSubmit={handleSubmit}
          className="form-stack"
          noValidate
        >
          {formError && (
            <Alert variant="danger" title="Gagal menyimpan anggota">
              {formError}
            </Alert>
          )}

          <FormField
            id="member-full-name"
            label="Nama Lengkap"
            placeholder="Contoh: Bagas Aditya"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            error={fieldErrors.fullName}
            maxLength={150}
            required
            disabled={saveMutation.isPending}
          />

          <div className="form-field">
            <label htmlFor="member-division" className="form-label">
              Divisi
              <span className="form-required" aria-hidden="true">
                *
              </span>
            </label>
            <select
              id="member-division"
              className={[
                "form-select",
                fieldErrors.division ? "has-error" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              value={division}
              onChange={(event) => setDivision(event.target.value as Division)}
              disabled={saveMutation.isPending}
            >
              {DIVISION_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {getDivisionLabel(item)}
                </option>
              ))}
            </select>
            {fieldErrors.division && (
              <span className="form-error" role="alert">
                <AlertCircle size={14} aria-hidden="true" />
                <span>{fieldErrors.division}</span>
              </span>
            )}
          </div>
        </form>
      </Modal>

      {/* Dialog Konfirmasi Hapus */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title="Hapus Anggota?"
        confirmLabel="Hapus Anggota"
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
              <Alert variant="danger" title="Tidak dapat menghapus anggota">
                {deleteError}
              </Alert>
            )}
            <p>
              Anggota <strong>{deleteTarget?.fullName}</strong> akan dihapus
              secara permanen jika tidak memiliki akun maupun penugasan terkait.
            </p>
          </div>
        }
      />
    </section>
  );
}
