# API Status — SIMDOK

| Informasi | Keterangan |
| --- | --- |
| Versi dokumen | 1.2 |
| Tanggal | 30 Desember 2026 |
| Baseline | Branch `feat/backend-health-readiness` dari commit `432ee81` |
| Kontrak | [OpenAPI 3.3.0](openapi.yaml) (format OpenAPI 3.0.3) |
| Ruang lingkup | [PRD v1.1](../planning/PRD.md) — penugasan sederhana |
| Hasil verifikasi | Lima tes health dan readiness lulus. Dari 264 tes regresi lokal, 255 lulus, 0 gagal dan 9 tes integrasi database dilewati. |

OpenAPI mendefinisikan permintaan dan respons API. Matriks ini mengikuti atribut `x-status-integrasi` pada setiap operasi. Perbarui kedua dokumen saat status berubah.

## 1. Ringkasan

| Status | Jumlah | Makna dan tindakan frontend |
| --- | ---: | --- |
| kandidat | 13 | Kontrak cocok dengan audit statis. Siapkan UI, mock sesuai kontrak, uji API lokal sebelum mengaktifkan integrasi nyata. |
| perlu-review-akses | 8 | Pembatasan akses/objek telah diterapkan, tetapi bukti integrasi MySQL tertentu belum lengkap. Gunakan mock atau data uji lokal untuk pengembangan ADMIN; jangan rilis sebelum server aman. |
| terblokir | 0 | Masalah akses atau verifikasi perbaikan yang belum selesai. Gunakan mock sementara untuk UI ADMIN; jangan gunakan endpoint terblokir dalam demo final. |
| siap-integrasi | 14 | Backend telah lulus pengujian runtime terkait; siap dihubungkan oleh frontend sesuai role dan kontrak. Belum berarti UI terintegrasi atau siap produksi. |
| terbatas | 0 | Response ada, tetapi UI P0 hanya memakai field yang selaras dengan penugasan sederhana. |
| di-luar-p0 | 5 | Pekerjaan P1; tidak dibutuhkan frontend MVP. |
| **Total** | **40** | **35 operasi P0, 5 operasi P1.** |

**Status siap-integrasi ditetapkan berdasarkan hasil pengujian aktual.** Daftar akun (main 8b76f69) serta daftar/detail penugasan ADMIN (main 2200dc3) telah lulus verifikasi MySQL uji pada 25 Desember 2026. Dashboard ADMIN dan ANGGOTA (main 55b63d1) lulus 9 tes dan 1 integrasi MySQL pada 26 Desember 2026 untuk field P0 saja. Pembuatan penugasan (BE-03), upsert alokasi (BE-06), serta login, me, perubahan password, logout dan pembuatan akun (BE-07) juga lulus alur MySQL terkait. Operasi lain mengikuti status masing-masing; tidak semua integrasi dijalankan ulang setelah migrasi sesi.

### Akses dan URL

- Base URL lokal: `http://localhost:3000/api`. Tabel hanya menuliskan path relatif ke base URL; jangan menggandakan /api.
- Akses publik mencakup `/health`, `/ready` dan `/auth/login`. Operasi lain memakai header `Authorization: Bearer <accessToken>`.
- Role aktual menunjukkan middleware pada kode yang diaudit beserta perubahan yang telah dicatat, bukan klaim semua pengujian akses lulus. Kolom UI P0 adalah penggunaan yang diperbolehkan menurut rancangan frontend PRD.
- ANGGOTA tidak boleh menggunakan endpoint manajemen global untuk mengambil penugasan/data anggota lain. Dashboard pribadi menggunakan memberId dari sesi.
- Notasi `{id}`, `{eventId}`, dan `{equipmentId}` merupakan parameter path, bukan query. ID diperoleh dari API; jangan hardcode ID contoh.

## 2. Matriks endpoint

Seluruh 40 operasi berikut bersumber dari OpenAPI saat ini. Detail jenis data, kode error per operasi, request dan example dapat dilihat pada file tersebut.

### 1. Health

| Method | Path | Role aktual | UI P0 | Status | Tindakan / catatan |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/health` | PUBLIK | PUBLIK | siap-integrasi (P0) | HTTP 200 dengan `status: ok` saat aplikasi merespons tanpa mengakses database. |
| GET | `/ready` | PUBLIK | PUBLIK | siap-integrasi (P0) | HTTP 200 dengan `ready` dan `connected` jika SELECT 1 berhasil. HTTP 503 dengan `not_ready` dan `unavailable` jika pemeriksaan gagal atau melebihi 3 detik. |

Pengujian lokal pada 30 Desember 2026 menunjukkan bahwa `/health` tetap merespons saat MySQL mati. Pada kondisi yang sama, `/ready` mengembalikan 503, lalu 200 setelah MySQL aktif. Tes otomatis juga mencakup batas waktu dan memastikan respons tidak memuat detail kesalahan internal.

### 2. Auth

| Method | Path | Role aktual | UI P0 | Status | Tindakan / catatan |
| --- | --- | --- | --- | --- | --- | --- |
| POST | `/auth/login` | PUBLIK | PUBLIK | siap-integrasi (P0) | Form identifier + password; siapkan admin seed yang benar, cek login akun aktif dan tidak aktif. BE-07: login dua role dan akun nonaktif teruji di MySQL. |
| GET | `/auth/me` | ADMIN, ANGGOTA | ADMIN, ANGGOTA | siap-integrasi (P0) | Ambil data.user saat login lalu gunakan data dari /me untuk memperbarui profil dan role; tanpa hash password. BE-07: profil sesi valid dan penolakan sesi lama teruji. |
| PATCH | `/auth/me/password` | ADMIN, ANGGOTA | ADMIN, ANGGOTA | siap-integrasi (P0) | Kirim currentPassword dan newPassword; 401 INVALID_CURRENT_PASSWORD tetap di form. Setelah sukses panggil /me, lalu lanjut dashboard. BE-07: sesi sekarang dipertahankan, sesi lain dicabut. |
| POST | `/auth/logout` | ADMIN, ANGGOTA | ADMIN, ANGGOTA | siap-integrasi (P0) | Panggil API untuk mencabut jti; setelah berhasil hapus sesi UI. Uji token lama ditolak. BE-07: logout dan penggunaan ulang token teruji. |

### 3. Accounts

| Method | Path | Role aktual | UI P0 | Status | Tindakan / catatan |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/admin/accounts` | ADMIN | ADMIN | siap-integrasi (P0) | BE-02 lulus: GET 200 pada MySQL uji, pagination, relasi Member tanpa phone/passwordHash, dan penolakan ANGGOTA 403. Frontend ADMIN dapat menghubungkan API nyata; review PATCH target akun tetap BE-04. |
| POST | `/admin/accounts` | ADMIN | ADMIN | siap-integrasi (P0) | Kirim memberId, username, email, password; tangani duplikat 409 dan member tidak ditemukan 404. Akun baru wajib ganti password saat login. BE-07: pembuatan akun ANGGOTA melalui API nyata teruji. |
| PATCH | `/admin/accounts/{id}` | ADMIN | ADMIN | perlu-review-akses (P0) | Kode membatasi target ANGGOTA; perubahan status/reset password ADMIN ditolak 403. Tunggu verifikasi runtime BE-04. |

### 4. Members

| Method | Path | Role aktual | UI P0 | Status | Tindakan / catatan |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/members` | ADMIN | ADMIN | perlu-review-akses (P0) | Middleware ADMIN telah diterapkan; tunggu verifikasi runtime BE-04. |
| POST | `/members` | ADMIN | ADMIN | kandidat (P0) | Form fullName dan division; setelah 201 refresh daftar. |
| GET | `/members/{id}` | ADMIN | ADMIN | perlu-review-akses (P0) | Middleware ADMIN telah diterapkan; tunggu verifikasi runtime BE-04. |
| PUT | `/members/{id}` | ADMIN | ADMIN | kandidat (P0) | PUT fullName/division; tangani 404. |
| DELETE | `/members/{id}` | ADMIN | ADMIN | kandidat (P0) | Dialog konfirmasi; tangani 409 MEMBER_HAS_ASSIGNMENTS atau MEMBER_HAS_DEPENDENCIES untuk akun terkait/relasi. Konflik relasi lulus verifikasi BE-06; penghapusan sukses dengan MySQL masih perlu diuji. |

### 5. Services

| Method | Path | Role aktual | UI P0 | Status | Tindakan / catatan |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/services` | ADMIN, ANGGOTA | ADMIN | kandidat (P0) | Katalog untuk pilihan layanan kegiatan, items tanpa pagination. ANGGOTA tidak memerlukan halaman katalog P0; jangan membuat CRUD katalog. |

### 6. Events

| Method | Path | Role aktual | UI P0 | Status | Tindakan / catatan |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/events` | ADMIN | ADMIN | perlu-review-akses (P0) | Middleware ADMIN telah diterapkan; tunggu verifikasi runtime BE-04. |
| POST | `/events` | ADMIN | ADMIN | kandidat (P0) | POST dengan serviceIds, waktu ISO 8601; description boleh tidak dikirim. 404 SERVICE_NOT_FOUND. |
| GET | `/events/{id}` | ADMIN | ADMIN | perlu-review-akses (P0) | Middleware ADMIN telah diterapkan; tunggu verifikasi runtime BE-04. |
| PUT | `/events/{id}` | ADMIN | ADMIN | kandidat (P0) | PUT penuh; description wajib (boleh null). Ketika masih ada assignment/alokasi, perubahan jadwal bisa 409 EVENT_SCHEDULE_LOCKED. |
| DELETE | `/events/{id}` | ADMIN | ADMIN | kandidat (P0) | Konfirmasi penghapusan; 409 EVENT_HAS_DEPENDENCIES untuk penugasan, alokasi, atau EventTask. Konflik relasi lulus verifikasi BE-06; penghapusan sukses dengan MySQL masih perlu diuji. |

### 7. Event Tasks

| Method | Path | Role aktual | UI P0 | Status | Tindakan / catatan |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/event-tasks` | ADMIN, ANGGOTA | — | di-luar-p0 (P1) | Tidak dipakai pada P0; eventId wajib dan pagination. Pertahankan kontrak untuk P1. |
| POST | `/event-tasks` | ADMIN | — | di-luar-p0 (P1) | Tidak dipakai pada P0; serviceId harus terdaftar di event (422). Jangan jadikan prasyarat penugasan sederhana. |
| GET | `/event-tasks/{id}` | ADMIN, ANGGOTA | — | di-luar-p0 (P1) | Tidak dipakai pada P0. |
| PUT | `/event-tasks/{id}` | ADMIN | — | di-luar-p0 (P1) | Tidak dipakai pada P0; PUT parsial minimal satu field, tidak mengubah status/eventId. |
| DELETE | `/event-tasks/{id}` | ADMIN | — | di-luar-p0 (P1) | Tidak dipakai pada P0; konflik bila masih memiliki assignment. |

### 8. Assignments

| Method | Path | Role aktual | UI P0 | Status | Tindakan / catatan |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/assignments` | ADMIN | ADMIN | siap-integrasi (P0) | BE-03 lulus: ADMIN 200, ANGGOTA 403; gunakan /dashboard/me untuk tugas pribadi. |
| POST | `/assignments` | ADMIN | ADMIN | siap-integrasi (P0) | Kirim memberId dan eventId; tangani 409 ASSIGNMENT_ALREADY_EXISTS dan ASSIGNMENT_SCHEDULE_CONFLICT. Tidak mengirim status/eventTaskId. BE-03: pembuatan assignment melalui API nyata teruji. |
| GET | `/assignments/{id}` | ADMIN | ADMIN | siap-integrasi (P0) | BE-03 lulus: ADMIN 200, ANGGOTA 403 untuk ID sendiri maupun anggota lain. |
| PUT | `/assignments/{id}` | ADMIN | ADMIN | kandidat (P0) | PUT memberId dan eventId; tangani konflik dan refresh daftar setelah blocker akses selesai. |
| DELETE | `/assignments/{id}` | ADMIN | ADMIN | kandidat (P0) | Hapus fisik, bukan ubah status DIBATALKAN; 409 ASSIGNMENT_HAS_HISTORY jika punya riwayat status. Konflik relasi lulus verifikasi BE-06; penghapusan sukses dengan MySQL masih perlu diuji. |

### 9. Equipment

| Method | Path | Role aktual | UI P0 | Status | Tindakan / catatan |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/equipment` | ADMIN | ADMIN | perlu-review-akses (P0) | Middleware ADMIN telah diterapkan; tunggu verifikasi runtime BE-04. |
| POST | `/equipment` | ADMIN | ADMIN | kandidat (P0) | Form name, totalQuantity, description opsional; 409 EQUIPMENT_NAME_ALREADY_EXISTS. |
| GET | `/equipment/{id}` | ADMIN | ADMIN | perlu-review-akses (P0) | Middleware ADMIN telah diterapkan; tunggu verifikasi runtime BE-04. |
| PUT | `/equipment/{id}` | ADMIN | ADMIN | kandidat (P0) | PUT name/totalQuantity/description opsional. Tangani 409 EQUIPMENT_QUANTITY_BELOW_ALLOCATED. |
| DELETE | `/equipment/{id}` | ADMIN | ADMIN | kandidat (P0) | Konfirmasi; 409 EQUIPMENT_HAS_ALLOCATIONS. |

### 10. Event Equipment

| Method | Path | Role aktual | UI P0 | Status | Tindakan / catatan |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/events/{eventId}/equipment` | ADMIN | ADMIN | perlu-review-akses (P0) | Middleware ADMIN telah diterapkan; tunggu verifikasi runtime BE-04. |
| POST | `/events/{eventId}/equipment` | ADMIN | ADMIN | siap-integrasi (P0) | POST upsert menghasilkan 200; quantity mengganti jumlah sebelumnya. Tangani 409 EQUIPMENT_STOCK_INSUFFICIENT; validasi puncak penggunaan bersamaan, bukan jumlah semua overlap. Jangan hitung stok final di UI. BE-06: upsert, overlap parsial, dan konflik paralel teruji. |
| DELETE | `/events/{eventId}/equipment/{equipmentId}` | ADMIN | ADMIN | kandidat (P0) | DELETE dengan eventId dan equipmentId; refresh daftar alokasi. |

### 11. Dashboard

| Method | Path | Role aktual | UI P0 | Status | Tindakan / catatan |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/dashboard/admin` | ADMIN | ADMIN | siap-integrasi (P0) | Gunakan upcomingEventsCount, activeAssignmentsCount (nonterminal dan jadwal berlangsung), membersByStatus, indikasi lowStockEquipment. BE-05 lulus pada MySQL; metrik konfirmasi/personel tetap P1. |
| GET | `/dashboard/me` | ANGGOTA | ANGGOTA | siap-integrasi (P0) | Gunakan upcomingAssignments (penugasan nonterminal dengan event.endTime > sekarang), activeAssignments (subset jadwal berlangsung), jadwal dan detail item. BE-05 lulus pada MySQL. Jangan tampilkan tombol terima/tolak atau notifikasi; jangan gunakan daftar global. |

## 3. Blocker dan pekerjaan prioritas backend

Rekap berikut mencatat perbaikan kode, bukti pengujian dan pekerjaan tersisa. Handover tidak menggantikan pengujian end-to-end bersama.

| ID | Prioritas | Masalah / cakupan | Kriteria penutupan |
| --- | --- | --- | --- |
| BE-01 | P0 | Selesai — 7 unit test lulus; migrasi dan seed pada database MySQL uji baru berhasil, akun ADMIN aktif, login 200 sebelum/sesudah seed ulang; ID, jumlah akun dan updatedAt tidak berubah. | Database uji baru setelah migrasi dan seed mempunyai admin yang benar; login memperoleh role ADMIN; tidak mengubah akun lain tanpa verifikasi. |
| BE-02 | P0 | Selesai — select member.phone dihapus; 27/27 tes akun dan 1/1 integrasi MySQL lulus pada 25 Desember 2026 (main 8b76f69). | Perbaiki select berdasarkan schema yang disepakati; GET 200 aktual, pagination dan AccountListItem (tanpa phone) sesuai kontrak, tanpa password hash; uji pada Prisma nyata. |
| BE-03 | P0 | Selesai — 19 tes assignment/dashboard dan 1 tes integrasi MySQL dua ANGGOTA lulus pada 25 Desember 2026 (main 2200dc3). | Route umum hanya ADMIN, ANGGOTA menggunakan /dashboard/me dan hanya melihat penugasan sendiri. |
| BE-04 | P0 | Kode diperbaiki — tujuh route baca manajemen dibatasi ADMIN dan PATCH akun hanya menargetkan ANGGOTA; 88 tes regresi lulus. Integrasi MySQL khusus BE-04 belum tercatat; ditunda hingga integrasi bersama. | Uji runtime role ADMIN/ANGGOTA, akses tanpa token, serta larangan perubahan target ADMIN dan perubahan akun ANGGOTA yang sah. |
| BE-05 | P0 | Selesai — 9 tes dashboard dan 1 tes integrasi MySQL lulus pada 26 Desember 2026 (main 55b63d1). | Metrik P0 mengikuti jadwal, status terminal dikecualikan, scope pengguna dan stok teruji. Field P1 tetap bukan kebutuhan UI. |
| BE-06 | P0 | Selesai — 85 tes regresi dan 1 integrasi MySQL lulus pada 26 Desember 2026 (main 629d0ea). | Verifikasi kasus relasi Member–User, Event–EventTask, Assignment–History, dan alokasi jadwal. Tidak terjadi kehilangan data; error ditangani sesuai kontrak yang disepakati. |
| BE-07 | P0 | Selesai — migrasi sesi & Prisma Client berhasil; 192/192 tes yang dieksekusi pada regresi lulus (8 integrasi opt-in dilewati), 1/1 integrasi lifecycle MySQL lulus pada 26 Desember 2026 (main 8b5fe55). | Pengujian token dicabut/kedaluwarsa, wajib ganti password, reset/nonaktif, izin role, input invalid dan duplikasi/benturan lulus. |
| BE-08 | P1 | Workflow EventTask, konfirmasi, riwayat, dan notifikasi belum menjadi kebutuhan inti. | Tidak memblokir P0; implementasi lanjutan hanya setelah kesepakatan tim. |

BE-03 menerapkan dan memverifikasi pembatasan route umum ke ADMIN. Pembatasan pada UI saja tidak menyelesaikan risiko akses API. BE-04 mencakup GET /members, GET /members/{id}, GET /events, GET /events/{id}, GET /equipment, GET /equipment/{id}, GET /events/{eventId}/equipment, dan PATCH /admin/accounts/{id}; katalog layanan baca saja tidak wajib bagi ANGGOTA di UI P0.

## 4. Alur integrasi paralel per modul

| Tahap | Backend Developer | Frontend Developer | Syarat integrasi nyata |
| --- | --- | --- | --- |
| 1. Fondasi dan login | BE-01, BE-07; health, login, me, password, logout. | Scaffold React/Vite/TS, modul API, layout/route guard, halaman login dan ganti password. | BE-01/07 lulus; login ADMIN/ANGGOTA, token, perubahan password dan logout siap diintegrasikan, role dari data.user/me. |
| 2. Anggota & akun | BE-02, BE-04; CRUD anggota, akun, pagination dan hak akses. | Form/tabel anggota dan akun; daftar akun dapat menggunakan API nyata, mock untuk route yang masih perlu review. | Query akun berjalan pada Prisma nyata dan izin objek teruji. |
| 3. Kegiatan & layanan | CRUD event, katalog layanan, validasi jadwal, BE-04/06. | Form layanan dengan ID dari API, input tanggal/waktu, tabel dan detail event. | CRUD dan konflik bisnis teruji; role baca sesuai PRD. |
| 4. Penugasan sederhana | BE-03; CRUD assignment dan uji jadwal dua anggota. | Form admin dengan memberId/eventId, API nyata untuk daftar/detail ADMIN, dashboard/tampilan tugas pribadi melalui /dashboard/me. | Route umum aman, penugasan baru terlihat oleh anggota yang tepat, duplikat/benturan ditolak. |
| 5. Peralatan | BE-04/06; CRUD master dan alokasi termasuk overlap. | Tabel peralatan, form alokasi di detail event, error stok, mock bila perlu. | Upsert 200, jumlah mengganti nilai lama, penghapusan dan conflict berjalan. |
| 6. Dashboard | BE-05; verifikasi metrik dan scope. | Ringkasan ADMIN dan tugas pribadi ANGGOTA, hanya field P0. | Angka dan data relevan sesuai data uji; tidak menampilkan workflow/notifikasi palsu. |
| 7. Uji bersama | Jalankan pengujian backend dan perbaiki blocker. | Matikan mock per modul yang lolos, uji alur lintas role dan UI responsif. | Checklist PRD P0 terpenuhi, tidak ada mock tersembunyi saat demo. |

Tidak perlu menunggu satu tahap selesai untuk mulai membuat UI tahap berikutnya. Mock dapat membantu mengembangkan UI lebih dahulu, tetapi endpoint terblokir tidak boleh dianggap siap hanya karena tampilan sudah dibuat.

## 5. Panduan penggunaan mock dan integrasi

### 5.1 Data mock

1. Gunakan schema dan example dari [openapi.yaml](openapi.yaml) sebagai dasar tipe TypeScript dan fixture, bukan seluruh kolom Prisma.
2. Simulasikan status HTTP serta envelope yang sama. Sukses bisnis berbentuk `{ success: true, data: ... }`; `/health` dan `/ready` mengembalikan objek langsung tanpa pembungkus, termasuk pada respons 503. Daftar berpaginasi menggunakan `data.items` dan `data.pagination`. Katalog layanan dan alokasi per event hanya `data.items`.
3. Buat data terpisah untuk akun ADMIN dan dua ANGGOTA berbeda. ID contoh bersifat simulasi, bukan konstanta produksi. Jangan memasukkan token/kredensial asli ke fixture.
4. Daftar akun mengikuti AccountListItem tanpa phone dan telah lulus verifikasi backend; daftar/detail assignment umum siap dihubungkan khusus UI ADMIN (BE-03).
5. Uji loading, empty state, sukses, 400, 401, 403, 404, 409 dan 500 sesuai kemungkinan operasi.
6. Pisahkan implementasi mock dari HTTP client agar bisa dinonaktifkan per modul tanpa merombak halaman.

### 5.2 Menangani error dan sesi

| HTTP / error.code | Perilaku UI |
| --- | --- |
| 400 VALIDATION_ERROR | Tampilkan informasi validasi form; details bersifat opsional dan path berbentuk array. |
| 400 INVALID_JSON | Periksa body dan Content-Type; tampilkan pesan yang mudah dipahami. |
| 401 AUTHENTICATION_REQUIRED / INVALID_TOKEN / TOKEN_REVOKED | Bersihkan sesi yang tidak valid dan arahkan ke login. |
| 401 MUST_CHANGE_PASSWORD | Pertahankan token valid; arahkan ke halaman ubah password, bukan logout. |
| 401 INVALID_CURRENT_PASSWORD | Tetap pada form ubah password dan tampilkan error. |
| 401 INVALID_CREDENTIALS | Tetap pada form login, tampilkan pesan kredensial salah. |
| 403 FORBIDDEN / ACCOUNT_INACTIVE | Tampilkan akses ditolak atau akun nonaktif, jangan tampilkan data. |
| 404 | Resource/route tidak ditemukan; cek URL dan ID. |
| 409 | Konflik bisnis; gunakan error.code sesuai operasi, tampilkan pesan jelas. |
| 422 | Validasi relasi layanan dengan EventTask (P1). |
| 500 | Pesan generik dan opsi mencoba kembali yang relevan; jangan menampilkan detail internal. |

Bentuk response ganti password dan logout adalah data.message. Ganti password mempertahankan token sesi saat ini tetapi mencabut sesi lain; reset dan perubahan status akun mencabut seluruh sesi lama. Untuk login gunakan data.accessToken dan data.user. Jangan asumsikan semua 401 harus logout, atau semua 409 berisi details.

### 5.3 Penggunaan dashboard P0

- ADMIN: gunakan upcomingEventsCount (event belum selesai, termasuk berlangsung), activeAssignmentsCount (penugasan nonterminal dengan startTime <= sekarang < endTime), membersByStatus, dan lowStockEquipment sebagai indikasi stok. Untuk total penugasan, gunakan pagination.total dari daftar admin. Metrik P0 telah lulus verifikasi BE-05.
- ANGGOTA: gunakan upcomingAssignments dan setiap item.event untuk jadwal pribadi. Klasifikasi sedang berlangsung/mendatang melalui interval waktu bila dibutuhkan UI. Daftar ini tidak mencakup riwayat lengkap; jangan membuat klaim riwayat selesai.
- Jangan menampilkan pendingConfirmations, rejectedAssignmentsCount, tugas pengganti, tombol terima/tolak, progres status, recentNotifications, atau unreadCount sebagai fitur aktif P0.

## 6. Operasi yang tidak tersedia / tidak digunakan

| Kebutuhan | Keputusan P0 |
| --- | --- |
| GET /assignments/my atau route riwayat pribadi khusus | Tidak terdaftar; gunakan /dashboard/me untuk daftar tugas relevan. |
| Terima/tolak penugasan atau update status | Tidak tersedia dalam Assignment CRUD; tunda ke P1. |
| Route notifikasi, unread-count, mark-as-read | Tidak terdaftar. Array kosong pada dashboard bukan implementasi notifikasi. |
| CRUD katalog layanan melalui POST/PUT/DELETE /services | Tidak tersedia; katalog baca saja dari seed. |
| CRUD EventTask | Lima operasi tersedia, tetapi P1 dan tidak menjadi dependensi penugasan sederhana. |
| Upload atau penyimpanan hasil dokumentasi | Di luar P0 saat ini; evaluasi kembali jika kebutuhan produk berubah. |

Jangan membuat "endpoint sementara" di kontrak final tanpa kesepakatan backend–frontend. Usulan API yang belum dibuat harus diberi label rencana secara jelas.

## 7. Bukti pengujian yang diperlukan

File test berikut merupakan acuan pengujian. Bukti BE-01–BE-07 tercatat pada tabel pekerjaan. Baseline handover 26 Desember 2026: `npm test` melaporkan 200 kasus (192 lulus, 0 gagal, 8 dilewati karena opt-in), migrasi keempat pada `simdok_seed_test` serta Prisma Client v6.19.3 berhasil, dan `auth-lifecycle.integration.test.js` dijalankan terpisah 1/1 lulus. Bukti disampaikan dari lingkungan lokal pengembang backend; tidak ada pengujian ulang tambahan pada PR dokumentasi. Pengujian dengan fake Prisma tidak menggantikan uji query/migrasi pada database nyata.

| Modul | Referensi pengujian | Verifikasi tambahan |
| --- | --- | --- |
| Auth | [auth.login](../../backend/test/auth.login.test.js), [auth.password](../../backend/test/auth.password.test.js), [auth.password-access](../../backend/test/auth.password-access.test.js), [auth.middleware](../../backend/test/auth.middleware.test.js), [auth.logout](../../backend/test/auth.logout.test.js), [logout integration](../../backend/test/auth.logout.integration.test.js), [require-password-change](../../backend/test/require-password-change.test.js) | Seed admin pada DB baru; login dua role; password wajib diganti; token dicabut. Uji [auth-lifecycle.integration.test.js](../../backend/test/auth-lifecycle.integration.test.js) dengan SIMDOK_AUTH_LIFECYCLE_DB_TEST=1 pada database lokal berakhiran _test. Pengujian logout terpisah opt-in SIMDOK_AUTH_LOGOUT_DB_TEST=1. |
| Seed admin | [seed-admin.test.js](../../backend/test/seed-admin.test.js) | Verifikasi migrasi dan seed pada database uji baru, login memperoleh role ADMIN dan seed ulang tidak mengubah akun. |
| Accounts | [accounts.test.js](../../backend/test/accounts.test.js), [accounts.integration.test.js](../../backend/test/accounts.integration.test.js) | Pengujian BE-02 lulus; ulangi dengan opt-in SIMDOK_ACCOUNT_LIST_DB_TEST=1 pada database lokal berakhiran _test untuk regresi. Review target akun ADMIN tetap BE-04. |
| Management access | [management-access.integration.test.js](../../backend/test/management-access.integration.test.js) | Tes khusus BE-04 belum tercatat lulus; jalankan dengan SIMDOK_MANAGEMENT_ACCESS_DB_TEST=1 pada database lokal berakhiran _test saat integrasi. |
| Members | [members.test.js](../../backend/test/members.test.js) | Batas akses baca dan penghapusan member dengan akun. |
| Services | [services.test.js](../../backend/test/services.test.js) | Katalog hasil seed, response items. |
| Events | [events.test.js](../../backend/test/events.test.js) | FK EventTask; update waktu terkunci; akses baca. |
| Assignments | [assignments.test.js](../../backend/test/assignments.test.js), [assignments.integration.test.js](../../backend/test/assignments.integration.test.js), [assignment-access.integration.test.js](../../backend/test/assignment-access.integration.test.js) | BE-03 lulus; uji ulang akses dua anggota dengan SIMDOK_ASSIGNMENT_ACCESS_DB_TEST=1 pada database lokal berakhiran _test; uji konkurensi terpisah. |
| Equipment | [equipment.test.js](../../backend/test/equipment.test.js), [event-equipment.test.js](../../backend/test/event-equipment.test.js) | Overlap parsial, role baca, dan perbedaan metrik stok. |
| Integritas bisnis | [equipment-usage.test.js](../../backend/test/equipment-usage.test.js), [business-integrity.integration.test.js](../../backend/test/business-integrity.integration.test.js) | Uji BE-06 opt-in SIMDOK_BUSINESS_INTEGRITY_DB_TEST=1 pada database lokal berakhiran _test, tanpa pengujian lain berjalan bersamaan. |
| Dashboard | [dashboard-admin.test.js](../../backend/test/dashboard-admin.test.js), [dashboard-member.test.js](../../backend/test/dashboard-member.test.js) | [dashboard-metrics.test.js](../../backend/test/dashboard-metrics.test.js) menguji batas interval; [dashboard.integration.test.js](../../backend/test/dashboard.integration.test.js) opt-in SIMDOK_DASHBOARD_DB_TEST=1 pada database lokal berakhiran _test untuk verifikasi metrik P0 dan isolasi anggota. |
| EventTask (P1) | [event-tasks.test.js](../../backend/test/event-tasks.test.js) | Pertahankan test; tidak memblokir frontend P0. |

### 7.1 Pekerjaan yang dilanjutkan saat integrasi

- Bukti MySQL BE-04 untuk tujuh route GET dan perlindungan target PATCH ADMIN belum dicatat. Pembatasan kode dan tes regresi sudah lulus; status delapan operasi tetap perlu-review-akses.
- Tujuh dari delapan tes integrasi yang dilewati pada regresi terakhir tidak dijalankan ulang pada schema sesi terbaru. Sebagian sudah lulus pada baseline sebelumnya; jangan menghitungnya sebagai kegagalan atau lulus ulang.
- Frontend belum tersedia di main saat handover; validasi build, alur lintas role, dan pemeriksaan response UI terhadap OpenAPI dilanjutkan saat modul diintegrasikan.
- Audit dependency terakhir yang dilaporkan sebelum revisi mencatat 7 temuan (2 moderate, 5 high). Audit baru belum dijalankan; tinjau dengan `npm audit` sebelum deployment. Jangan gunakan `npm audit fix --force` tanpa review dampak dan pengujian.
- CORS masih tanpa daftar origin eksplisit; konfigurasi deployment, HTTPS, pengamanan percobaan login, dan evaluasi penyimpanan sesi frontend belum difinalisasi untuk produksi.

## 8. Aturan perubahan status dan kriteria siap digunakan

Untuk setiap endpoint/modul yang akan dipakai secara nyata:

1. Backend menyelesaikan blocker terkait dan menguji request sukses, error utama, role, serta kepemilikan objek.
2. Kedua developer memeriksa response nyata terhadap schema OpenAPI, termasuk nullable, pagination, status HTTP dan error.code; jika kontrak berbeda, sepakati perubahan lalu revisi dokumen.
3. Catat bukti pengujian (commit, tanggal, lingkungan uji, test/hasil), tanpa menyimpan token/password.
4. Perbarui x-status-integrasi di OpenAPI dan tabel API Status secara bersamaan. Status baru `siap-integrasi` hanya ditetapkan setelah pengujian nyata; jika regresi, kembali ke status yang sesuai.
5. Frontend mengganti mock untuk endpoint tersebut dengan HTTP client dan menguji alur UI yang relevan. Catat bila integrasi end-to-end lulus.

Checklist bersama:

- [x] Seed admin dan koneksi database uji berhasil.
- [x] Login, profil, ganti password, logout, dan lifecycle sesi teruji BE-07; pembatasan akses manajemen tetap diverifikasi terpisah.
- [x] Tiga endpoint yang awalnya terblokir telah diperbaiki dan diuji.
- [x] Kode semua endpoint perlu-review-akses telah diselaraskan dengan PRD; bukti runtime MySQL BE-04 masih ditunda.
- [x] Alur penugasan sederhana dari ADMIN ke ANGGOTA berhasil dan data antar-anggota terisolasi (BE-03).
- [x] Alokasi alat, konflik jadwal/stok, dan penolakan penghapusan dengan dependensi teruji (BE-06).
- [x] Dashboard P0 tidak bergantung pada fitur P1 (BE-05).
- [ ] Panduan frontend, integrasi, dan backlog konsisten dengan kontrak terbaru.
- [ ] Mock dinonaktifkan pada alur demo yang wajib menggunakan backend asli.

## 9. Dokumen pendukung

- [OpenAPI](openapi.yaml) — source kontrak teknis.
- [PRD](../planning/PRD.md) — ruang lingkup dan acceptance criteria.
- [System Architecture](../architecture/SYSTEM_ARCHITECTURE.md) — arsitektur dan pembagian tanggung jawab.
- [Database Design](../architecture/DATABASE_DESIGN.md) — entitas, relasi, seed, constraint.
- [Frontend Guide](../guides/FRONTEND_GUIDE.md) dan [Integration Guide](../guides/INTEGRATION_GUIDE.md) — diselaraskan dengan status handover; hasil integrasi UI masih perlu diuji.

Dokumen ini tidak mengubah konfigurasi, endpoint, kode backend/frontend, atau database. Status merefleksikan implementasi baseline dan bukti runtime lokal yang tercatat; sisa verifikasi dilanjutkan bersama tim saat integrasi.
