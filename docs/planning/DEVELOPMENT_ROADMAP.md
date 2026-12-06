# DEVELOPMENT_ROADMAP — Peta Jalan Pengembangan SIMDOK

**Status:** Dokumen final tahap perencanaan. Implementasi belum dimulai. Keputusan produk utama telah disetujui; rincian yang masih terbuka (Q15 dan R1–R3) dicatat di OPEN_QUESTIONS.md.

Prinsip paralel: `docs/api/openapi.yaml` (v3) adalah kontrak tunggal — frontend memakai mock sesuai skema; backend mengimplementasikan endpoint sesuai skema yang sama; integrasi per fitur di akhir tiap tahap.

## Tahap 1 — Fondasi Akun & Otorisasi

Kriteria selesai: login mengembalikan role + `mustChangePassword`; semua endpoint terproteksi; kelola akun berjalan; forced password change teruji.

| # | Backend |
|---|---|
| B1.1 | Migration M1: `users.role`, `member_id`, `is_active`, `must_change_password` |
| B1.2 | Middleware `authorize(...roles)` + proteksi semua GET (ADR-12/13) |
| B1.3 | `GET /api/auth/me`; `PATCH /api/auth/me/password` (clear flag, enforcement `MUST_CHANGE_PASSWORD`) |
| B1.4 | Account service: buat akun (password sementara), reset, aktif/nonaktif |
| B1.5 | Member CRUD + pembuatan akun terikat; member tanpa akun ditandai (Q3) |

| # | Frontend (paralel, mock) |
|---|---|
| F1.1 | Scaffold Vite + React + TS + router + struktur feature (FRONTEND_GUIDE) |
| F1.2 | Login, forced change password, sesi (Context + interceptor) |
| F1.3 | API client + mock (MSW) sesuai openapi v3 |

## Tahap 2 — EventTask Multi-Anggota, Konfirmasi, Penggantian

Kriteria selesai: pekerjaan dengan `requiredMemberCount` > 1 terisi beberapa anggota; konfirmasi individual; penolakan satu anggota tidak mempengaruhi yang lain; penggantian + histori teruji; notifikasi transaksional.

| # | Backend |
|---|---|
| B2.1 | Migration M2a: `event_tasks` (requiredMemberCount, staffingDeadline, lifecycle status 5 nilai; default BELUM_DIMULAI) + kolom baru assignments (additive) |
| B2.2 | Task service + endpoints (`POST /events/:id/tasks`, `GET /tasks` + filter lifecycle, staffingStatus, shortage, overdue, `GET /tasks/:id`, `DELETE`) |
| B2.3 | Assign batch (`POST /tasks/:id/assign`): akun aktif (Q3), kuota `TASK_STAFFING_FULL`, active-flag, benturan |
| B2.4 | `recomputeStaffingStatus` + metrik personel (shortageCount, availableSlots) dalam transaksi; tidak mengubah `EventTask.status` |
| B2.5 | `PATCH /api/assignments/:id/status` (TERIMA/TOLAK+alasan/BERJALAN/SELESAI; kepemilikan; Q20) |
| B2.6 | `PATCH /api/assignments/:id` (deadline), `DELETE` (batal aktif) |
| B2.7 | `GET /api/assignments/my` (+ deadline) |
| B2.8 | Migration M2b/M2c: backfill dengan preview/verifikasi + drop struktur lama + partial unique SQL (DATABASE_DESIGN §7) |
| B2.9 | Migration M3: `notifications` + `dedup_key` |
| B2.10 | Notification service transaksional (CREATED per anggota, CONFIRMED, REJECTED+alasan, CANCELLED, STATUS_CHANGED) |
| B2.11 | Reminder job (Q19): parameter awal 6 jam, maks 3, dedup; angka final dikonfirmasi sebelum job aktif; tanpa ubah status |

| # | Frontend |
|---|---|
| F2.1 | Dashboard ANGGOTA: menunggu konfirmasi (+deadline, TERIMA/TOLAK alasan wajib), tugas, riwayat |
| F2.2 | Detail tugas + update status |
| F2.3 | Manajemen pekerjaan ADMIN: buat (requiredMemberCount, staffingDeadline), daftar status, detail + riwayat anggota, assign batch/pengganti |
| F2.4 | Dashboard ADMIN: `staffingStatus=KURANG_PERSONEL`/`BELUM_DITUGASKAN` (alasan + metrik), tenggat terlewat (Q23); lifecycle ditampilkan terpisah |
| F2.5 | Bell notifikasi + badge + polling 60 dtk |

## Tahap 3 — Event Dinamis, Soft Cancel, Peralatan

| # | Backend |
|---|---|
| B3.1 | Ubah jadwal event: re-validasi benturan Assignment aktif + kapasitas → 409 + daftar / notifikasi massal (ADR-08) |
| B3.2 | Soft cancel event (Q6): status + cascade task/assignment + notifikasi; histori tetap |
| B3.3 | Layanan event diturunkan dari tasks; migration hapus `event_services` (setelah preview — Q22) |
| B3.4 | Equipment CRUD + alokasi + kapasitas overlap (ADR-11) |
| B3.5 | Migration M4: `events.status` + `members.phone` sesuai DATABASE_DESIGN §7 |

| # | Frontend |
|---|---|
| F3.1 | CRUD event + ubah jadwal (daftar konflik 409) + batal event |
| F3.2 | Peralatan: katalog, alokasi, indikator sisa |
| F3.3 | Kalender kegiatan responsif |

## Tahap 4 — Dashboard & Statistik

B4.1 `GET /api/dashboard/me`; B4.2 `GET /api/dashboard/admin` (staffing/shortage/overdue); B4.3 statistik. F4.1–F4.3 dashboard lengkap, riwayat & statistik, profil.

## Tahap 5 — Integrasi, Uji, Hardening

I5.1 matikan mock; I5.2 e2e siklus lengkap termasuk multi-anggota & penggantian berulang (ASSIGNMENT_WORKFLOW §12 skenario 1–17); I5.3 konkurensi; I5.4 responsif; I5.5 hardening (rate-limit, housekeeping); I5.6 UAT.

## Migrasi Data Lama (Q21 — mengikat Tahap 3)

Audit → laporan preview pemetaan → penandaan data tak aman → uji pada salinan → backfill terverifikasi → drop kolom/tabel lama. Status penugasan lama hanya dipetakan bila ada bukti yang dapat diverifikasi; jangan menyimpulkan `SELESAI` atau `DITERIMA` hanya dari tanggal event. Data yang statusnya tidak dapat dipastikan masuk daftar `needs_review` untuk verifikasi admin.

## Ketergantungan

```mermaid
flowchart LR
    M1[Akun+role] --> ACCT[Kelola akun]
    ACCT --> TASK[EventTask + assign multi-anggota]
    TASK --> NTF[Notifikasi transaksional + reminder]
    TASK --> DSH[Dashboard]
    NTF --> EVT[Jadwal dinamis + soft cancel]
    EVT --> EQP[Peralatan]
    DSH --> INT[Integrasi penuh]
    EQP --> INT
    MIG[Migrasi Q21] --> EQP
```

## Kriteria Penyelesaian Keseluruhan

Seluruh kriteria penerimaan PRD §8 teruji; openapi v3 sinkron dengan implementasi; pemeriksaan konsistensi seluruh dokumen lolos; UAT disetujui pemilik proyek.
