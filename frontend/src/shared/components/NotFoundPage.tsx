import { FileQuestion, ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import { useAuth } from "../../app/providers/AuthProvider";
import { getDefaultRouteForRole } from "../utils/auth";

export function NotFoundPage() {
  const { user } = useAuth();
  const homePath = user ? getDefaultRouteForRole(user.role) : "/login";

  return (
    <div className="fullscreen-center">
      <div className="card card-accent" style={{ maxWidth: 460, width: "100%" }}>
        <div className="state-box" style={{ padding: "16px 8px" }}>
          <span className="state-icon state-icon-navy" aria-hidden="true">
            <FileQuestion size={24} />
          </span>
          <span className="badge badge-cream">404 · Tidak Ditemukan</span>
          <h1 className="page-title" style={{ marginTop: 4 }}>
            Halaman tidak tersedia
          </h1>
          <p>
            Alamat yang kamu tuju tidak ditemukan atau sudah dipindahkan.
          </p>
          <Link
            to={homePath}
            className="btn btn-primary"
            style={{ marginTop: 8 }}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
