# Desain Database SIMDOK

| Informasi | Keterangan |
| --- | --- |
| Versi | 1.0 |
| Tanggal | 24 Desember 2026 |
| Status | Dokumentasi desain eksisting untuk ditinjau tim |
| DBMS / ORM | MySQL atau MariaDB / Prisma |
| Dasar kebutuhan | [PRD v1.1](../planning/PRD.md) — penugasan sederhana |
| Baseline repository | main pada commit `6fd4fec0d0cc9312f195203f111c89dd3ff0ed32` |

Dokumen ini mendeskripsikan desain fisik berdasarkan [schema.prisma](../../backend/prisma/schema.prisma) dan tiga file migrasi SQL yang tercatat di Git. Ini bukan rancangan skema baru, bukan bukti migrasi sudah diterapkan pada database lokal, dan tidak mewajibkan perubahan struktur data.

## 1. Prinsip desain

- Menggunakan satu database relasional untuk seluruh modul SIMDOK.
- Entitas utama memiliki ID integer autoincrement; tabel penghubung event_services dan event_equipment menggunakan primary key gabungan.
- Nama tabel dan kolom SQL menggunakan snake_case, sedangkan model dan field Prisma menggunakan PascalCase dan camelCase.
- Foreign key, unique constraint, indeks, validasi aplikasi, dan transaksi saling melengkapi.
- Frontend berkomunikasi melalui REST API, bukan mengakses database secara langsung. Field pada Prisma/SQL belum tentu menjadi field API.
- Fitur P0 memakai penugasan langsung anggota ke kegiatan. Kolom dan tabel workflow P1 yang telah tersedia tetap dipertahankan.

## 2. Daftar entitas

| Model Prisma | Tabel SQL | Fungsi | Prioritas |
| --- | --- | --- | --- |
| User | users | Akun, autentikasi, role, hubungan akun–anggota | P0 |
| RevokedToken | revoked_tokens | Pencabutan JWT saat logout | P0 |
| Member | members | Data anggota dan divisi | P0 |
| Event | events | Kegiatan dan jadwal | P0 |
| Service | services | Katalog layanan dokumentasi | P0 |
| EventService | event_services | Layanan yang dipilih untuk kegiatan | P0 |
| Assignment | assignments | Penugasan anggota ke kegiatan | P0 dengan kolom P1 |
| Equipment | equipment | Persediaan peralatan | P0 |
| EventEquipment | event_equipment | Alokasi peralatan per kegiatan | P0 |
| EventTask | event_tasks | Pekerjaan per layanan dan kebutuhan anggota | P1 |
| AssignmentStatusHistory | assignment_status_history | Struktur histori perubahan status | P1 |

Total 11 tabel fisik menurut schema dan migrasi yang tercatat: 9 tabel mendukung P0 dan 2 tabel dicadangkan untuk workflow P1. Dashboard tidak memiliki tabel tersendiri; datanya dihitung dari data operasional.

## 3. Entity Relationship Diagram (ERD)

### 3.1 Relasi inti P0

```mermaid
erDiagram
    MEMBERS |o--o| USERS : "akun anggota"
    USERS ||--o{ REVOKED_TOKENS : "token dicabut"
    EVENTS ||--o{ ASSIGNMENTS : "penugasan"
    MEMBERS ||--o{ ASSIGNMENTS : "ditugaskan"
    EVENTS ||--o{ EVENT_SERVICES : "memilih"
    SERVICES ||--o{ EVENT_SERVICES : "digunakan"
    EVENTS ||--o{ EVENT_EQUIPMENT : "alokasi"
    EQUIPMENT ||--o{ EVENT_EQUIPMENT : "dialokasikan"
    MEMBERS {
        int id PK
        string full_name
        enum division
    }
    USERS {
        int id PK
        int member_id FK, UK "nullable"
        string username UK
        string email UK
        enum role
    }
    REVOKED_TOKENS {
        int id PK
        int user_id FK
        string jti UK
        datetime expires_at
    }
    EVENTS {
        int id PK
        string name
        datetime start_time
        datetime end_time
    }
    SERVICES {
        int id PK
        enum name UK
    }
    EVENT_SERVICES {
        int event_id PK, FK
        int service_id PK, FK
    }
    ASSIGNMENTS {
        int id PK
        int event_id FK
        int member_id FK
    }
    EQUIPMENT {
        int id PK
        string name UK
        int total_quantity
    }
    EVENT_EQUIPMENT {
        int event_id PK, FK
        int equipment_id PK, FK
        int quantity
    }
```

ERD inti menyederhanakan atribut agar alur P0 mudah dipahami; kolom lengkap terdapat pada kamus data dan ERD lengkap. Relasi EventService secara fisik membolehkan nol baris layanan pada sebuah event, tetapi pembuatan/perubahan event melalui API mengharuskan minimal satu layanan.

### 3.2 ERD lengkap menurut schema

```mermaid
erDiagram
    MEMBERS |o--o| USERS : "akun anggota"
    USERS ||--o{ REVOKED_TOKENS : "token dicabut"
    USERS |o--o{ ASSIGNMENT_STATUS_HISTORY : "aktor perubahan"
    EVENTS ||--o{ EVENT_SERVICES : "memilih"
    SERVICES ||--o{ EVENT_SERVICES : "digunakan"
    EVENTS ||--o{ EVENT_TASKS : "memiliki pekerjaan"
    SERVICES ||--o{ EVENT_TASKS : "jenis pekerjaan"
    EVENTS ||--o{ ASSIGNMENTS : "penugasan"
    MEMBERS ||--o{ ASSIGNMENTS : "ditugaskan"
    EVENT_TASKS |o--o{ ASSIGNMENTS : "opsional"
    ASSIGNMENTS ||--o{ ASSIGNMENT_STATUS_HISTORY : "histori"
    EVENTS ||--o{ EVENT_EQUIPMENT : "alokasi"
    EQUIPMENT ||--o{ EVENT_EQUIPMENT : "dialokasikan"
    MEMBERS {
        int id PK
    }
    USERS {
        int id PK
        int member_id FK, UK "nullable"
    }
    REVOKED_TOKENS {
        int id PK
        int user_id FK
        string jti UK
    }
    EVENTS {
        int id PK
    }
    SERVICES {
        int id PK
    }
    EVENT_SERVICES {
        int event_id PK, FK
        int service_id PK, FK
    }
    EVENT_TASKS {
        int id PK
        int event_id FK
        int service_id FK
        enum status
    }
    ASSIGNMENTS {
        int id PK
        int event_id FK
        int member_id FK
        int event_task_id FK "nullable"
        enum status
    }
    ASSIGNMENT_STATUS_HISTORY {
        int id PK
        int assignment_id FK
        int changed_by_user_id FK "nullable"
    }
    EQUIPMENT {
        int id PK
    }
    EVENT_EQUIPMENT {
        int event_id PK, FK
        int equipment_id PK, FK
    }
```

Legenda kardinalitas: `||` tepat satu, `|o` atau `o|` nol atau satu, `o{` nol atau banyak. PK = primary key; FK = foreign key; UK = unique key. Dua field bertanda PK pada tabel penghubung membentuk satu primary key gabungan, bukan dua primary key terpisah. Pasangan event_id/member_id pada assignments merupakan unique constraint gabungan (bukan masing-masing unique).

### 3.3 Makna relasi bisnis

| Relasi | Kardinalitas | Makna |
| --- | --- | --- |
| Member — User | 0..1 ↔ 0..1 | Anggota dapat belum memiliki akun; akun dapat tidak terkait anggota (misalnya ADMIN). Target bisnis akun ANGGOTA adalah memiliki memberId. |
| User — RevokedToken | 1 ↔ 0..N | Satu akun dapat memiliki banyak token yang dicabut; setiap baris merujuk satu akun. |
| Event — Service | N ↔ N | Melalui EventService; satu kegiatan dapat memilih beberapa layanan. |
| Event — Member | N ↔ N | Melalui Assignment; satu anggota dapat ditugaskan di banyak kegiatan berbeda dan satu kegiatan dapat memiliki banyak anggota. |
| Event — Equipment | N ↔ N | Melalui EventEquipment; jumlah disimpan pada tabel penghubung. |
| Event — EventTask | 1 ↔ 0..N | Pekerjaan per layanan berada di bawah sebuah kegiatan. |
| Service — EventTask | 1 ↔ 0..N | Setiap pekerjaan merujuk satu jenis layanan. |
| EventTask — Assignment | 0..1 ↔ 0..N | Penugasan boleh belum terkait pekerjaan; tidak diwajibkan pada P0. |
| Assignment — AssignmentStatusHistory | 1 ↔ 0..N | Satu penugasan dapat memiliki banyak baris histori. |
| User — AssignmentStatusHistory | 0..1 ↔ 0..N | Satu riwayat dapat tidak memiliki akun pelaku (nullable). |

## 4. Kamus data

Tipe ditulis mengikuti migrasi MySQL (DATETIME(3) berpresisi milidetik; Int Prisma dipetakan ke INTEGER/INT). `now()`, `autoincrement()`, dan `@updatedAt` adalah notasi Prisma; `@updatedAt` dikelola Prisma, bukan berarti SQL memiliki trigger perubahan waktu. Nullable berarti database menerima NULL, bukan berarti input API bebas menghilangkan field tersebut.

### 4.1 users — User

Akun dan kredensial pengguna; P0.

| Kolom SQL | Field Prisma | Tipe SQL | Aturan | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | `id` | INT | NOT NULL, PK, default autoincrement() | Identitas akun. |
| `name` | `name` | VARCHAR(120) | NOT NULL | Nama pengguna. |
| `username` | `username` | VARCHAR(50) | NOT NULL, UK | Nama login unik. |
| `email` | `email` | VARCHAR(191) | NOT NULL, UK | Email login unik. |
| `password_hash` | `passwordHash` | VARCHAR(255) | NOT NULL | Hash bcrypt; bukan bagian response frontend. |
| `role` | `role` | ENUM Role | NOT NULL, default ANGGOTA | Hak akses akun; default ANGGOTA. |
| `member_id` | `memberId` | INT | NULL, UK, FK | Relasi opsional ke anggota; satu anggota maksimal satu akun. |
| `is_active` | `isActive` | BOOLEAN | NOT NULL, default true | Akun diizinkan untuk autentikasi. |
| `must_change_password` | `mustChangePassword` | BOOLEAN | NOT NULL, default false | Flag wajib ganti password. |
| `session_version` | `sessionVersion` | VARCHAR(36) | NULL | UUID generasi sesi; diubah ketika sesi harus dicabut. |
| `session_keeper_jti` | `sessionKeeperJti` | VARCHAR(36) | NULL | JTI sesi yang dipertahankan hanya ketika pengguna mengganti password sendiri. |
| `created_at` | `createdAt` | DATETIME(3) | NOT NULL, default now() | Waktu pembuatan. |
| `updated_at` | `updatedAt` | DATETIME(3) | NOT NULL, @updatedAt | Waktu perubahan. |

### 4.2 revoked_tokens — RevokedToken

Pencabutan JWT ketika logout; P0.

| Kolom SQL | Field Prisma | Tipe SQL | Aturan | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | `id` | INT | NOT NULL, PK, default autoincrement() | Identitas pencabutan. |
| `jti` | `jti` | VARCHAR(191) | NOT NULL, UK | Identitas JWT yang dicabut. |
| `expires_at` | `expiresAt` | DATETIME(3) | NOT NULL | Waktu kedaluwarsa token. |
| `user_id` | `userId` | INT | NOT NULL, FK | Pemilik token. |
| `created_at` | `createdAt` | DATETIME(3) | NOT NULL, default now() | Waktu pencabutan. |

### 4.3 members — Member

Master anggota; P0.

| Kolom SQL | Field Prisma | Tipe SQL | Aturan | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | `id` | INT | NOT NULL, PK, default autoincrement() | Identitas anggota. |
| `full_name` | `fullName` | VARCHAR(150) | NOT NULL | Nama lengkap. |
| `division` | `division` | ENUM Division | NOT NULL | Divisi anggota. |
| `created_at` | `createdAt` | DATETIME(3) | NOT NULL, default now() | Waktu pembuatan. |
| `updated_at` | `updatedAt` | DATETIME(3) | NOT NULL, @updatedAt | Waktu perubahan. |

### 4.4 events — Event

Master kegiatan dokumentasi; P0.

| Kolom SQL | Field Prisma | Tipe SQL | Aturan | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | `id` | INT | NOT NULL, PK, default autoincrement() | Identitas kegiatan. |
| `name` | `name` | VARCHAR(191) | NOT NULL | Nama kegiatan. |
| `description` | `description` | TEXT | NULL | Deskripsi opsional. |
| `start_time` | `startTime` | DATETIME(3) | NOT NULL | Jadwal mulai. |
| `end_time` | `endTime` | DATETIME(3) | NOT NULL | Jadwal selesai. |
| `created_at` | `createdAt` | DATETIME(3) | NOT NULL, default now() | Waktu pembuatan. |
| `updated_at` | `updatedAt` | DATETIME(3) | NOT NULL, @updatedAt | Waktu perubahan. |

### 4.5 services — Service

Katalog jenis layanan dokumentasi; P0.

| Kolom SQL | Field Prisma | Tipe SQL | Aturan | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | `id` | INT | NOT NULL, PK, default autoincrement() | Identitas layanan. |
| `name` | `name` | ENUM Division | NOT NULL, UK | Nama layanan dari Division; unik. |

### 4.6 event_services — EventService

Tabel penghubung kegiatan dengan layanan; P0.

| Kolom SQL | Field Prisma | Tipe SQL | Aturan | Keterangan |
| --- | --- | --- | --- | --- |
| `event_id` | `eventId` | INT | NOT NULL, PK, FK | Kegiatan yang memakai layanan. |
| `service_id` | `serviceId` | INT | NOT NULL, PK, FK | Layanan yang dipilih. |
| `created_at` | `createdAt` | DATETIME(3) | NOT NULL, default now() | Waktu pencatatan relasi. |

### 4.7 assignments — Assignment

Tabel penugasan anggota ke kegiatan; P0 (kolom workflow tambahan tetap dipertahankan).

| Kolom SQL | Field Prisma | Tipe SQL | Aturan | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | `id` | INT | NOT NULL, PK, default autoincrement() | Identitas penugasan. |
| `event_id` | `eventId` | INT | NOT NULL, FK | Kegiatan yang ditugaskan. |
| `event_task_id` | `eventTaskId` | INT | NULL, FK | Relasi pekerjaan opsional; tidak diwajibkan P0. |
| `member_id` | `memberId` | INT | NOT NULL, FK | Anggota yang ditugaskan. |
| `status` | `status` | ENUM AssignmentStatus | NOT NULL, default MENUNGGU_KONFIRMASI | Status workflow; default MENUNGGU_KONFIRMASI. |
| `rejection_reason` | `rejectionReason` | VARCHAR(500) | NULL | Alasan penolakan untuk workflow lanjutan. |
| `confirmation_deadline` | `confirmationDeadline` | DATETIME(3) | NULL | Batas konfirmasi untuk workflow lanjutan. |
| `created_at` | `createdAt` | DATETIME(3) | NOT NULL, default now() | Waktu pembuatan. |
| `updated_at` | `updatedAt` | DATETIME(3) | NOT NULL, @updatedAt | Waktu perubahan. |

### 4.8 equipment — Equipment

Master persediaan peralatan; P0.

| Kolom SQL | Field Prisma | Tipe SQL | Aturan | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | `id` | INT | NOT NULL, PK, default autoincrement() | Identitas peralatan. |
| `name` | `name` | VARCHAR(150) | NOT NULL, UK | Nama alat unik. |
| `description` | `description` | TEXT | NULL | Deskripsi opsional. |
| `total_quantity` | `totalQuantity` | INT | NOT NULL | Jumlah persediaan total. |
| `created_at` | `createdAt` | DATETIME(3) | NOT NULL, default now() | Waktu pembuatan. |
| `updated_at` | `updatedAt` | DATETIME(3) | NOT NULL, @updatedAt | Waktu perubahan. |

### 4.9 event_equipment — EventEquipment

Tabel penghubung kegiatan dengan peralatan beserta jumlah alokasi; P0.

| Kolom SQL | Field Prisma | Tipe SQL | Aturan | Keterangan |
| --- | --- | --- | --- | --- |
| `event_id` | `eventId` | INT | NOT NULL, PK, FK | Kegiatan yang menerima alokasi. |
| `equipment_id` | `equipmentId` | INT | NOT NULL, PK, FK | Jenis peralatan yang dialokasikan. |
| `quantity` | `quantity` | INT | NOT NULL | Jumlah alat dalam alokasi. |
| `created_at` | `createdAt` | DATETIME(3) | NOT NULL, default now() | Waktu alokasi pertama. |

### 4.10 event_tasks — EventTask

Pekerjaan per layanan dalam kegiatan; P1.

| Kolom SQL | Field Prisma | Tipe SQL | Aturan | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | `id` | INT | NOT NULL, PK, default autoincrement() | Identitas pekerjaan per layanan. |
| `event_id` | `eventId` | INT | NOT NULL, FK | Kegiatan induk. |
| `service_id` | `serviceId` | INT | NOT NULL, FK | Jenis layanan pekerjaan. |
| `required_member_count` | `requiredMemberCount` | INT | NOT NULL, default 1 | Kebutuhan anggota, minimal satu (CHECK di migrasi). |
| `role_note` | `roleNote` | VARCHAR(255) | NULL | Catatan kebutuhan peran. |
| `staffing_deadline` | `staffingDeadline` | DATETIME(3) | NULL | Batas pemenuhan anggota; opsional. |
| `status` | `status` | ENUM EventTaskStatus | NOT NULL, default BELUM_DIMULAI | Lifecycle pekerjaan; belum menjadi alur P0. |
| `created_at` | `createdAt` | DATETIME(3) | NOT NULL, default now() | Waktu pembuatan. |
| `updated_at` | `updatedAt` | DATETIME(3) | NOT NULL, @updatedAt | Waktu perubahan. |

### 4.11 assignment_status_history — AssignmentStatusHistory

Struktur histori perubahan status dari workflow lanjutan; P1.

| Kolom SQL | Field Prisma | Tipe SQL | Aturan | Keterangan |
| --- | --- | --- | --- | --- |
| `id` | `id` | INT | NOT NULL, PK, default autoincrement() | Identitas histori. |
| `assignment_id` | `assignmentId` | INT | NOT NULL, FK | Penugasan yang berubah. |
| `from_status` | `fromStatus` | ENUM AssignmentStatus | NULL | Status sebelumnya, boleh kosong. |
| `to_status` | `toStatus` | ENUM AssignmentStatus | NOT NULL | Status tujuan. |
| `rejection_reason` | `rejectionReason` | VARCHAR(500) | NULL | Alasan penolakan jika relevan. |
| `changed_by_user_id` | `changedByUserId` | INT | NULL, FK | Akun pelaku perubahan; boleh kosong. |
| `created_at` | `createdAt` | DATETIME(3) | NOT NULL, default now() | Waktu pencatatan. |

## 5. Enum dan nilai turunan

| Enum Prisma | Nilai |
| --- | --- |
| Division | FOTOGRAFI, VIDEOGRAFI, BROADCAST, DRONE, LED |
| Role | ADMIN, ANGGOTA |
| AssignmentStatus | MENUNGGU_KONFIRMASI, DITERIMA, DITOLAK, BERJALAN, SELESAI, DIBATALKAN |
| EventTaskStatus | BELUM_DIMULAI, SIAP_DIKERJAKAN, BERJALAN, SELESAI, DIBATALKAN |

**Ketersediaan anggota** bukan enum/kolom yang disimpan di tabel members. Backend menghitungnya dari interval kegiatan yang terkait penugasan:
- BERTUGAS: ada kegiatan dengan startTime ≤ sekarang < endTime.
- AKAN_BERTUGAS: tidak sedang bertugas, tetapi ada kegiatan mendatang.
- KOSONG: tidak ada kegiatan aktif maupun mendatang.

**Status penugasan sederhana (P0):** tidak membutuhkan perubahan AssignmentStatus. Pembuatan assignment mengisi eventId dan memberId, status memperoleh default dari schema, dan eventTaskId dapat tetap NULL. Status MENUNGGU_KONFIRMASI yang ada tidak boleh diinterpretasikan sebagai aksi wajib anggota dalam UI P0. Tidak ada trigger/relasi otomatis yang mengubah lifecycle EventTask atau mengisi histori status berdasarkan CRUD Assignment saat ini.

**StaffingStatus, jumlah personel, dan stok tersedia** merupakan nilai hasil perhitungan service/dashboard, bukan kolom master tersendiri. Metrik workflow yang masih bergantung pada status belum lengkap tidak dijadikan kriteria P0.

## 6. Constraint dan indeks

### 6.1 Unique constraint / primary key gabungan

| Tabel | Constraint | Tujuan |
| --- | --- | --- |
| users | UNIQUE(username), UNIQUE(email) | Mencegah identitas login yang sama pada kolom masing-masing. |
| users | UNIQUE(member_id), nullable | Maksimal satu akun per anggota; nilai NULL tidak mengharuskan akun terhubung anggota. |
| revoked_tokens | UNIQUE(jti) | Satu baris pencabutan per JWT ID. |
| services | UNIQUE(name) | Katalog tidak memiliki duplikasi nama layanan. |
| event_services | PRIMARY KEY(event_id, service_id) | Satu pasangan kegiatan–layanan hanya sekali. |
| assignments | UNIQUE(event_id, member_id) | Satu anggota tidak dapat memiliki dua assignment pada kegiatan yang sama (termasuk bila status sudah berubah). |
| equipment | UNIQUE(name) | Nama master peralatan unik. |
| event_equipment | PRIMARY KEY(event_id, equipment_id) | Satu pasangan kegiatan–alat hanya sekali; perubahan jumlah memperbarui baris. |
| event_tasks | CHECK(required_member_count ≥ 1) | Constraint ditambahkan langsung oleh migrasi ketiga; validator juga memeriksa nilai. |

Tidak ada unique constraint event_task_id/member_id/active_flag dalam baseline. Jangan menjalankan SQL rancangan lama untuk membuatnya tanpa keputusan workflow dan migrasi baru yang ditinjau.

### 6.2 Indeks eksplisit selain primary/unique

| Tabel | Kolom indeks | Kegunaan yang diharapkan |
| --- | --- | --- |
| revoked_tokens | expires_at | Pencarian masa kedaluwarsa token. |
| events | start_time, end_time | Pencarian jadwal/interval. |
| event_services | service_id | Pencarian relasi menurut layanan. |
| members | division | Pencarian berdasarkan divisi. |
| assignments | member_id | Pencarian penugasan satu anggota. |
| assignments | member_id, status | Pencarian penugasan berdasarkan anggota dan status. |
| assignments | event_task_id, status | Pencarian workflow per pekerjaan. |
| assignments | status, confirmation_deadline | Pencarian workflow konfirmasi. |
| event_tasks | status | Pencarian lifecycle pekerjaan. |
| event_tasks | event_id, status | Pencarian pekerjaan berdasarkan kegiatan. |
| event_tasks | service_id, status | Pencarian pekerjaan berdasarkan layanan. |
| event_tasks | staffing_deadline | Pencarian batas pemenuhan personel. |
| assignment_status_history | assignment_id, created_at | Pencarian histori penugasan. |
| assignment_status_history | changed_by_user_id | Pencarian aktor histori. |
| event_equipment | equipment_id | Pencarian alokasi satu alat. |

Daftar tersebut berasal dari @@index di schema dan CREATE INDEX dalam migrasi, bukan inventaris semua indeks yang mungkin dibuat otomatis oleh engine database. Manfaat performa belum diukur dengan EXPLAIN.

## 7. Foreign key dan kebijakan penghapusan

Setiap relasi di migrasi SQL menggunakan ON UPDATE CASCADE. Kebijakan ON DELETE ditunjukkan berikut untuk seluruh 13 FK.

| FK pada tabel anak | Tabel induk | ON DELETE |
| --- | --- | --- |
| users.member_id | members.id | RESTRICT |
| revoked_tokens.user_id | users.id | CASCADE |
| event_services.event_id | events.id | CASCADE |
| event_services.service_id | services.id | RESTRICT |
| assignments.event_id | events.id | CASCADE |
| assignments.member_id | members.id | CASCADE |
| assignments.event_task_id | event_tasks.id | RESTRICT |
| event_equipment.event_id | events.id | CASCADE |
| event_equipment.equipment_id | equipment.id | RESTRICT |
| event_tasks.event_id | events.id | RESTRICT |
| event_tasks.service_id | services.id | RESTRICT |
| assignment_status_history.assignment_id | assignments.id | RESTRICT |
| assignment_status_history.changed_by_user_id | users.id | SET NULL |

CASCADE berarti penghapusan induk dapat menghapus baris anak secara otomatis; RESTRICT menolak penghapusan selama masih memiliki data yang mereferensikannya; SET NULL mengosongkan FK pada baris anak sambil mempertahankan histori.

Perilaku API lebih ketat daripada beberapa FK:
- Event tidak dapat dihapus melalui API jika masih memiliki assignment, alokasi peralatan, atau EventTask (409 EVENT_HAS_DEPENDENCIES).
- Member tidak dapat dihapus melalui API jika masih memiliki assignment (409 MEMBER_HAS_ASSIGNMENTS) atau akun terkait (409 MEMBER_HAS_DEPENDENCIES), termasuk akun nonaktif.
- Equipment tidak dapat dihapus bila memiliki alokasi.
- EventTask tidak dapat dihapus bila memiliki assignment yang terkait.
- Penghapusan assignment adalah penghapusan fisik pada baseline, bukan perubahan status menjadi DIBATALKAN. Histori yang mereferensikan assignment mencegah penghapusan melalui RESTRICT; API mengembalikan 409 ASSIGNMENT_HAS_HISTORY.

Jangan menghapus langsung dari database untuk melewati aturan API atau menganggap semua relasi CASCADE mengizinkan penghapusan yang aman.

## 8. Aturan integritas dan transaksi

### 8.1 Penugasan anggota dan jadwal (P0)

- Validator memastikan event memiliki waktu selesai setelah waktu mulai dan pilihan layanan tidak kosong/duplikat.
- Assignment menghubungkan memberId dan eventId; FK memastikan keduanya merujuk data yang ada, dan unique gabungan menolak duplikasi pada event yang sama.
- Logika benturan jadwal memeriksa interval setengah terbuka: kegiatan lama mulai sebelum kegiatan baru selesai dan kegiatan lama selesai setelah kegiatan baru mulai.
- Contoh: jadwal 08.00–10.00 dan 09.00–11.00 bertabrakan; jadwal 08.00–10.00 dan 10.00–12.00 tidak bertabrakan.
- Assignment service menggunakan transaksi ReadCommitted dan lock baris event serta anggota saat create/update. Constraint unik juga menjaga integritas bila ada duplikasi.
- Event service menggunakan Serializable ketika update/delete dan menolak perubahan waktu yang memiliki assignment atau alokasi peralatan (EVENT_SCHEDULE_LOCKED).
- Pemeriksaan konflik lintas baris tidak dapat disimpulkan dari FK atau unique constraint saja; pengujian transaksi diperlukan.

### 8.2 Persediaan dan alokasi (P0)

- equipment.total_quantity adalah total persediaan. event_equipment.quantity adalah jumlah peralatan pada satu kegiatan, bukan stok yang tersisa.
- Validator backend mewajibkan total dan alokasi minimal 1, berupa integer. Migrasi yang ada tidak mendeklarasikan CHECK positif pada kedua kolom kuantitas tersebut.
- Alokasi memakai transaksi Serializable; pasangan event_id/equipment_id menggunakan upsert. POST ulang untuk pasangan sama mengganti quantity, bukan menambah jumlah secara otomatis.
- Pemeriksaan stok memakai puncak penggunaan simultan dari alokasi kegiatan lain pada interval kegiatan target `[startTime, endTime)`. Alokasi yang hanya bersinggungan di batas waktu tidak dihitung bertumpuk; quantity yang baru mengganti nilai sebelumnya.
- Pengurangan total persediaan diperiksa terhadap penggunaan maksimum simultan; dashboard juga menghitung peakAllocated. Keselarasan antara pemeriksaan alokasi dan metrik puncak perlu diverifikasi sebelum menampilkan stok tersedia sebagai jaminan.
- Tidak ada kolom stok tersisa permanen karena ketersediaan berubah menurut jadwal.

### 8.3 Hubungan workflow lanjutan (P1)

- EventTask merujuk Event dan Service secara terpisah. Backend memeriksa bahwa layanan dipilih untuk event tersebut pada saat create/update EventTask.
- FK event_id dan service_id saja tidak menegakkan keterkaitan pasangan tersebut ke EventService. Perubahan daftar layanan event yang masih memiliki EventTask perlu diuji agar tidak menyisakan task yang tidak sesuai.
- Assignment.event_task_id nullable; FK tunggal tidak menjamin EventTask berasal dari event yang sama dengan Assignment.event_id. Jika penugasan per EventTask diaktifkan, validasi pasangan diperlukan.
- Penghapusan dan penugasan ulang setelah penolakan belum mempunyai alur khusus; unique(event_id, member_id) saat ini berlaku untuk semua status.
- Histori status adalah struktur penyimpanan yang sudah terdapat dalam schema, bukan bukti pencatatan histori sudah berjalan.

### 8.4 Akun dan keamanan data

- role dan memberId diambil dari identitas pengguna yang terautentikasi. Kepemilikan penugasan ditetapkan oleh backend (bukan memberId yang dipercaya dari input frontend).
- Target P0: akun ANGGOTA harus dihubungkan ke Member; schema membolehkan member_id NULL untuk kebutuhan akun ADMIN. Schema sendiri tidak membuat constraint hubungan role–member; aplikasi perlu menegakkan target tersebut.
- Password hash disimpan di database tetapi tidak boleh dikirim ke frontend; lakukan hashing di backend. Kredensial koneksi, password awal, dan JWT secret berada di konfigurasi lokal, bukan repository.
- RevokedToken menyimpan jti, user_id, dan waktu kedaluwarsa; tabel ini bukan penyimpanan isi token JWT atau katalog sesi lengkap. Versi sesi pada User mencabut kelompok token setelah perubahan kredensial/status; token lama tanpa versi hanya valid jika generasi akun masih NULL. Kedua kolom sesi tidak dikirim ke frontend.
- Waktu kegiatan dikirim menggunakan ISO 8601 dengan offset; DATETIME(3) tidak menyimpan offset zona waktu. Gunakan konvensi UTC melalui backend dan tampilkan waktu lokal pada frontend.

## 9. Contoh relasi data untuk integrasi (ilustrasi, bukan data seed)

| Tabel | Contoh data minimum |
| --- | --- |
| members | id=1, full_name="Anggota Demo", division=FOTOGRAFI |
| users | id=2, member_id=1, role=ANGGOTA (field akun wajib lain diisi melalui pembuatan akun) |
| events | id=2, name="Dokumentasi Seminar", start_time=2026-12-25 01:00 UTC, end_time=2026-12-25 03:00 UTC |
| services | id=1, name=FOTOGRAFI |
| event_services | event_id=2, service_id=1 |
| assignments | id=1, event_id=2, member_id=1, event_task_id=NULL |
| equipment | id=3, name="Kamera Demo", total_quantity=5 |
| event_equipment | event_id=2, equipment_id=3, quantity=2 |

Contoh hanya menunjukkan field relevan dan bukan SQL insert siap pakai. Jadwal contoh setara 08.00–10.00 WIB. ID aktual dibuat oleh database, jangan di-hardcode dalam frontend. API assignment pada baseline menerima memberId dan eventId, bukan seluruh kolom SQL. Frontend mengambil ID dari data API dan merujuk OpenAPI setelah kontrak diverifikasi.

## 10. Migrasi dan seed

| Migrasi tercatat | Isi |
| --- | --- |
| [20261121132737_init_simdok_schema](../../backend/prisma/migrations/20261121132737_init_simdok_schema/migration.sql) | Sembilan tabel awal: users, revoked_tokens, events, services, event_services, members, assignments, equipment, event_equipment, beserta FK/indeks awal. |
| [20261205120240_add_user_roles_and_member_accounts](../../backend/prisma/migrations/20261205120240_add_user_roles_and_member_accounts/migration.sql) | Role, member_id, is_active, must_change_password, unique/FK member_id; UPDATE role ADMIN untuk users.id=1 jika baris sudah ada. |
| [20261209133259_add_event_tasks_and_assignment_workflow](../../backend/prisma/migrations/20261209133259_add_event_tasks_and_assignment_workflow/migration.sql) | Kolom workflow assignments; event_tasks, assignment_status_history, indeks, FK, CHECK jumlah anggota. |
| [20261226090000_add_session_generation](../../backend/prisma/migrations/20261226090000_add_session_generation/migration.sql) | Dua kolom nullable pada users untuk rotasi sesi; tidak mengubah password atau menghapus data. Jalankan migrate deploy dan generate sebelum backend diperbarui. |

Seluruh tabel pada migrasi menggunakan utf8mb4 dengan collation utf8mb4_unicode_ci. Migrasi kedua memiliki UPDATE data yang mengasumsikan akun ID 1 merupakan admin yang sudah ada; pada database kosong tidak ada baris yang dapat diperbarui.

[seed.js](../../backend/prisma/seed.js) melakukan upsert lima kategori layanan dari Division dan mencoba membuat akun awal dari variabel SIMDOK_ADMIN_NAME, SIMDOK_ADMIN_USERNAME, SIMDOK_ADMIN_EMAIL, SIMDOK_ADMIN_PASSWORD jika semuanya diisi. Password di-hash menggunakan bcrypt. **Temuan P0:** create user di seed saat ini tidak menyetel role ADMIN, sehingga pada database baru akun akan memakai default ANGGOTA. Jika akun sudah ada, seed tidak otomatis mengubah role-nya. Ini harus diperbaiki dan diuji pada database uji kosong sebelum demo; jangan mengubah akun yang sudah ada tanpa memastikan identitasnya.

Panduan kerja aman:
- Gunakan database uji terpisah dan konfigurasi lokal yang benar.
- Periksa status migrasi dengan `npx prisma migrate status` dari folder backend sebelum menjalankan migrasi.
- Setelah perubahan seed ditinjau, uji prisma generate, penerapan migrasi, dan seed menggunakan database uji tanpa data penting.
- Jangan menjalankan prisma migrate reset atau db push dengan opsi yang menghapus data pada database anggota tim. Dokumentasi ini bukan instruksi menjalankan SQL secara langsung.
- Jika skema memang perlu berubah, tambahkan migrasi baru setelah peninjauan; jangan mengedit migration SQL yang sudah diterapkan.
- File backfill-m2b-preview.js tersedia tetapi bukan langkah wajib instalasi P0. Jangan menjalankannya tanpa memahami target dan meninjau dokumentasinya.

## 11. Temuan database yang perlu ditindaklanjuti

| Prioritas | Temuan berdasarkan kode/schema | Tindakan yang direkomendasikan |
| --- | --- | --- |
| P0 | seed.js tidak menetapkan role ADMIN saat membuat admin awal, sementara schema menetapkan default ANGGOTA. | Verifikasi/perbaiki seed dan uji login admin pada database baru. |
| P0 | account.service.js memilih member.phone; kolom tersebut tidak ada di schema maupun migrasi. | Verifikasi dengan Prisma nyata; selaraskan select dengan schema. Tambah kolom hanya jika kebutuhan bisnis disepakati. |
| P0 | Assignment umum dibaca tanpa filter kepemilikan. | Pastikan otorisasi berdasarkan memberId dari sesi dan uji dua akun anggota. |
| P0 | Pemetaan penghapusan terkait akun, EventTask, dan histori telah ditambahkan. | Verifikasi HTTP 409 dan data tetap tersedia pada MySQL uji (BE-06). |
| P0 | Validasi alokasi dan perubahan stok memakai puncak pemakaian simultan; dashboard merupakan indikasi jadwal yang belum selesai. | Verifikasi beberapa interval yang overlap sebagian dan konflik stok pada MySQL uji (BE-06). |
| P1 | Relasi EventTask dengan EventService dan konsistensi Assignment.event_id/event_task_id tidak ditegakkan oleh FK gabungan. | Verifikasi saat mengembangkan workflow P1; jangan memaksakan migrasi tambahan untuk P0. |
| P1 | Status histori, konfirmasi deadline, dan lifecycle belum terintegrasi penuh. | Pertahankan skema, tunda workflow sampai P0 stabil. |

## 12. Kriteria verifikasi database

- [ ] schema Prisma valid dan client dapat dibuat ulang.
- [ ] Semua tiga migrasi tercatat dapat diterapkan pada database uji baru tanpa kehilangan data.
- [ ] Seed menghasilkan lima layanan serta akun awal dengan role ADMIN yang benar.
- [ ] Satu akun anggota dapat dibuat dan duplikasi member_id ditolak.
- [ ] Event memiliki layanan valid, dan penugasan member/event tersimpan tanpa mewajibkan eventTaskId.
- [ ] Penugasan duplikat dan benturan jadwal ditolak.
- [ ] Pasangan event/equipment unik; alokasi dapat diperbarui dan persediaan yang tidak mencukupi ditolak.
- [ ] Data tidak hilang ketika penghapusan dengan dependensi ditolak.
- [ ] Pembatasan kepemilikan baca diuji melalui API, bukan dengan mengandalkan FK.
- [ ] Kontrak API menggunakan field response yang benar; tidak mengasumsikan kolom SQL otomatis tampil.

Status saat dokumen disusun: audit statis terhadap schema, migrasi, seed, dan service. Tidak ada koneksi ke database lokal tim, tidak ada migrasi/seed/pengujian runtime yang dijalankan, dan diagram Mermaid belum dirender di GitHub.

## 13. Referensi internal

- [PRD](../planning/PRD.md)
- [System Architecture](SYSTEM_ARCHITECTURE.md)
- [OpenAPI](../api/openapi.yaml)
- [Schema Prisma](../../backend/prisma/schema.prisma)
- [Migrasi](../../backend/prisma/migrations)
- [Seed](../../backend/prisma/seed.js)
- [Assignment service](../../backend/src/services/assignment.service.js)
- [Event equipment service](../../backend/src/services/event-equipment.service.js)
- [Account service](../../backend/src/services/account.service.js)
