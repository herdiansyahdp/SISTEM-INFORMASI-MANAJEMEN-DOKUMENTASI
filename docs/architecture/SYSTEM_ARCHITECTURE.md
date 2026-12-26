# Arsitektur Sistem SIMDOK

| Informasi | Keterangan |
| --- | --- |
| Versi | 1.0 |
| Tanggal | 26 Desember 2026 |
| Status | Rancangan arsitektur untuk ditinjau tim |
| Dasar kebutuhan | [PRD v1.1](../planning/PRD.md) — penugasan sederhana |
| Baseline kode | main pada commit 8b5fe5582bd33e521c3bd39d2b752ae4d71084c2 |

Dokumen ini membedakan kondisi kode saat ini, rancangan frontend, dan perbaikan yang masih diperlukan untuk MVP. Gunakan [OpenAPI](../api/openapi.yaml) sebagai kontrak teknis yang telah diaudit secara statis dan [API Status](../api/API_STATUS.md) untuk memeriksa kesiapan operasi. Verifikasi runtime tetap diperlukan sebelum integrasi nyata.

## 1. Keputusan arsitektur

| Aspek | Keputusan | Alasan |
| --- | --- | --- |
| Topologi backend | Monolit modular dengan layered architecture | Satu aplikasi Express, beberapa modul berdasarkan fitur; sesuai skala MVP dan struktur kode yang sudah ada. |
| Penyimpanan data | Satu database MySQL/MariaDB melalui Prisma | Relasi antardata dapat dikelola menggunakan foreign key dan transaksi. |
| Komunikasi | REST API melalui HTTP, JSON, prefiks /api | Memisahkan antarmuka pengguna dari implementasi logika bisnis. |
| Frontend | React + Vite + TypeScript (rencana) | Dapat dikembangkan dan diuji secara paralel menggunakan kontrak dan mock API. |
| Identitas | JWT Bearer Token dan bcrypt | Mempertahankan autentikasi yang sudah digunakan backend. |
| Hak akses | RBAC dan pemeriksaan kepemilikan data | Membedakan kemampuan ADMIN dan ANGGOTA sesuai PRD. |
| Repository | Monorepo, backend dan frontend terpisah folder | Memudahkan dokumentasi bersama, review, dan integrasi tim. |
| Deployment | Lingkungan lokal terlebih dahulu | Fokus pada pengembangan dan validasi MVP, tanpa kebutuhan microservices atau infrastruktur enterprise. |

Monolit modular berarti semua modul backend berjalan di satu aplikasi/proses Express, bukan sebagai microservice yang terpisah. Pemisahan frontend dan backend tidak mengubah backend menjadi microservices.

## 2. Gambaran sistem

```mermaid
flowchart LR
    A["ADMIN"] --> F
    M["ANGGOTA"] --> F
    F["Frontend web<br/>React + Vite + TypeScript<br/>(rencana)"]
    F <-->|"HTTP REST /api, JSON dan Bearer Token"| B["Backend<br/>Node.js + Express"]
    B --> P["Prisma Client"]
    P <-->|"Query dan transaksi"| D[("MySQL / MariaDB")]
    C["Kontrak API<br/>OpenAPI"] -. "Acuan implementasi" .-> F
    C -. "Acuan implementasi" .-> B
```

- ADMIN mengelola akun, anggota, kegiatan, penugasan, peralatan, dan alokasi.
- ANGGOTA masuk dan melihat tugas pribadinya. Tidak wajib mengonfirmasi atau mengubah progres pekerjaan pada P0.
- Frontend tidak berkomunikasi langsung dengan Prisma atau database.
- Backend adalah sumber keputusan tentang hak akses, validitas data, dan aturan bisnis.
- OpenAPI yang sudah diselaraskan menjadi acuan kerja bersama frontend dan backend setelah kontrak diverifikasi; mock tidak menggantikan integrasi nyata.

## 3. Struktur lapisan backend

```mermaid
flowchart TD
    HTTP["HTTP Request"] --> G["Middleware global<br/>Helmet, CORS, JSON parser"]
    G --> R["Router<br/>Pemetaan method dan URL"]
    R --> A["Middleware route<br/>Autentikasi, ganti password, role<br/>(sesuai endpoint)"]
    A --> C["Controller"]
    C --> V["Validator Zod<br/>Body, parameter, query"]
    V -->|Valid| S["Service<br/>Logika bisnis dan transaksi"]
    S --> P["Prisma Client"]
    P --> D[("Database")]
    D --> P
    P --> S
    S --> C
    C --> H["HTTP Response JSON"]
    V -->|Tidak valid| H
    A -->|HttpError| E["Error handler"]
    S -->|Error| E
    E --> H
    R -->|Route tidak ditemukan| H
```

Diagram ini menunjukkan alur endpoint terlindungi; endpoint publik tidak menggunakan autentikasi. Error validasi Zod umumnya dikembalikan langsung oleh controller, bukan selalu melalui middleware error handler.

| Lapisan / file | Tanggung jawab |
| --- | --- |
| `src/server.js` | Memulai listener HTTP sesuai PORT dan menangani SIGINT/SIGTERM untuk menutup server. |
| `src/app.js` | Komposisi aplikasi, middleware global, pemasangan router, dan dependency injection melalui createApp. |
| `src/routes/` | Mendefinisikan method, path, dan middleware per endpoint. |
| `src/middlewares/` | Autentikasi, otorisasi, kewajiban ganti password, dan error handling. |
| `src/controllers/` | Membaca request, memanggil validator dan service, menentukan status serta bentuk response. |
| `src/validators/` | Skema Zod untuk input body, path parameter, query string. |
| `src/services/` | Query data, logika bisnis, pengecekan konflik, dan transaksi. |
| `src/config/` | Konfigurasi environment dan instans Prisma Client. |
| `src/utils/` | Bantuan HttpError dan penguncian transaksi. |
| `prisma/` | Schema Prisma, migrasi, dan seed. |
| `test/` | Pengujian menggunakan node --test dan Supertest. |

Aplikasi saat ini membuat service melalui factory, misalnya createAssignmentService({ prisma }). Fungsi createApp menerima prismaClient dan config sehingga pengujian dapat menyuntikkan dependensi yang sesuai. Tidak diperlukan lapisan repository tambahan untuk P0.

## 4. Modul backend dan batas tanggung jawab

Prefiks berikut relatif terhadap base URL lokal `http://localhost:3000/api`. Tabel menunjukkan route yang dipasang di kode aktual, tidak menjamin seluruh operasi sudah lulus pengujian.

| Modul | Prefiks route | Tanggung jawab | Scope |
| --- | --- | --- | --- |
| Health | /health | Pemeriksaan bahwa aplikasi HTTP merespons (bukan health database). | P0 |
| Auth | /auth | Login, logout, profil, dan perubahan password. | P0 |
| Account | /admin/accounts | Membuat, menampilkan, dan memperbarui akun. | P0 |
| Member | /members | CRUD anggota dan ketersediaan berdasarkan jadwal. | P0 |
| Service | /services | Katalog layanan baca saja. | P0 |
| Event | /events | CRUD kegiatan, jadwal, dan layanan kegiatan. | P0 |
| Assignment | /assignments | CRUD penugasan anggota ke kegiatan dan validasi benturan. | P0 |
| EventTask | /event-tasks | CRUD tugas per layanan; integrasi workflow dengan Assignment belum menjadi P0. | P1 |
| Equipment | /equipment | CRUD master peralatan. | P0 |
| EventEquipment | /events/:eventId/equipment | Daftar, alokasi/perbarui jumlah, dan pelepasan alokasi peralatan per kegiatan. | P0 |
| Dashboard | /dashboard | Ringkasan ADMIN dan penugasan relevan ANGGOTA. | P0 |

Tidak ada router notifikasi pada baseline. Modul penyimpanan berkas tidak termasuk ruang lingkup P0 dalam PRD saat ini. API detail, termasuk method, parameter, dan response, akan dijelaskan dalam OpenAPI dan API Status.

## 5. Alur request dan response

Contoh penugasan sederhana memakai endpoint aktual `POST /api/assignments`:

```mermaid
sequenceDiagram
    actor Admin as ADMIN
    participant FE as Frontend
    participant API as Express dan Middleware
    participant C as Controller dan Zod
    participant S as Assignment Service
    participant DB as Prisma dan MySQL

    Admin->>FE: Pilih kegiatan dan anggota
    FE->>API: POST /api/assignments + Bearer Token
    API->>DB: Periksa pencabutan token dan pengguna
    DB-->>API: Identitas, role, status akun
    alt Token atau role tidak valid / wajib ganti password
        API-->>FE: 401 atau 403
    else Hak akses valid
        API->>C: Request
        C->>C: Validasi memberId dan eventId
        alt Input tidak valid
            C-->>FE: 400 VALIDATION_ERROR
        else Input valid
            C->>S: Buat penugasan
            S->>DB: Transaksi, lock, validasi anggota dan kegiatan
            alt Anggota atau kegiatan tidak ditemukan
                DB-->>S: Data tidak ditemukan
                S-->>API: HttpError 404
                API-->>FE: 404
            else Duplikat atau benturan jadwal
                DB-->>S: Konflik terdeteksi
                S-->>API: HttpError 409
                API-->>FE: 409
            else Valid
                S->>DB: Simpan Assignment
                DB-->>S: Data tersimpan
                S-->>C: Hasil penugasan
                C-->>FE: 201 success
            end
        end
    end
    FE-->>Admin: Feedback sesuai hasil
```

Contoh request:

```http
POST /api/assignments
Authorization: Bearer <accessToken>
Content-Type: application/json
```

```json
{
  "memberId": 1,
  "eventId": 2
}
```

Success response bisnis umumnya berbentuk:

```json
{
  "success": true,
  "data": {}
}
```

Objek data di atas hanya menunjukkan envelope; isi aktual bergantung endpoint. Untuk daftar berpaginasi, data berisi items dan pagination. Endpoint health merupakan pengecualian envelope, sementara daftar katalog layanan dan alokasi per kegiatan menggunakan items tanpa pagination.

Contoh error konflik:

```json
{
  "success": false,
  "error": {
    "code": "ASSIGNMENT_SCHEDULE_CONFLICT",
    "message": "Jadwal anggota bertumpang tindih dengan penugasan lain."
  }
}
```

- 400: input tidak valid; error validasi dapat memberikan details.
- 401: token tidak ada, tidak valid, dicabut, atau kewajiban password belum selesai; bedakan juga INVALID_CURRENT_PASSWORD.
- 403: role tidak berizin atau akun dinonaktifkan.
- 404: resource atau route tidak ditemukan.
- 409: konflik aturan bisnis.
- 422: terdapat pada validasi relasi service dengan EventTask.
- 500: kesalahan internal; tampilkan pesan generik.

Frontend memeriksa status HTTP dan error.code; jangan mengasumsikan semua response error memiliki details.

## 6. Autentikasi dan otorisasi

### 6.1 Alur autentikasi

```mermaid
sequenceDiagram
    actor U as Pengguna
    participant FE as Frontend (rencana)
    participant API as Auth API
    participant DB as Database
    U->>FE: Isi username/email dan password
    FE->>API: POST /api/auth/login
    API->>DB: Cari akun
    DB-->>API: Data akun dan password hash
    API->>API: Verifikasi bcrypt, akun aktif
    alt Valid
        API-->>FE: 200 data.accessToken dan data.user
        alt mustChangePassword = true
            FE-->>U: Halaman ganti password
            FE->>API: PATCH /api/auth/me/password
            API->>DB: Perbarui hash dan flag
            API-->>FE: Hasil perubahan
            FE->>API: GET /api/auth/me
            API-->>FE: Profil terbaru
        end
        FE-->>U: Dashboard sesuai role
    else Tidak valid
        API-->>FE: 401 atau 403
        FE-->>U: Pesan kesalahan
    end
```

- JWT menggunakan algoritma HS256; middleware memverifikasi klaim sub, jti, iat, exp, versi sesi, serta status pencabutan token. Reset password/perubahan status akun mencabut seluruh sesi lama. Ganti password sendiri mempertahankan token yang digunakan dan mencabut sesi lain.
- Role dan memberId diambil dari pengguna di database, bukan dipercaya dari input frontend.
- Token dikirim pada request terlindungi menggunakan header Authorization: Bearer.
- Logout memanfaatkan pencabutan token melalui tabel revoked_tokens.
- Password di-hash dengan bcrypt; password hash tidak dikirim pada response profil.
- Strategi penyimpanan token frontend belum final. Pilih dan catat keputusan sebelum integrasi; jangan menaruh token atau password dalam kode, URL, log, atau repository.

### 6.2 Aturan akses dan kepemilikan

Urutan normal route terlindungi adalah authenticate, requirePasswordChangeComplete, lalu authorize jika endpoint memiliki role tertentu. Endpoint profil, ganti password, dan logout cukup menggunakan authenticate sehingga pengguna yang wajib mengganti password masih dapat menyelesaikan alurnya.

| Akses | Kondisi aktual | Target P0 |
| --- | --- | --- |
| Dashboard ADMIN | /dashboard/admin khusus ADMIN | Pertahankan. |
| Dashboard ANGGOTA | /dashboard/me khusus ANGGOTA dengan memberId dari sesi | Pertahankan metrik P0 yang telah terverifikasi BE-05. |
| Mutasi data manajemen | Dibatasi ADMIN untuk operasi P0; PATCH akun hanya target ANGGOTA | Verifikasi target dan izin pada integrasi BE-04. |
| Daftar dan detail Assignment | Hanya ADMIN (BE-03), ANGGOTA memakai /dashboard/me | Pertahankan pembatasan dan scope sesi. |
| Route baca data manajemen lain | Tujuh route anggota, kegiatan, peralatan dan alokasi dibatasi ADMIN; katalog layanan baca saja tetap terautentikasi | Verifikasi MySQL BE-04 saat integrasi. |

Endpoint penugasan pribadi P0 adalah GET /dashboard/me. Pembatasan assignment global ditegakkan di backend dan telah diuji melalui dua akun anggota (BE-03); frontend tidak boleh mengakses daftar/detail assignment global sebagai ANGGOTA.

## 7. Konsistensi data dan transaksi

- Prisma Client menggunakan database relasional tunggal. Relasi dan constraint pada schema.prisma menjadi acuan desain fisik.
- Assignment service memakai transaksi ReadCommitted dan lock baris event/anggota dalam create/update untuk memeriksa data duplikat dan jadwal bertumpang tindih.
- Event service menggunakan transaksi Serializable saat update/delete. Perubahan waktu kegiatan yang masih memiliki penugasan atau alokasi peralatan ditolak dengan EVENT_SCHEDULE_LOCKED.
- EventEquipment service menggunakan transaksi Serializable dan lock event. Alokasi dengan pasangan eventId/equipmentId yang sama diperbarui melalui upsert; jumlah tidak ditambahkan otomatis ke alokasi lama.
- Implementasi alokasi menghitung puncak penggunaan simultan kegiatan lain pada interval target `[startTime, endTime)`, bukan menjumlahkan seluruh overlap. Upsert mengganti kuantitas lama; verifikasi stok pada MySQL uji BE-06 telah lulus.
- Frontend menampilkan hasil validasi backend dan tidak menggantikan transaksi ataupun constraint database untuk menjaga integritas.

Detail ERD dan relasi akan dicatat terpisah dalam DATABASE_DESIGN.md. Tidak perlu mengubah schema atau menjalankan migrasi besar hanya karena penyusunan arsitektur ini.

## 8. Lingkungan pengembangan dan integrasi paralel

| Komponen | Lingkungan lokal |
| --- | --- |
| Frontend | Vite, port rencana 5173 |
| Backend | Node.js, PORT default 3000, base URL http://localhost:3000/api |
| Database | MySQL/MariaDB lokal, koneksi melalui DATABASE_URL |
| Frontend ke backend | VITE_API_BASE_URL, contoh http://localhost:3000/api (rencana) |
| Rahasia | JWT_SECRET dan kredensial database pada .env lokal, tidak di-commit |

Backend menggunakan Helmet, CORS tanpa pembatasan origin eksplisit pada baseline, dan JSON body parser dengan limit 1 MB. Untuk luar lingkungan lokal, gunakan HTTPS, origin yang diizinkan, konfigurasi JWT yang aman, dan evaluasi pembatasan percobaan login.

Alur kolaborasi:

```mermaid
flowchart TD
    R["PRD P0 yang disepakati"] --> K["Kontrak API terverifikasi"]
    K --> BE["Backend Developer<br/>Implementasi dan test"]
    K --> FE["Frontend Developer<br/>UI dan mock response"]
    BE --> I["Integrasi per modul"]
    FE --> I
    I --> T["Pengujian alur ADMIN dan ANGGOTA"]
    T --> U["Validasi MVP"]
    I -. "Jika kontrak berubah, sepakati bersama" .-> K
```

Frontend boleh mulai dengan scaffold, routing, layout, dan mock sesuai kontrak. Matikan mock per modul setelah request dan response aktual diverifikasi. Jangan menunggu semua fitur backend selesai dan jangan menggunakan data mock sebagai bukti bahwa backend telah terintegrasi.

## 9. Temuan dan pekerjaan sebelum integrasi final

| Prioritas | Temuan aktual | Tindakan selanjutnya |
| --- | --- | --- |
| P0 | Assignment umum hanya ADMIN setelah BE-03; scope anggota terverifikasi. | Pertahankan kebijakan; ANGGOTA memakai /dashboard/me. |
| P0 | Route baca manajemen dan target perubahan akun telah diselaraskan BE-04; regresi lulus. | Bukti runtime MySQL BE-04 belum tercatat; verifikasi saat integrasi. |
| P0 | BE-02 menghapus select member.phone; GET /api/admin/accounts telah lulus Prisma nyata. | Pertahankan kontrak AccountListItem tanpa phone. |
| P0 | Dashboard P0 telah diselaraskan BE-05 dengan jadwal; field workflow masih ada. | Hanya gunakan field P0, jangan tampilkan konfirmasi, progres, atau notifikasi seolah tersedia. |
| P0 | OpenAPI dan panduan disinkronkan pada handover. | Cocokkan perilaku HTTP dengan schema saat integrasi UI dan catat temuan. |
| P1 | EventTask, status history, dan workflow penerimaan belum terintegrasi penuh dengan Assignment CRUD. | Pertahankan kode yang ada; kerjakan setelah P0 stabil apabila diperlukan. |

## 10. Pengujian dan batas dokumen

- Uji autentikasi, password wajib diganti, token tidak valid/dicabut, role dan kepemilikan.
- Uji skenario penugasan valid, duplikat, benturan, serta alokasi valid dan konflik persediaan.
- Uji perubahan jadwal yang terkunci, dependency saat penghapusan, dan endpoint akun menggunakan database lokal.
- Uji jalur integrasi frontend dengan dua sesi berbeda dan keadaan loading, kosong, gagal, serta sukses.
- Jalankan test backend dan skenario PRD sebelum menyatakan siap demo.

Dokumen ini diselaraskan dengan baseline handover dan hasil runtime lokal yang tercatat pada API Status. Tidak ada pengujian tambahan pada revisi dokumentasi ini; frontend dan rendering diagram di GitHub belum diverifikasi.

## 11. Referensi internal

- [PRD](../planning/PRD.md)
- [OpenAPI](../api/openapi.yaml)
- [Panduan Backend](../guides/BACKEND_GUIDE.md)
- [Panduan Frontend](../guides/FRONTEND_GUIDE.md)
- [Panduan Integrasi](../guides/INTEGRATION_GUIDE.md)
- [App Express](../../backend/src/app.js)
- [Prisma schema](../../backend/prisma/schema.prisma)
- [Assignment service](../../backend/src/services/assignment.service.js)
- [Account service](../../backend/src/services/account.service.js)
