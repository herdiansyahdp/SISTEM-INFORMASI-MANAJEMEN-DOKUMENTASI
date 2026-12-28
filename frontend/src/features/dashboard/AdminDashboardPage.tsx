import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Package,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { dashboardApi } from "./dashboard.api";
import { PageHeader } from "../../shared/components/PageHeader";
import { LoadingState } from "../../shared/components/LoadingState";
import { ErrorState } from "../../shared/components/ErrorState";
import { EmptyState } from "../../shared/components/EmptyState";
import { StatusBadge } from "../../shared/components/StatusBadge";
import { Alert } from "../../shared/components/Alert";
import { parseApiError } from "../../shared/api/errors";

export function AdminDashboardPage() {
  const query = useQuery({
    queryKey: ["dashboard", "admin"],
    queryFn: dashboardApi.getAdminDashboard,
  });

  const data = query.data;
  const membersByStatus = data?.membersByStatus ?? {
    BERTUGAS: 0,
    AKAN_BERTUGAS: 0,
    KOSONG: 0,
  };
  const totalMembers =
    membersByStatus.BERTUGAS +
    membersByStatus.AKAN_BERTUGAS +
    membersByStatus.KOSONG;

  const pct = (value: number) =>
    totalMembers > 0 ? `${(value / totalMembers) * 100}%` : "0%";

  return (
    <section>
      <PageHeader
        caption="Ringkasan Operasional"
        title="Dashboard Admin"
        description="Pantau kegiatan yang berjalan/mendatang, ketersediaan anggota, dan indikasi stok peralatan."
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

      {query.isPending && <LoadingState message="Memuat ringkasan admin..." />}

      {query.isError && (
        <div className="card">
          <ErrorState
            message={parseApiError(query.error).message}
            onRetry={() => query.refetch()}
          />
        </div>
      )}

      {data && (
        <>
          {/* Kartu KPI dapat diklik (temuan UT-01 & TS-01) */}
          <div className="kpi-grid">
            <Link to="/admin/events" className="kpi-card kpi-card-clickable">
              <div className="kpi-card-top">
                <span className="kpi-label">Kegiatan Belum Selesai</span>
                <span className="kpi-icon" aria-hidden="true">
                  <CalendarDays size={18} />
                </span>
              </div>
              <span className="kpi-value">{data.upcomingEventsCount}</span>
              <span className="kpi-action-hint">
                <span>Kelola kegiatan</span>
                <ArrowRight size={14} aria-hidden="true" />
              </span>
            </Link>

            <Link
              to="/admin/assignments"
              className="kpi-card kpi-card-clickable"
            >
              <div className="kpi-card-top">
                <span className="kpi-label">Penugasan Aktif</span>
                <span className="kpi-icon kpi-icon-success" aria-hidden="true">
                  <ClipboardList size={18} />
                </span>
              </div>
              <span className="kpi-value">{data.activeAssignmentsCount}</span>
              <span className="kpi-action-hint">
                <span>Lihat penugasan</span>
                <ArrowRight size={14} aria-hidden="true" />
              </span>
            </Link>

            <Link to="/admin/members" className="kpi-card kpi-card-clickable">
              <div className="kpi-card-top">
                <span className="kpi-label">Anggota Tersedia</span>
                <span className="kpi-icon kpi-icon-success" aria-hidden="true">
                  <Users size={18} />
                </span>
              </div>
              <span className="kpi-value">{membersByStatus.KOSONG}</span>
              <span className="kpi-action-hint">
                <span>Dari {totalMembers} anggota</span>
                <ArrowRight size={14} aria-hidden="true" />
              </span>
            </Link>

            <Link
              to="/admin/equipment"
              className={[
                "kpi-card kpi-card-clickable",
                data.lowStockEquipment.length > 0 ? "kpi-card-warning" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <div className="kpi-card-top">
                <span className="kpi-label">Stok Peralatan Menipis</span>
                <span
                  className={[
                    "kpi-icon",
                    data.lowStockEquipment.length > 0
                      ? "kpi-icon-warning"
                      : "kpi-icon-success",
                  ].join(" ")}
                  aria-hidden="true"
                >
                  {data.lowStockEquipment.length > 0 ? (
                    <AlertTriangle size={18} />
                  ) : (
                    <Package size={18} />
                  )}
                </span>
              </div>
              <span className="kpi-value">{data.lowStockEquipment.length}</span>
              <span className="kpi-action-hint">
                <span>
                  {data.lowStockEquipment.length > 0
                    ? "Perlu perhatian stok"
                    : "Stok terpantau aman"}
                </span>
                <ArrowRight size={14} aria-hidden="true" />
              </span>
            </Link>
          </div>

          <div className="dashboard-grid">
            {/* Ketersediaan Anggota */}
            <div className="card">
              <div className="section-header">
                <div>
                  <h2 className="section-title">Ketersediaan Anggota</h2>
                  <p className="meta-text">
                    Dihitung dari jadwal kegiatan saat ini ({totalMembers}{" "}
                    anggota)
                  </p>
                </div>
                <Link to="/admin/members" className="btn btn-ghost btn-sm">
                  Detail
                </Link>
              </div>

              <div
                className="status-bar-track"
                role="img"
                aria-label={`Bertugas ${membersByStatus.BERTUGAS}, Akan Bertugas ${membersByStatus.AKAN_BERTUGAS}, Tersedia ${membersByStatus.KOSONG}`}
              >
                <div
                  className="status-bar-segment status-bar-bertugas"
                  style={{ width: pct(membersByStatus.BERTUGAS) }}
                />
                <div
                  className="status-bar-segment status-bar-akan"
                  style={{ width: pct(membersByStatus.AKAN_BERTUGAS) }}
                />
                <div
                  className="status-bar-segment status-bar-kosong"
                  style={{ width: pct(membersByStatus.KOSONG) }}
                />
              </div>

              <ul className="status-legend-list">
                <li className="status-legend-item">
                  <StatusBadge
                    variant="warning"
                    icon={<Clock size={12} aria-hidden="true" />}
                  >
                    Bertugas
                  </StatusBadge>
                  <span className="status-legend-count">
                    {membersByStatus.BERTUGAS}
                  </span>
                </li>
                <li className="status-legend-item">
                  <StatusBadge
                    variant="cream"
                    icon={<CalendarDays size={12} aria-hidden="true" />}
                  >
                    Akan Bertugas
                  </StatusBadge>
                  <span className="status-legend-count">
                    {membersByStatus.AKAN_BERTUGAS}
                  </span>
                </li>
                <li className="status-legend-item">
                  <StatusBadge
                    variant="success"
                    icon={<CheckCircle2 size={12} aria-hidden="true" />}
                  >
                    Tersedia
                  </StatusBadge>
                  <span className="status-legend-count">
                    {membersByStatus.KOSONG}
                  </span>
                </li>
              </ul>
            </div>

            {/* Aksi Cepat */}
            <div className="card">
              <div className="section-header">
                <div>
                  <h2 className="section-title">Aksi Cepat</h2>
                  <p className="meta-text">
                    Pintasan menuju pengelolaan operasional P0
                  </p>
                </div>
              </div>

              <div className="quick-actions-grid">
                <Link to="/admin/assignments" className="quick-action-link">
                  <span className="quick-action-icon" aria-hidden="true">
                    <ClipboardList size={16} />
                  </span>
                  <span>Kelola Penugasan</span>
                </Link>

                <Link to="/admin/accounts" className="quick-action-link">
                  <span className="quick-action-icon" aria-hidden="true">
                    <ShieldCheck size={16} />
                  </span>
                  <span>Kelola Akun</span>
                </Link>

                <Link to="/admin/events" className="quick-action-link">
                  <span className="quick-action-icon" aria-hidden="true">
                    <CalendarDays size={16} />
                  </span>
                  <span>Kelola Kegiatan</span>
                </Link>

                <Link to="/admin/members" className="quick-action-link">
                  <span className="quick-action-icon" aria-hidden="true">
                    <Users size={16} />
                  </span>
                  <span>Data Anggota</span>
                </Link>

                <Link to="/admin/equipment" className="quick-action-link">
                  <span className="quick-action-icon" aria-hidden="true">
                    <Package size={16} />
                  </span>
                  <span>Inventaris Alat</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Indikasi Stok Peralatan Menipis */}
          <div className="card" style={{ marginTop: 20 }}>
            <div className="section-header">
              <div>
                <h2 className="section-title">Indikasi Stok Peralatan</h2>
                <p className="meta-text">
                  Peralatan dengan sisa puncak alokasi &le; 1 unit
                </p>
              </div>
              <Link to="/admin/equipment" className="btn btn-ghost btn-sm">
                Semua Peralatan
              </Link>
            </div>

            {data.lowStockEquipment.length === 0 ? (
              <EmptyState
                title="Tidak ada indikasi stok menipis"
                description="Semua peralatan memiliki sisa lebih dari 1 unit pada puncak penggunaan jadwal mendatang."
              />
            ) : (
              <>
                <Alert variant="info" className="shell-banner">
                  Nilai tersedia dihitung dari puncak pemakaian bersamaan saat
                  ini. Ketersediaan pada tanggal tertentu tetap divalidasi oleh
                  backend saat alokasi.
                </Alert>

                <ul className="compact-list">
                  {data.lowStockEquipment.map((item) => (
                    <li key={item.id} className="compact-list-item">
                      <div style={{ minWidth: 0 }}>
                        <strong className="cell-primary">{item.name}</strong>
                        <span className="cell-secondary">
                          Total: {item.totalQuantity} · Puncak teralokasi:{" "}
                          {item.peakAllocated}
                        </span>
                      </div>

                      <StatusBadge
                        variant={
                          item.availableQuantity === 0 ? "danger" : "warning"
                        }
                        icon={<AlertTriangle size={12} aria-hidden="true" />}
                      >
                        Sisa {item.availableQuantity} unit
                      </StatusBadge>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
