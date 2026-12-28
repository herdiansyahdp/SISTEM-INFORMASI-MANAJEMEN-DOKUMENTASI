import { Wrench } from "lucide-react";
import { PageHeader } from "./PageHeader";

type PlaceholderPageProps = {
  title: string;
  description: string;
  caption?: string;
};

export function PlaceholderPage({
  title,
  description,
  caption = "Tahap Pengembangan",
}: PlaceholderPageProps) {
  return (
    <section>
      <PageHeader caption={caption} title={title} description={description} />

      <div className="card card-accent placeholder-panel">
        <span className="placeholder-icon" aria-hidden="true">
          <Wrench size={20} />
        </span>
        <div>
          <h2 className="card-title">Modul siap dikembangkan</h2>
          <p style={{ marginTop: 6, color: "var(--color-text-muted)" }}>
            Fondasi layout, autentikasi, dan guard hak akses sudah aktif.
            Konten modul ini akan diimplementasikan pada tahap berikutnya sesuai
            kontrak OpenAPI.
          </p>
        </div>
      </div>
    </section>
  );
}
