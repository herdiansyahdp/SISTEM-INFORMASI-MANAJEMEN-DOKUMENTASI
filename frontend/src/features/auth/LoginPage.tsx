import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { CalendarCheck2, Camera, ShieldCheck, Users } from "lucide-react";
import { useAuth } from "../../app/providers/AuthProvider";
import { Alert } from "../../shared/components/Alert";
import { FormField } from "../../shared/components/FormField";
import { getFieldErrors, parseApiError } from "../../shared/api/errors";
import {
  getDefaultRouteForRole,
  getUtf8ByteLength,
} from "../../shared/utils/auth";

export function LoginPage() {
  const { status, user, login, sessionNotice, clearSessionNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (status === "authenticated" && user) {
    const target = user.mustChangePassword
      ? "/change-password"
      : getDefaultRouteForRole(user.role);
    return <Navigate to={target} replace />;
  }

  const fromPath = (location.state as { from?: { pathname?: string } } | null)
    ?.from?.pathname;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    setFieldErrors({});
    clearSessionNotice();

    const trimmedIdentifier = identifier.trim();
    const localErrors: Record<string, string> = {};

    if (!trimmedIdentifier) {
      localErrors.identifier = "Username atau email wajib diisi.";
    } else if (trimmedIdentifier.length > 191) {
      localErrors.identifier = "Username atau email maksimal 191 karakter.";
    }

    if (!password) {
      localErrors.password = "Password wajib diisi.";
    } else if (getUtf8ByteLength(password) > 72) {
      localErrors.password = "Password melebihi batas 72 byte UTF-8.";
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setIsSubmitting(true);

    try {
      const loggedInUser = await login({
        identifier: trimmedIdentifier,
        password,
      });

      if (loggedInUser.mustChangePassword) {
        navigate("/change-password", { replace: true });
        return;
      }

      const defaultRoute = getDefaultRouteForRole(loggedInUser.role);
      const isAllowedFrom =
        fromPath &&
        fromPath !== "/login" &&
        fromPath !== "/403" &&
        (loggedInUser.role === "ADMIN"
          ? fromPath.startsWith("/admin") ||
            fromPath === "/profile" ||
            fromPath === "/change-password"
          : !fromPath.startsWith("/admin"));

      navigate(isAllowedFrom ? fromPath : defaultRoute, { replace: true });
    } catch (rawError) {
      const error = parseApiError(rawError);
      const mappedFields = getFieldErrors(error);

      if (Object.keys(mappedFields).length > 0) {
        setFieldErrors(mappedFields);
      }

      if (error.code === "INVALID_CREDENTIALS") {
        setFormError("Username/email atau password salah.");
      } else if (error.code === "ACCOUNT_INACTIVE") {
        setFormError(
          "Akun kamu sedang dinonaktifkan. Hubungi Administrator untuk mengaktifkan kembali.",
        );
      } else {
        setFormError(error.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-brand-panel" aria-label="Informasi SIMDOK">
        <div>
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <Camera size={22} strokeWidth={2.2} />
            </span>
            <span>
              <span className="brand-title">SIMDOK</span>
              <span className="brand-subtitle">
                Sistem Informasi Manajemen Dokumentasi
              </span>
            </span>
          </div>

          <div className="auth-brand-headline">
            <span className="auth-brand-eyebrow">
              Operasional Tim Dokumentasi
            </span>
            <h1>Satu ruang terpadu untuk jadwal, kru, dan peralatan.</h1>
            <p>
              Kelola kegiatan dokumentasi tanpa bentrok jadwal, pantau penugasan
              anggota, dan pastikan alokasi peralatan tetap sesuai stok.
            </p>
          </div>

          <ul className="auth-feature-list">
            <li className="auth-feature-item">
              <span className="auth-feature-icon" aria-hidden="true">
                <CalendarCheck2 size={18} />
              </span>
              <span>Penjadwalan kegiatan & deteksi bentrok otomatis</span>
            </li>
            <li className="auth-feature-item">
              <span className="auth-feature-icon" aria-hidden="true">
                <Users size={18} />
              </span>
              <span>Penugasan sederhana & ketersediaan kru real-time</span>
            </li>
            <li className="auth-feature-item">
              <span className="auth-feature-icon" aria-hidden="true">
                <ShieldCheck size={18} />
              </span>
              <span>Akses terpisah untuk Administrator dan Anggota</span>
            </li>
          </ul>
        </div>

        <p className="auth-brand-footer">
          SIMDOK · Tim Dokumentasi Multimedia
        </p>
      </section>

      <main className="auth-form-panel">
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <span className="brand-mark" aria-hidden="true">
              <Camera size={20} strokeWidth={2.2} />
            </span>
            <div>
              <strong style={{ display: "block", fontSize: 16 }}>SIMDOK</strong>
              <span className="meta-text">Manajemen Dokumentasi</span>
            </div>
          </div>

          <div className="auth-card-header">
            <h2>Masuk ke SIMDOK</h2>
            <p>Gunakan username atau email yang diberikan Administrator.</p>
          </div>

          <form onSubmit={handleSubmit} className="form-stack" noValidate>
            {sessionNotice && (
              <Alert variant="warning" title="Sesi berakhir">
                {sessionNotice}
              </Alert>
            )}

            {formError && (
              <Alert variant="danger" title="Login gagal">
                {formError}
              </Alert>
            )}

            <FormField
              id="login-identifier"
              label="Username atau Email"
              placeholder="Contoh: admin atau nama@domain.com"
              autoComplete="username"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              error={fieldErrors.identifier}
              required
              disabled={isSubmitting}
            />

            <FormField
              id="login-password"
              type="password"
              label="Password"
              placeholder="Masukkan password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={fieldErrors.password}
              enablePasswordToggle
              required
              disabled={isSubmitting}
            />

            <button
              type="submit"
              className="btn btn-primary btn-full"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Memproses..." : "Masuk"}
            </button>
          </form>

          <p className="auth-card-footnote">
            Tidak ada registrasi publik. Hubungi Administrator bila kamu belum
            memiliki akun atau perlu reset password.
          </p>
        </div>
      </main>
    </div>
  );
}
