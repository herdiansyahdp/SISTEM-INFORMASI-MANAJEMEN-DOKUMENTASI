# USER_ROLES — Hak Akses Pengguna SIMDOK

**Status:** Dokumen final tahap perencanaan. Keputusan pokok telah disetujui (ADR-01, ADR-03, ADR-04, ADR-13, Q3, Q4, Q20, multi-anggota).

## 1. Daftar Role

Dua role saja: **ADMIN** dan **ANGGOTA** (ADR-01). Role lain tidak diizinkan.

| Atribut | ADMIN | ANGGOTA |
|---|---|---|
| Jenis akun | Manajerial (minimal 1) | Akun pekerja, satu per anggota |
| Relasi Member | Tidak wajib (`memberId = null`) | Wajib satu-satu dengan satu Member |
| Perangkat | Desktop umumnya | HP/laptop pribadi |

## 2. Mekanisme Akun Individual (ADR-03)

1. Setiap anggota punya kredensial sendiri (username/email unik, password bcrypt).
2. Semua akun pekerja role `ANGGOTA`; tidak ada akun bersama.
3. Setiap akun ANGGOTA terhubung tepat satu Member.
4. Token → `userId` → `memberId` menentukan kepemilikan data; semua tindakan dapat diatribusikan.
5. ADMIN dapat mengelola dan melihat seluruh data anggota.

## 3. Relasi User dan Member (ADR-04 — disetujui)

```
User.memberId → Member.id  (UNIQUE, nullable)
```

- Satu User ANGGOTA ↔ satu Member; satu Member maksimal satu akun; ADMIN tanpa relasi.
- **Member boleh dibuat sebelum akun** (data kepegawaian dulu), namun **member tanpa akun aktif tidak dapat menerima penugasan** (Q3) — assign ditolak `MEMBER_HAS_NO_ACCOUNT`.
- Sumber kebenaran nama anggota = `Member.fullName`; `User.name` untuk display admin.

## 4. Kebijakan Password (Q4)

- Admin membuat akun dengan password sementara yang aman (di-generate/ditetapkan, bcrypt 12) → `mustChangePassword = 1`.
- Anggota **wajib mengganti password saat login pertama**; sebelum berganti, akses data ditolak (`401 MUST_CHANGE_PASSWORD`), hanya endpoint ganti password yang diizinkan **[REKOMENDASI enforcement]**.
- Tidak ada plaintext; reset password oleh admin men-set `mustChangePassword` kembali.

## 5. Aturan Otorisasi (ADR-13)

Backend memeriksa semua: `authenticate` (semua endpoint kecuali login & health — ADR-12) → `authorize(role)` → aturan kepemilikan (`memberId = req.user.memberId`; akses silang → `404` agar tidak membocorkan keberadaan ID). Admin **tidak dapat memaksa `DITERIMA`** atas nama anggota (Q20) — hanya menunggu, membatalkan, atau mengganti anggota.

## 6. Matriks Hak Akses

Legenda: ✅ · ❌ · 👁 miliknya sendiri

| Kemampuan | ADMIN | ANGGOTA | Endpoint |
|---|---|---|---|
| Login / logout | ✅ | ✅ | `POST /api/auth/login`, `POST /api/auth/logout` |
| Ganti password sendiri (wajib saat login pertama) | ✅ | ✅ | `PATCH /api/auth/me/password` |
| Lihat profil sendiri | ✅ | ✅ | `GET /api/auth/me` |
| Kelola akun anggota (buat+password sementara, reset, aktif/nonaktif) | ✅ | ❌ | `POST /api/admin/accounts`, `PATCH /api/admin/accounts/:id`, `GET /api/admin/accounts` |
| Kelola member (CRUD) | ✅ | ❌ | `/api/members` (tulis) |
| Lihat member + ketersediaan | ✅ | 👁 (nama+divisi+status, terbatas) | `GET /api/members` |
| Kelola layanan (katalog) | ✅ | ❌ | `/api/services` |
| CRUD event + soft cancel | ✅ | ❌ | `/api/events` (tulis), `POST /api/events/:id/cancel` |
| Lihat event | ✅ | 👁 (event penugasannya) | `GET /api/events`, `GET /api/events/:id` |
| Buat/batal pekerjaan (EventTask, atur `requiredMemberCount` + `staffingDeadline`; lifecycle terpisah dari staffing) | ✅ | ❌ | `POST /api/events/:id/tasks`, `DELETE /api/tasks/:id` |
| Tunjuk anggota (awal/pengganti, batch multi-anggota) | ✅ | ❌ | `POST /api/tasks/:id/assign` |
| Ubah `confirmationDeadline` penugasan | ✅ | ❌ | `PATCH /api/assignments/:id` |
| Lihat pekerjaan + lifecycle, staffingStatus, metrik personel + riwayat anggota | ✅ | ❌ | `GET /api/tasks`, `GET /api/tasks/:id` |
| Batal Assignment aktif (untuk penggantian) | ✅ | ❌ | `DELETE /api/assignments/:id` |
| Lihat daftar Assignment | ✅ (semua) | 👁 (miliknya) | `GET /api/assignments`, `GET /api/assignments/my` |
| Konfirmasi tugas (TERIMA/TOLAK + alasan) & status (BERJALAN/SELESAI) | ❌ (tidak bisa memaksa — Q20) | 👁 | `PATCH /api/assignments/:id/status` |
| Lihat status konfirmasi semua anggota | ✅ | ❌ | `GET /api/assignments?status=MENUNGGU_KONFIRMASI` |
| Menindaklanjuti pekerjaan kurang personel / butuh pengganti | ✅ (wajib) | ❌ | `GET /api/tasks?staffingStatus=KURANG_PERSONEL` atau `shortageOnly=true` → assign |
| CRUD peralatan + alokasi | ✅ | ❌ | `/api/equipment`, `/api/equipment/allocations` |
| Notifikasi sendiri + tandai baca | ✅ | 👁 | `/api/notifications` |
| Dashboard admin (staffing/shortage/overdue) | ✅ | ❌ | `GET /api/dashboard/admin` |
| Dashboard pribadi | — | ✅ | `GET /api/dashboard/me` |
| Statistik & riwayat | ✅ | 👁 (pribadi) | `/api/stats/...` |

### Larangan eksplisit bagi ANGGOTA

Mengelola data anggota lain; membuat/mengubah/menghapus event, pekerjaan, atau penugasan; menugaskan anggota lain; mengakses data penugasan pribadi anggota lain (→404); mengakses endpoint administratif; mengubah `requiredMemberCount`/deadline.

### Batasan bagi ADMIN

Tidak dapat memaksa Assignment menjadi `DITERIMA`/`DITOLAK` atas nama anggota (Q20); tidak dapat mengubah status `BERJALAN`/`SELESAI` milik anggota (ranah anggota); semua intervensi admin (batal, penggantian) tercatat di histori.

## 7. Entri Data Awal

- Seed: 1 akun ADMIN dari environment **[FAKTA]**.
- Akun ANGGOTA dibuat admin: member + username/email + password sementara → `mustChangePassword = 1` (Q4).
