# DATABASE_DESIGN — Desain Database SIMDOK

**Status:** Dokumen final tahap perencanaan (belum diterapkan — tidak ada migration yang dibuat).

> **Legenda:** **[KEPUTUSAN]** disetujui · **[FAKTA]** kondisi eksisting · **[REKOMENDASI]** rincian teknis pelengkap.

## 1. Kondisi Eksisting **[FAKTA]**

Tabel saat ini: `users`, `revoked_tokens`, `events`, `services`, `event_services`, `members`, `assignments`, `equipment`, `event_equipment`. Migration tunggal: `20261121132737_init_simdok_schema`.

Struktur lama yang **diubah/diganti** pada rancangan final:
- `event_services` **dihapus** dari rancangan (Q22) — layanan event diturunkan dari `event_tasks`.
- `assignments` lama (event_id + member_id) **direstrukturisasi** menjadi relasi ke `event_tasks`, mendukung multi-anggota dan penggantian (ADR-19, ADR-18).

## 2. Diagram ER Rancangan Final

```mermaid
erDiagram
    users ||--o| members : "member_id (unique, nullable)"
    users ||--o{ revoked_tokens : "user_id"
    users ||--o{ notifications : "user_id"
    users ||--o{ assignment_status_history : "changed_by_user_id"
    events ||--o{ event_tasks : "event_id"
    services ||--o{ event_tasks : "service_id"
    event_tasks ||--o{ assignments : "event_task_id"
    members ||--o{ assignments : "member_id"
    assignments ||--o{ assignment_status_history : "assignment_id"
    events ||--o{ event_equipment : "event_id"
    equipment ||--o{ event_equipment : "equipment_id"
    notifications }o--|| assignments : "assignment_id (nullable)"
    notifications }o--|| events : "event_id (nullable)"

    users {
        int id PK
        varchar name
        varchar username UK
        varchar email UK
        varchar password_hash
        enum role "ADMIN | ANGGOTA"
        int member_id FK "unique, nullable"
        tinyint is_active "default 1"
        tinyint must_change_password "default 0; account creation/reset sets 1"
        datetime created_at
        datetime updated_at
    }
    members {
        int id PK
        varchar full_name
        enum division
        varchar phone "nullable"
        datetime created_at
        datetime updated_at
    }
    events {
        int id PK
        varchar name
        text description
        datetime start_time
        datetime end_time
        enum status "AKTIF | DIBATALKAN (soft, Q6)"
        datetime created_at
        datetime updated_at
    }
    services {
        int id PK
        enum name UK
    }
    event_tasks {
        int id PK
        int event_id FK
        int service_id FK
        int required_member_count "default 1 (multi-anggota)"
        varchar role_note "nullable"
        datetime staffing_deadline "nullable, tenggat personel (Q23)"
        enum status "BELUM_DIMULAI | SIAP_DIKERJAKAN | BERJALAN | SELESAI | DIBATALKAN"
        datetime created_at
        datetime updated_at
    }
    assignments {
        int id PK
        int event_task_id FK
        int member_id FK
        enum status "MENUNGGU_KONFIRMASI | DITERIMA | DITOLAK | BERJALAN | SELESAI | DIBATALKAN"
        varchar rejection_reason "nullable, wajib saat DITOLAK"
        datetime confirmation_deadline "nullable, per anggota (Q18)"
        tinyint active_flag "generated: 1 bila status aktif, else NULL"
        datetime created_at
        datetime updated_at
    }
    assignment_status_history {
        int id PK
        int assignment_id FK
        enum from_status "nullable"
        enum to_status
        varchar rejection_reason "nullable"
        int changed_by_user_id FK "nullable"
        datetime created_at
    }
    equipment {
        int id PK
        varchar name UK
        text description
        int total_quantity
    }
    event_equipment {
        int event_id PK,FK
        int equipment_id PK,FK
        int quantity
    }
    notifications {
        int id PK
        int user_id FK
        enum type
        varchar title
        varchar body
        int assignment_id FK "nullable"
        int event_id FK "nullable"
        datetime read_at "nullable"
        datetime created_at
    }
    revoked_tokens {
        int id PK
        varchar jti UK
        datetime expires_at
        int user_id FK
    }
```

Catatan relasi: **layanan event diturunkan** dari `event_tasks` (satu layanan bisa punya beberapa pekerjaan pada event yang sama); `event_services` tidak ada lagi (Q22).

## 3. Rincian Tabel Baru/Diubah

### 3.1 `users` **[KEPUTUSAN + FAKTA]**

| Kolom | Tipe | Ketentuan |
|---|---|---|
| `role` | ENUM('ADMIN','ANGGOTA') NOT NULL DEFAULT 'ANGGOTA' | index `role` |
| `member_id` | INT NULL UNIQUE FK → members(id) ON DELETE SET NULL | relasi User–Member (ADR-04/ADR-13) |
| `is_active` | TINYINT(1) NOT NULL DEFAULT 1 | akun dinonaktifkan, histori dipertahankan |
| `must_change_password` | TINYINT(1) NOT NULL DEFAULT 0 | service akun secara eksplisit set `1` saat membuat akun dengan password sementara atau reset password (Q4); false setelah anggota mengganti password; seed ADMIN dengan kredensial final tidak otomatis dipaksa ganti |

### 3.2 `events` **[KEPUTUSAN Q6]**

Tambah `status` ENUM('AKTIF','DIBATALKAN') NOT NULL DEFAULT 'AKTIF'. Pembatalan = UPDATE status (soft); penghapusan permanen hanya untuk event tanpa histori. Index tambahan `(status, start_time)`.

### 3.3 `event_tasks` **[KEPUTUSAN — inti multi-anggota]**

| Kolom | Tipe | Ketentuan |
|---|---|---|
| `event_id` | INT NOT NULL FK → events(id) ON DELETE RESTRICT | event dibatalkan soft, bukan dihapus |
| `service_id` | INT NOT NULL FK → services(id) ON DELETE RESTRICT | layanan pekerjaan (ADR-10) |
| `required_member_count` | INT NOT NULL DEFAULT 1, CHECK ≥ 1 | jumlah personel yang dibutuhkan (multi-anggota) |
| `role_note` | VARCHAR(255) NULL | mis. "Fotografer 1" |
| `staffing_deadline` | DATETIME(3) NULL | tenggat personel lengkap (Q23); terlewat = peringatan, tanpa pembatalan otomatis |
| `status` | ENUM('BELUM_DIMULAI','SIAP_DIKERJAKAN','BERJALAN','SELESAI','DIBATALKAN') NOT NULL DEFAULT 'BELUM_DIMULAI' | lifecycle pekerjaan; tidak diturunkan dari Assignment |

`staffingStatus` bukan kolom database. Nilai tersebut dihitung dari Assignment sesuai prioritas di `ASSIGNMENT_WORKFLOW.md` §3. Status awal `EventTask.status` selalu `BELUM_DIMULAI`, termasuk ketika Assignment dibuat bersamaan.

Index: `(status)`, `(event_id, status)`, `(service_id, status)`, `(staffing_deadline)`.

### 3.4 `assignments` **[KEPUTUSAN — direstrukturisasi]**

| Kolom | Tipe | Ketentuan |
|---|---|---|
| `event_task_id` | INT NOT NULL FK → event_tasks(id) ON DELETE RESTRICT | satu EventTask banyak Assignment (ADR-19) |
| `member_id` | INT NOT NULL FK → members(id) ON DELETE RESTRICT | histori penugasan tidak boleh hilang |
| `status` | ENUM('MENUNGGU_KONFIRMASI','DITERIMA','DITOLAK','BERJALAN','SELESAI','DIBATALKAN') NOT NULL DEFAULT 'MENUNGGU_KONFIRMASI' | ADR-09 |
| `rejection_reason` | VARCHAR(500) NULL | wajib bila DITOLAK; dapat dibaca ADMIN; tidak dihapus |
| `confirmation_deadline` | DATETIME(3) NULL | per anggota, bisa berbeda (Q18); tidak memicu auto-DITOLAK |
| `active_flag` | TINYINT GENERATED — 1 bila `status` ∈ (MENUNGGU_KONFIRMASI, DITERIMA, BERJALAN), selain itu NULL | komponen partial-unique (§6.2) |

Index: `(member_id, status)` (tugas saya), `(event_task_id, status)`, `(status, confirmation_deadline)` (reminder).

### 3.5 `assignment_status_history` **[KEPUTUSAN ADR-17/20]**

| Kolom | Tipe |
|---|---|
| `assignment_id` INT NOT NULL FK → assignments(id) ON DELETE RESTRICT | histori tidak ikut terhapus saat Assignment dihapus |
| `from_status` ENUM NULL | |
| `to_status` ENUM NOT NULL | |
| `rejection_reason` VARCHAR(500) NULL | |
| `changed_by_user_id` INT NULL FK → users ON DELETE SET NULL | |
| `created_at` DATETIME | |

Index: `(assignment_id, created_at)`, `(changed_by_user_id)`.

### 3.6 `notifications` **[KEPUTUSAN + REKOMENDASI]**

`type` ENUM: `ASSIGNMENT_CREATED`, `ASSIGNMENT_CONFIRMED`, `ASSIGNMENT_REJECTED`, `ASSIGNMENT_UPDATED`, `ASSIGNMENT_CANCELLED`, `ASSIGNMENT_STATUS_CHANGED`, `ASSIGNMENT_CONFIRMATION_REMINDER` (Q19), `EVENT_SCHEDULE_CHANGED`, `EVENT_CANCELLED`. Kolom lain seperti rancangan sebelumnya (`user_id`, `title`, `body`, `assignment_id` NULL, `event_id` NULL, `read_at`, `created_at`).

Untuk deduplikasi reminder **[REKOMENDASI]**: kolom `dedup_key` VARCHAR(100) NULL UNIQUE (mis. `reminder:{assignmentId}:{n}`) — mencegah reminder ganda meski job berjalan dua kali.

### 3.7 `equipment` / `event_equipment` **[FAKTA — dipertahankan]**

Kapasitas dihitung dinamis dari overlap jadwal event (ADR-11); tanpa kolom stok redundan.

### 3.8 `event_services` — **DIHAPUS dari rancangan** (Q22)

Layanan event diturunkan: `SELECT DISTINCT service_id FROM event_tasks WHERE event_id = ?`. Pada migrasi, data `event_services` lama menjadi bahan backfill verifikasi, lalu tabel dihapus (setelah preview disetujui, §8).

## 4. Tabel yang Dipertahankan Apa Adanya

`revoked_tokens` **[FAKTA]** (tambah housekeeping `expires_at < NOW()`); `services` (katalog Division); `equipment`, `event_equipment`, `members` (tambah `phone`).

## 5. Ringkasan PK / Unique / Index

| Tabel | PK | Unique | Index |
|---|---|---|---|
| users | id | username, email, member_id | role |
| members | id | — | division |
| events | id | — | (start_time, end_time), (status, start_time) |
| services | id | name | — |
| event_tasks | id | — | status, (event_id, status), (service_id, status), staffing_deadline |
| assignments | id | **(event_task_id, member_id, active_flag)** — partial (§6.2) | (member_id, status), (event_task_id, status), (status, confirmation_deadline) |
| assignment_status_history | id | — | (assignment_id, created_at), changed_by_user_id |
| notifications | id | dedup_key (opsional) | (user_id, read_at), (user_id, created_at) |
| event_equipment | (event_id, equipment_id) | — | equipment_id |
| revoked_tokens | id | jti | expires_at |

## 6. Constraint dan Aturan Integritas

### 6.1 Tanpa unique permanen `(event_task_id, member_id)` **[KEPUTUSAN]**

Constraint tersebut menghalangi anggota yang pernah menolak untuk ditugaskan kembali. Dihapus dari rancangan.

### 6.2 Cegah penugasan aktif ganda: partial unique via `active_flag` **[REKOMENDASI — butuh SQL manual]**

MySQL/MariaDB unique index mengizinkan banyak baris bernilai NULL. Rancangan:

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

Efek: satu member hanya boleh satu Assignment **aktif** per EventTask; baris historis (active_flag NULL) tidak pernah bertabrakan, sehingga anggota yang menolak bisa menerima record baru. Prisma tidak merepresentasikan generated column + partial unique ini secara penuh — **wajib SQL migration manual** (didokumentasikan di migration; lihat BACKEND_GUIDE.md §5). Validasi tetap juga dilakukan transaksional dengan lock (bela-belakang + pesan error yang ramah).

### 6.3 Aturan lain

1. **Assign hanya ke member berakun aktif** (relasi User–Member valid) — Q3.
2. **Kuota personel**: `pendingCount + acceptedCount` ≤ `requiredMemberCount` ditegakkan transaksional (lock baris task) — melebihi → `409 TASK_STAFFING_FULL`.
3. **Benturan jadwal**: Assignment aktif member tidak boleh overlap dengan event pekerjaan lain; dicek via `assignment → event_task → event` dalam transaksi + `FOR UPDATE`.
4. **Penolakan tidak mengubah lifecycle EventTask**. Assignment yang ditolak tetap menjadi histori; `staffingStatus` dan metrik personel dihitung ulang dari seluruh Assignment.
5. **Pisahkan lifecycle dan staffing**: `EventTask.status` hanya lima status lifecycle dan diubah melalui aksi operasional terotorisasi. `staffingStatus` (`BELUM_DITUGASKAN`, `MENUNGGU_KONFIRMASI`, `KURANG_PERSONEL`, `TERPENUHI`) dihitung dari Assignment dan tidak disimpan sebagai kolom lifecycle atau menggantikan `EventTask.status`.
6. **Histori permanen**: tidak ada UPDATE yang menimpa `member_id`, `rejection_reason`, histori; penggantian = INSERT.
7. **Stok peralatan**: `Σ quantity` event overlap ≤ `total_quantity` (dinamis).
8. **Soft cancel**: event `DIBATALKAN` → task & assignment aktif `DIBATALKAN`, data tetap.

## 7. Prosedur Migrasi Data Lama (Q21 — disetujui dengan verifikasi)

Tahapan wajib:

1. **Audit data lama**: hitung & periksa integritas (assignment yatim, member duplikat nama, event tanpa waktu valid).
2. **Preview migrasi**: script menghasilkan **laporan pemetaan** — setiap baris `assignments` lama dipetakan ke `event_tasks` (event, service, required_member_count=1) + assignment baru; setiap `event_services` lama diverifikasi punya/butuh task; ditampilkan sebelum dieksekusi.
3. **Penandaan data tak aman**: data yang tidak dapat dipetakan secara meyakinkan ditandai `needs_review` (kolom/flag pada laporan; tidak dimasukkan paksa).
4. **Jangan menebak status penugasan lama dari tanggal event.** Status hanya dipetakan bila ada bukti yang dapat diverifikasi dari data lama atau histori. Jika bukti status tidak cukup, tandai `needs_review` pada laporan migrasi dan minta verifikasi admin; jangan otomatis menganggap Assignment diterima atau selesai hanya karena event sudah lewat.
5. **Uji pada salinan database**: seluruh migration + backfill dijalankan pada copy `mysqldump` terlebih dahulu; verifikasi jumlah baris, relasi, dan laporan pemetaan.
6. **Backfill diverifikasi** → baru hapus kolom/tabel lama (`assignments.event_id`, `assignments.service_id`, `event_services`).
7. Data lama tidak dihapus sebelum verifikasi; backup penuh sebelum eksekusi di database utama.

Urutan migration: **M1** users (role, member_id, is_active, must_change_password) → **M2a** event_tasks + kolom baru assignments (additive) → **M2b** backfill (script + laporan) → **M2c** drop kolom/tabel lama + partial unique SQL (§6.2) → **M3** notifications + dedup_key → **M4** events.status + members.phone. Detail tugas di DEVELOPMENT_ROADMAP.md.

## 8. Tipe Data

`DATETIME(3)` UTC; ENUM native; VARCHAR sesuai kebutuhan; TINYINT(1) boolean; `required_member_count` INT dengan CHECK ≥ 1. `event_tasks.status` memakai lima nilai lifecycle saja; `staffingStatus` adalah hasil kalkulasi, bukan ENUM/kolom tersimpan.
