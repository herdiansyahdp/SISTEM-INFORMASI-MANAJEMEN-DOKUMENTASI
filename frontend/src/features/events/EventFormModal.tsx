import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Check } from "lucide-react";
import { eventsApi } from "./events.api";
import { useToast } from "../../app/providers/ToastProvider";
import { Modal } from "../../shared/components/Modal";
import { FormField } from "../../shared/components/FormField";
import { Alert } from "../../shared/components/Alert";
import { LoadingState } from "../../shared/components/LoadingState";
import { getFieldErrors, parseApiError } from "../../shared/api/errors";
import {
  isoToWibInputValue,
  wibInputValueToIso,
} from "../../shared/utils/date";
import { getDivisionLabel } from "../../shared/utils/domain";
import type { EventItem } from "../../shared/types/api";

interface EventFormModalProps {
  open: boolean;
  editingItem: EventItem | null;
  onClose: () => void;
  onSaved?: (saved: EventItem) => void;
}

export function EventFormModal({
  open,
  editingItem,
  onClose,
  onSaved,
}: EventFormModalProps) {
  if (!open) return null;

  return (
    <EventFormModalBody
      key={editingItem ? `edit-${editingItem.id}-${editingItem.updatedAt}` : "create"}
      editingItem={editingItem}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function EventFormModalBody({
  editingItem,
  onClose,
  onSaved,
}: Omit<EventFormModalProps, "open">) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [name, setName] = useState(() => editingItem?.name ?? "");
  const [description, setDescription] = useState(
    () => editingItem?.description ?? "",
  );
  const [startTime, setStartTime] = useState(() =>
    editingItem ? isoToWibInputValue(editingItem.startTime) : "",
  );
  const [endTime, setEndTime] = useState(() =>
    editingItem ? isoToWibInputValue(editingItem.endTime) : "",
  );
  const [serviceIds, setServiceIds] = useState<number[]>(() =>
    editingItem ? editingItem.services.map((service) => service.id) : [],
  );
  const [formError, setFormError] = useState<{
    title: string;
    message: string;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const servicesQuery = useQuery({
    queryKey: ["services"],
    queryFn: eventsApi.listServices,
    staleTime: 5 * 60_000,
  });

  const saveMutation = useMutation({
    mutationFn: (payload: {
      name: string;
      description: string | null;
      startTime: string;
      endTime: string;
      serviceIds: number[];
    }) =>
      editingItem
        ? eventsApi.update(editingItem.id, payload)
        : eventsApi.create(payload),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["events"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      showToast(
        editingItem
          ? "Data kegiatan berhasil diperbarui."
          : "Kegiatan baru berhasil dibuat.",
      );
      onSaved?.(saved);
      onClose();
    },
    onError: (rawError) => {
      const error = parseApiError(rawError);
      setFieldErrors(getFieldErrors(error));
      setFormError({
        title:
          error.code === "EVENT_SCHEDULE_LOCKED"
            ? "Jadwal Terkunci"
            : "Gagal menyimpan kegiatan",
        message: error.message,
      });
    },
  });

  const toggleService = (id: number) => {
    setServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saveMutation.isPending) return;

    setFormError(null);
    setFieldErrors({});

    const trimmedName = name.trim();
    const startIso = wibInputValueToIso(startTime);
    const endIso = wibInputValueToIso(endTime);
    const uniqueServiceIds = Array.from(new Set(serviceIds));
    const localErrors: Record<string, string> = {};

    if (!trimmedName) {
      localErrors.name = "Nama kegiatan wajib diisi.";
    } else if (trimmedName.length > 191) {
      localErrors.name = "Nama kegiatan maksimal 191 karakter.";
    }
    if (!startTime || Number.isNaN(Date.parse(startIso))) {
      localErrors.startTime = "Waktu mulai wajib diisi.";
    }
    if (!endTime || Number.isNaN(Date.parse(endIso))) {
      localErrors.endTime = "Waktu selesai wajib diisi.";
    } else if (
      !localErrors.startTime &&
      Date.parse(endIso) <= Date.parse(startIso)
    ) {
      localErrors.endTime = "Waktu selesai harus setelah waktu mulai.";
    }
    if (uniqueServiceIds.length === 0) {
      localErrors.serviceIds = "Pilih minimal satu layanan dokumentasi.";
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    // PUT mewajibkan field description (boleh null)
    saveMutation.mutate({
      name: trimmedName,
      description: description.trim() || null,
      startTime: startIso,
      endTime: endIso,
      serviceIds: uniqueServiceIds,
    });
  };

  const services = servicesQuery.data ?? [];

  return (
    <Modal
      open
      title={editingItem ? "Ubah Kegiatan" : "Tambah Kegiatan"}
      description="Waktu diinput dalam zona WIB (+07:00). Pilih minimal satu layanan dari katalog."
      onClose={saveMutation.isPending ? () => {} : onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            disabled={saveMutation.isPending}
          >
            Batal
          </button>
          <button
            type="submit"
            form="event-form"
            className="btn btn-primary"
            disabled={saveMutation.isPending || servicesQuery.isPending}
          >
            {saveMutation.isPending ? "Menyimpan..." : "Simpan Kegiatan"}
          </button>
        </>
      }
    >
      <form
        id="event-form"
        onSubmit={handleSubmit}
        className="form-stack"
        noValidate
      >
        {formError && (
          <Alert variant="danger" title={formError.title}>
            {formError.message}
          </Alert>
        )}

        <FormField
          id="event-name"
          label="Nama Kegiatan"
          placeholder="Contoh: Wisuda Angkatan 2026"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldErrors.name}
          maxLength={191}
          required
          disabled={saveMutation.isPending}
        />

        <div className="form-row-2">
          <FormField
            id="event-start-time"
            type="datetime-local"
            label="Waktu Mulai (WIB)"
            value={startTime}
            onChange={(event) => setStartTime(event.target.value)}
            error={fieldErrors.startTime}
            required
            disabled={saveMutation.isPending}
          />

          <FormField
            id="event-end-time"
            type="datetime-local"
            label="Waktu Selesai (WIB)"
            value={endTime}
            onChange={(event) => setEndTime(event.target.value)}
            error={fieldErrors.endTime}
            required
            disabled={saveMutation.isPending}
          />
        </div>

        <div className="form-field">
          <span className="form-label">
            Layanan Dokumentasi
            <span className="form-required" aria-hidden="true">
              *
            </span>
          </span>

          {servicesQuery.isPending && (
            <LoadingState message="Memuat katalog layanan..." />
          )}

          {servicesQuery.isError && (
            <Alert variant="danger" title="Gagal memuat layanan">
              {parseApiError(servicesQuery.error).message}
            </Alert>
          )}

          {servicesQuery.data && (
            <div className="chip-grid" role="group" aria-label="Pilih layanan">
              {services.map((service) => {
                const selected = serviceIds.includes(service.id);
                return (
                  <label
                    key={service.id}
                    className={`chip-option ${selected ? "selected" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleService(service.id)}
                      disabled={saveMutation.isPending}
                    />
                    {selected && <Check size={14} aria-hidden="true" />}
                    <span>{getDivisionLabel(service.name)}</span>
                  </label>
                );
              })}
            </div>
          )}

          {fieldErrors.serviceIds && (
            <span className="form-error" role="alert">
              <AlertCircle size={14} aria-hidden="true" />
              <span>{fieldErrors.serviceIds}</span>
            </span>
          )}
        </div>

        <div className="form-field">
          <label htmlFor="event-description" className="form-label">
            Deskripsi / Catatan (opsional)
          </label>
          <textarea
            id="event-description"
            className="form-textarea"
            placeholder="Lokasi, catatan teknis, atau kebutuhan khusus acara"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            disabled={saveMutation.isPending}
          />
        </div>
      </form>
    </Modal>
  );
}
