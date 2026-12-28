import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { equipmentApi } from "./equipment.api";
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
import { parsePositiveInt } from "../../shared/utils/domain";
import type { EquipmentItem } from "../../shared/types/api";

export function EquipmentPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EquipmentItem | null>(null);
  const [name, setName] = useState("");
  const [totalQuantity, setTotalQuantity] = useState("1");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<EquipmentItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ["equipment", page, DEFAULT_LIMIT],
    queryFn: () => equipmentApi.list(page, DEFAULT_LIMIT),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["equipment"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["event-equipment"] });
  };

  const saveMutation = useMutation({
    mutationFn: (payload: {
      name: string;
      totalQuantity: number;
      description: string | null;
    }) =>
      editingItem
        ? equipmentApi.update(editingItem.id, payload)
        : equipmentApi.create(payload),
    onSuccess: () => {
      const isEdit = Boolean(editingItem);
      invalidateAll();
      closeForm();
      showToast(
        isEdit
          ? "Data peralatan berhasil diperbarui."
          : "Peralatan baru berhasil ditambahkan.",
      );
    },
    onError: (rawError) => {
      const error = parseApiError(rawError);
      setFieldErrors(getFieldErrors(error));
      setFormError(error.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: equipmentApi.remove,
    onSuccess: () => {
      invalidateAll();
      setDeleteTarget(null);
      setDeleteError(null);
      showToast("Peralatan berhasil dihapus.");
    },
    onError: (rawError) => {
      setDeleteError(parseApiError(rawError).message);
    },
  });

  const openCreateForm = () => {
    setEditingItem(null);
    setName("");
    setTotalQuantity("1");
    setDescription("");
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  };

  const openEditForm = (item: EquipmentItem) => {
    setEditingItem(item);
    setName(item.name);
    setTotalQuantity(String(item.totalQuantity));
    setDescription(item.description ?? "");
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingItem(null);
    setName("");
    setTotalQuantity("1");
    setDescription("");
    setFormError(null);
    setFieldErrors({});
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saveMutation.isPending) return;

    setFormError(null);
    setFieldErrors({});

    const trimmedName = name.trim();
    const parsedQty = parsePositiveInt(totalQuantity);
    const trimmedDescription = description.trim();
    const localErrors: Record<string, string> = {};

    if (!trimmedName) {
      localErrors.name = "Nama peralatan wajib diisi.";
    } else if (trimmedName.length > 150) {
      localErrors.name = "Nama peralatan maksimal 150 karakter.";
    }
    if (!parsedQty) {
      localErrors.totalQuantity =
        "Jumlah total harus berupa bilangan bulat minimal 1.";
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    saveMutation.mutate({
      name: trimmedName,
      totalQuantity: parsedQty!,
      description: trimmedDescription || null,
    });
  };

  const items = listQuery.data?.items ?? [];
  const pagination = listQuery.data?.pagination;

  return (
    <section>
      <PageHeader
        caption="Inventaris"
        title="Manajemen Peralatan"
        description="Kelola master peralatan. Alokasi per kegiatan dilakukan dari halaman detail kegiatan."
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
              <span>Tambah Peralatan</span>
            </button>
          </>
        }
      />

      <Alert variant="info" className="shell-banner">
        <strong>Jumlah Total</strong> adalah total unit inventaris, bukan stok
        tersisa untuk semua jadwal. Ketersediaan pada tanggal tertentu dihitung
        backend berdasarkan tumpang tindih kegiatan.
      </Alert>

      <div className="card table-card">
        <div className="table-toolbar">
          <h2 className="section-title">Master Peralatan</h2>
          {pagination && (
            <span className="badge badge-cream">{pagination.total} item</span>
          )}
        </div>

        {listQuery.isPending && (
          <LoadingState message="Memuat daftar peralatan..." />
        )}

        {listQuery.isError && (
          <ErrorState
            message={parseApiError(listQuery.error).message}
            onRetry={() => listQuery.refetch()}
          />
        )}

        {listQuery.data && items.length === 0 && (
          <EmptyState
            title="Belum ada peralatan terdaftar"
            description="Tambahkan peralatan agar dapat dialokasikan pada kegiatan dokumentasi."
            action={
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openCreateForm}
              >
                <Plus size={15} aria-hidden="true" />
                <span>Tambah Peralatan</span>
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
                    <th>Peralatan</th>
                    <th>Deskripsi</th>
                    <th>Jumlah Total</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className="cell-primary">{item.name}</span>
                        <span className="cell-secondary">ID #{item.id}</span>
                      </td>
                      <td>
                        {item.description ? (
                          <span>{item.description}</span>
                        ) : (
                          <span className="meta-text">—</span>
                        )}
                      </td>
                      <td>
                        <StatusBadge variant="cream">
                          {item.totalQuantity} unit
                        </StatusBadge>
                      </td>
                      <td>
                        <div className="row-actions">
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
                  ))}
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

      {/* Modal Tambah / Ubah Peralatan */}
      <Modal
        open={formOpen}
        title={editingItem ? "Ubah Peralatan" : "Tambah Peralatan"}
        description="Pengurangan stok di bawah puncak alokasi aktif akan ditolak oleh server."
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
              form="equipment-form"
              className="btn btn-primary"
              disabled={saveMutation.isPending}
            >
              {saveMutation.isPending ? "Menyimpan..." : "Simpan Peralatan"}
            </button>
          </>
        }
      >
        <form
          id="equipment-form"
          onSubmit={handleSubmit}
          className="form-stack"
          noValidate
        >
          {formError && (
            <Alert variant="danger" title="Gagal menyimpan peralatan">
              {formError}
            </Alert>
          )}

          <FormField
            id="equipment-name"
            label="Nama Peralatan"
            placeholder="Contoh: Kamera Sony A7 IV"
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={fieldErrors.name}
            maxLength={150}
            required
            disabled={saveMutation.isPending}
          />

          <FormField
            id="equipment-total-quantity"
            label="Jumlah Total (unit)"
            type="number"
            inputMode="numeric"
            min={1}
            value={totalQuantity}
            onChange={(event) => setTotalQuantity(event.target.value)}
            error={fieldErrors.totalQuantity}
            required
            disabled={saveMutation.isPending}
          />

          <div className="form-field">
            <label htmlFor="equipment-description" className="form-label">
              Deskripsi (opsional)
            </label>
            <textarea
              id="equipment-description"
              className="form-textarea"
              placeholder="Catatan spesifikasi atau kelengkapan unit"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={saveMutation.isPending}
            />
          </div>
        </form>
      </Modal>

      {/* Dialog Konfirmasi Hapus */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title="Hapus Peralatan?"
        confirmLabel="Hapus Peralatan"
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
              <Alert variant="danger" title="Tidak dapat menghapus peralatan">
                {deleteError}
              </Alert>
            )}
            <p>
              Peralatan <strong>{deleteTarget?.name}</strong> akan dihapus
              secara permanen jika tidak sedang dialokasikan pada kegiatan mana
              pun.
            </p>
          </div>
        }
      />
    </section>
  );
}
