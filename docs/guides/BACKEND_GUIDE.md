# BACKEND_GUIDE — Panduan Pengembangan Backend SIMDOK

## 1. Struktur Saat Ini vs Direkomendasikan

Struktur eksisting (dipertahankan, terbukti rapi):

```
backend/
├── prisma/            # schema, migrations, seed
├── src/
│   ├── app.js         # komposisi + DI
│   ├── server.js      # listener + shutdown
│   ├── config/        # env (zod), prisma
│   ├── routes/        # endpoint per domain
│   ├── controllers/   # validasi zod + status HTTP
│   ├── services/      # business logic + transaksi
│   ├── middlewares/   # authenticate, errorHandler
│   ├── utils/         # httpError, transactionLocks
│   └── validators/    # skema zod
└── test/              # node --test + supertest
```

Penambahan yang direkomendasikan (mengikuti pola yang sama, tanpa mengubah lapisan):

```
src/
├── middlewares/authorize.js        # guard role
├── services/equipment.service.js
├── services/notification.service.js
├── services/account.service.js
├── services/dashboard.service.js
├── routes/equipment.routes.js
├── routes/notifications.routes.js
├── routes/admin.routes.js          # kelola akun
├── controllers/...                 # satu pasang per domain
└── validators/...
```

## 2. Konvensi Penulisan Kode

- **ES Modules** (`"type": "module"`), `import`/`export` — eksisting **[FAKTA]**.
- Nama file: kebab-case + `.service.js` / `.controller.js` / `.routes.js` / `.validator.js`.
- Service dibuat lewat factory `createXService({ prisma, ... })` untuk testability — pola eksisting dipertahankan.
- Error bisnis: `throw new HttpError(status, CODE, message)`; kode error PascalCase terdaftar di openapi.yaml.
- Tidak ada logika bisnis di controller; controller hanya parse, validasi, panggil service, kirim response.
- Waktu: simpan UTC; terima ISO 8601 dengan offset (zod `z.string().datetime({ offset: true })`).
- Query raw hanya untuk `SELECT ... FOR UPDATE` (pola eksisting `transactionLocks.js`).

## 3. Tanggung Jawab Implementasi API

1. Setiap endpoint baru **harus** sesuai `docs/api/openapi.yaml` (path, method, role, field, error code). Perbedaan = bug.
2. Urutan middleware: `authenticate` → `authorize(...)` → controller.
3. Scope ANGGOTA: service menerima `actor = { userId, role, memberId }` dan memfilter/menolak sesuai kepemilikan.
4. Setiap operasi penugasan/event yang menyentuh data anggota juga menulis `notifications` dan `assignment_status_history` dalam transaksi yang sama.
5. Pisahkan `EventTask.status` (lifecycle: `BELUM_DIMULAI`, `SIAP_DIKERJAKAN`, `BERJALAN`, `SELESAI`, `DIBATALKAN`) dari `staffingStatus` (hasil kalkulasi Assignment: `BELUM_DITUGASKAN`, `MENUNGGU_KONFIRMASI`, `KURANG_PERSONEL`, `TERPENUHI`). Mutasi Assignment tidak boleh otomatis mengubah lifecycle EventTask.
5. Validasi zod `.strict()` untuk body; query memakai `z.coerce` dan default (pola eksisting).

## 4. Aturan Autentikasi & Otorisasi

- JWT HS256, payload `{ sub: userId, jti }`, `JWT_SECRET` minimal 32 karakter (env zod) **[FAKTA]**.
- `authenticate` memverifikasi signature, klaim, revocation, user ada, dan `isActive`.
- `authorize('ADMIN')`: role bukan ADMIN → `403 FORBIDDEN`.
- `authorize('ANGGOTA')` dipakai endpoint khusus anggota (`/assignments/my`, `/dashboard/me`).
- Endpoint baca campuran (`/events`, `/members`): semua role lolos `authenticate`, tetapi service membatasi konten per role.
- Login rate-limit direkomendasikan saat hardening (mis. pembatasan sederhana in-memory per IP+username).

## 5. Konvensi Database & Migration

- Semua perubahan skema lewat `prisma migrate dev --name <nama>`, jangan edit SQL migration yang sudah di-commit.
- Urutan migration per DATABASE_DESIGN.md §7 (M1 role/akun → M2a struktur task/assignment → M2b backfill → M2c constraint/drop struktur lama → M3 notifikasi → M4 event/member).
- Backfill data dilakukan melalui script terkontrol dengan laporan preview; jangan menyimpulkan status Assignment lama hanya dari tanggal event.
- Migration untuk generated column `active_flag` dan unique index dapat memerlukan SQL migration manual yang kompatibel dengan MariaDB; jangan mengedit migration yang sudah diterapkan di database bersama.
- `prisma db seed` untuk: katalog service (upsert, eksisting **[FAKTA]**) + akun ADMIN dari env.
- Naming: tabel jamak snake_case, kolom snake_case, Prisma model PascalCase dengan `@map`.

## 6. Transaksi & Konkurensi (pola baku)

```js
await prisma.$transaction(async (tx) => {
  // 1. lock EventTask, member terkait, dan event (urutan lock konsisten)
  // 2. hitung acceptedCount + pendingCount dan validasi kapasitas
  // 3. validasi akun aktif, Assignment aktif ganda, benturan jadwal
  // 4. tulis Assignment + assignment_status_history bila ada transisi
  // 5. tulis notifikasi dalam transaksi yang sama
  // 6. hitung ulang staffingStatus/metrik; JANGAN ubah EventTask.status
}, { isolationLevel: 'ReadCommitted' }); // Serializable untuk perubahan jadwal event
```

- Error mapping: `P2002` → 409 duplikat; `P2034` → 409 concurrent; `P2025` → 404 (pola eksisting **[FAKTA]**).
- Kapasitas: hanya boleh menambah Assignment bila `acceptedCount + pendingCount < requiredMemberCount`; penolakan/pembatalan melepas slot.
- `acceptedCount` mencakup `DITERIMA`, `BERJALAN`, `SELESAI`; `pendingCount` hanya `MENUNGGU_KONFIRMASI`.
- `staffingStatus` dihitung terpisah dan tidak disimpan sebagai pengganti lifecycle EventTask.
- Jangan pernah menulis notifikasi di luar transaksi perubahan data.

### 5.1 Constraint aktif dan histori

Rancangan `active_flag` menggunakan generated column dan unique index `(event_task_id, member_id, active_flag)` agar satu anggota tidak memiliki lebih dari satu Assignment aktif pada pekerjaan yang sama, tetapi masih dapat ditugaskan ulang setelah Assignment sebelumnya ditolak/dibatalkan.

```sql
ALTER TABLE assignments
  ADD COLUMN active_flag TINYINT(1)
  GENERATED ALWAYS AS (
    CASE WHEN status IN ('MENUNGGU_KONFIRMASI','DITERIMA','BERJALAN')
         THEN 1 ELSE NULL END
  ) STORED;

CREATE UNIQUE INDEX assignments_active_unique
  ON assignments (event_task_id, member_id, active_flag);
```

Validasi aplikasi dan lock transaksi tetap wajib; unique index menjadi lapisan perlindungan tambahan. `assignment_status_history.assignment_id` menggunakan `ON DELETE RESTRICT` agar histori tidak hilang karena penghapusan Assignment.

## 7. Persyaratan Pengujian

- Runner: `node --test` + supertest **[FAKTA]**.
- Setiap endpoint baru minimal punya: happy path, validasi gagal, otorisasi (401/403), dan kasus bisnis konflik utama.
- Unit test service memakai fake prisma/`createApp({ prismaClient })` seperti pola eksisting.
- Integration test alur penting: penugasan end-to-end dengan notifikasi; ubah jadwal event; stok peralatan.
- `npm test` harus hijau sebelum tiap commit fitur.

## 8. Menjalankan Lokal

```powershell
# dari backend/
Copy-Item .env.example .env   # lalu isi DATABASE_URL & JWT_SECRET
npm install
npm run prisma:generate
npm run prisma:migrate       # buat/terapkan skema
npm run prisma:seed
npm run dev                  # http://localhost:3000/api/health
```

XAMPP: pastikan MySQL/MariaDB berjalan, buat database `simdok` kosong terlebih dahulu.
