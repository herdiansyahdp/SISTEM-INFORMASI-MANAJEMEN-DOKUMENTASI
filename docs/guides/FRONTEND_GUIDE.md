# FRONTEND_GUIDE — Panduan Pengembangan Frontend SIMDOK

| Informasi | Keterangan |
| --- | --- |
| Versi | 1.1 |
| Tanggal revisi | 26 Desember 2026 |
| Baseline | main pada commit `8b5fe5582bd33e521c3bd39d2b752ae4d71084c2` |
| Ruang lingkup | Penugasan sederhana untuk MVP (P0) |
| Status | Rencana implementasi; folder frontend belum tersedia pada baseline |

Panduan ini ditujukan kepada Frontend Developer agar dapat bekerja mandiri secara paralel dengan Backend Developer. Implementasi UI untuk fitur P1/P2 tidak menjadi prasyarat MVP.

Baca terlebih dahulu [PRD](../planning/PRD.md), [OpenAPI](../api/openapi.yaml), dan [API Status](../api/API_STATUS.md). PRD menentukan kebutuhan; OpenAPI menentukan kontrak teknis; API Status menentukan kesiapan integrasi. Route pada tabel halaman di bawah adalah usulan routing frontend, bukan URL REST API.

## 1. Teknologi dan setup lokal

| Bagian | Pilihan |
| --- | --- |
| Framework dan bahasa | React + Vite + TypeScript (rencana yang telah disepakati) |
| Routing | React Router (rekomendasi) |
| HTTP client | Fetch API atau Axios; pilih satu, dengan konfigurasi terpusat |
| State | React Context untuk sesi dan state lokal; TanStack Query opsional untuk server state/cache |
| UI | CSS atau library UI yang disepakati tim; belum diputuskan |
| Mock | Fixture JSON dan adapter mock, atau MSW jika diperlukan |

Tidak wajib memakai Redux, library UI tertentu, atau generator client untuk P0. Pilih alat yang dipahami tim, hindari dependensi yang tidak diperlukan, dan catat versi yang dipasang di package.json/package-lock.json. Pastikan versi Node.js memenuhi syarat tooling yang dipilih.

Contoh memulai dari root repository pada branch frontend tersendiri (hanya bila folder frontend belum ada):

```powershell
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm run dev
```

Vite umumnya berjalan di http://localhost:5173. Sesuaikan port jika berbeda. Siapkan konfigurasi lokal frontend:

```dotenv
VITE_API_BASE_URL=http://localhost:3000/api
```

Variabel VITE_* dapat dibaca dari browser. Jangan simpan DATABASE_URL, JWT_SECRET, password admin, atau rahasia backend di konfigurasi frontend. Saat menambahkan frontend/.env.example yang hanya berisi URL publik, sesuaikan aturan .gitignore agar file contoh dapat dilacak, bukan .env lokal. Jangan membuat file konfigurasi asli yang berisi kredensial di repository.

## 2. Struktur folder yang direkomendasikan

```text
frontend/
├── .env.example
├── package.json
├── package-lock.json
├── index.html
├── vite.config.ts
└── src/
    ├── main.tsx
    ├── app/
    │   ├── router.tsx
    │   ├── layouts/
    │   │   ├── AdminLayout.tsx
    │   │   └── MemberLayout.tsx
    │   └── providers/
    │       └── AuthProvider.tsx
    ├── features/
    │   ├── auth/
    │   ├── dashboard/
    │   ├── members/
    │   ├── accounts/
    │   ├── events/
    │   ├── assignments/
    │   └── equipment/
    ├── shared/
    │   ├── api/          # HTTP client, adapter, error handling
    │   ├── types/        # Tipe berdasarkan kontrak API
    │   ├── components/   # Tabel, form, dialog, badge, feedback
    │   └── utils/        # Format waktu, pagination
    └── mocks/            # Fixture dan handler dev-only
```

Setiap fitur dapat memiliki halaman, komponen, tipe, dan fungsi API sendiri. Mulai dengan struktur yang diperlukan saja; tidak perlu membuat semua file kosong atau lapisan abstraksi sebelum ada kebutuhan nyata. Katalog Service dipakai sebagai referensi pilihan pada modul events; alokasi peralatan dapat menjadi bagian dari detail event.

## 3. Halaman, routing, dan hak akses P0

| Route frontend (usulan) | Role | Isi dan aksi |
| --- | --- | --- |
| `/login` | PUBLIK | Form identifier (username/email) dan password, pesan kredensial salah/akun nonaktif. |
| `/change-password` | ADMIN, ANGGOTA | Form password saat ini dan baru; juga jalur wajib setelah reset/akun baru. |
| `/profile` | ADMIN, ANGGOTA | Informasi akun dan akses ganti password/logout. |
| `/admin` | ADMIN | Ringkasan kegiatan, anggota, penugasan dan indikasi stok; aksi cepat. |
| `/admin/members` | ADMIN | Daftar, detail, tambah, ubah, hapus anggota dan status ketersediaan. |
| `/admin/accounts` | ADMIN | Buat akun anggota, daftar akun, aktif/nonaktif, reset password. |
| `/admin/events` | ADMIN | Daftar, tambah, ubah, hapus kegiatan dan layanan terkait. |
| `/admin/events/:id` | ADMIN | Detail kegiatan, pilihan layanan, panel alokasi peralatan dan akses membuat penugasan. |
| `/admin/assignments` | ADMIN | Daftar, detail, tambah, ubah, hapus penugasan sederhana. |
| `/admin/equipment` | ADMIN | Daftar, detail, tambah, ubah, hapus master peralatan. |
| `/` | ANGGOTA | Dashboard pribadi: tugas yang masih relevan dan jadwal kegiatan. |
| `/tasks` | ANGGOTA | Daftar/detil tugas milik sendiri dari dashboard pribadi; tidak ada aksi konfirmasi. |
| `/403`, halaman 404 | Sesuai keadaan | Pesan akses tidak diizinkan atau halaman tidak ditemukan. |

Halaman detail/form dapat berupa halaman terpisah atau dialog sesuai UX tim; struktur URL di atas adalah rekomendasi, bukan keputusan desain visual yang mengikat. Pada P0 tidak diperlukan halaman registrasi publik, kelola EventTask, riwayat tugas lengkap, notifikasi, konfirmasi terima/tolak, perubahan progres, dan penyimpanan hasil dokumentasi.

### Navigasi

- ADMIN: Dashboard, Kegiatan, Anggota, Akun, Penugasan, Peralatan, Profil.
- ANGGOTA: Dashboard, Tugas Saya, Profil.
- Kedua role dapat logout. Tombol dan menu sesuai role; backend tetap bertanggung jawab terhadap otorisasi.
- Saat wajib mengganti password, batasi navigasi ke ganti password, profil yang diperlukan, dan logout.

## 4. Pemetaan halaman dengan API aktual

Base URL sudah mengandung /api. Path di bawah relatif terhadap base URL. Gunakan URL dan method persis sesuai OpenAPI.

| Halaman / fungsi | Operasi API | Catatan integrasi |
| --- | --- | --- |
| Health (diagnostik lokal) | `GET /health` | Publik, tanpa envelope bisnis; bukan health database. |
| Login | `POST /auth/login` | data.accessToken, data.user, data.expiresIn. |
| Profil / validasi sesi | `GET /auth/me` | data berisi profil; gunakan role dan mustChangePassword. |
| Ganti password | `PATCH /auth/me/password` | currentPassword dan newPassword, data.message. |
| Logout | `POST /auth/logout` | Cabut token melalui backend; data.message. |
| Daftar dan pengelolaan akun | `GET /admin/accounts`, `POST /admin/accounts`, `PATCH /admin/accounts/{id}` | Daftar akun BE-02 dan pembuatan akun BE-07 siap dihubungkan; PATCH dibatasi pada akun ANGGOTA, pengujian khusus target ADMIN BE-04 belum tercatat. UI mengelola anggota saja, tanpa mengubah akun ADMIN. |
| Daftar dan pengelolaan anggota | `GET /members`, `POST /members`, `GET /members/{id}`, `PUT /members/{id}`, `DELETE /members/{id}` | Dua route baca dibatasi ADMIN, menunggu verifikasi BE-04. Status ketersediaan dihitung backend. |
| Pilihan layanan kegiatan | `GET /services` | data.items, tanpa pagination. Jangan buat CRUD layanan. |
| Daftar dan pengelolaan kegiatan | `GET /events`, `POST /events`, `GET /events/{id}`, `PUT /events/{id}`, `DELETE /events/{id}` | Route baca dibatasi ADMIN, menunggu verifikasi BE-04. Gunakan serviceIds saat create/update. |
| Daftar dan pengelolaan penugasan ADMIN | `GET /assignments`, `POST /assignments`, `GET /assignments/{id}`, `PUT /assignments/{id}`, `DELETE /assignments/{id}` | Daftar/detail dan pembuatan penugasan ADMIN telah lulus BE-03 dan siap dihubungkan; ANGGOTA tidak menggunakan endpoint global. |
| Daftar dan pengelolaan peralatan | `GET /equipment`, `POST /equipment`, `GET /equipment/{id}`, `PUT /equipment/{id}`, `DELETE /equipment/{id}` | Route baca dibatasi ADMIN, menunggu verifikasi BE-04. totalQuantity bukan stok tersisa untuk semua jadwal. |
| Alokasi alat pada detail kegiatan | `GET /events/{eventId}/equipment`, `POST /events/{eventId}/equipment`, `DELETE /events/{eventId}/equipment/{equipmentId}` | GET items tanpa pagination, POST upsert 200 mengganti quantity dan telah lulus BE-06. Route baca dibatasi ADMIN, menunggu verifikasi BE-04. |
| Dashboard ADMIN | `GET /dashboard/admin` | Siap dihubungkan untuk field P0: upcomingEventsCount, activeAssignmentsCount, membersByStatus, dan lowStockEquipment (BE-05 lulus). |
| Dashboard / tugas pribadi ANGGOTA | `GET /dashboard/me` | Siap dihubungkan untuk upcomingAssignments, activeAssignments dan jadwal (BE-05 lulus). Identitas anggota berasal dari sesi, bukan query memberId. |

Lihat [API_STATUS.md](../api/API_STATUS.md) untuk status setiap operasi, blocker, dan pekerjaan backend. Semua status kandidat masih perlu uji runtime. Pemetaan ini tidak mengizinkan integrasi nyata pada endpoint yang belum diverifikasi.

### Form dan aturan bisnis yang penting

| Form / fitur | Aturan UI dan data |
| --- | --- |
| Anggota | fullName, division sesuai enum Division. Status BERTUGAS/AKAN_BERTUGAS/KOSONG ditampilkan dari response, bukan disimpan melalui form. |
| Akun anggota | memberId dari pilihan anggota, username, email, password awal; PATCH menerima isActive atau newPassword (minimal satu). Jangan mengirim passwordHash/role. |
| Kegiatan | name, startTime, endTime, serviceIds (minimal satu ID unik); description opsional untuk POST, wajib pada PUT dan boleh null. Waktu selesai harus setelah waktu mulai. Perubahan jadwal yang masih memiliki penugasan/alokasi dapat ditolak dengan EVENT_SCHEDULE_LOCKED. |
| Penugasan | Kirim hanya memberId dan eventId (integer). Jangan kirim eventTaskId, status, atau confirmationDeadline. Konflik duplikat/benturan ditangani melalui 409. Hapus penugasan bukan proses perubahan status. |
| Master peralatan | name, totalQuantity (integer minimal 1), description opsional. Jangan mengurangi stok di bawah alokasi yang diizinkan backend. |
| Alokasi alat | equipmentId dan quantity (integer minimal 1) dalam konteks eventId. POST untuk pasangan yang sama mengganti quantity lama, bukan menambah; 409 EQUIPMENT_STOCK_INSUFFICIENT ditampilkan pada form. |

Frontend boleh memvalidasi input untuk UX tetapi jangan menjadi sumber kebenaran aturan bisnis. ID, label, dan enum diambil dari kontrak/data API; jangan hardcode ID fixture untuk request nyata. Tampilkan pesan konflik, batalkan aksi tidak valid, dan refresh data terkait setelah mutasi berhasil. Untuk penghapusan, gunakan dialog konfirmasi; jika backend menolak karena dependensi, perlihatkan pesan yang jelas tanpa mencoba menghapus data secara paksa.

## 5. Autentikasi, state sesi, dan route guard

Usulan implementasi AuthProvider menyimpan accessToken, profil (id, name, username, email, role, memberId, mustChangePassword), dan status sesi/loading. Sumber role adalah response backend; frontend tidak mengubah role secara manual.

```mermaid
flowchart TD
    A["Mulai aplikasi"] --> B{"Ada sesi token?"}
    B -->|Tidak| L["Login"]
    B -->|Ya| M["Validasi /auth/me"]
    L --> V["POST /auth/login"]
    V -->|Gagal| L
    V -->|Berhasil| C{"mustChangePassword?"}
    M -->|Sesi valid| C
    M -->|Token tidak valid| L
    C -->|Ya| P["Ganti password"]
    P -->|"Berhasil, GET /auth/me"| C
    C -->|Tidak| R{"Role"}
    R -->|ADMIN| ADM["Dashboard ADMIN"]
    R -->|ANGGOTA| ANG["Dashboard ANGGOTA"]
```

- RequireAuth menunggu validasi sesi selesai sebelum membuka route terlindungi. Jika token tidak tersedia atau tidak valid, arahkan ke login.
- RequirePasswordChange memeriksa mustChangePassword dan memprioritaskan halaman ganti password; pengguna tetap dapat mengakses jalur yang memang diizinkan backend.
- RequireRole memeriksa role pengguna. Role yang tidak cocok diarahkan ke halaman 403 atau dashboard sesuai role. Guard hanya UX, tidak menggantikan otorisasi server.
- Login menggunakan identifier dan password. Setelah berhasil, baca data.accessToken dan data.user dari envelope.
- Ganti password memakai PATCH /auth/me/password. Token sesi saat ini tetap valid, sesi lain dicabut. Setelah sukses, perbarui profil melalui GET /auth/me; jangan mengasumsikan flag telah berubah hanya dari data lokal. Reset password atau perubahan status akun oleh ADMIN mencabut seluruh sesi lama; login ulang ketika TOKEN_REVOKED.
- Logout panggil POST /auth/logout untuk mencabut token; setelah sukses, hapus token, profil, dan cache data sesi. Jika request logout gagal, sediakan pesan bahwa pencabutan token belum terkonfirmasi dan tetap memungkinkan pengguna mengakhiri sesi UI lokal; jangan mengklaim token server sudah dicabut.
- Jangan gunakan token/role dari fixture pada request backend nyata. Saat berganti akun atau logout, bersihkan cache/query agar data pengguna terdahulu tidak muncul.

**Penyimpanan token belum diputuskan tim.** Rekomendasi sederhana untuk demo adalah menyimpan token di memori melalui AuthProvider (dengan konsekuensi pengguna login ulang setelah reload). Jika sesi harus bertahan saat reload, tim perlu memilih strategi penyimpanan dan mengevaluasi risiko XSS; sessionStorage juga dapat diakses JavaScript. Jangan menyebut localStorage sebagai pilihan yang aman secara otomatis. Cookie HttpOnly memerlukan perubahan kontrak/backend dan bukan kemampuan autentikasi saat ini. Jangan menaruh token di URL atau log.

## 6. Pengelolaan data API dan error

Gunakan satu HTTP client untuk base URL, JSON, dan pemasangan header Authorization: Bearer pada endpoint terlindungi. Pisahkan API function per domain dari komponen UI. Tipe TypeScript mengikuti schema OpenAPI, bukan model Prisma. Jika menggunakan TanStack Query, invalidasi cache list/detail/dashboard setelah mutasi; tanpa library tersebut lakukan refresh data yang setara.

| Bentuk response | Cara membaca |
| --- | --- |
| Objek bisnis | response.data dalam envelope success (untuk Fetch: body.data; untuk Axios: axiosResponse.data.data). |
| Daftar berpaginasi | data.items dan data.pagination: page, limit, total, totalPages. |
| Katalog layanan/alokasi | data.items; tidak mempunyai pagination. |
| Login | data.accessToken, data.tokenType, data.expiresIn, data.user. |
| Health | status, service, timestamp langsung pada body. |
| Error | success:false, error.code, error.message, details opsional. |

Gunakan page=1 dan limit=20 sebagai default, maksimal limit=100. Kirim hanya parameter yang didokumentasikan; daftar assignment tidak mendukung filter memberId/upcoming. Filter tampilan lokal pada satu halaman bukan pencarian seluruh database. Jangan mengirim field ekstra ke validator strict.

| Keadaan | Perilaku UI |
| --- | --- |
| Loading | Skeleton/indikator; cegah submit ganda. |
| Data kosong | Pesan kosong dan aksi yang relevan untuk role. |
| 400 VALIDATION_ERROR | Tampilkan pesan per field jika details tersedia; path biasanya array. |
| 401 INVALID_CREDENTIALS | Tetap pada login, tampilkan pesan. |
| 401 INVALID_CURRENT_PASSWORD | Tetap pada form ganti password. |
| 401 MUST_CHANGE_PASSWORD | Pertahankan token valid, arahkan ke ganti password. |
| 401 AUTHENTICATION_REQUIRED / INVALID_TOKEN / TOKEN_REVOKED | Bersihkan sesi dan kembali ke login. |
| 403 FORBIDDEN / ACCOUNT_INACTIVE | Tampilkan akses ditolak atau akun nonaktif; jangan pertahankan tampilan data terlindungi. |
| 404 | Tampilkan resource tidak ditemukan. |
| 409 | Tampilkan pesan konflik dari API, jangan mengasumsikan error.details ada. |
| 500 atau jaringan gagal | Pesan generik dan aksi coba lagi; jangan membocorkan detail server. |

Status HTTP saja tidak cukup untuk penanganan 401; periksa error.code agar kewajiban ganti password dan password saat ini salah tidak menyebabkan logout yang tidak semestinya.

## 7. Dashboard sesuai penugasan sederhana

### ADMIN

- Gunakan upcomingEventsCount sebagai jumlah kegiatan yang belum selesai (termasuk berlangsung), bukan hanya kegiatan yang mulai di masa depan.
- Gunakan membersByStatus untuk ringkasan ketersediaan anggota. Bila membutuhkan tabel anggota, gunakan endpoint members pada UI ADMIN setelah review akses.
- Untuk total penugasan, gunakan pagination.total dari daftar assignment ADMIN. activeAssignmentsCount menghitung penugasan nonterminal yang jadwalnya sedang berlangsung (startTime <= sekarang < endTime). Metrik P0 telah lulus verifikasi BE-05.
- Tampilkan pesan error 409 pada penghapusan anggota dengan akun/relasi (MEMBER_HAS_DEPENDENCIES), kegiatan dengan dependensi (EVENT_HAS_DEPENDENCIES), dan penugasan dengan histori (ASSIGNMENT_HAS_HISTORY). Jangan menghapus data dari UI sebelum server mengonfirmasi keberhasilan.
- Gunakan lowStockEquipment sebagai indikasi alat yang menipis; totalQuantity, peakAllocated, availableQuantity memiliki makna berbeda. Jangan menyatakan stok tersedia pada waktu tertentu tanpa validasi backend.
- Sediakan aksi cepat membuat kegiatan, anggota, penugasan, peralatan atau alokasi sesuai kebutuhan.

### ANGGOTA

- Gunakan upcomingAssignments dari /dashboard/me; activeAssignments adalah subset penugasan yang sedang berlangsung. Item berisi event (id, name, startTime, endTime) dan dapat memiliki eventTask=null. Jangan mewajibkan data eventTask atau nama layanan dari item tersebut.
- Tampilkan nama kegiatan, jadwal, dan status waktu yang diturunkan dari interval: berlangsung apabila startTime ≤ sekarang < endTime; mendatang apabila startTime > sekarang.
- Detail tugas dapat ditampilkan dari item yang sudah diterima (misalnya kartu/dialog). Jika detail dibuka ulang, ambil /dashboard/me dan cari item milik sesi. Jangan meminta GET /assignments/{id} untuk anggota.
- Tidak ada riwayat lengkap pada endpoint ini; jangan menjanjikan daftar tugas selesai.
- Jangan mengartikan MENUNGGU_KONFIRMASI sebagai instruksi menerima/menolak; jangan tampilkan pendingConfirmations, progres atau badge notifikasi sebagai fitur aktif P0.

Format waktu ISO 8601 menjadi waktu yang dipahami pengguna (zona WIB untuk demo jika disepakati). Kirim waktu dengan offset/zona yang jelas ke backend; hindari interpretasi datetime-local yang keliru. Jangan mengubah isi tanggal pada response hanya untuk menyesuaikan tampilan.

## 8. Strategi mock dan kerja paralel

1. Gunakan contoh OpenAPI sebagai fixture JSON yang mengikuti schema, termasuk enum, nullable, pagination, dan envelope. Siapkan data fiktif untuk ADMIN serta dua ANGGOTA yang berbeda.
2. Pisahkan mode mock dari mode API nyata pada lapisan API/adapter. Pilih konfigurasi development per domain agar halaman tidak bergantung pada sumber data.
3. Gunakan API nyata untuk autentikasi, dashboard, daftar/pembuatan akun, daftar/detail/pembuatan assignment (ADMIN) dan POST alokasi alat berdasarkan API Status. Gunakan mock untuk operasi kandidat atau perlu verifikasi akses; pastikan sumber data satu alur konsisten.
4. Uji UI terhadap data kosong, error validasi, konflik dan sesi, selain happy path. Jangan menggunakan data mock sebagai bukti hak akses server.
5. Jangan mencampur ID fixture dengan ID backend nyata. Untuk satu alur yang saling terkait, gunakan sumber data konsisten (misalnya seluruh CRUD penugasan mock hingga daftar/detail bisa dibaca aman). Jangan melakukan mutasi nyata lalu menampilkan daftar mock seolah hasilnya aktual.
6. Mock auth menggunakan identitas dan token simulasi hanya di development. Beralih ke auth nyata sebelum pengujian integrasi dan bersihkan data/sesi mock. Jangan meneruskan token fiktif ke backend.
7. Setelah endpoint lulus verifikasi menurut API Status, ganti adapter mock dengan HTTP nyata per modul, jalankan ulang alur UI dan catat hasil. Atur agar mode mock tidak aktif secara tersembunyi pada build/demo final. Jangan mencampur data riil dengan data simulasi dalam laporan hasil demo.

## 9. Desain UI dan komponen reusable

Gunakan rancangan UI/UX tim sebagai acuan. Tim frontend menentukan detail visual dan library setelah mempertimbangkan kebutuhan form, modal, tabel, pagination, badge/status, tanggal/waktu, aksesibilitas, dan responsivitas. Pemilihan library tidak memblokir scaffold atau pengembangan logika.

- Komponen utama: AppLayout, PageHeader, DataTable, Pagination, FormField, ConfirmDialog, StatusBadge, LoadingState, EmptyState, ErrorState/Alert. Jangan membuat komponen notifikasi P1/P2.
- Prioritaskan navigasi mudah ditemukan, label form yang jelas, pesan error dekat input, kontras yang cukup, focus indicator, dan navigasi keyboard.
- Tampilan mobile: tabel dapat digulir atau menjadi kartu; form satu kolom; sidebar dapat menjadi drawer. Usahakan tombol sentuh nyaman (sekitar 44 px) dan jangan mengandalkan warna saja untuk status.
- Uji lebar 360 px, tablet 768 px, dan desktop 1280 px; ukuran tersebut merupakan target uji, bukan aturan desain yang kaku.
- Jangan menambahkan menu/halaman yang hanya menampilkan data palsu untuk fitur di luar P0.

## 10. Urutan implementasi dan kriteria selesai

| Tahap | Pekerjaan frontend | Dependensi / verifikasi |
| --- | --- | --- |
| 1 | Scaffold, layout, routing, login, profil, ganti password, logout | Backend seed dan auth telah lulus BE-01/07; mulai dari API nyata dengan akun uji. |
| 2 | Halaman anggota, akun, katalog layanan | Daftar/pembuatan akun siap-integrasi; verifikasi akses data dan target akun BE-04 sebelum mengaktifkan modul lain. |
| 3 | Kegiatan dan detailnya | Validasi waktu/layanan dan konflik jadwal. |
| 4 | Penugasan sederhana admin dan tugas pribadi anggota | Perbaikan akses penugasan; /dashboard/me untuk anggota. |
| 5 | Master peralatan dan alokasi alat | Jalur POST upsert dan 409 persediaan, review akses baca. |
| 6 | Ringkasan dashboard kedua role | Gunakan hanya metrik P0; verifikasi konsistensi data. |
| 7 | Integrasi per modul dan demo | Setelah blocker selesai, mock dinonaktifkan dan alur utama diuji bersama. |

Sebelum Pull Request fitur frontend dinyatakan siap:

- [ ] Halaman dan navigasi sesuai role serta kebutuhan PRD P0.
- [ ] Tipe, request, HTTP method, response, validasi dan error sesuai OpenAPI.
- [ ] Loading, empty state, error, sukses, submit ganda dan pagination ditangani sesuai fitur.
- [ ] Route guard dan alur wajib ganti password berjalan; data sesi pengguna sebelumnya dibersihkan ketika logout/login akun lain.
- [ ] Tidak ada request ANGGOTA ke daftar/detail assignment global.
- [ ] Halaman responsif dan dapat digunakan dengan keyboard.
- [ ] Build frontend berhasil dan tidak ada rahasia di repository.
- [ ] Status mock/integrasi nyata dijelaskan dalam PR; endpoint belum lolos tidak diklaim selesai.

Kriteria demo akhir: ADMIN membuat anggota, akun, kegiatan dan penugasan; ANGGOTA login, mengganti password bila perlu, dan melihat tugas pribadinya. ADMIN mengalokasikan alat, konflik jadwal/stok dapat ditangani; pembatasan akses backend teruji. Alur demo wajib menggunakan backend nyata, bukan mock.

Referensi: [PRD](../planning/PRD.md), [OpenAPI](../api/openapi.yaml), [API Status](../api/API_STATUS.md), [System Architecture](../architecture/SYSTEM_ARCHITECTURE.md), [Integration Guide](INTEGRATION_GUIDE.md).

Dokumen ini hanya panduan; belum membuat scaffold, memilih library UI final, mengubah endpoint, atau menjalankan frontend/backend. Diagram Mermaid belum dirender dalam audit ini.
