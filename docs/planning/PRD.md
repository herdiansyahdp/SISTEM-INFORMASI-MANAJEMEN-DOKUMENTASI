# PRD — Product Requirements Document

**Proyek:** SIMDOK (Sistem Informasi Manajemen Dokumentasi)
**Versi dokumen:** 1.0 (hasil audit dan perencanaan ulang)
**Status:** Menunggu peninjauan pemilik proyek

> **Legenda:** bagian bertanda **[KEPUTUSAN]** sudah disetujui pemilik proyek; **[FAKTA]** adalah kondisi implementasi yang sudah ada di repository; **[REKOMENDASI]** adalah usulan teknis yang masih menunggu persetujuan; **[ASUMSI]** adalah asumsi yang perlu dikonfirmasi.

---

## 1. Gambaran Umum Produk

SIMDOK adalah sistem informasi berbasis web untuk mengelola operasional layanan dokumentasi organisasi: kegiatan (event), penugasan anggota, alokasi peralatan, data anggota, notifikasi penugasan, serta riwayat dan statistik kegiatan.

Sistem memiliki dua jenis pengguna: **ADMIN** (pengelola operasional) dan **ANGGOTA** (pekerja dokumentasi yang menerima penugasan). **[KEPUTUSAN]**

Lima layanan yang dikelola: **FOTOGRAFI, VIDEOGRAFI, BROADCAST, DRONE, LED**. **[KEPUTUSAN]**

Arsitektur produk: REST API (Node.js + Express + Prisma + MariaDB/MySQL) dan aplikasi web responsif (React + Vite) yang dapat diakses dari smartphone, tablet, dan desktop. **[KEPUTUSAN]**

## 2. Permasalahan

1. Pengelolaan kegiatan masih manual dan terpisah.
2. Terjadi benturan jadwal penugasan anggota.
3. Informasi tugas sulit disampaikan kepada pekerja.
4. Informasi kegiatan dan jadwal tidak tersinkronisasi.
5. Dokumentasi dan riwayat kegiatan tersebar.
6. Admin kesulitan memantau ketersediaan dan beban kerja anggota.

## 3. Tujuan Produk

1. Satu sumber kebenaran untuk data kegiatan, penugasan, anggota, dan peralatan.
2. Pencegahan benturan jadwal penugasan secara otomatis oleh sistem.
3. Setiap anggota memiliki akun pribadi dan dapat melihat penugasannya sendiri dari perangkat masing-masing. **[KEPUTUSAN]**
4. Notifikasi penugasan baru, perubahan jadwal, dan pembatalan. **[KEPUTUSAN]**
5. Visibilitas beban kerja dan ketersediaan anggota bagi ADMIN.
6. Riwayat dan statistik kegiatan yang dapat ditelusuri.

## 4. Kebutuhan Fungsional

### 4.1 Autentikasi dan Akun

| ID | Kebutuhan |
|---|---|
| FR-AUTH-01 | Login dengan username atau email + password (JWT Bearer). **[FAKTA: sudah ada]** |
| FR-AUTH-02 | Logout dengan pencabutan token (revocation list). **[FAKTA: sudah ada]** |
| FR-AUTH-03 | Setiap anggota memiliki akun individual (kredensial sendiri, role ANGGOTA). **[KEPUTUSAN]** |
| FR-AUTH-04 | Role hanya dua: ADMIN dan ANGGOTA. **[KEPUTUSAN]** |
| FR-AUTH-05 | Akun ANGGOTA terhubung satu-satu dengan data anggota (Member) di database. **[KEPUTUSAN]** |
| FR-AUTH-06 | ADMIN dapat mengelola akun anggota (buat dengan password sementara yang wajib diganti saat login pertama, reset password, aktif/nonaktif, hapus). **[KEPUTUSAN Q4]** |
| FR-AUTH-07 | Semua endpoint (termasuk GET) memerlukan autentikasi kecuali login dan health. **[KEPUTUSAN ADR-12]** |

### 4.2 Event (Kegiatan)

| ID | Kebutuhan |
|---|---|
| FR-EVT-01 | CRUD event: nama, deskripsi, waktu mulai/selesai, status (AKTIF/DIBATALKAN). **[FAKTA: CRUD dasar sudah ada; status soft-cancel baru — Q6]** |
| FR-EVT-02 | Kebutuhan layanan event dinyatakan melalui pekerjaan (EventTask) — satu layanan dapat memiliki beberapa pekerjaan pada event yang sama; tidak ada input layanan saat membuat event. **[KEPUTUSAN Q22]** |
| FR-EVT-03 | Perubahan jadwal event diizinkan dengan validasi ulang benturan seluruh anggota aktif dan kapasitas peralatan; konflik → 409 + daftar. **[KEPUTUSAN ADR-08]** |
| FR-EVT-04 | Perubahan atau pembatalan (soft) event memicu notifikasi bagi anggota terdampak. **[KEPUTUSAN]** |
| FR-EVT-05 | Filter dan pencarian event (rentang waktu, layanan turunan, status). **[REKOMENDASI]** |

### 4.3 Member (Data Anggota)

| ID | Kebutuhan |
|---|---|
| FR-MEM-01 | CRUD member: nama lengkap, divisi. **[FAKTA: sudah ada]** |
| FR-MEM-02 | Status ketersediaan anggota dihitung dari jadwal penugasan aktif. **[FAKTA: sudah ada — BERTUGAS / AKAN_BERTUGAS / KOSONG]** |
| FR-MEM-03 | Beban kerja anggota (jumlah penugasan mendatang dan riwayat) dapat dipantau ADMIN. **[REKOMENDASI]** |
| FR-MEM-04 | Pembuatan member dapat sekaligus membuat akun login ANGGOTA yang terhubung. **[REKOMENDASI]** |

### 4.4 Assignment (Penugasan) dan Task (Pekerjaan) — MULTI-ANGGOTA

Sistem membedakan **pekerjaan** (`EventTask`) dan **penugasan individual** (`Assignment`). **Satu EventTask dapat memiliki beberapa anggota sekaligus** sesuai `requiredMemberCount` (contoh: Dokumentasi Fotografi membutuhkan 3 anggota → 3 Assignment, masing-masing dikonfirmasi sendiri). **[KEPUTUSAN]**

| ID | Kebutuhan |
|---|---|
| FR-ASG-01 | ADMIN membuat pekerjaan per event: layanan + `requiredMemberCount` + catatan peran + tenggat personel (`staffingDeadline`). **[KEPUTUSAN]** |
| FR-ASG-02 | Satu anggota maksimal satu Assignment aktif per pekerjaan (validasi transaksional); anggota yang pernah menolak **boleh** ditugaskan kembali bila admin perlu (tanpa unique permanen task+member). **[KEPUTUSAN]** |
| FR-ASG-03 | Sistem menolak penugasan yang bertabrakan dengan jadwal Assignment aktif lain milik member; Assignment DITOLAK/DIBATALKAN/SELESAI tidak membebani jadwal. **[FAKTA + KEPUTUSAN]** |
| FR-ASG-04 | Status Assignment: `MENUNGGU_KONFIRMASI`, `DITERIMA`, `DITOLAK`, `BERJALAN`, `SELESAI`, `DIBATALKAN`. Status lifecycle EventTask hanya `BELUM_DIMULAI`, `SIAP_DIKERJAKAN`, `BERJALAN`, `SELESAI`, `DIBATALKAN`. Status pemenuhan personel (`staffingStatus`) dihitung terpisah: `BELUM_DITUGASKAN`, `MENUNGGU_KONFIRMASI`, `KURANG_PERSONEL`, `TERPENUHI`. **[KEPUTUSAN]** |
| FR-ASG-05 | Tugas baru tidak dianggap disanggupi otomatis; anggota wajib TERIMA atau TOLAK (alasan wajib). **[KEPUTUSAN]** |
| FR-ASG-06 | Anggota hanya dapat melihat dan mengonfirmasi Assignment miliknya. **[KEPUTUSAN]** |
| FR-ASG-07 | Alasan penolakan disimpan permanen, dapat dibaca ADMIN, tidak dihapus. **[KEPUTUSAN]** |
| FR-ASG-08 | Assignment belum dikonfirmasi tetap terlihat ADMIN; `MENUNGGU_KONFIRMASI` tidak dihitung sebagai personel yang sudah menerima. **[KEPUTUSAN]** |
| FR-ASG-09 | Setiap Assignment memiliki `confirmationDeadline` (bisa berbeda per anggota) yang dapat diatur admin; terlewat tidak mengubah status — hanya reminder dan tampilan menonjol. **[KEPUTUSAN Q18]** |
| FR-ASG-10 | Personel dianggap terpenuhi bila jumlah Assignment `DITERIMA`/`BERJALAN`/`SELESAI` ≥ `requiredMemberCount`; EventTask tidak otomatis `SELESAI` hanya karena personel terpenuhi. **[KEPUTUSAN]** |
| FR-ASG-11 | Kekurangan personel (`shortageCount = max(0, required − accepted)`) dihitung tanpa menghitung Assignment historis yang ditolak/dibatalkan/diganti; tampil di dashboard admin. **[KEPUTUSAN]** |
| FR-ASG-12 | Penolakan/pembatalan satu anggota tidak membatalkan Assignment anggota lain, pekerjaan, maupun event; `staffingStatus` menjadi `KURANG_PERSONEL` bila jumlah diterima + menunggu konfirmasi tidak cukup. `EventTask.status` tidak berubah otomatis. **[KEPUTUSAN]** |
| FR-ASG-13 | Penggantian membuat Assignment baru (`MENUNGGU_KONFIRMASI`); pengganti wajib konfirmasi; siklus dapat berulang; histori tidak pernah dihapus/ditimpa. **[KEPUTUSAN ADR-17/18/20]** |
| FR-ASG-14 | Riwayat seluruh anggota yang pernah ditugaskan pada satu pekerjaan dapat ditampilkan (`GET /api/tasks/:id`). **[KEPUTUSAN]** |
| FR-ASG-15 | Tenggat personel (`staffingDeadline`) terlewat → indikator/peringatan dashboard; tidak otomatis membatalkan pekerjaan dan tidak mengubah status Assignment. **[KEPUTUSAN Q23]** |
| FR-ASG-16 | Penugasan hanya diberikan kepada Member dengan akun aktif dan relasi User–Member valid. **[KEPUTUSAN Q3]** |
| FR-ASG-17 | Pekerjaan dengan `staffingStatus=BELUM_DITUGASKAN` tampil di dashboard ADMIN (tanpa notifikasi otomatis fase 1). **[KEPUTUSAN Q25]** |
| FR-ASG-18 | Notifikasi penugasan/status dibuat dalam transaksi database yang sama dengan perubahan terkait. **[KEPUTUSAN ADR-07]** |

### 4.5 Equipment (Peralatan)

| ID | Kebutuhan |
|---|---|
| FR-EQP-01 | CRUD katalog peralatan: nama, deskripsi, total quantity. **[FAKTA: model ada, endpoint belum ada]** |
| FR-EQP-02 | Alokasi peralatan ke event dengan jumlah tertentu. **[FAKTA: model ada, endpoint belum ada]** |
| FR-EQP-03 | Sistem menolak alokasi melebihi sisa stok peralatan pada rentang waktu yang tumpang tindih. **[REKOMENDASI — belum tersedia]** |
| FR-EQP-04 | Perubahan jadwal event memicu pemeriksaan ulang ketersediaan peralatan. **[REKOMENDASI]** |

### 4.6 Notifikasi

| ID | Kebutuhan |
|---|---|
| FR-NTF-01 | Notifikasi in-app: penugasan baru (per anggota, termasuk pengganti), konfirmasi/penolakan (ke ADMIN), perubahan jadwal, pembatalan, status, dan **reminder konfirmasi**. **[KEPUTUSAN + Q19]** |
| FR-NTF-02 | Status dibaca / belum dibaca, waktu pembuatan, riwayat notifikasi. **[KEPUTUSAN]** |
| FR-NTF-03 | Pengiriman: polling 60 dtk saat aplikasi aktif; SSE fase berikutnya. **[KEPUTUSAN ADR-06/Q17]** |
| FR-NTF-04 | Reminder konfirmasi: in-app, tidak mengubah status, maks 3 per assignment, interval 6 jam, dedup — detail NOTIFICATION_DESIGN.md §8. **[KEPUTUSAN Q19]** |
| FR-NTF-05 | Email/SMS/WhatsApp/Web Push tidak dipakai fase 1. **[KEPUTUSAN]** |

### 4.7 Dashboard dan Statistik

| ID | Kebutuhan |
|---|---|
| FR-DSH-01 | Dashboard ADMIN: ringkasan event, EventTask per status, **metrik personel per pekerjaan** (dibutuhkan/diterima/menunggu/ditolak/berjalan/selesai/kurang), kekurangan & tenggat terlewat, konflik/stok peralatan. **[KEPUTUSAN §3 + Q23/Q25]** |
| FR-DSH-02 | Dashboard ANGGOTA: penugasan mendatang, tugas menunggu konfirmasi (+ deadline) dengan aksi TERIMA/TOLAK, tugas berjalan, riwayat, notifikasi. **[KEPUTUSAN]** |
| FR-DSH-03 | Riwayat dan statistik kegiatan (jumlah event per layanan, penugasan per anggota). **[REKOMENDASI]** |

## 5. Kebutuhan Nonfungsional

| ID | Kebutuhan | Target |
|---|---|---|
| NFR-01 | Keamanan otorisasi | Pembatasan role diterapkan di backend pada setiap endpoint, bukan hanya menyembunyikan UI. **[KEPUTUSAN]** |
| NFR-02 | Responsif | UI dapat dipakai nyaman di smartphone, tablet, desktop. **[KEPUTUSAN]** |
| NFR-03 | Ketersediaan pengembangan | Berjalan di Windows + XAMPP/MariaDB tanpa Docker/Kubernetes. **[KEPUTUSAN]** |
| NFR-04 | Kinerja | Pagination untuk semua list endpoint (maks 100 item/halaman). **[FAKTA: sudah ada]** |
| NFR-05 | Integritas data | Transaksi database dan lock untuk operasi penugasan/alokasi bersamaan. **[FAKTA: sebagian sudah ada]** |
| NFR-06 | Keamanan kredensial | bcrypt hashing, JWT dengan jti + revocation. **[FAKTA: sudah ada]** |
| NFR-07 | Waktu respons notifikasi | Notifikasi penugasan terlihat anggota ≤ 60 detik setelah dibuat (mode polling). **[REKOMENDASI]** |
| NFR-08 | Bahasa antarmuka | Bahasa Indonesia. **[ASUMSI]** |

## 6. Ruang Lingkup

### Di dalam lingkup
- Autentikasi dua role, akun individual anggota.
- Manajemen event, layanan, member, penugasan, peralatan.
- Notifikasi in-app beserta riwayat.
- Dashboard ADMIN dan ANGGOTA.
- Riwayat dan statistik dasar.
- REST API lengkap dengan kontrak OpenAPI.

### Di luar lingkup
- Role selain ADMIN dan ANGGOTA. **[KEPUTUSAN]**
- Pembayaran, katalog pelanggan, portal pelanggan.
- Integrasi email/SMS/WhatsApp (opsional masa depan). **[KEPUTUSAN]**
- Docker/Kubernetes, microservices.
- Aplikasi native Android/iOS (web responsif memadai).

## 7. Alur Kerja Pengguna

### 7.1 ADMIN — membuat pekerjaan, menugaskan, dan menindaklanjuti penolakan (alur inti)

```mermaid
sequenceDiagram
    participant A as ADMIN
    participant S as Sistem
    participant M as ANGGOTA

    A->>S: Login (JWT)
    A->>S: Buat event (nama, jadwal)
    A->>S: Buat pekerjaan (layanan, requiredMemberCount, staffingDeadline)
    A->>S: Tunjuk anggota (multi-anggota sekaligus bila perlu)
    S-->>M: Notifikasi penugasan baru (per anggota)
    M->>S: Login dari perangkat pribadi
    M->>S: Lihat dashboard & detail tugas
    alt anggota menerima
        M-->>S: TERIMA (status DITERIMA)
        S-->>A: Notifikasi konfirmasi diterima
        M-->>S: Perbarui status tugas (BERJALAN, SELESAI)
    else anggota menolak (alasan wajib)
        M-->>S: TOLAK + alasan (penugasan DITOLAK)
        S->>S: `staffingStatus` dihitung ulang (dapat menjadi `KURANG_PERSONEL`); `EventTask.status` tidak berubah otomatis
        S-->>A: Notifikasi penolakan + alasan
        A->>S: Tunjuk anggota pengganti (penugasan baru, MENUNGGU_KONFIRMASI)
        Note over S: siklus berulang hingga ada penanggung jawab
    end
```

### 7.2 ADMIN — mengubah jadwal event

1. ADMIN mengubah waktu event.
2. Sistem memvalidasi ulang benturan jadwal seluruh Assignment aktif dan ketersediaan peralatan.
3. Jika lolos, semua anggota aktif menerima notifikasi perubahan jadwal; jika tidak, perubahan ditolak (409) dengan daftar konflik.

### 7.2b ADMIN — menindaklanjuti kekurangan personel

1. Dashboard menampilkan `staffingStatus=KURANG_PERSONEL` atau `BELUM_DITUGASKAN`, beserta alasan penolakan dan metrik personel.
2. ADMIN menunjuk pengganti (Assignment baru, wajib konfirmasi); bila pengganti menolak, siklus berulang.
3. Tenggat personel terlewat → peringatan visual; pekerjaan tetap menunggu tindakan admin (tidak otomatis batal).
4. Status lifecycle EventTask tetap dikelola terpisah; perubahan Assignment tidak otomatis mengubah `EventTask.status`.

### 7.3 ANGGOTA — memakai sistem harian

1. Login → dashboard pribadi (tugas menunggu konfirmasi, tugas mendatang, berjalan, notifikasi).
2. Membuka detail tugas → melihat informasi event, jadwal, lokasi/catatan, layanan.
3. Mengonfirmasi tugas baru: TERIMA, atau TOLAK dengan alasan wajib.
4. Memperbarui status tugas yang sudah diterima (BERJALAN, SELESAI).
5. Menerima notifikasi saat tugas diubah/dibatalkan.

## 8. Kriteria Penerimaan Fitur

| Fitur | Kriteria penerimaan |
|---|---|
| Autentikasi | Login berhasil dengan username ATAU email; token kedaluwarsa 8 jam; logout mencabut token; percobaan akses tanpa token ditolak 401. |
| Otorisasi | Endpoint ADMIN ditolak (403) untuk token ANGGOTA; anggota tidak bisa membaca penugasan anggota lain (403/404). |
| Akun individual | 1 Member ↔ maksimal 1 User ANGGOTA; tidak ada akun bersama; setiap penugasan menunjuk member yang punya akun aktif. |
| Penugasan | Penugasan baru berstatus `MENUNGGU_KONFIRMASI`; bentrok jadwal ditolak `ASSIGNMENT_SCHEDULE_CONFLICT`; anggota yang masih memiliki Assignment aktif pada pekerjaan yang sama ditolak `MEMBER_ALREADY_HAS_ACTIVE_ASSIGNMENT`; notifikasi muncul pada anggota dalam ≤ 60 detik. |
| Konfirmasi tugas | Anggota dapat TERIMA atau TOLAK (alasan wajib); TOLAK tanpa alasan ditolak `VALIDATION_ERROR`; setelah `DITERIMA`, TOLAK tidak lagi dimungkinkan (`INVALID_STATUS_TRANSITION`); admin tidak dapat memaksa `DITERIMA` (Q20); alasan penolakan tersimpan dan tampil bagi ADMIN; assignment tanpa respons tetap terlihat ADMIN. |
| Multi-anggota | `requiredMemberCount = 3` dengan A, B, C: tiga Assignment konfirmasi independen; B menolak → hanya Assignment B berubah, A dan C tetap; `staffingStatus` dan metrik dihitung ulang; personel dinyatakan lengkap hanya dari `DITERIMA`/`BERJALAN`/`SELESAI`; `EventTask.status` tidak berubah otomatis. |
| Penggantian | Setelah penolakan, `staffingStatus` menjadi `KURANG_PERSONEL` bila kebutuhan tidak dapat dipenuhi oleh Assignment diterima + menunggu; lifecycle EventTask tetap; admin menunjuk pengganti → Assignment baru `MENUNGGU_KONFIRMASI`; pengganti wajib konfirmasi; bila menolak, siklus berulang; anggota yang pernah menolak dapat ditugaskan kembali; satu anggota tidak boleh punya dua Assignment aktif pada pekerjaan yang sama; `GET /api/tasks/:id` menampilkan seluruh anggota yang pernah ditugaskan beserta status dan alasan. |
| Deadline & reminder | `confirmationDeadline` per Assignment (bisa berbeda antar anggota) terlihat anggota; terlewat → status tetap `MENUNGGU_KONFIRMASI` + reminder (maks 3, tidak mengubah status); `staffingDeadline` terlewat → peringatan dashboard tanpa pembatalan otomatis. |
| Notifikasi konfirmasi | TERIMA/TOLAK memicu notifikasi ke ADMIN (penolakan memuat alasan) dalam transaksi yang sama dengan perubahan status. |
| Perubahan jadwal | Perubahan jadwal yang menimbulkan konflik ditolak dengan daftar konflik; yang lolos memicu notifikasi `EVENT_SCHEDULE_CHANGED` ke semua anggota terkait. |
| Pembatalan | Membatalkan Assignment aktif mengubah statusnya menjadi `DIBATALKAN` dan memicu notifikasi; record dan histori tidak dihapus. |
| Peralatan | Alokasi melebihi stok ditolak dengan kode error khusus; sisa stok dihitung per rentang waktu berjalan. |
| Notifikasi | Notifikasi punya status dibaca/belum; riwayat dapat dipaginasi; badge jumlah belum dibaca tampil di dashboard. |
| Responsif | Halaman utama dapat dioperasikan pada lebar 360px, 768px, dan ≥1280px tanpa scroll horizontal. |

## 9. Referensi

- `docs/references/SIMDOK_Presentasi.pptx` — materi presentasi produk (tersedia).
- `docs/api/openapi.yaml` — kontrak API rinci.
- Dokumen perencanaan lain di `docs/planning/`.
