import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  ChevronRight,
  Clock,
  Copy,
  RefreshCw,
  Search,
  Tag,
} from "lucide-react";
import { dashboardApi } from "./dashboard.api";
import { useToast } from "../../app/providers/ToastProvider";
import { PageHeader } from "../../shared/components/PageHeader";
import { LoadingState } from "../../shared/components/LoadingState";
import { ErrorState } from "../../shared/components/ErrorState";
import { EmptyState } from "../../shared/components/EmptyState";
import { StatusBadge } from "../../shared/components/StatusBadge";
import { Modal } from "../../shared/components/Modal";
import { Alert } from "../../shared/components/Alert";
import { parseApiError } from "../../shared/api/errors";
import {
  formatDateTimeWIB,
  formatDuration,
} from "../../shared/utils/date";
import {
  getDivisionLabel,
  getEventSchedulePhase,
} from "../../shared/utils/domain";
import type { MemberDashboardAssignment } from "../../shared/types/api";

type FilterTab = "semua" | "berlangsung" | "mendatang";

interface MemberDashboardPageProps {
  mode: "dashboard" | "tasks";
}

function isAssignmentRunning(
  item: MemberDashboardAssignment,
  activeIds: Set<number>,
): boolean {
  return (
    activeIds.has(item.id) ||
    getEventSchedulePhase(item.event) === "berlangsung"
  );
}

export function MemberDashboardPage({ mode }: MemberDashboardPageProps) {
  const { showToast } = useToast();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>("semua");
  const [searchQuery, setSearchQuery] = useState("");

  const query = useQuery({
    queryKey: ["dashboard", "me"],
    queryFn: dashboardApi.getMemberDashboard,
  });

  const upcoming = useMemo(
    () => query.data?.upcomingAssignments ?? [],
    [query.data],
  );
  const active = useMemo(
    () => query.data?.activeAssignments ?? [],
    [query.data],
  );
  const activeIds = useMemo(
    () => new Set(active.map((item) => item.id)),
    [active],
  );

  const activeCount = upcoming.filter((item) =>
    isAssignmentRunning(item, activeIds),
  ).length;
  const upcomingOnlyCount = Math.max(0, upcoming.length - activeCount);

  const filteredItems = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return upcoming.filter((item) => {
      const running = isAssignmentRunning(item, activeIds);
      if (activeTab === "berlangsung" && !running) return false;
      if (activeTab === "mendatang" && running) return false;
      if (!keyword) return true;
      return item.event.name.toLowerCase().includes(keyword);
    });
  }, [upcoming, activeIds, activeTab, searchQuery]);

  // Detail selalu berasal dari response /dashboard/me, bukan GET /assignments/{id}
  const selectedAssignment: MemberDashboardAssignment | null = useMemo(() => {
    if (selectedId !== null) {
      const found = filteredItems.find((item) => item.id === selectedId);
      if (found) return found;
    }
    return filteredItems[0] ?? null;
  }, [filteredItems, selectedId]);

  const handleSelectCard = (id: number) => {
    setSelectedId(id);
    if (window.matchMedia("(max-width: 960px)").matches) {
      setMobileDetailOpen(true);
    }
  };

  const handleCopySchedule = async (item: MemberDashboardAssignment) => {
    const lines = [
      item.event.name,
      `Mulai: ${formatDateTimeWIB(item.event.startTime)}`,
      `Selesai: ${formatDateTimeWIB(item.event.endTime)}`,
      `Durasi: ${formatDuration(item.event.startTime, item.event.endTime)}`,
    ];
    if (item.eventTask?.service) {
      lines.push(`Layanan: ${getDivisionLabel(item.eventTask.service.name)}`);
    }
    if (item.eventTask?.roleNote) {
      lines.push(`Catatan: ${item.eventTask.roleNote}`);
    }

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      showToast("Ringkasan jadwal disalin.");
    } catch {
      showToast("Gagal menyalin jadwal ke clipboard.", "danger");
    }
  };

  const renderDetailContent = (item: MemberDashboardAssignment) => {
    const running = isAssignmentRunning(item, activeIds);
    return (
      <div className="form-stack">
        <div className="task-card-top">
          <StatusBadge
            variant={running ? "success" : "cream"}
            icon={
              running ? (
                <Clock size={12} aria-hidden="true" />
              ) : (
                <CalendarDays size={12} aria-hidden="true" />
              )
            }
          >
            {running ? "Sedang Berlangsung" : "Mendatang"}
          </StatusBadge>

          {item.eventTask?.service && (
            <StatusBadge
              variant="neutral"
              icon={<Tag size={12} aria-hidden="true" />}
            >
              {getDivisionLabel(item.eventTask.service.name)}
            </StatusBadge>
          )}
        </div>

        <dl className="info-grid" style={{ marginTop: 0, marginBottom: 0 }}>
          <div>
            <dt className="info-item-label">Waktu Mulai</dt>
            <dd className="info-item-value" style={{ margin: 0 }}>
              {formatDateTimeWIB(item.event.startTime)}
            </dd>
          </div>
          <div>
            <dt className="info-item-label">Waktu Selesai</dt>
            <dd className="info-item-value" style={{ margin: 0 }}>
              {formatDateTimeWIB(item.event.endTime)}
            </dd>
          </div>
          <div>
            <dt className="info-item-label">Durasi</dt>
            <dd className="info-item-value" style={{ margin: 0 }}>
              {formatDuration(item.event.startTime, item.event.endTime)}
            </dd>
          </div>
          <div>
            <dt className="info-item-label">ID Penugasan</dt>
            <dd className="info-item-value" style={{ margin: 0 }}>
              #{item.id}
            </dd>
          </div>
          <div>
            <dt className="info-item-label">Terakhir Diperbarui</dt>
            <dd className="info-item-value" style={{ margin: 0 }}>
              {formatDateTimeWIB(item.updatedAt)}
            </dd>
          </div>
          {item.eventTask?.service && (
            <div>
              <dt className="info-item-label">Layanan</dt>
              <dd className="info-item-value" style={{ margin: 0 }}>
                {getDivisionLabel(item.eventTask.service.name)}
              </dd>
            </div>
          )}
        </dl>

        {item.eventTask?.roleNote ? (
          <Alert variant="info" title="Catatan Peran">
            {item.eventTask.roleNote}
          </Alert>
        ) : (
          <Alert variant="info" title="Informasi Penugasan">
            Penugasan ini terhubung langsung ke jadwal kegiatan. Hubungi
            Administrator bila ada pertanyaan teknis atau lokasi.
          </Alert>
        )}

        <div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => handleCopySchedule(item)}
          >
            <Copy size={15} aria-hidden="true" />
            <span>Salin Jadwal</span>
          </button>
        </div>
      </div>
    );
  };

  const isDashboard = mode === "dashboard";

  return (
    <section>
      <PageHeader
        caption={isDashboard ? "Ringkasan Pribadi" : "Jadwal Penugasan"}
        title={isDashboard ? "Dashboard Anggota" : "Jadwal Saya"}
        description="Pantau penugasan pribadi yang sedang berlangsung maupun akan datang."
        actions={
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>{query.isFetching ? "Memuat..." : "Muat Ulang"}</span>
          </button>
        }
      />

      {query.isPending && <LoadingState message="Memuat jadwal tugas..." />}

      {query.isError && (
        <div className="card">
          <ErrorState
            message={parseApiError(query.error).message}
            onRetry={() => query.refetch()}
          />
        </div>
      )}

      {query.data && (
        <>
          {isDashboard && (
            <div className="kpi-grid kpi-grid-3">
              <button
                type="button"
                className={`kpi-card kpi-card-clickable kpi-button ${
                  activeTab === "berlangsung" ? "kpi-card-selected" : ""
                }`}
                onClick={() => setActiveTab("berlangsung")}
              >
                <div className="kpi-card-top">
                  <span className="kpi-label">Sedang Berlangsung</span>
                  <span className="kpi-icon kpi-icon-success" aria-hidden="true">
                    <Clock size={18} />
                  </span>
                </div>
                <span className="kpi-value">{activeCount}</span>
                <span className="meta-text">Saring tugas aktif saat ini</span>
              </button>

              <button
                type="button"
                className={`kpi-card kpi-card-clickable kpi-button ${
                  activeTab === "mendatang" ? "kpi-card-selected" : ""
                }`}
                onClick={() => setActiveTab("mendatang")}
              >
                <div className="kpi-card-top">
                  <span className="kpi-label">Akan Datang</span>
                  <span className="kpi-icon" aria-hidden="true">
                    <CalendarDays size={18} />
                  </span>
                </div>
                <span className="kpi-value">{upcomingOnlyCount}</span>
                <span className="meta-text">Saring jadwal mendatang</span>
              </button>

              <button
                type="button"
                className={`kpi-card kpi-card-clickable kpi-button ${
                  activeTab === "semua" ? "kpi-card-selected" : ""
                }`}
                onClick={() => setActiveTab("semua")}
              >
                <div className="kpi-card-top">
                  <span className="kpi-label">Total Jadwal Relevan</span>
                  <span className="kpi-icon kpi-icon-warning" aria-hidden="true">
                    <CalendarDays size={18} />
                  </span>
                </div>
                <span className="kpi-value">{upcoming.length}</span>
                <span className="meta-text">Tampilkan semua penugasan</span>
              </button>
            </div>
          )}

          <div className="member-workspace-grid">
            {/* Kolom kiri: filter tab, cari, dan daftar kartu */}
            <div className="card">
              <div className="member-toolbar">
                <div className="filter-tabs" role="tablist" aria-label="Filter jadwal">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "semua"}
                    className={`filter-tab ${activeTab === "semua" ? "active" : ""}`}
                    onClick={() => setActiveTab("semua")}
                  >
                    Semua ({upcoming.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "berlangsung"}
                    className={`filter-tab ${activeTab === "berlangsung" ? "active" : ""}`}
                    onClick={() => setActiveTab("berlangsung")}
                  >
                    Berlangsung ({activeCount})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "mendatang"}
                    className={`filter-tab ${activeTab === "mendatang" ? "active" : ""}`}
                    onClick={() => setActiveTab("mendatang")}
                  >
                    Mendatang ({upcomingOnlyCount})
                  </button>
                </div>

                <div className="search-field">
                  <Search size={16} className="search-icon" aria-hidden="true" />
                  <input
                    type="search"
                    className="form-input search-input"
                    placeholder="Cari nama kegiatan..."
                    aria-label="Cari nama kegiatan"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                  />
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <EmptyState
                  title={
                    upcoming.length === 0
                      ? "Belum Ada Jadwal"
                      : "Tidak ada jadwal yang cocok"
                  }
                  description={
                    upcoming.length === 0
                      ? "Saat Administrator menugaskan kamu pada kegiatan, jadwalnya muncul di sini."
                      : "Coba ganti tab filter atau kata kunci pencarian."
                  }
                  action={
                    upcoming.length > 0 ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setActiveTab("semua");
                          setSearchQuery("");
                        }}
                      >
                        Reset Filter
                      </button>
                    ) : undefined
                  }
                />
              ) : (
                <div className="member-task-stack">
                  {filteredItems.map((item) => {
                    const running = isAssignmentRunning(item, activeIds);
                    const isSelected = selectedAssignment?.id === item.id;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={isSelected}
                        className={[
                          "task-card",
                          running ? "task-card-active" : "",
                          isSelected ? "task-card-selected" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        onClick={() => handleSelectCard(item.id)}
                      >
                        <div className="task-card-top">
                          <StatusBadge
                            variant={running ? "success" : "cream"}
                            icon={
                              running ? (
                                <Clock size={12} aria-hidden="true" />
                              ) : (
                                <CalendarDays size={12} aria-hidden="true" />
                              )
                            }
                          >
                            {running ? "Sedang Berlangsung" : "Mendatang"}
                          </StatusBadge>

                          {item.eventTask?.service && (
                            <StatusBadge
                              variant="neutral"
                              icon={<Tag size={12} aria-hidden="true" />}
                            >
                              {getDivisionLabel(item.eventTask.service.name)}
                            </StatusBadge>
                          )}
                        </div>

                        <h3 className="task-card-title">{item.event.name}</h3>

                        <div className="task-card-meta">
                          <CalendarDays size={15} aria-hidden="true" />
                          <span>{formatDateTimeWIB(item.event.startTime)}</span>
                        </div>

                        <div className="task-card-meta">
                          <Clock size={15} aria-hidden="true" />
                          <span>
                            Selesai: {formatDateTimeWIB(item.event.endTime)} (
                            {formatDuration(item.event.startTime, item.event.endTime)})
                          </span>
                        </div>

                        <div className="task-card-footer">
                          <span>Lihat detail</span>
                          <ChevronRight size={14} aria-hidden="true" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Kolom kanan: panel detail web (adaptasi desktop SCR-07) */}
            <aside
              className="card card-accent member-detail-panel"
              aria-label="Detail penugasan terpilih"
            >
              {selectedAssignment ? (
                <>
                  <div className="section-header" style={{ marginBottom: 14 }}>
                    <div>
                      <span className="page-header-caption" style={{ marginBottom: 4 }}>
                        Detail Penugasan
                      </span>
                      <h2 className="section-title">
                        {selectedAssignment.event.name}
                      </h2>
                    </div>
                  </div>
                  {renderDetailContent(selectedAssignment)}
                </>
              ) : (
                <EmptyState
                  title="Pilih jadwal"
                  description="Pilih salah satu kartu di sebelah kiri untuk melihat rincian penugasan."
                />
              )}
            </aside>
          </div>

          {/* Modal detail khusus layar sempit (<= 960px) */}
          <Modal
            open={mobileDetailOpen && selectedAssignment !== null}
            title={selectedAssignment?.event.name ?? "Detail Penugasan"}
            description="Informasi penugasan pribadi berdasarkan jadwal kegiatan."
            onClose={() => setMobileDetailOpen(false)}
            footer={
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setMobileDetailOpen(false)}
              >
                Tutup
              </button>
            }
          >
            {selectedAssignment && renderDetailContent(selectedAssignment)}
          </Modal>
        </>
      )}
    </section>
  );
}
