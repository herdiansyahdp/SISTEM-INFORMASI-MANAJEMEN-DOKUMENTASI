# Kamus data SIMDOK

[Beranda database](README.md) · [Diagram relasi](ERD.md) · [Skema sumber](../../backend/prisma/schema.prisma)

Kolom berikut mengikuti pemetaan Prisma ke MariaDB. Tanda `?` berarti kolom menerima NULL. Tipe menggunakan nama Prisma dengan panjang teks sesuai skema. Kolom bertanda PK gabungan membentuk satu kunci bersama. FK mencantumkan tabel induk dan tindakan saat baris induk dihapus. Kolom relasi virtual Prisma tidak disimpan sebagai kolom tambahan.

## Nilai enum

- **Division** — `FOTOGRAFI`, `VIDEOGRAFI`, `BROADCAST`, `DRONE`, `LED`
- **Role** — `ADMIN`, `ANGGOTA`
- **EventTaskStatus** — `BELUM_DIMULAI`, `SIAP_DIKERJAKAN`, `BERJALAN`, `SELESAI`, `DIBATALKAN`
- **AssignmentStatus** — `MENUNGGU_KONFIRMASI`, `DITERIMA`, `DITOLAK`, `BERJALAN`, `SELESAI`, `DIBATALKAN`

## users — Akun dan sesi

Model `User`

| Kolom | Field Prisma | Tipe | Arti dan aturan |
|---|---|---|---|
| `id` | id | Int | ID otomatis · PK |
| `name` | name | VarChar(120) | Nama tampilan |
| `username` | username | VarChar(50) | Nama login · unik |
| `email` | email | VarChar(191) | Alamat surel · unik |
| `password_hash` | passwordHash | VarChar(255) | Hash kata sandi |
| `role` | role | Role | Hak akses · bawaan ANGGOTA |
| `member_id` | memberId | Int? | unik · FK → members.id (Restrict) |
| `is_active` | isActive | Boolean | Akun aktif · bawaan true |
| `must_change_password` | mustChangePassword | Boolean | Wajib ganti sandi · bawaan false |
| `session_version` | sessionVersion | VarChar(36)? | Versi sesi |
| `session_keeper_jti` | sessionKeeperJti | VarChar(36)? | ID token sesi yang dipertahankan |
| `created_at` | createdAt | DateTime | Waktu pembuatan · bawaan waktu saat dibuat |
| `updated_at` | updatedAt | DateTime | Waktu pembaruan oleh Prisma |

## revoked_tokens — Token yang dicabut

Model `RevokedToken`

| Kolom | Field Prisma | Tipe | Arti dan aturan |
|---|---|---|---|
| `id` | id | Int | ID otomatis · PK |
| `jti` | jti | VarChar(191) | ID token · unik |
| `expires_at` | expiresAt | DateTime | Akhir masa berlaku |
| `user_id` | userId | Int | FK → users.id (Cascade) |
| `created_at` | createdAt | DateTime | Waktu pembuatan · bawaan waktu saat dibuat |

- Indeks `(expires_at)`

## events — Jadwal kegiatan

Model `Event`

| Kolom | Field Prisma | Tipe | Arti dan aturan |
|---|---|---|---|
| `id` | id | Int | ID otomatis · PK |
| `name` | name | VarChar(191) | Nama kegiatan |
| `description` | description | Text? | Keterangan |
| `start_time` | startTime | DateTime | Waktu mulai |
| `end_time` | endTime | DateTime | Waktu selesai |
| `created_at` | createdAt | DateTime | Waktu pembuatan · bawaan waktu saat dibuat |
| `updated_at` | updatedAt | DateTime | Waktu pembaruan oleh Prisma |

- Indeks `(start_time, end_time)`

## services — Katalog layanan

Model `Service`

| Kolom | Field Prisma | Tipe | Arti dan aturan |
|---|---|---|---|
| `id` | id | Int | ID otomatis · PK |
| `name` | name | Division | Divisi layanan · unik |

## event_services — Layanan per kegiatan

Model `EventService`

| Kolom | Field Prisma | Tipe | Arti dan aturan |
|---|---|---|---|
| `event_id` | eventId | Int | PK gabungan · FK → events.id (Cascade) |
| `service_id` | serviceId | Int | PK gabungan · FK → services.id (Restrict) |
| `created_at` | createdAt | DateTime | Waktu pembuatan · bawaan waktu saat dibuat |

- Indeks `(service_id)`

## event_tasks — Kebutuhan personel per layanan

Model `EventTask`

| Kolom | Field Prisma | Tipe | Arti dan aturan |
|---|---|---|---|
| `id` | id | Int | ID otomatis · PK |
| `event_id` | eventId | Int | FK → events.id (Restrict) |
| `service_id` | serviceId | Int | FK → services.id (Restrict) |
| `required_member_count` | requiredMemberCount | Int | Jumlah anggota yang dibutuhkan · bawaan 1 |
| `role_note` | roleNote | VarChar(255)? | Catatan peran |
| `staffing_deadline` | staffingDeadline | DateTime? | Batas pemenuhan personel |
| `status` | status | EventTaskStatus | Status saat ini · bawaan BELUM_DIMULAI |
| `created_at` | createdAt | DateTime | Waktu pembuatan · bawaan waktu saat dibuat |
| `updated_at` | updatedAt | DateTime | Waktu pembaruan oleh Prisma |

- Indeks `(status)`

- Indeks `(event_id, status)`

- Indeks `(service_id, status)`

- Indeks `(staffing_deadline)`

## members — Profil anggota

Model `Member`

| Kolom | Field Prisma | Tipe | Arti dan aturan |
|---|---|---|---|
| `id` | id | Int | ID otomatis · PK |
| `full_name` | fullName | VarChar(150) | Nama lengkap |
| `division` | division | Division | Divisi anggota |
| `created_at` | createdAt | DateTime | Waktu pembuatan · bawaan waktu saat dibuat |
| `updated_at` | updatedAt | DateTime | Waktu pembaruan oleh Prisma |

- Indeks `(division)`

## assignments — Penugasan anggota

Model `Assignment`

| Kolom | Field Prisma | Tipe | Arti dan aturan |
|---|---|---|---|
| `id` | id | Int | ID otomatis · PK |
| `event_id` | eventId | Int | FK → events.id (Cascade) |
| `event_task_id` | eventTaskId | Int? | FK → event_tasks.id (Restrict) |
| `member_id` | memberId | Int | FK → members.id (Cascade) |
| `status` | status | AssignmentStatus | Status saat ini · bawaan MENUNGGU_KONFIRMASI |
| `rejection_reason` | rejectionReason | VarChar(500)? | Alasan penolakan |
| `confirmation_deadline` | confirmationDeadline | DateTime? | Batas konfirmasi |
| `created_at` | createdAt | DateTime | Waktu pembuatan · bawaan waktu saat dibuat |
| `updated_at` | updatedAt | DateTime | Waktu pembaruan oleh Prisma |

- Unik `(event_id, member_id)`

- Indeks `(member_id)`

- Indeks `(member_id, status)`

- Indeks `(event_task_id, status)`

- Indeks `(status, confirmation_deadline)`

## assignment_status_history — Riwayat perubahan status

Model `AssignmentStatusHistory`

| Kolom | Field Prisma | Tipe | Arti dan aturan |
|---|---|---|---|
| `id` | id | Int | ID otomatis · PK |
| `assignment_id` | assignmentId | Int | FK → assignments.id (Restrict) |
| `from_status` | fromStatus | AssignmentStatus? | Status sebelumnya |
| `to_status` | toStatus | AssignmentStatus | Status baru |
| `rejection_reason` | rejectionReason | VarChar(500)? | Alasan penolakan |
| `changed_by_user_id` | changedByUserId | Int? | Akun pengubah · FK → users.id (SetNull) |
| `created_at` | createdAt | DateTime | Waktu pembuatan · bawaan waktu saat dibuat |

- Indeks `(assignment_id, created_at)`

- Indeks `(changed_by_user_id)`

## equipment — Inventaris alat

Model `Equipment`

| Kolom | Field Prisma | Tipe | Arti dan aturan |
|---|---|---|---|
| `id` | id | Int | ID otomatis · PK |
| `name` | name | VarChar(150) | Nama alat · unik |
| `description` | description | Text? | Keterangan |
| `total_quantity` | totalQuantity | Int | Jumlah unit inventaris |
| `created_at` | createdAt | DateTime | Waktu pembuatan · bawaan waktu saat dibuat |
| `updated_at` | updatedAt | DateTime | Waktu pembaruan oleh Prisma |

## event_equipment — Alokasi alat per kegiatan

Model `EventEquipment`

| Kolom | Field Prisma | Tipe | Arti dan aturan |
|---|---|---|---|
| `event_id` | eventId | Int | PK gabungan · FK → events.id (Cascade) |
| `equipment_id` | equipmentId | Int | PK gabungan · FK → equipment.id (Restrict) |
| `quantity` | quantity | Int | Jumlah unit yang dialokasikan |
| `created_at` | createdAt | DateTime | Waktu pembuatan · bawaan waktu saat dibuat |

- Indeks `(equipment_id)`

## Metadata migrasi

Prisma mengelola `_prisma_migrations` untuk mencatat penerapan migrasi. Tabel ini berada di luar 11 model aplikasi. Gunakan `prisma migrate status` untuk memeriksa statusnya dan hindari penyuntingan manual.
