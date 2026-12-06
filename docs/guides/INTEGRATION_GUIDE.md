# INTEGRATION_GUIDE — Panduan Integrasi Frontend–Backend SIMDOK

## 1. Base URL dan Environment

| Lingkungan | Base URL |
|---|---|
| Pengembangan | `http://localhost:3000/api` |

Frontend (`.env`): `VITE_API_BASE_URL=http://localhost:3000/api`

Backend (`.env`, salin dari `.env.example`):
```
NODE_ENV=development
PORT=3000
DATABASE_URL="mysql://root:@127.0.0.1:3306/simdok"
JWT_SECRET="minimal-32-karakter-acak"
JWT_EXPIRES_IN=8h
# seed admin
SIMDOK_ADMIN_NAME="Administrator SIMDOK"
SIMDOK_ADMIN_USERNAME="admin"
SIMDOK_ADMIN_EMAIL="admin@example.com"
SIMDOK_ADMIN_PASSWORD="password-kuat"
```

CORS backend sudah `app.use(cors())` (semua origin di dev). Untuk produksi, batasi `origin` pada domain frontend.

## 2. Pengelolaan Token Autentikasi

1. `POST /api/auth/login` → `{ accessToken, tokenType: 'Bearer', expiresIn, user }`.
2. Frontend menyimpan token sesuai strategi yang akan diputuskan setelah evaluasi keamanan (ADR-16); jangan menganggap `localStorage` sebagai keputusan final.
3. Setiap request terautentikasi mengirim header `Authorization: Bearer <token>`.
4. Token berlaku 8 jam; 401 (INVALID_TOKEN/TOKEN_REVOKED) → hapus sesi, redirect login.
5. `POST /api/auth/logout` sebelum meninggalkan sesi (mencabut jti).
6. `GET /api/auth/me` dipakai untuk memvalidasi sesi saat reload aplikasi.
7. Jika respons login/`GET /api/auth/me` memuat `mustChangePassword=true`, frontend wajib mengarahkan anggota ke alur ganti password dan membatasi akses ke fitur lain sampai selesai.
8. Penanganan 401 harus membedakan "belum login" (arahkan login) vs "sesi berakhir" (toast singkat).

## 3. Konvensi Response API

- Sukses: `{ "success": true, "data": ... }`; `data` berisi objek, atau `{ items: [...], pagination }` untuk daftar.
- Pagination: query `?page=1&limit=20` (limit ≤ 100); response `pagination: { page, limit, total, totalPages }`.
- Waktu: ISO 8601 dengan offset (mis. `2026-12-05T08:00:00+07:00`); frontend memformat lokal (date-fns/dayjs).
- Field: camelCase (kecuali sudah disepakati openapi.yaml); enum: `ADMIN/ANGGOTA`, `AssignmentStatus`, `TaskStatus` (lifecycle EventTask), `StaffingStatus` (hasil hitung), `NotificationType` — ejaan persis.
- `Task.status` hanya lifecycle: `BELUM_DIMULAI`, `SIAP_DIKERJAKAN`, `BERJALAN`, `SELESAI`, `DIBATALKAN`.
- `Task.staffingStatus` terpisah dan dihitung dari Assignment: `BELUM_DITUGASKAN`, `MENUNGGU_KONFIRMASI`, `KURANG_PERSONEL`, `TERPENUHI`. Mutasi Assignment tidak mengubah `Task.status` otomatis.
- Id: integer.

## 4. Penanganan Error

Bentuk baku:

```json
{ "success": false, "error": { "code": "ASSIGNMENT_SCHEDULE_CONFLICT", "message": "...", "details": [...] } }
```

Aturan frontend:

| HTTP | Arti | Perlakuan UI |
|---|---|---|
| 400 VALIDATION_ERROR | input salah | tampilkan `details[].path` + pesan di form |
| 401 | belum/tidak lagi terautentikasi | sesi ulang → login |
| 403 FORBIDDEN | role tidak diizinkan | halaman/panel "tidak berizin" |
| 404 | tak ada / bukan milik | tampilan "tidak ditemukan" |
| 409 | konflik bisnis | tampilkan pesan + `details` (mis. daftar konflik jadwal) |
| 500 | server | pesan generik + tombol coba lagi |

Jangan pernah menampilkan `message` 500 mentah ke pengguna; gunakan pemetaan kode → pesan Indonesia yang ramah.

## 5. Konvensi Pagination

- Default `page=1`, `limit=20`; maksimum `limit=100`.
- Komponen tabel menerima `pagination` dan menghitung tombol halaman dari `totalPages`.
- Filter gabungkan di query string: `/api/assignments?memberId=3&upcoming=true&page=2`.

## 6. Urutan Integrasi

Mengikuti DEVELOPMENT_ROADMAP; ringkas:

1. **Fondasi:** login/logout/me + guard role (mock untuk halaman lain).
2. **Penugasan & notifikasi:** buat penugasan (ADMIN) → notifikasi muncul (ANGGOTA) → update status; ini integrasi pertama yang wajib end-to-end nyata.
3. **Event & peralatan:** CRUD event + ubah jadwal + konflik; alokasi stok.
4. **Dashboard & statistik.**
5. Matikan mock per fitur begitu endpoint backend selesai; jangan menunggu semua backend rampung.

## 7. Menjalankan Proyek Secara Lokal

Backend (lihat BACKEND_GUIDE.md §8):

```powershell
cd backend
Copy-Item .env.example .env   # sesuaikan
npm install
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

Frontend (setelah scaffold):

```powershell
cd frontend
npm install
npm run dev      # biasanya http://localhost:5173
```

Prasyarat: Node.js LTS (disarankan ≥ 20), XAMPP dengan MySQL/MariaDB aktif, database `simdok` dibuat kosong.

## 8. Checklist Integrasi per Fitur

- [ ] Nama field/enum sesuai openapi.yaml
- [ ] Semua error code yang mungkin ditangani UI-nya
- [ ] Pagination pada semua daftar
- [ ] 401/403 menghasilkan perilaku benar
- [ ] Uji dengan dua sesi browser (ADMIN + ANGGOTA) untuk alur notifikasi
- [ ] Uji mobile viewport untuk fitur bersangkutan
