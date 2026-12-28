import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  Clock,
  Package,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { eventsApi } from "./events.api";
import { equipmentApi } from "../equipment/equipment.api";
import { EventFormModal } from "./EventFormModal";
import { useToast } from "../../app/providers/ToastProvider";
import { PageHeader } from "../../shared/components/PageHeader";
import { LoadingState } from "../../shared/components/LoadingState";
import { ErrorState } from "../../shared/components/ErrorState";
import { EmptyState } from "../../shared/components/EmptyState";
import { StatusBadge } from "../../shared/components/StatusBadge";
import { ConfirmDialog } from "../../shared/components/ConfirmDialog";
import { FormField } from "../../shared/components/FormField";
import { Alert } from "../../shared/components/Alert";
import { getFieldErrors, parseApiError } from "../../shared/api/errors";
import { formatDateTimeWIB } from "../../shared/utils/date";
import {
  getDivisionLabel,
  getEventSchedulePhase,
  parsePositiveInt,
} from "../../shared/utils/domain";
import type { EventEquipmentItem } from "../../shared/types/api";

export function EventDetailPage() {
  const { id } = useParams();
  const eventId = id ? parsePositiveInt(id) : null;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [editOpen, setEditOpen] = useState(false);
  const [deleteEventOpen, setDeleteEventOpen] = useState(false);
  const [deleteEventError, setDeleteEventError] = useState<string | null>(null);

  // State form alokasi peralatan
  const [selectedEquipmentId, setSelectedEquipmentId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [allocError, setAllocError] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [allocFieldErrors, setAllocFieldErrors] = useState<
    Record<string, string>
  >({});

  const [removeTarget, setRemoveTarget] = useState<EventEquipmentItem | null>(
    null,
  );
  const [removeError, setRemoveError] = useState<string | null>(null);

  const eventQuery = useQuery({
    queryKey: ["events", "detail", eventId],
    queryFn: () => eventsApi.getById(eventId!),
    enabled: eventId !== null,
  });

  const allocationsQuery = useQuery({
    queryKey: ["event-equipment", eventId],
    queryFn: () => eventsApi.listAllocations(eventId!),
    enabled: eventId !== null,
  });

  const equipmentCatalogQuery = useQuery({
    queryKey: ["equipment", 1, 100],
    queryFn: () => equipmentApi.list(1, 100),
    enabled: eventId !== null,
  });

  const deleteEventMutation = useMutation({
    mutationFn: () => eventsApi.remove(eventId!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      showToast("Kegiatan berhasil dihapus.");
      navigate("/admin/events", { replace: true });
    },
    onError: (rawError) => {
      setDeleteEventError(parseApiError(rawError).message);
    },
  });

  const allocateMutation = useMutation({
    mutationFn: (payload: { equipmentId: number; quantity: number }) =>
      eventsApi.allocateEquipment(eventId!, payload),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["event-equipment", eventId] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setAllocError(null);
      setAllocFieldErrors({});
      setQuantity("1");
      showToast(
        `Alokasi ${saved.equipment.name} diperbarui menjadi ${saved.quantity} unit.`,
      );
    },
    onError: (rawError) => {
      const error = parseApiError(rawError);
      setAllocFieldErrors(getFieldErrors(error));
      setAllocError({
        title:
          error.code === "EQUIPMENT_STOCK_INSUFFICIENT"
            ? "Stok Tidak Mencukupi"
            : "Gagal mengalokasikan peralatan",
        message: error.message,
      });
    },
  });

  const removeAllocationMutation = useMutation({
    mutationFn: (equipmentId: number) =>
      eventsApi.removeAllocation(eventId!, equipmentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["event-equipment", eventId] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setRemoveTarget(null);
      setRemoveError(null);
      showToast("Alokasi peralatan berhasil dilepas.");
    },
    onError: (rawError) => {
      setRemoveError(parseApiError(rawError).message);
    },
  });

  if (eventId === null) {
    return (
      <section>
        <Link to="/admin/events" className="back-link">
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Kembali ke Daftar Kegiatan</span>
        </Link>
        <div className="card">
          <ErrorState
            title="ID kegiatan tidak valid"
            message="Pastikan alamat kegiatan menggunakan angka ID yang valid."
          />
        </div>
      </section>
    );
  }

  const handleAllocateSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (allocateMutation.isPending) return;

    setAllocError(null);
    setAllocFieldErrors({});

    const parsedEquipmentId = parsePositiveInt(selectedEquipmentId);
    const parsedQty = parsePositiveInt(quantity);
    const localErrors: Record<string, string> = {};

    if (!parsedEquipmentId) {
      localErrors.equipmentId = "Pilih peralatan terlebih dahulu.";
    }
    if (!parsedQty) {
      localErrors.quantity = "Jumlah alokasi minimal 1 unit.";
    }

    if (Object.keys(localErrors).length > 0) {
      setAllocFieldErrors(localErrors);
      return;
    }

    allocateMutation.mutate({
      equipmentId: parsedEquipmentId!,
      quantity: parsedQty!,
    });
  };

  const eventData = eventQuery.data;
  const allocations = allocationsQuery.data ?? [];
  const equipmentOptions = equipmentCatalogQuery.data?.items ?? [];

  return (
    <section>
      <Link to="/admin/events" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" />
        <span>Kembali ke Daftar Kegiatan</span>
      </Link>

      {eventQuery.isPending && <LoadingState message="Memuat detail kegiatan..." />}

      {eventQuery.isError && (
        <div className="card">
          <ErrorState
            message={parseApiError(eventQuery.error).message}
            onRetry={() => eventQuery.refetch()}
          />
        </div>
      )}

      {eventData && (
        <>
          <PageHeader
            caption={`Kegiatan #${eventData.id}`}
            title={eventData.name}
            description="Rincian jadwal, layanan dokumentasi, serta alokasi peralatan untuk kegiatan ini."
            actions={
              <>
                <Link
                  to={`/admin/assignments?eventId=${eventData.id}`}
                  className="btn btn-gold"
                >
                  <ClipboardList size={16} aria-hidden="true" />
                  <span>Tugaskan Anggota</span>
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditOpen(true)}
                >
                  <Pencil size={15} aria-hidden="true" />
                  <span>Ubah</span>
                </button>
                <button
                  type="button"
                  className="btn btn-danger-outline btn-sm"
                  onClick={() => {
                    setDeleteEventError(null);
                    setDeleteEventOpen(true);
                  }}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>Hapus</span>
                </button>
              </>
            }
          />

          <div className="event-detail-grid">
            {/* Kolom Kiri: Info Kegiatan */}
            <div className="card card-accent">
              <div className="section-header">
                <h2 className="section-title">Informasi Kegiatan</h2>
                <StatusBadge
                  variant={
                    getEventSchedulePhase(eventData) === "berlangsung"
                      ? "success"
                      : getEventSchedulePhase(eventData) === "mendatang"
                        ? "cream"
                        : "neutral"
                  }
                  icon={
                    getEventSchedulePhase(eventData) === "berlangsung" ? (
                      <Clock size={12} aria-hidden="true" />
                    ) : (
                      <CalendarDays size={12} aria-hidden="true" />
                    )
                  }
                >
                  {getEventSchedulePhase(eventData) === "berlangsung"
                    ? "Sedang Berlangsung"
                    : getEventSchedulePhase(eventData) === "mendatang"
                      ? "Mendatang"
                      : "Selesai"}
                </StatusBadge>
              </div>

              <dl className="info-grid" style={{ marginTop: 0 }}>
                <div>
                  <dt className="info-item-label">Waktu Mulai</dt>
                  <dd className="info-item-value" style={{ margin: 0 }}>
                    {formatDateTimeWIB(eventData.startTime)}
                  </dd>
                </div>
                <div>
                  <dt className="info-item-label">Waktu Selesai</dt>
                  <dd className="info-item-value" style={{ margin: 0 }}>
                    {formatDateTimeWIB(eventData.endTime)}
                  </dd>
                </div>
              </dl>

              <div style={{ marginTop: 20 }}>
                <span className="info-item-label">Layanan Dokumentasi</span>
                <div className="service-badges" style={{ marginTop: 6 }}>
                  {eventData.services.map((service) => (
                    <StatusBadge key={service.id} variant="cream">
                      {getDivisionLabel(service.name)}
                    </StatusBadge>
                  ))}
                </div>
              </div>

              <div style={{ marginTop: 20 }}>
                <span className="info-item-label">Deskripsi / Catatan</span>
                <p
                  style={{
                    marginTop: 6,
                    color: eventData.description
                      ? "var(--color-text-body)"
                      : "var(--color-text-subtle)",
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {eventData.description || "Tidak ada catatan tambahan."}
                </p>
              </div>
            </div>

            {/* Kolom Kanan: Panel Alokasi Peralatan */}
            <div className="form-stack">
              <div className="card">
                <div className="section-header">
                  <div>
                    <h2 className="section-title">Alokasi Peralatan</h2>
                    <p className="meta-text">
                      Menyimpan alat yang sama akan mengganti jumlah sebelumnya
                    </p>
                  </div>
                  <StatusBadge
                    variant="cream"
                    icon={<Package size={12} aria-hidden="true" />}
                  >
                    {allocations.length} item
                  </StatusBadge>
                </div>

                {allocationsQuery.isPending && (
                  <LoadingState message="Memuat alokasi peralatan..." />
                )}

                {allocationsQuery.isError && (
                  <ErrorState
                    message={parseApiError(allocationsQuery.error).message}
                    onRetry={() => allocationsQuery.refetch()}
                  />
                )}

                {allocationsQuery.data && allocations.length === 0 && (
                  <EmptyState
                    title="Belum ada peralatan dialokasikan"
                    description="Gunakan formulir di bawah untuk menambahkan alokasi alat ke kegiatan ini."
                  />
                )}

                {allocationsQuery.data && allocations.length > 0 && (
                  <ul className="compact-list" style={{ marginBottom: 20 }}>
                    {allocations.map((item) => (
                      <li key={item.equipmentId} className="compact-list-item">
                        <div style={{ minWidth: 0 }}>
                          <strong className="cell-primary">
                            {item.equipment.name}
                          </strong>
                          <span className="cell-secondary">
                            Teralokasi: <strong>{item.quantity}</strong> unit
                            (dari total {item.equipment.totalQuantity} unit)
                          </span>
                        </div>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => {
                              setSelectedEquipmentId(String(item.equipmentId));
                              setQuantity(String(item.quantity));
                              setAllocError(null);
                              setAllocFieldErrors({});
                            }}
                          >
                            <Pencil size={14} aria-hidden="true" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() => {
                              setRemoveError(null);
                              setRemoveTarget(item);
                            }}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span>Lepas</span>
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <form
                  onSubmit={handleAllocateSubmit}
                  className="form-stack"
                  style={{
                    paddingTop: 16,
                    borderTop: "1px solid var(--color-border)",
                  }}
                  noValidate
                >
                  <h3 className="card-title">Tambah / Perbarui Alokasi</h3>

                  {allocError && (
                    <Alert variant="danger" title={allocError.title}>
                      {allocError.message}
                    </Alert>
                  )}

                  {equipmentCatalogQuery.isError && (
                    <Alert variant="warning" title="Katalog peralatan gagal dimuat">
                      {parseApiError(equipmentCatalogQuery.error).message}
                    </Alert>
                  )}

                  <div className="form-field">
                    <label htmlFor="alloc-equipment" className="form-label">
                      Peralatan
                      <span className="form-required" aria-hidden="true">
                        *
                      </span>
                    </label>
                    <select
                      id="alloc-equipment"
                      className={[
                        "form-select",
                        allocFieldErrors.equipmentId ? "has-error" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      value={selectedEquipmentId}
                      onChange={(event) =>
                        setSelectedEquipmentId(event.target.value)
                      }
                      disabled={
                        allocateMutation.isPending ||
                        equipmentCatalogQuery.isPending
                      }
                    >
                      <option value="">— Pilih peralatan —</option>
                      {equipmentOptions.map((eq) => (
                        <option key={eq.id} value={eq.id}>
                          {eq.name} (total {eq.totalQuantity} unit)
                        </option>
                      ))}
                    </select>
                    {allocFieldErrors.equipmentId && (
                      <span className="form-error" role="alert">
                        <AlertCircle size={14} aria-hidden="true" />
                        <span>{allocFieldErrors.equipmentId}</span>
                      </span>
                    )}
                  </div>

                  <FormField
                    id="alloc-quantity"
                    label="Jumlah (unit)"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    error={allocFieldErrors.quantity}
                    hint="Mengganti jumlah lama bila peralatan sudah terdaftar pada kegiatan ini."
                    required
                    disabled={allocateMutation.isPending}
                  />

                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={allocateMutation.isPending}
                  >
                    <Plus size={16} aria-hidden="true" />
                    <span>
                      {allocateMutation.isPending
                        ? "Menyimpan..."
                        : "Simpan Alokasi"}
                    </span>
                  </button>
                </form>
              </div>
            </div>
          </div>

          <EventFormModal
            open={editOpen}
            editingItem={eventData}
            onClose={() => setEditOpen(false)}
          />

          <ConfirmDialog
            open={deleteEventOpen}
            title="Hapus Kegiatan?"
            confirmLabel="Hapus Kegiatan"
            variant="danger"
            isPending={deleteEventMutation.isPending}
            onCancel={() => {
              setDeleteEventOpen(false);
              setDeleteEventError(null);
            }}
            onConfirm={() => {
              setDeleteEventError(null);
              deleteEventMutation.mutate();
            }}
            description={
              <div className="form-stack" style={{ gap: 12 }}>
                {deleteEventError && (
                  <Alert variant="danger" title="Tidak dapat menghapus kegiatan">
                    {deleteEventError}
                  </Alert>
                )}
                <p>
                  Kegiatan <strong>{eventData.name}</strong> akan dihapus secara
                  permanen jika tidak memiliki penugasan maupun alokasi alat.
                </p>
              </div>
            }
          />

          <ConfirmDialog
            open={removeTarget !== null}
            title="Lepas Alokasi Peralatan?"
            confirmLabel="Lepas Alokasi"
            variant="danger"
            isPending={removeAllocationMutation.isPending}
            onCancel={() => {
              setRemoveTarget(null);
              setRemoveError(null);
            }}
            onConfirm={() => {
              if (!removeTarget) return;
              setRemoveError(null);
              removeAllocationMutation.mutate(removeTarget.equipmentId);
            }}
            description={
              <div className="form-stack" style={{ gap: 12 }}>
                {removeError && (
                  <Alert variant="danger" title="Gagal melepas alokasi">
                    {removeError}
                  </Alert>
                )}
                <p>
                  Alokasi{" "}
                  <strong>
                    {removeTarget?.equipment.name} ({removeTarget?.quantity}{" "}
                    unit)
                  </strong>{" "}
                  akan dilepas dari kegiatan ini.
                </p>
              </div>
            }
          />
        </>
      )}
    </section>
  );
}
