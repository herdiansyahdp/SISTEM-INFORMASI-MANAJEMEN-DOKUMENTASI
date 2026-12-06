# FRONTEND_GUIDE — Panduan Pengembangan Frontend SIMDOK

> Frontend belum dibuat. Panduan ini adalah rencana implementasi. React + Vite + TypeScript sudah disetujui (Q14); hanya library UI yang belum diputuskan (Q15).

## 1. Struktur Proyek (React + Vite)

```
frontend/
├── .env                    # VITE_API_BASE_URL
├── index.html
├── vite.config.ts
└── src/
    ├── main.tsx
    ├── app/
    │   ├── router.tsx          # route + guard
    │   ├── AppLayout.tsx       # header (bell, profil), sidebar admin
    │   └── providers/          # AuthProvider, QueryProvider
    ├── features/
    │   ├── auth/               # LoginPage, useAuth, guards
    │   ├── dashboard/          # AdminDashboard, MyDashboard
    │   ├── events/             # list, form, kalender
    │   ├── members/
    │   ├── assignments/        # admin form, my-tasks, detail, status
    │   ├── equipment/
    │   ├── notifications/      # bell, panel, halaman riwayat
    │   └── accounts/           # (ADMIN) kelola akun
    └── shared/
        ├── api/                # axios instance, interceptor, endpoints per domain
        ├── types/              # tipe dari openapi.yaml
        ├── components/         # Button, Card, Table, Badge, EmptyState...
        └── utils/              # format tanggal, pagination
```

## 2. Halaman dan Tanggung Jawab Komponen

| Route | Halaman | Role | Isi |
|---|---|---|---|
| `/login` | Login | publik | form identifier+password |
| `/` | Dashboard | ANGGOTA | tugas mendatang, berjalan, riwayat, notifikasi terbaru |
| `/admin` | Dashboard | ADMIN | ringkasan, ketersediaan anggota, event mendatang |
| `/admin/events` + `/admin/events/:id` | CRUD event | ADMIN | form, daftar, ubah jadwal (tampil daftar konflik 409), batal event |
| `/admin/members` | CRUD member | ADMIN | data + status + buat akun |
| `/admin/events/:id` + `/admin/tasks` | Manajemen pekerjaan | ADMIN | buat pekerjaan per layanan, status, riwayat anggota per pekerjaan, tunjuk/pengganti |
| `/admin/equipment` | Peralatan | ADMIN | katalog + alokasi + sisa stok |
| `/admin/accounts` | Akun | ADMIN | kelola akun ANGGOTA |
| `/tasks` | Tugas saya | ANGGOTA | upcoming/history |
| `/tasks/:id` | Detail tugas | ANGGOTA | info event, jadwal, konfirmasi TERIMA/TOLAK (alasan wajib saat TOLAK), update status |
| `/notifications` | Riwayat notifikasi | semua | daftar terpaginasi |

Komponen inti reusable: `PageHeader`, `DataTable` (responsif → kartu di mobile), `StatusBadge` (assignment/member), `NotificationBell`, `ConflictList` (menampilkan `error.details` dari 409).

## 3. Strategi Routing

- `createBrowserRouter`; layout berbeda per role setelah login.
- **Route guard**: `RequireAuth` (token ada & `me` valid) dan `RequireRole('ADMIN')`. Redirect ke `/` bila salah role.
- Token kedaluwarsa (401 dari interceptor) → bersihkan sesi → redirect `/login` (simpan lokasi untuk kembali).
- Guard hanya UX; backend tetap penjaga sesungguhnya.

## 4. Pengelolaan Status Autentikasi

- Strategi penyimpanan token belum diputuskan. Jangan menganggap `localStorage` sebagai keputusan final; evaluasi risiko XSS dan opsi memori/sessionStorage atau cookie `httpOnly` sesuai ADR-16 dan OPEN_QUESTIONS R3.
- `AuthProvider`: state `user` (id, role, member, `mustChangePassword`) dari respons login/`GET /api/auth/me`.
- Jika `mustChangePassword=true`, arahkan ke halaman ganti password dan batasi navigasi ke fitur lain sampai password berhasil diganti.
- Axios interceptor: pasang `Authorization: Bearer`, tangkap 401 global.
- 403 → halaman "tidak berizin"; jangan tampilkan data.

## 5. Integrasi API

- Satu modul `shared/api` per domain; tipe TypeScript digenerate/ ditulis manual **sinkron dengan openapi.yaml**.
- TanStack Query: query key per domain (`['assignments','my','upcoming']`), invalidasi setelah mutasi.
- Fase awal: **mock** (MSW atau json statis) mengikuti skema openapi.yaml; mock dimatikan bertahap per fitur (DEVELOPMENT_ROADMAP).

## 6. Dashboard ADMIN

- Kartu ringkasan: event mendatang, penugasan aktif, anggota per status.
- Tabel ketersediaan anggota (status + tugas mendatang) → klik → detail member.
- Tampilkan `EventTask.status` (lifecycle) terpisah dari `staffingStatus` (pemenuhan personel); jangan gabungkan keduanya menjadi satu badge.
- Panel "Belum ditugaskan" (`staffingStatus=BELUM_DITUGASKAN`), "Menunggu konfirmasi" (`MENUNGGU_KONFIRMASI`), dan "Kurang personel" (`KURANG_PERSONEL`, tampilkan shortageCount + alasan penolakan) → aksi tugaskan pengganti.
- Indikator stok peralatan menipis.
- Aksi cepat: buat event → buat penugasan.

## 7. Dashboard ANGGOTA

- "Tugas berikutnya" menonjol (nama event, layanan, countdown); tampilkan status Assignment milik anggota, bukan status staffing keseluruhan sebagai status pribadi.
- Bagian "Menunggu konfirmasi saya": daftar tugas `MENUNGGU_KONFIRMASI` dengan aksi TERIMA / TOLAK (modal alasan wajib saat TOLAK).
- Daftar tugas mendatang & berjalan; tab riwayat (termasuk riwayat penolakan sendiri).
- Tombol status tugas di detail (hanya transisi valid yang ditampilkan — kirim 409 tetap ditangani).
- Panel notifikasi mudah dijangkau.

## 8. Antarmuka Notifikasi

- `NotificationBell` di header: badge `unread-count` (polling 60 dtk, `visibilitychange` untuk jeda saat tab tersembunyi).
- Panel dropdown (≤10 terbaru) + halaman penuh terpaginasi.
- Item: ikon per tipe, judul, waktu relatif, titik belum dibaca; klik → navigasi `assignmentId`/`eventId` + `PATCH read`.
- "Tandai semua dibaca".

## 9. Persyaratan Desain Responsif

- Breakpoint: mobile < 768px, tablet 768–1023px, desktop ≥ 1024px; wajib nyaman pada 360px.
- Tabel data → kartu bertumpuk di mobile; form dua kolom → satu kolom.
- Target sentuh ≥ 44px; navigasi bawah (bottom nav) untuk ANGGOTA di mobile, sidebar untuk desktop.
- Uji pada DevTools device toolbar (360×640, 768×1024, 1280×800) sebelum menyatakan selesai.

## 10. Evaluasi Library UI (Q15 — belum diputuskan)

Jangan memilih library UI sebelum tim menyepakati kebutuhan komponen. Evaluasi kandidat berdasarkan:

- Komponen yang benar-benar diperlukan: form, dialog/modal, dropdown, toast, badge/status, tabel, pagination, kalender/date-time picker.
- Aksesibilitas keyboard, screen reader, fokus, dan kontras.
- Responsivitas pada layar HP/laptop dan kemudahan menyesuaikan tampilan.
- Dukungan TypeScript, dokumentasi, stabilitas, ukuran bundle, dan kemudahan kustomisasi.
- Kesesuaian visual dengan kebutuhan SIMDOK; jangan memilih hanya karena populer.

Hasil evaluasi dan keputusan library dicatat sebelum implementasi komponen bersama. Q15 tidak memblokir scaffold frontend atau pengembangan fitur yang memakai komponen sementara.
