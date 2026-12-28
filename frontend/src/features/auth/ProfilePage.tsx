import { useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  CheckCircle2,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../../app/providers/AuthProvider";
import { Alert } from "../../shared/components/Alert";
import { PageHeader } from "../../shared/components/PageHeader";
import { StatusBadge } from "../../shared/components/StatusBadge";
import { parseApiError } from "../../shared/api/errors";
import { getInitials, getRoleLabel } from "../../shared/utils/auth";

export function ProfilePage() {
  const { user, refreshProfile, logout, endLocalSession } = useAuth();
  const navigate = useNavigate();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  if (!user) return null;

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setRefreshMessage(null);
    setRefreshError(null);

    try {
      await refreshProfile();
      setRefreshMessage("Data profil berhasil diperbarui dari server.");
    } catch (rawError) {
      setRefreshError(parseApiError(rawError).message);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    setLogoutError(null);

    const result = await logout();
    setIsLoggingOut(false);

    if (result.ok) {
      navigate("/login", { replace: true });
    } else {
      setLogoutError(
        result.errorMessage ??
          "Pencabutan token di server belum dapat dikonfirmasi.",
      );
    }
  };

  const handleForceLocalLogout = () => {
    endLocalSession(
      "Sesi lokal telah diakhiri. Status pencabutan token di server belum terkonfirmasi.",
    );
    navigate("/login", { replace: true });
  };

  return (
    <section className="narrow-page">
      <PageHeader
        caption="Akun Pengguna"
        title="Profil Saya"
        description="Informasi akun yang terautentikasi pada sesi saat ini."
        actions={
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>{isRefreshing ? "Memuat..." : "Muat Ulang"}</span>
          </button>
        }
      />

      <div className="form-stack">
        {refreshMessage && (
          <Alert variant="success" title="Profil diperbarui">
            {refreshMessage}
          </Alert>
        )}

        {refreshError && (
          <Alert variant="danger" title="Gagal memperbarui profil">
            {refreshError}
          </Alert>
        )}

        {logoutError && (
          <Alert
            variant="warning"
            title="Logout server belum terkonfirmasi"
            actions={
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                >
                  Coba Logout Lagi
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleForceLocalLogout}
                >
                  Akhiri Sesi Lokal
                </button>
              </>
            }
          >
            {logoutError}
          </Alert>
        )}

        <div className="card card-accent">
          <div className="profile-header">
            <span className="profile-avatar-lg" aria-hidden="true">
              {getInitials(user.name)}
            </span>
            <div style={{ minWidth: 0 }}>
              <h2 className="section-title">{user.name}</h2>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  marginTop: 6,
                }}
              >
                <StatusBadge
                  variant={user.role === "ADMIN" ? "gold" : "cream"}
                  icon={<ShieldCheck size={13} aria-hidden="true" />}
                >
                  {getRoleLabel(user.role)}
                </StatusBadge>

                {user.mustChangePassword ? (
                  <StatusBadge
                    variant="warning"
                    icon={<ShieldAlert size={13} aria-hidden="true" />}
                  >
                    Wajib Ganti Password
                  </StatusBadge>
                ) : (
                  <StatusBadge
                    variant="success"
                    icon={<CheckCircle2 size={13} aria-hidden="true" />}
                  >
                    Sesi Aktif
                  </StatusBadge>
                )}
              </div>
            </div>
          </div>

          <dl className="info-grid" style={{ marginBottom: 0 }}>
            <div>
              <dt className="info-item-label">Username</dt>
              <dd className="info-item-value" style={{ margin: 0 }}>
                {user.username}
              </dd>
            </div>
            <div>
              <dt className="info-item-label">Email</dt>
              <dd className="info-item-value" style={{ margin: 0 }}>
                {user.email}
              </dd>
            </div>
            <div>
              <dt className="info-item-label">Role</dt>
              <dd className="info-item-value" style={{ margin: 0 }}>
                {user.role}
              </dd>
            </div>
            <div>
              <dt className="info-item-label">ID Anggota Terhubung</dt>
              <dd className="info-item-value" style={{ margin: 0 }}>
                {user.memberId !== null ? `#${user.memberId}` : "Tidak terhubung"}
              </dd>
            </div>
          </dl>

          <div className="profile-actions">
            <Link to="/change-password" className="btn btn-primary">
              <KeyRound size={16} aria-hidden="true" />
              <span>Ganti Password</span>
            </Link>

            <button
              type="button"
              className="btn btn-danger-outline"
              onClick={handleLogout}
              disabled={isLoggingOut}
            >
              <LogOut size={16} aria-hidden="true" />
              <span>{isLoggingOut ? "Keluar..." : "Keluar"}</span>
            </button>
          </div>
        </div>

        <Alert variant="info" title="Catatan keamanan sesi">
          Token autentikasi disimpan hanya di memori browser selama tab ini
          terbuka. Jika halaman dimuat ulang, silakan login kembali.
        </Alert>
      </div>
    </section>
  );
}
