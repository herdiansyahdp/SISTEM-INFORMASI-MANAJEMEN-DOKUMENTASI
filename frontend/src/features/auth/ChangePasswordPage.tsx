import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { KeyRound } from "lucide-react";
import { useAuth } from "../../app/providers/AuthProvider";
import { authApi } from "./auth.api";
import { Alert } from "../../shared/components/Alert";
import { FormField } from "../../shared/components/FormField";
import { PageHeader } from "../../shared/components/PageHeader";
import { getFieldErrors, parseApiError } from "../../shared/api/errors";
import {
  getDefaultRouteForRole,
  getUtf8ByteLength,
} from "../../shared/utils/auth";

export function ChangePasswordPage() {
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    setSuccessMessage(null);
    setFieldErrors({});

    const localErrors: Record<string, string> = {};

    if (!currentPassword) {
      localErrors.currentPassword = "Password saat ini wajib diisi.";
    } else if (getUtf8ByteLength(currentPassword) > 72) {
      localErrors.currentPassword =
        "Password saat ini melebihi batas 72 byte UTF-8.";
    }

    if (!newPassword) {
      localErrors.newPassword = "Password baru wajib diisi.";
    } else if (newPassword.length < 8) {
      localErrors.newPassword = "Password baru minimal 8 karakter.";
    } else if (getUtf8ByteLength(newPassword) > 72) {
      localErrors.newPassword = "Password baru melebihi batas 72 byte UTF-8.";
    }

    if (!confirmPassword) {
      localErrors.confirmPassword = "Konfirmasi password baru wajib diisi.";
    } else if (confirmPassword !== newPassword) {
      localErrors.confirmPassword =
        "Konfirmasi password tidak cocok dengan password baru.";
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await authApi.changePassword({
        currentPassword,
        newPassword,
      });

      // Jangan mengasumsikan mustChangePassword berubah secara lokal; ambil profil terbaru
      const freshUser = await refreshProfile();

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccessMessage(
        response.message || "Password berhasil diubah. Sesi lain telah dicabut.",
      );

      if (!freshUser.mustChangePassword) {
        navigate(getDefaultRouteForRole(freshUser.role), { replace: true });
      }
    } catch (rawError) {
      const error = parseApiError(rawError);
      const mappedFields = getFieldErrors(error);

      if (Object.keys(mappedFields).length > 0) {
        setFieldErrors(mappedFields);
      }

      if (error.code === "INVALID_CURRENT_PASSWORD") {
        setFieldErrors((prev) => ({
          ...prev,
          currentPassword: "Password saat ini tidak sesuai.",
        }));
        setFormError("Password saat ini tidak sesuai. Sesi kamu tetap aktif.");
      } else {
        setFormError(error.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="narrow-page">
      <PageHeader
        caption="Keamanan Akun"
        title="Ganti Password"
        description={
          user?.mustChangePassword
            ? "Perbarui password awal kamu untuk mulai menggunakan fitur SIMDOK."
            : "Perubahan password mempertahankan sesi ini dan mencabut sesi login lain."
        }
      />

      <div className="card card-accent">
        <form onSubmit={handleSubmit} className="form-stack" noValidate>
          {successMessage && (
            <Alert variant="success" title="Berhasil">
              {successMessage}
            </Alert>
          )}

          {formError && (
            <Alert variant="danger" title="Gagal mengubah password">
              {formError}
            </Alert>
          )}

          <FormField
            id="current-password"
            type="password"
            label="Password Saat Ini"
            placeholder="Masukkan password saat ini"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            error={fieldErrors.currentPassword}
            enablePasswordToggle
            required
            disabled={isSubmitting}
          />

          <FormField
            id="new-password"
            type="password"
            label="Password Baru"
            placeholder="Minimal 8 karakter"
            autoComplete="new-password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            error={fieldErrors.newPassword}
            hint="Gunakan minimal 8 karakter (maksimal 72 byte UTF-8)."
            enablePasswordToggle
            required
            disabled={isSubmitting}
          />

          <FormField
            id="confirm-password"
            type="password"
            label="Konfirmasi Password Baru"
            placeholder="Ulangi password baru"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            error={fieldErrors.confirmPassword}
            enablePasswordToggle
            required
            disabled={isSubmitting}
          />

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
            >
              <KeyRound size={16} aria-hidden="true" />
              <span>{isSubmitting ? "Menyimpan..." : "Simpan Password Baru"}</span>
            </button>

            {!user?.mustChangePassword && user && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => navigate("/profile")}
                disabled={isSubmitting}
              >
                Batal
              </button>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}
