# ARCHITECTURE_DECISIONS — Catatan Keputusan Arsitektur SIMDOK

**Status: SELURUH ADR DI BAWAH INI DISETUJUI (final, tahap perencanaan).** Ditambah keputusan Q3, Q4, Q6, Q18–Q25 (dicatat pada bagian bawah).

---

## ADR-01 — Role pengguna — **Disetujui**
Hanya `ADMIN` dan `ANGGOTA`; tanpa role lain. Otorisasi di backend per endpoint.

## ADR-02 — Arsitektur aplikasi — **Disetujui**
Modular Monolith REST: Node.js + Express + Prisma + MariaDB, JWT. Frontend React + Vite + TypeScript. Tanpa microservices.

## ADR-03 — Akun individual anggota — **Disetujui**
Satu akun per anggota; login dari perangkat pribadi; ANGGOTA hanya melihat penugasan sendiri; ADMIN mengelola seluruh data anggota.

## ADR-04 — Relasi User dan Member — **Disetujui**
`User.memberId` FK unik nullable. Satu User ANGGOTA ↔ satu Member; satu Member maksimal satu akun; ADMIN tanpa relasi; Member boleh dibuat sebelum akun; **member tanpa akun aktif tidak dapat ditugaskan** (Q3).

## ADR-05 — Frontend — **Disetujui**
React + Vite + TypeScript. Library UI belum dipilih (Q15) — evaluasi kebutuhan dulu, jangan memilih sembarangan.

## ADR-06 — Notifikasi — **Disetujui**
Fase 1: in-app + polling 60 dtk saat aplikasi aktif. SSE dipertimbangkan fase berikutnya. Tanpa Socket.IO / Web Push / email / SMS / WhatsApp.

## ADR-07 — Transaksi notifikasi — **Disetujui**
Notifikasi penugasan dibuat konsisten dalam transaksi database yang sama dengan perubahan data terkait (termasuk histori dan perhitungan ulang staffing metrics). Mutasi Assignment tidak otomatis mengubah lifecycle `EventTask.status` (ADR-28).

## ADR-08 — Perubahan jadwal event — **Disetujui**
Boleh dengan validasi ulang benturan anggota + kapasitas peralatan; konflik → 409 + daftar; valid → simpan + notifikasi terdampak. Tidak memakai `EVENT_SCHEDULE_LOCKED` untuk semua perubahan.

## ADR-09 — Konfirmasi penugasan — **Disetujui**
Status Assignment: `MENUNGGU_KONFIRMASI`, `DITERIMA`, `DITOLAK`, `BERJALAN`, `SELESAI`, `DIBATALKAN`. Notifikasi setelah ditugaskan; TERIMA/TOLAK individual; penolakan wajib alasan; admin tidak boleh memaksa `DITERIMA` (Q20); hanya pemilik yang mengubah statusnya; status invalid ditolak backend; belum dikonfirmasi tetap terlihat admin.

## ADR-10 — Layanan pada pekerjaan — **Disetujui**
Layanan via relasi `EventTask → Service`; **tidak ada `serviceId` redundan pada Assignment**.

## ADR-11 — Kapasitas peralatan — **Disetujukan**
Kapasitas dihitung dari jumlah peralatan dan overlap jadwal event; tanpa stok redundan.

## ADR-12 — Authentication — **Disetujui**
Semua endpoint selain login & health wajib autentikasi; logout tetap butuh autentikasi.

## ADR-13 — Authorization & kepemilikan — **Disetujui**
Role dicek backend; 403 untuk role tidak berwenang; 404 untuk data milik anggota lain (anti-enumerasi); ANGGOTA hanya penugasannya sendiri.

## ADR-14 — OpenAPI — **Disetujui**
`docs/api/openapi.yaml` kontrak utama backend & frontend; acuan implementasi dan integrasi.

## ADR-15 — Infrastruktur — **Disetujui**
Windows + XAMPP + MariaDB lokal; tanpa Docker/Kubernetes.

## ADR-16 — State frontend — **Disetujui**
TanStack Query (server state) + React Context (session). Penyimpanan token tidak otomatis localStorage — wajib evaluasi risiko XSS dan mekanisme autentikasi (memori+sessionStorage vs cookie httpOnly) sebelum final.

## ADR-17 — Histori penugasan — **Disetujui**
Semua perubahan status berhistori; penugasan ditolak tidak dihapus/ditimpa; penggantian selalu Assignment baru.

## ADR-18 — Penggantian anggota — **Disetujui**
Penolakan → Assignment `DITOLAK` + alasan; `staffingStatus` dan metrik personel dihitung ulang; lifecycle `EventTask.status` tidak berubah otomatis; admin dinotifikasi dan dapat menunjuk pengganti (Assignment baru, wajib konfirmasi); penolakan satu anggota tidak membatalkan penugasan anggota lain.

## ADR-19 — Pemisahan EventTask dan Assignment — **Disetujui**
`EventTask` = kebutuhan pekerjaan; `Assignment` = penugasan individual; satu EventTask banyak Assignment.

## ADR-20 — Histori penggantian — **Disetujui**
Semua percobaan penugasan, penolakan, penerimaan, dan penggantian tertelusur; histori lama tidak dihapus saat anggota diganti.

## ADR-21 — Multi-anggota per EventTask — **Disetujui**
Satu EventTask boleh beberapa anggota sekaligus, ditentukan `requiredMemberCount`. Konfirmasi individual; penolakan satu anggota tidak membatalkan yang lain; anggota yang pernah menolak boleh ditugaskan kembali; satu anggota maksimal satu Assignment aktif per EventTask; personel terpenuhi = jumlah `DITERIMA`/`BERJALAN`/`SELESAI` ≥ `requiredMemberCount` (MENUNGGU_KONFIRMASI tidak dihitung). Metrik (pending/accepted/rejected/working/completed/shortage) dihitung dinamis dan tampil di dashboard ADMIN.

## ADR-22 — Tanpa unique permanen (event_task_id, member_id); active_flag partial unique — **Disetujui**
Unique permanen menghalangi penugasan ulang anggota yang pernah menolak. Penggantinya: kolom generated `active_flag` (1 untuk `MENUNGGU_KONFIRMASI`, `DITERIMA`, `BERJALAN`; NULL untuk status lain/historis) + unique index `(event_task_id, member_id, active_flag)` — MySQL mengizinkan banyak NULL. Prisma tidak merepresentasikannya penuh → wajib SQL migration manual; ditambah validasi transaksional dengan lock.

## ADR-23 — Layanan event diturunkan dari pekerjaan (Q22) — **Disetujui**
`event_services` dihapus dari rancangan final; satu layanan bisa punya beberapa pekerjaan pada event yang sama; informasi layanan berasal dari relasi EventTask–Service.

## ADR-24 — Deadline dan reminder (Q18, Q19, Q23) — **Disetujui**
`confirmationDeadline` per Assignment (bisa beda antar anggota; terlewat tidak auto-DITOLAK); reminder in-app (tidak mengubah status, terbatas & dedup); `staffingDeadline` per EventTask (indikator dashboard, tanpa pembatalan otomatis). Ketiganya dibedakan jelas.

## ADR-25 — Password dan akun (Q4) — **Disetujui**
Password sementara aman oleh admin; wajib ganti saat login pertama (`must_change_password`); bcrypt; mekanisme reset; tanpa plaintext.

## ADR-26 — Soft cancellation event (Q6) — **Disetujui**
Event dengan histori tidak dihapus permanen; status `DIBATALKAN` menangani EventTask dan Assignment aktif; histori tetap terlihat admin.

## ADR-27 — Migrasi data lama (Q21) — **Disetujui dengan prosedur verifikasi**
Audit → laporan preview + pemetaan → data tak aman ditandai → penugasan lama tidak dianggap diterima tanpa bukti → uji pada salinan database → backfill diverifikasi → baru hapus struktur lama; histori dan relasi terbukti dipertahankan.

---

## Keputusan Q pendukung

| ID | Hasil |
|---|---|
| Q3 | Member tanpa akun tidak dapat menerima penugasan |
| Q24 | Multi-anggota (ADR-21) |
| Q25 | Pekerjaan dengan `staffingStatus=BELUM_DITUGASKAN` tampil di dashboard, tanpa notifikasi otomatis |

## ADR-28 — Pemisahan lifecycle EventTask dan staffingStatus — **Disetujui**

`EventTask.status` hanya memiliki lima nilai lifecycle: `BELUM_DIMULAI`, `SIAP_DIKERJAKAN`, `BERJALAN`, `SELESAI`, `DIBATALKAN`. Status awal selalu `BELUM_DIMULAI`. Perubahan Assignment tidak otomatis mengubah lifecycle. `staffingStatus` dihitung terpisah dari Assignment dan memiliki empat nilai: `BELUM_DITUGASKAN`, `MENUNGGU_KONFIRMASI`, `KURANG_PERSONEL`, `TERPENUHI`. `staffingStatus` bukan kolom lifecycle yang disimpan di tabel EventTask. Fungsi/perhitungan lifecycle dan staffing harus dipisah.

## Ringkasan

- **Disetujui final:** ADR-01 s.d. ADR-28 (termasuk seluruh keputusan Q3–Q25 di atas).
- **Ditolak:** role lain; microservices; Socket.IO/Web Push/email/SMS/WA fase 1; unique permanen (task, member); `serviceId` redundan di Assignment; `event_services` di rancangan final; admin memaksa DITERIMA; auto-DITOLAK saat deadline terlewat; pembatalan otomatis pekerjaan; localStorage sebagai pilihan final tanpa evaluasi.
- **Tersisa terbuka:** Q15 (library UI — evaluasi kebutuhan dulu), parameter reminder final, mekanisme penanda `SELESAI`, strategi token final (lihat OPEN_QUESTIONS.md).
