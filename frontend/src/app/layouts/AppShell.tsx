import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import {
  Camera,
  KeyRound,
  LogOut,
  Menu,
  UserCircle2,
  X,
} from "lucide-react";
import { useAuth } from "../providers/AuthProvider";
import { Alert } from "../../shared/components/Alert";
import { getInitials, getRoleLabel } from "../../shared/utils/auth";

export interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
}

interface AppShellProps {
  workspaceTitle: string;
  sectionLabel: string;
  homeTo: string;
  navItems: NavItem[];
  mobileBottomNav?: NavItem[];
}

export function AppShell({
  workspaceTitle,
  sectionLabel,
  homeTo,
  navItems,
  mobileBottomNav,
}: AppShellProps) {
  const { user, logout, endLocalSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [openForPathname, setOpenForPathname] = useState<string | null>(null);
  const drawerOpen = openForPathname === location.pathname;
  const closeDrawer = () => setOpenForPathname(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  // Tutup drawer mobile dengan tombol Escape
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenForPathname(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const mustChangePassword = Boolean(user?.mustChangePassword);

  const visibleNavItems: NavItem[] = mustChangePassword
    ? [
        {
          to: "/change-password",
          label: "Ganti Password",
          icon: <KeyRound size={18} aria-hidden="true" />,
        },
        {
          to: "/profile",
          label: "Profil Saya",
          icon: <UserCircle2 size={18} aria-hidden="true" />,
        },
      ]
    : navItems;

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
      closeDrawer();
    }
  };

  const handleForceLocalLogout = () => {
    setLogoutError(null);
    endLocalSession(
      "Sesi lokal telah diakhiri. Status pencabutan token di server belum terkonfirmasi.",
    );
    navigate("/login", { replace: true });
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${drawerOpen ? "open" : ""}`}
        onClick={closeDrawer}
        aria-hidden="true"
      />

      <aside
        className={`sidebar ${drawerOpen ? "open" : ""}`}
        aria-label="Navigasi utama"
      >
        <div className="sidebar-header">
          <Link
            to={mustChangePassword ? "/change-password" : homeTo}
            className="brand"
          >
            <span className="brand-mark" aria-hidden="true">
              <Camera size={20} strokeWidth={2.2} />
            </span>
            <span>
              <span className="brand-title">SIMDOK</span>
              <span className="brand-subtitle">Manajemen Dokumentasi</span>
            </span>
          </Link>

          <button
            type="button"
            className="sidebar-close-btn"
            onClick={closeDrawer}
            aria-label="Tutup menu navigasi"
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-section-label">
          {mustChangePassword ? "Tindakan Wajib" : sectionLabel}
        </div>

        <nav className="sidebar-nav">
          {visibleNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                isActive ? "nav-link active" : "nav-link"
              }
            >
              <span className="nav-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          {user && (
            <Link to="/profile" className="sidebar-user">
              <span className="user-avatar" aria-hidden="true">
                {getInitials(user.name)}
              </span>
              <span className="user-meta">
                <span className="user-name">{user.name}</span>
                <span className="user-role">{getRoleLabel(user.role)}</span>
              </span>
            </Link>
          )}

          <button
            type="button"
            className="sidebar-logout-btn"
            onClick={handleLogout}
            disabled={isLoggingOut}
          >
            <LogOut size={16} aria-hidden="true" />
            <span>{isLoggingOut ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>
      </aside>

      <div
        className={`main-area ${
          mobileBottomNav && !mustChangePassword ? "has-bottom-nav" : ""
        }`}
      >
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setOpenForPathname(location.pathname)}
              aria-label="Buka menu navigasi"
              aria-expanded={drawerOpen}
            >
              <Menu size={22} />
            </button>

            <div style={{ minWidth: 0 }}>
              <span className="topbar-caption">
                Sistem Informasi Manajemen Dokumentasi
              </span>
              <span className="topbar-title">{workspaceTitle}</span>
            </div>
          </div>

          <div className="topbar-actions">
            {user && (
              <span className="badge badge-cream">
                {getRoleLabel(user.role)}
              </span>
            )}
            <Link
              to="/profile"
              className="btn btn-ghost btn-sm"
              style={{ minHeight: 36 }}
            >
              <UserCircle2 size={16} aria-hidden="true" />
              <span>Profil</span>
            </Link>
          </div>
        </header>

        <main className="page-content">
          {logoutError && (
            <Alert
              variant="warning"
              title="Logout server belum terkonfirmasi"
              className="shell-banner"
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

          {mustChangePassword && (
            <Alert
              variant="info"
              title="Wajib Ganti Password"
              className="shell-banner"
            >
              Demi keamanan akun, ganti password awal kamu terlebih dahulu
              sebelum mengakses fitur lain.
            </Alert>
          )}

          <Outlet />
        </main>

        <footer className="app-footer">
          SIMDOK · Sistem Informasi Manajemen Dokumentasi
        </footer>

        {mobileBottomNav && !mustChangePassword && (
          <nav
            className="bottom-nav"
            aria-label="Navigasi bawah"
          >
            {mobileBottomNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  isActive ? "bottom-nav-link active" : "bottom-nav-link"
                }
              >
                <span aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
