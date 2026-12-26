# SIMDOK — Sistem Informasi Manajemen Dokumentasi

SIMDOK adalah aplikasi web untuk membantu pengelolaan kegiatan dokumentasi, anggota, penugasan, layanan, dan alokasi peralatan. Sistem dirancang agar admin dapat mengelola kebutuhan operasional secara terpusat, sementara anggota dapat melihat jadwal serta penugasan pribadinya.

## Ruang lingkup MVP

| ADMIN | ANGGOTA |
| --- | --- |
| Mengelola data anggota dan akun | Login dan mengelola profil sendiri |
| Mengelola kegiatan dan memilih layanan dokumentasi | Melihat penugasan pribadi |
| Mengelola penugasan anggota pada kegiatan | Melihat informasi kegiatan dan jadwal terkait |
| Mengelola peralatan dan alokasi | Mengakses dashboard pribadi |
| Mengakses dashboard operasional | Logout |

Backend bertanggung jawab terhadap autentikasi, hak akses, validasi duplikasi penugasan, benturan jadwal, dan ketersediaan peralatan. Katalog layanan bersifat baca saja pada MVP. Workflow konfirmasi tugas, notifikasi, dan fitur lanjutan tidak menjadi prasyarat MVP.

**Status pengembangan:** backend MVP memasuki handover frontend berdasarkan verifikasi 26 Desember 2026: 192 tes lulus, 0 gagal, 8 integrasi opt-in dilewati, dan 1/1 tes lifecycle autentikasi MySQL lulus secara terpisah. Frontend React, Vite, dan TypeScript belum tersedia pada main saat handover. Dari 39 operasi, 12 siap-integrasi lokal, 14 kandidat, 8 memerlukan verifikasi akses BE-04, dan 5 di luar P0. Lihat [API Status](docs/api/API_STATUS.md) untuk bukti dan gap; status ini bukan klaim siap produksi.

## Teknologi

| Bagian | Teknologi |
| --- | --- |
| Backend | Node.js, Express 5, JavaScript ES Modules |
| Database | MySQL, Prisma ORM 6 |
| Autentikasi dan validasi | JWT Bearer, bcrypt, Zod |
| Pengujian backend | Node.js Test Runner, Supertest |
| Frontend (rencana) | React, Vite, TypeScript |
| Kontrak API | REST, JSON, OpenAPI |

## Struktur repositori

```text
.
├── backend/
│   ├── prisma/          # Skema, migrasi, dan seed
│   ├── src/             # Aplikasi, route, controller, service, middleware
│   ├── test/            # Pengujian backend
│   ├── .env.example
│   └── package.json
└── docs/
    ├── api/             # Kontrak dan status API
    ├── architecture/    # Arsitektur dan desain basis data
    ├── guides/          # Panduan pengembangan dan integrasi
    ├── planning/        # PRD dan roadmap
    └── references/      # Referensi
```

Folder `frontend/` akan ditambahkan ketika pengembangan frontend dimulai.

## Memulai pengembangan lokal

Siapkan Git, Node.js dan npm yang kompatibel dengan dependensi, serta MySQL lokal khusus pengembangan. Dari root repositori yang telah di-clone:

```powershell
cd backend
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Sesuaikan `.env`: DATABASE_URL, PORT, JWT_SECRET, JWT_EXPIRES_IN, serta konfigurasi akun awal sesuai contoh. Gunakan rahasia acak dan kredensial lokal; jangan commit file .env.

Setelah memastikan database tujuan aman untuk pengembangan:

```powershell
npx prisma migrate deploy
npm run prisma:generate
npm run prisma:seed
npm run dev
```

**Catatan:** seed ADMIN pada database baru telah terverifikasi BE-01; migrasi sesi keempat telah lulus pada database uji. Terapkan semua migrasi pada database pengembangan yang benar sebelum menjalankan API. Lihat [Panduan Backend](docs/guides/BACKEND_GUIDE.md) sebelum menjalankan migrasi, seed, atau pengujian. Jangan menjalankan reset pada database yang berisi data penting.

API lokal menggunakan base URL `http://localhost:3000/api` (sesuaikan PORT). Pemeriksaan HTTP:

```powershell
Invoke-RestMethod http://localhost:3000/api/health
```

Health tidak memeriksa koneksi database. Jalankan `npm test` dari backend untuk regresi non-database. Tes integrasi MySQL hanya berjalan jika flag opt-in yang sesuai diaktifkan dan database lokal berakhiran `_test`; lihat [Backend Guide](docs/guides/BACKEND_GUIDE.md). Setelah menarik perubahan yang menambah migrasi, jalankan `npx prisma migrate deploy` dan `npm run prisma:generate` pada database pengembangan yang benar sebelum menjalankan backend.

**Frontend handover:** mulai dari [indeks dokumentasi](docs/README.md#handover-frontend), lanjutkan [Panduan Frontend](docs/guides/FRONTEND_GUIDE.md). Gunakan API nyata untuk autentikasi, dashboard dan operasi terverifikasi; mock untuk modul kandidat atau perlu-review-akses hingga verifikasi lokal selesai. Jangan mencampur ID fixture dengan data nyata.

## Dokumentasi

| Dokumen | Kegunaan |
| --- | --- |
| [Indeks dokumentasi](docs/README.md) | Navigasi seluruh dokumen dan urutan membaca |
| [PRD](docs/planning/PRD.md) | Kebutuhan, ruang lingkup, dan kriteria penerimaan |
| [Development Roadmap](docs/planning/DEVELOPMENT_ROADMAP.md) | Prioritas dan tahapan kerja tim |
| [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md) | Arsitektur dan komponen sistem |
| [Database Design](docs/architecture/DATABASE_DESIGN.md) | Model data, relasi, dan constraint |
| [OpenAPI](docs/api/openapi.yaml) | Spesifikasi request, response, schema, dan error |
| [API Status](docs/api/API_STATUS.md) | Kesiapan API dan daftar perbaikan |
| [Backend Guide](docs/guides/BACKEND_GUIDE.md) | Setup, implementasi, dan pengujian backend |
| [Frontend Guide](docs/guides/FRONTEND_GUIDE.md) | UI, routing, mock dan konsumsi API |
| [Integration Guide](docs/guides/INTEGRATION_GUIDE.md) | Integrasi dan pengujian end-to-end |

## Kolaborasi

Backend Developer berfokus pada validasi, aturan bisnis, keamanan akses, database, dan kontrak API. Frontend Developer berfokus pada antarmuka, navigasi, state, serta integrasi per modul.

Gunakan branch dan Pull Request untuk perubahan yang bermakna. Sepakati perubahan kontrak sebelum implementasi yang bergantung padanya, sinkronkan OpenAPI, API Status dan mock, serta catat hasil uji aktual pada PR. Modul yang belum siap dapat dikembangkan memakai mock; alur MVP yang dinyatakan selesai harus teruji dengan API nyata.
