# Panduan Pengembangan Backend SIMDOK

Panduan ini menjelaskan cara menjalankan, mengembangkan, dan menguji backend SIMDOK untuk MVP. Gunakan [PRD](../planning/PRD.md) sebagai acuan kebutuhan, [OpenAPI](../api/openapi.yaml) sebagai kontrak antarmuka, serta [Status API](../api/API_STATUS.md) sebagai acuan kesiapan integrasi. Endpoint yang terdokumentasi belum tentu siap digunakan sebelum pengujian dan perbaikan terkait selesai.

## 1. Teknologi dan struktur

Backend menggunakan Node.js (ES Modules), Express 5, Prisma 6, MySQL, Zod, bcrypt, dan JWT. Pengujian menggunakan Node.js Test Runner dan Supertest. Arsitektur modular yang ada dipertahankan.

```text
backend/
├── prisma/             # schema.prisma, migrasi, seed
├── src/
│   ├── app.js          # factory aplikasi dan pemasangan route
│   ├── server.js       # listener dan shutdown
│   ├── config/         # konfigurasi environment dan Prisma
│   ├── routes/         # route, autentikasi, dan otorisasi
│   ├── controllers/    # validasi input dan respons HTTP
│   ├── services/       # logika bisnis dan akses basis data
│   ├── middlewares/    # autentikasi, otorisasi, penanganan error
│   ├── utils/          # HttpError dan locking transaksi
│   └── validators/     # skema validasi Zod
├── test/
├── .env.example
└── package.json
```

Alur permintaan: route → middleware → controller → service → Prisma/MySQL. Error diteruskan ke error handler terpusat. Gunakan factory `createApp({ prismaClient, config })` dan factory service yang ada untuk menyuntikkan dependensi pada pengujian, bukan membuat koneksi Prisma baru di setiap controller.

Untuk detail komponen dan relasinya, lihat [Arsitektur Sistem](../architecture/SYSTEM_ARCHITECTURE.md) dan [Desain Basis Data](../architecture/DATABASE_DESIGN.md).

## 2. Menyiapkan lingkungan pengembangan

Prasyarat: Node.js yang kompatibel dengan Express dan Prisma yang digunakan, npm, serta database MySQL lokal khusus pengembangan.

Dari root repositori:

```powershell
cd backend
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Sesuaikan konfigurasi di `.env` dengan contoh yang tersedia:

- `DATABASE_URL`: koneksi ke database pengembangan.
- `PORT`: port HTTP (default 3000).
- `JWT_SECRET`: rahasia JWT minimal 32 karakter; gunakan nilai acak.
- `JWT_EXPIRES_IN`: masa berlaku token (default 8h).
- Variabel akun awal: ikuti `.env.example`, gunakan kredensial lokal yang tidak dipakai di lingkungan lain.

Jangan commit `.env`, password, token, atau URL database berisi kredensial.

Setelah memastikan database tujuan benar:

```powershell
npx prisma migrate deploy
npm run prisma:generate
npm run prisma:seed
npm run dev
```

**Catatan seed:** BE-01 telah lulus pada database uji baru; seed akun awal memakai role ADMIN eksplisit dan tidak mengubah akun yang sudah ada. BE-07 menambah migrasi sesi yang wajib diterapkan sebelum menjalankan backend terbaru. Verifikasi role akun lokal; jangan mengubah role akun lain secara massal.

Pemeriksaan HTTP dari terminal lain (sesuaikan port):

```powershell
Invoke-RestMethod http://localhost:3000/api/health
```

Respons health tidak membuktikan koneksi database siap; lakukan verifikasi migrasi dan request yang mengakses database. Gunakan `npm start` untuk menjalankan server tanpa mode watch. CORS saat ini belum membatasi origin; konfigurasi origin yang diizinkan sebelum deployment.

## 3. Standar implementasi API

| Lapisan | Tanggung jawab |
|---|---|
| Route | Definisi method/path, middleware akses, pemanggilan controller. |
| Validator dan controller | Validasi body, path, query; konversi tipe yang diperlukan; respons sesuai kontrak. |
| Service | Aturan domain, pemeriksaan relasi dan konflik, transaksi, query Prisma. |
| Error handler | Bentuk respons kegagalan yang konsisten; tidak membocorkan detail internal. |

- Gunakan ESM, penamaan file dan fungsi konsisten dengan modul yang ada.
- Pertahankan prefix `/api` dan bentuk payload, status HTTP, serta parameter query sesuai OpenAPI. Jangan menambah endpoint tanpa kesepakatan kontrak.
- Gunakan `select`/DTO untuk membatasi field keluaran. Jangan mengirim password hash maupun data internal yang tidak diperlukan.
- Simpan tanggal/waktu memakai Date pada layer service dan kirim representasi ISO 8601 pada API. Pertahankan zona waktu yang eksplisit pada input.
- Validasi bisnis di backend walaupun frontend sudah melakukan validasi form.
- Gunakan pagination pada endpoint daftar yang mendukungnya; pastikan filter dan perhitungan total konsisten.

Gunakan format respons yang telah ditetapkan per operasi di OpenAPI. Endpoint health merupakan pengecualian dari pola respons bisnis. Untuk kegagalan, gunakan `HttpError` dan kode error UPPER_SNAKE_CASE, misalnya:

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "Akses ditolak"
  }
}
```

Pesan di atas bersifat ilustratif; kode, status, dan field aktual mengikuti kontrak. Detail validasi bersifat kondisional sesuai implementasi controller.

| HTTP | Penggunaan |
|---|---|
| 400 | Input tidak valid atau JSON tidak sah. |
| 401 | Autentikasi gagal, token tidak valid/dicabut, atau wajib mengganti password. |
| 403 | Role tidak diizinkan atau akun nonaktif. |
| 404 | Resource tidak ditemukan. |
| 409 | Duplikasi, benturan jadwal, stok tidak mencukupi, atau konflik relasi yang sudah ditangani. |
| 500 | Kegagalan tak terduga; jangan mengekspos stack trace atau query. |

Mapping error Prisma bergantung pada service. Jangan mengasumsikan semua error P2002, P2003, P2025, dan P2034 telah dikonversi secara global. Tangani konflik yang relevan dalam perubahan masing-masing domain.

## 4. Autentikasi dan otorisasi

Urutan middleware untuk route bisnis terlindungi:

1. `authenticate`: verifikasi Bearer JWT, klaim token, status pencabutan, akun aktif, versi sesi, dan identitas pengguna dari database.
2. `requirePasswordChangeComplete`: menolak akses bisnis jika perubahan password masih diwajibkan.
3. `authorize`: periksa role sesuai kebijakan route (jika diterapkan).
4. Controller dan service: periksa scope resource dan aturan bisnis.

Role ADMIN mengelola data operasional; ANGGOTA mengakses penugasan pribadinya sesuai kebutuhan MVP. Role pengguna ditentukan dari database, bukan dianggap valid hanya karena terdapat pada token atau UI.

- Login menghasilkan token. Gunakan algoritma HS256 dan konfigurasi JWT yang ada.
- Pertahankan akses `/auth/me`, `/auth/me/password`, dan `/auth/logout` ketika pengguna wajib mengganti password. Route bisnis mengembalikan 401 dengan kode MUST_CHANGE_PASSWORD.
- Logout mencatat pencabutan token; penggunaan token yang sama harus ditolak. Reset password/perubahan status akun memutar sessionVersion dan mengosongkan sessionKeeperJti. Ganti password sendiri memutar versi dan mempertahankan hanya jti pengubah password; conditional update mencegah penimpaan reset yang berjalan bersamaan. Kedua kolom bersifat internal.
- Hash password dengan bcrypt (cost 12 pada implementasi saat ini); perhatikan batas 72 byte UTF-8. Validator login, perubahan/reset password, pembuatan akun dan seed akun baru memakai batas 72 byte UTF-8. Password baru minimal 8 karakter.
- Jangan mengandalkan penyembunyian tombol atau halaman frontend sebagai pengamanan API.

**Status akses:** BE-03 membatasi GET daftar/detail assignment ke ADMIN dan telah lulus pengujian MySQL dua anggota; ANGGOTA menggunakan GET /dashboard/me. BE-04 membatasi tujuh route baca manajemen ke ADMIN dan target PATCH akun ke ANGGOTA; masih perlu verifikasi runtime. Lihat [Status API](../api/API_STATUS.md) sebelum mengubah kebijakan atau menyatakan endpoint aman untuk integrasi.

## 5. Aturan domain yang harus dipertahankan

### 5.1 Anggota dan akun

- Data Member dan akun User memiliki tanggung jawab berbeda. Hubungkan akun anggota dengan Member sesuai model relasi.
- Alur manajemen akun anggota tidak boleh digunakan untuk mengubah akun ADMIN tanpa kebijakan eksplisit.
- BE-02 telah menghapus select member.phone; daftar akun telah lulus verifikasi Prisma nyata. Pertahankan DTO sesuai kontrak.
- Periksa relasi sebelum menghapus anggota. Jangan menghapus data akun atau histori secara otomatis untuk memaksakan penghapusan.

### 5.2 Kegiatan dan penugasan

- Jadwal kegiatan harus memiliki waktu mulai sebelum waktu selesai.
- Penugasan sederhana menggunakan pasangan `memberId` dan `eventId`. Satu anggota hanya memiliki satu assignment per kegiatan.
- Service saat ini memeriksa benturan jadwal dengan interval setengah terbuka: kegiatan yang berakhir tepat ketika kegiatan lain dimulai tidak dianggap bertumpuk.
- Pertahankan transaksi dan mekanisme row lock yang sudah digunakan oleh assignment untuk mencegah dua request bersamaan menghasilkan benturan. Saat update, pertahankan urutan locking yang konsisten.
- Perubahan jadwal kegiatan yang telah memiliki penugasan atau alokasi dibatasi oleh aturan service; jangan menonaktifkan mekanisme EVENT_SCHEDULE_LOCKED secara diam-diam.
- Jangan menambahkan ketergantungan pada EventTask atau perubahan status workflow sebagai syarat membuat penugasan MVP.

- Penolakan penghapusan oleh FK tidak boleh menghapus relasi secara paksa: anggota berakun/relasi mengembalikan MEMBER_HAS_DEPENDENCIES, kegiatan dengan EventTask EVENT_HAS_DEPENDENCIES, penugasan berhistori ASSIGNMENT_HAS_HISTORY (HTTP 409).

### 5.3 Peralatan

- Master equipment dan alokasi event adalah resource berbeda.
- Upsert alokasi mengganti jumlah alokasi pada pasangan event/peralatan yang sama, bukan menambahkan jumlah setiap kali request diterima.
- Validasi ketersediaan berdasarkan jadwal yang bertumpuk, bukan hanya menjumlahkan seluruh alokasi tanpa mempertimbangkan waktu.
- Gunakan puncak penggunaan bersamaan dalam interval `[startTime, endTime)` untuk validasi alokasi, bukan jumlah seluruh event yang bersinggungan. Pertahankan transaksi serializable. Uji overlap parsial dan request paralel; verifikasi MySQL BE-06 telah lulus.

### 5.4 Dashboard

- Tampilkan metrik yang maknanya dapat dipastikan dari data operasional.
- `upcomingEventsCount` mencakup kegiatan yang belum berakhir, termasuk yang sedang berlangsung.
- `activeAssignmentsCount` dan `activeAssignments` menggunakan interval event `[startTime, endTime)` dan mengecualikan status DITOLAK, DIBATALKAN, SELESAI. Field konfirmasi/personel tetap P1.
- Dashboard anggota menggunakan identitas anggota dari sesi terautentikasi, bukan ID anggota yang dipilih oleh client.
- EventTask, histori, alur konfirmasi, dan notifikasi bukan prasyarat MVP. Field notifikasi kosong tidak membuktikan fitur notifikasi sudah tersedia.

## 6. Perubahan skema dan migrasi

1. Periksa schema Prisma, migrasi yang telah diterapkan, model relasi, serta data yang berpotensi terdampak.
2. Pastikan perubahan diperlukan oleh kebutuhan yang disepakati; sinkronkan dengan Desain Basis Data dan OpenAPI bila berdampak pada kontrak.
3. Buat migrasi pada database lokal terisolasi. Periksa SQL yang dihasilkan sebelum menerapkannya terhadap data penting.
4. Uji database baru dan database yang telah memiliki data. Pastikan constraint, seed, dan relasi masih bekerja.
5. Commit schema dan file migrasi yang terkait dalam perubahan yang sama.

Jangan mengedit migrasi yang telah diterapkan untuk mengubah riwayatnya, menghapus foreign key demi menghindari error, atau menjalankan reset pada database yang berisi data penting. Lakukan backup sebelum migrasi berisiko. Bila migrasi membutuhkan transformasi data, rencanakan dan verifikasi hasilnya terlebih dahulu.

## 7. Strategi pengujian

Jalankan perintah dari direktori `backend/`. Tes terarah dapat dimulai dengan:

```powershell
node --test test/auth.login.test.js
node --test test/auth.password-access.test.js
node --test test/assignments.test.js
node --test test/event-equipment.test.js
```

Gunakan konfigurasi environment pengujian yang valid. Untuk suite lengkap:

```powershell
npm test
```

Semua tes integrasi MySQL bersifat opt-in dan memeriksa database lokal berakhiran _test. `npm test` tanpa flag hanya menjalankan tes non-DB. Untuk tes konkurensi assignment aktifkan SIMDOK_ASSIGNMENT_RACE_DB_TEST=1; logout terpisah SIMDOK_AUTH_LOGOUT_DB_TEST=1; alur BE-07 SIMDOK_AUTH_LIFECYCLE_DB_TEST=1. Jalankan masing-masing terpisah, gunakan migrasi lengkap, dan pastikan akun ADMIN seed aktif serta kredensial lokal sesuai. Jangan jalankan integrasi pada database produksi atau data bersama yang penting.

Cakupan verifikasi minimum sebelum menyatakan API P0 siap:

| Domain | Skenario minimum |
|---|---|
| Auth dan akun | Login benar/salah, token kedaluwarsa/dicabut, wajib ganti password, nonaktif, larangan role, reset dan daftar akun. |
| Member dan event | CRUD, input invalid, pagination, perubahan jadwal terkunci, dan konflik penghapusan terkait FK. |
| Assignment | Pasangan duplikat, benturan jadwal, interval berbatas tepat, dua request paralel, update, dan pembatasan akses dua anggota berbeda. |
| Equipment | Stok cukup/tidak cukup, upsert, beberapa overlap parsial, konkurensi, serta penghapusan terkait alokasi. |
| Dashboard | Ringkasan sesuai fixture dan scope pengguna; tidak menampilkan fitur P1 sebagai data nyata. |
| Kontrak | Status HTTP, bentuk respons, field wajib/nullable, kode error dan pagination sesuai OpenAPI. |

Keberadaan file tes tidak membuktikan hasil lulus. Catat perintah, konfigurasi uji yang relevan (tanpa rahasia), hasil, dan gap yang ditemukan pada PR perubahan kode.

## 8. Urutan pengembangan dan kolaborasi

Gunakan daftar BE-01 sampai BE-08 di [Status API](../api/API_STATUS.md) sebagai daftar pekerjaan; tidak perlu menduplikasinya di sini.

Prioritas setelah handover:

1. Gunakan modul inti yang telah lulus verifikasi bersama frontend, dimulai dari auth dan dashboard.
2. Catat hasil verifikasi BE-04 saat integrasi serta uji operasi kandidat sebelum mengganti mock.
3. Pertahankan kontrak dan fokus pada temuan integrasi nyata; hindari refaktor dan fitur baru yang tidak diperlukan.
4. Tinjau audit dependency dan kebijakan deployment sebelum menyatakan siap produksi. Tunda P1 hingga disepakati.

Untuk setiap perubahan backend:

- Buat branch berdasarkan satu kebutuhan yang jelas.
- Implementasikan dan uji perubahan sesuai kontrak yang disepakati.
- Jika kontrak berubah, koordinasikan dengan frontend, perbarui OpenAPI dan status API pada perubahan yang sama, serta sesuaikan contoh mock bila diperlukan.
- Buat commit berdasarkan perubahan bermakna. Jelaskan cakupan, pengujian, risiko, dan perubahan kontrak pada PR.
- Frontend dapat bekerja paralel menggunakan [Panduan Frontend](FRONTEND_GUIDE.md) dan mock sesuai OpenAPI. Ganti mock dengan API nyata hanya setelah status kesiapan dan pengujian terkait dipastikan.

Panduan ini tidak menyatakan bahwa seluruh backend telah selesai. Kesiapan setiap operasi ditentukan oleh kode, kontrak yang disepakati, dan hasil pengujian aktual.
