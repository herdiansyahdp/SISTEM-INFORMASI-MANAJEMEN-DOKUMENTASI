import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../providers/AuthProvider";

const ALLOWED_PATHS_WHEN_MUST_CHANGE = new Set([
  "/change-password",
  "/profile",
]);

/**
 * Ketika mustChangePassword aktif, prioritaskan halaman ganti password
 * (profil tetap bisa diakses sesuai FRONTEND_GUIDE.md §3).
 */
export function RequirePasswordChange() {
  const { user } = useAuth();
  const location = useLocation();

  if (
    user?.mustChangePassword &&
    !ALLOWED_PATHS_WHEN_MUST_CHANGE.has(location.pathname)
  ) {
    return <Navigate to="/change-password" replace />;
  }

  return <Outlet />;
}
