import { ShieldOff, ArrowLeft } from "lucide-react";
import { Link } from "react-router";
import { useAuth } from "../../app/providers/AuthProvider";
import { getDefaultRouteForRole } from "../utils/auth";

export function ForbiddenPage() {
  const { user } = useAuth();
  const homePath = user ? getDefaultRouteForRole(user.role) : "/login";

  return (
    <div className="fullscreen-center">
      <div className="card card-accent" style={{ maxWidth: 460, width: "100%" }}>
        <div className="state-box" style={{ padding: "16px 8px" }}>
          <span className="state-icon state-icon-danger" aria-hidden="true">
            <ShieldOff size={24} />
          </span>
          <span className="badge badge-danger">403 · Akses Ditolak</span>
          <h1 className="page-title" style={{ marginTop: 4 }}>
            Tidak memiliki izin
          </h1>
          <p>
            Akun kamu tidak memiliki hak akses untuk membuka halaman ini.
            Silakan kembali ke halaman yang sesuai dengan peran kamu.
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
