import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  ChevronRight,
  Clock,
  RefreshCw,
  Tag,
} from "lucide-react";
import { dashboardApi } from "./dashboard.api";
import { PageHeader } from "../../shared/components/PageHeader";
import { LoadingState } from "../../shared/components/LoadingState";
import { ErrorState } from "../../shared/components/ErrorState";
import { EmptyState } from "../../shared/components/EmptyState";
import { StatusBadge } from "../../shared/components/StatusBadge";
import { Modal } from "../../shared/components/Modal";
import { Alert } from "../../shared/components/Alert";
import { parseApiError } from "../../shared/api/errors";
import { formatDateTimeWIB } from "../../shared/utils/date";
import {
  getDivisionLabel,
  getEventSchedulePhase,
} from "../../shared/utils/domain";
import type { MemberDashboardAssignment } from "../../shared/types/api";

interface MemberDashboardPageProps {
  mode: "dashboard" | "tasks";
}

export function MemberDashboardPage({ mode }: MemberDashboardPageProps) {
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const query = useQuery({
    queryKey: ["dashboard", "me"],
    queryFn: dashboardApi.getMemberDashboard,
  });

  const upcoming = query.data?.upcomingAssignments ?? [];
  const active = query.data?.activeAssignments ?? [];
  const activeIds = new Set(active.map((item) => item.id));

  // Detail selalu diambil dari hasil /dashboard/me, bukan GET /assignments/{id}
  const selectedAssignment: MemberDashboardAssignment | null =
    selectedId !== null
      ? upcoming.find((item) => item.id === selectedId) ?? null
      : null;

  const isDashboard = mode === "dashboard";

  return (
    <section>
      <PageHeader
        caption={isDashboard ? "Ringkasan Pribadi" : "Penugasan Saya"}
        title={isDashboard ? "Dashboard Anggota" : "Tugas Saya"}
        description={
          isDashboard
            ? "Jadwal kegiatan yang sedang berlangsung maupun akan datang untuk akun kamu."
            : "Daftar penugasan aktif dan mendatang yang terhubung dengan akun kamu."
        }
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
            <div
              className="kpi-grid"
              style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}
            >
              <div className="kpi-card card-accent">
                <div className="kpi-card-top">
                  <span className="kpi-label">Sedang Berlangsung</span>
                  <span className="kpi-icon kpi-icon-success" aria-hidden="true">
                    <Clock size={18} />
                  </span>
                </div>
                <span className="kpi-value">{active.length}</span>
                <span className="meta-text">
                  Kegiatan aktif pada rentang waktu saat ini
                </span>
              </div>

              <div className="kpi-card">
                <div className="kpi-card-top">
                  <span className="kpi-label">Total Jadwal Relevan</span>
                  <span className="kpi-icon" aria-hidden="true">
                    <CalendarDays size={18} />
                  </span>
                </div>
                <span className="kpi-value">{upcoming.length}</span>
                <span className="meta-text">
                  Termasuk kegiatan berlangsung &amp; mendatang
                </span>
              </div>
            </div>
          )}

          <div className="card">
            <div className="section-header">
              <div>
                <h2 className="section-title">
                  {isDashboard ? "Agenda Tugas Terdekat" : "Semua Tugas Aktif & Mendatang"}
                </h2>
                <p className="meta-text">
                  Klik kartu tugas untuk melihat rincian jadwal kegiatan
                </p>
              </div>
              <span className="badge badge-cream">{upcoming.length} tugas</span>
            </div>

            {upcoming.length === 0 ? (
              <EmptyState
                title="Belum ada jadwal tugas"
                description="Saat Administrator menugaskan kamu pada sebuah kegiatan, jadwalnya akan muncul di sini."
              />
            ) : (
              <div className="task-list-grid">
                {upcoming.map((item) => {
                  const phase = getEventSchedulePhase(item.event);
                  const isActiveNow =
                    activeIds.has(item.id) || phase === "berlangsung";

                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`task-card ${
                        isActiveNow ? "task-card-active" : ""
                      }`}
                      onClick={() => setSelectedId(item.id)}
                    >
                      <div className="task-card-top">
                        <StatusBadge
                          variant={isActiveNow ? "success" : "cream"}
                          icon={
                            isActiveNow ? (
                              <Clock size={12} aria-hidden="true" />
                            ) : (
                              <CalendarDays size={12} aria-hidden="true" />
                            )
                          }
                        >
                          {isActiveNow ? "Sedang Berlangsung" : "Mendatang"}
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
                          Selesai: {formatDateTimeWIB(item.event.endTime)}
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

          <Modal
            open={selectedAssignment !== null}
            title={selectedAssignment?.event.name ?? "Detail Tugas"}
            description="Informasi penugasan pribadi berdasarkan jadwal kegiatan."
            onClose={() => setSelectedId(null)}
            footer={
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setSelectedId(null)}
              >
                Tutup
              </button>
            }
          >
            {selectedAssignment && (
              <div className="form-stack">
                <div>
                  <StatusBadge
                    variant={
                      activeIds.has(selectedAssignment.id) ||
                      getEventSchedulePhase(selectedAssignment.event) ===
                        "berlangsung"
                        ? "success"
                        : "cream"
                    }
                    icon={<Clock size={12} aria-hidden="true" />}
                  >
                    {activeIds.has(selectedAssignment.id) ||
                    getEventSchedulePhase(selectedAssignment.event) ===
                      "berlangsung"
                      ? "Sedang Berlangsung"
                      : "Mendatang"}
                  </StatusBadge>
                </div>

                <dl className="info-grid" style={{ marginTop: 0, marginBottom: 0 }}>
                  <div>
                    <dt className="info-item-label">Waktu Mulai</dt>
                    <dd className="info-item-value" style={{ margin: 0 }}>
                      {formatDateTimeWIB(selectedAssignment.event.startTime)}
                    </dd>
                  </div>
                  <div>
                    <dt className="info-item-label">Waktu Selesai</dt>
                    <dd className="info-item-value" style={{ margin: 0 }}>
                      {formatDateTimeWIB(selectedAssignment.event.endTime)}
                    </dd>
                  </div>
                  <div>
                    <dt className="info-item-label">ID Penugasan</dt>
                    <dd className="info-item-value" style={{ margin: 0 }}>
                      #{selectedAssignment.id}
                    </dd>
                  </div>
                  {selectedAssignment.eventTask?.service && (
                    <div>
                      <dt className="info-item-label">Layanan</dt>
                      <dd className="info-item-value" style={{ margin: 0 }}>
                        {getDivisionLabel(
                          selectedAssignment.eventTask.service.name,
                        )}
                      </dd>
                    </div>
                  )}
                </dl>

                {selectedAssignment.eventTask?.roleNote && (
                  <Alert variant="info" title="Catatan Peran">
                    {selectedAssignment.eventTask.roleNote}
                  </Alert>
                )}
              </div>
            )}
          </Modal>
        </>
      )}
    </section>
  );
}
