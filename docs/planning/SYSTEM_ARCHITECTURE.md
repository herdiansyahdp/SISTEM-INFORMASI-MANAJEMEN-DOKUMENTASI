# SYSTEM_ARCHITECTURE — Arsitektur Sistem SIMDOK

**Status:** Dokumen final tahap perencanaan (semua keputusan pokok telah disetujui; rincian pelengkap ditandai **[REKOMENDASI]**).

## 1. Arsitektur Keseluruhan

Modular Monolith + REST API (ADR-02), tanpa microservices, tanpa Docker/K8s (ADR-15).

```mermaid
flowchart LR
    subgraph Client
        A1[Browser ADMIN - desktop]
        A2[Browser ANGGOTA - HP/laptop]
    end
    subgraph Frontend[React + Vite + TypeScript - SPA]
        UI[Halaman & Komponen]
        RQ[TanStack Query - server state]
        CTX[React Context - session]
        POLL[Notifikasi polling 60 dtk]
    end
    subgraph Backend[Node.js + Express - Modular Monolith]
        MW[Helmet, CORS, JSON, authenticate, authorize]
        CTRL[Controllers + Zod]
        SVC[Service modules: auth, account, member, event, task, assign, assignment, equipment, notification, dashboard]
        TX[Transaksi + FOR UPDATE + validasi lifecycle/staffing]
        NOTIF[Notification writer - dalam transaksi]
        JOB[Reminder job - terjadwal]
        PRISMA[Prisma Client + raw SQL constraint]
    end
    DB[(MariaDB lokal - XAMPP)]

    A1 & A2 --> UI
    RQ & CTX & POLL <--> |REST /api/* + Bearer JWT| MW
    MW --> CTRL --> SVC
    SVC --> TX --> PRISMA --> DB
    SVC --> NOTIF
    SVC <-- status Assignment aktif --> JOB
    JOB --> NOTIF
```

## 2. Arsitektur Backend

### 2.1 Struktur (dipertahankan dari eksisting, ditambah modul baru)

```
backend/src/
├── app.js / server.js / config / middlewares / utils   # [FAKTA: dipertahankan]
├── routes/        # + tasks.routes.js, notifications.routes.js, admin.routes.js, equipment.routes.js
├── controllers/   # satu per domain
├── services/      # + task.service, assign.service, equipment.service, notification.service,
│                  #   account.service, dashboard.service, reminder.job
└── validators/    # + task.validator, dsb.
```

### 2.2 Komponen dan tanggung jawab

| Modul | Tanggung jawab |
|---|---|
| auth | login (JWT + jti), logout (revocation), me, ganti password, `mustChangePassword` (Q4) |
| account | kelola akun ANGGOTA (buat dgn password sementara, reset, aktif/nonaktif) |
| member | CRUD member + status ketersediaan (hanya Assignment aktif) |
| event | CRUD + soft cancel (Q6) + ubah jadwal dgn validasi ulang (ADR-08) |
| task | CRUD EventTask: `requiredMemberCount`, `staffingDeadline`, lifecycle 5 status; menghitung `staffingStatus` dan metrik secara terpisah |
| assign | penunjukan (batch) anggota: akun aktif, kuota, benturan, active-flag |
| assignment | status individual (konfirmasi/tolak/berjalan/selesai), kepemilikan, histori |
| equipment | katalog + alokasi + kapasitas overlap (ADR-11) |
| notification | penulisan notifikasi dalam transaksi; query baca; reminder (Q19) |
| dashboard | agregat admin (staffing, shortage, overdue) & anggota |

### 2.3 Alur penugasan multi-anggota (transaksi inti)

```mermaid
flowchart TD
    A[ADMIN: POST /api/tasks/:id/assign memberIds] --> B[Validasi Zod]
    B --> C[Transaksi database]
    C --> D[Lock: task + member terkait + event]
    D --> E{EventTask SELESAI / DIBATALKAN?}
    E -- Ya --> F[409 TASK_NOT_ASSIGNABLE]
    E -- Tidak --> G{accepted + pending >= requiredMemberCount?}
    G -- Ya --> H[409 TASK_STAFFING_FULL]
    G -- Tidak --> I{akun aktif, tidak duplikat aktif, tidak benturan?}
    I -- masalah --> J[409 error bisnis terkait]
    I -- lolos --> K[Insert Assignment MENUNGGU_KONFIRMASI]
    K --> L[Hitung ulang staffingStatus + metrik]
    L --> M[EventTask.status tidak berubah]
    M --> N[Notifikasi ASSIGNMENT_CREATED per anggota]
    N --> O[Commit]
```

**Pemisahan status:**

- `EventTask.status` adalah lifecycle dan hanya memiliki `BELUM_DIMULAI`, `SIAP_DIKERJAKAN`, `BERJALAN`, `SELESAI`, `DIBATALKAN`.
- Status awal EventTask selalu `BELUM_DIMULAI`.
- Perubahan Assignment tidak otomatis mengubah lifecycle EventTask.
- `staffingStatus` dihitung dari Assignment, tidak disimpan sebagai kolom lifecycle. Nilainya `BELUM_DITUGASKAN`, `MENUNGGU_KONFIRMASI`, `KURANG_PERSONEL`, `TERPENUHI`.
- `updateTaskLifecycleStatus` menangani transisi operasional; `recomputeStaffingStatus` menghitung pemenuhan personel. Jangan satukan keduanya ke dalam satu proses perhitungan yang mengubah lifecycle berdasarkan Assignment.

Prioritas `staffingStatus`:

1. Tidak ada Assignment sepanjang histori → `BELUM_DITUGASKAN`.
2. `acceptedCount >= requiredMemberCount` → `TERPENUHI`.
3. `acceptedCount + pendingCount < requiredMemberCount` → `KURANG_PERSONEL`.
4. Selain itu, bila `pendingCount > 0` → `MENUNGGU_KONFIRMASI`.

Metrik:
- `acceptedCount` = Assignment `DITERIMA` + `BERJALAN` + `SELESAI`.
- `pendingCount` = Assignment `MENUNGGU_KONFIRMASI`.
- `shortageCount` = `max(0, requiredMemberCount - acceptedCount)`.
- `availableSlots` = `max(0, requiredMemberCount - acceptedCount - pendingCount)`.

## 3. Arsitektur Frontend (ADR-05/16)

- React + Vite + TypeScript; TanStack Query untuk server state; React Context untuk session.
- Penyimpanan token: **bukan** keputusan final localStorage — rancangan evaluasi: memori + sessionStorage dengan mitigasi XSS (sanitasi render React, tanpa `dangerouslySetInnerHTML`, CSP), alternatif cookie httpOnly dievaluasi saat implementasi (lihat FRONTEND_GUIDE.md §4).
- Route guard role = UX; keamanan di backend (ADR-13).
- Library UI **belum dipilih** (Q15) — kebutuhan UI/aksesibilitas/komponen didokumentasikan dulu.

## 4. Autentikasi dan Otorisasi

- JWT HS256 `{ sub, jti }` 8 jam; revocation `revoked_tokens`; bcrypt cost 12 **[FAKTA]**.
- `authenticate` semua endpoint kecuali login & health (ADR-12) + cek `isActive` + `mustChangePassword` (akses data ditolak `401 MUST_CHANGE_PASSWORD` hingga password diganti — kecuali endpoint ganti password) **[REKOMENDASI]**.
- `authorize('ADMIN'|'ANGGOTA')` → `403 FORBIDDEN`; kepemilikan data anggota → `404` (ADR-13).
- Penugasan hanya ke member dengan akun aktif (Q3/ADR-04).

## 5. Penugasan dan Notifikasi

- Semua mutasi penugasan/event menulis notifikasi + histori dalam **satu transaksi** (ADR-07). Perubahan Assignment menghitung ulang staffing metrics, tetapi tidak mengubah lifecycle EventTask secara otomatis.
- Reminder job terjadwal membaca Assignment `MENUNGGU_KONFIRMASI`, menulis `ASSIGNMENT_CONFIRMATION_REMINDER` (dedup `dedup_key`), tanpa menyentuh status (Q19).
- Polling 60 dtk (Q17/ADR-06); SSE opsional fase berikutnya.

## 6. Keputusan Terkait

Ringkasan — versi lengkap di `docs/decisions/ARCHITECTURE_DECISIONS.md`: ADR-01..27 disetujui (role, monolit, akun individual, relasi User.memberId, React+Vite+TS, polling, notifikasi transaksional, jadwal dinamis, konfirmasi wajib, layanan di EventTask, kapasitas overlap, proteksi penuh, 403/404, OpenAPI kontrak, tanpa Docker, TanStack Query, histori, penggantian, pemisahan EventTask/Assignment, multi-anggota, deadline, password, soft cancel, migrasi) + pemisahan lifecycle dan staffing EventTask.
