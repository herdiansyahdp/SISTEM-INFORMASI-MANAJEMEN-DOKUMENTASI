# ASSIGNMENT_WORKFLOW — Alur Penugasan SIMDOK

**Status:** Dokumen final tahap perencanaan. Status siklus pekerjaan dan status pemenuhan personel adalah dua konsep terpisah dan tidak boleh saling menggantikan.

## 0. Dua Konsep Inti

| Konsep | Entitas | Makna |
|---|---|---|
| **Pekerjaan** (kebutuhan pada event) | `EventTask` | Kebutuhan kerja satu layanan pada satu event, dengan jumlah personel yang dibutuhkan (`requiredMemberCount`). Satu pekerjaan dapat diisi beberapa anggota. |
| **Penugasan individual** | `Assignment` | Penugasan satu anggota pada satu pekerjaan. Setiap anggota mengonfirmasi sendiri; penolakan satu anggota tidak membatalkan penugasan anggota lain. |

Contoh: Event "Dokumentasi Kegiatan Kampus" memiliki EventTask "Dokumentasi Fotografi" dengan `requiredMemberCount = 3`. Admin dapat membuat Assignment untuk A, B, dan C. Masing-masing Assignment memiliki status dan konfirmasi sendiri.

## 1. Alur Penugasan, Konfirmasi, dan Penggantian

```mermaid
sequenceDiagram
    participant A as ADMIN
    participant S as Backend
    participant X as Anggota A/B/C

    A->>S: POST /api/events (nama, jadwal)
    A->>S: POST /api/events/{id}/tasks (serviceId, requiredMemberCount: 3)
    Note over S: EventTask.status = BELUM_DIMULAI
    A->>S: POST /api/tasks/{id}/assign {memberIds: [A, B, C]}
    S->>S: Transaksi: lock task/member, cek akun, kuota, benturan
    S->>S: 3 Assignment = MENUNGGU_KONFIRMASI
    S-->>X: 3 notifikasi ASSIGNMENT_CREATED
    X->>S: TERIMA / TOLAK + alasan (individual)
    alt B menolak
        S->>S: Assignment B = DITOLAK; A dan C tidak berubah
        S-->>A: Notifikasi ASSIGNMENT_REJECTED
        Note over S: EventTask.status tetap BELUM_DIMULAI; staffingStatus dihitung ulang
        A->>S: POST /api/tasks/{id}/assign {memberIds: [D]}
        S-->>D: Notifikasi ASSIGNMENT_CREATED; D wajib konfirmasi
    end
    X->>S: Assignment individual: BERJALAN → SELESAI
    A->>S: Ubah lifecycle EventTask sesuai progres pekerjaan
```

## 2. Status Siklus EventTask

`EventTask.status` hanya menggambarkan siklus operasional pekerjaan. Nilainya tepat lima:

| Status | Definisi |
|---|---|
| `BELUM_DIMULAI` | Pekerjaan sudah dibuat tetapi belum dimulai. Ini adalah status awal, baik belum ada Assignment maupun sudah ada Assignment yang menunggu konfirmasi. |
| `SIAP_DIKERJAKAN` | Pekerjaan telah dinyatakan siap untuk dilaksanakan. Kecukupan personel merupakan prasyarat operasional yang harus diperiksa sebelum status ini ditetapkan. |
| `BERJALAN` | Pekerjaan sedang dilaksanakan. |
| `SELESAI` | Pekerjaan secara keseluruhan telah selesai. Terpenuhinya personel saja tidak membuat pekerjaan selesai. |
| `DIBATALKAN` | Pekerjaan dibatalkan secara resmi oleh ADMIN; riwayat tetap dipertahankan. |

**Status awal selalu `BELUM_DIMULAI`.** Pembuatan Assignment, penerimaan, penolakan, pembatalan Assignment, dan penggantian anggota tidak otomatis mengubah `EventTask.status`.

### 2.1 Transisi lifecycle

Alur normal yang direncanakan:

```text
BELUM_DIMULAI → SIAP_DIKERJAKAN → BERJALAN → SELESAI
       └──────────────────────────────────────→ DIBATALKAN
```

- Perubahan lifecycle dilakukan melalui aksi operasional yang terotorisasi, bukan hasil kalkulasi Assignment.
- Aktor, endpoint, dan detail otorisasi untuk perubahan lifecycle masih perlu dirinci (lihat `OPEN_QUESTIONS.md` R2).
- `SIAP_DIKERJAKAN` hanya boleh ditetapkan setelah kondisi personel diperiksa dan kebutuhan operasional lain terpenuhi.
- `SELESAI` dan `DIBATALKAN` bersifat terminal pada rancangan fase ini. Pembukaan kembali pekerjaan belum diputuskan.
- Penolakan anggota saat EventTask sudah `BERJALAN` tidak menurunkan statusnya ke `BELUM_DIMULAI` atau status lain. Kekurangan personel ditampilkan melalui `staffingStatus` dan metrik.

### 2.2 Pemisahan fungsi

Gunakan dua tanggung jawab logika yang berbeda:

- `updateTaskLifecycleStatus`: memvalidasi aktor dan transisi `EventTask.status` berdasarkan aksi operasional; aktor/endpoint final mengikuti keputusan R2.
- `recomputeStaffingStatus`: menghitung status pemenuhan personel dari seluruh Assignment. Hasilnya bersifat turunan dan tidak ditulis ke kolom lifecycle `EventTask.status`.

Jangan menggabungkan perhitungan staffing dengan perubahan lifecycle pekerjaan berdasarkan status Assignment.

## 3. Status Pemenuhan Personel (staffingStatus)

`staffingStatus` dihitung dari Assignment dan **bukan** bagian dari enum `EventTask.status`. Nilainya:

| staffingStatus | Definisi |
|---|---|
| `BELUM_DITUGASKAN` | Belum pernah ada Assignment pada EventTask tersebut. |
| `MENUNGGU_KONFIRMASI` | Masih ada Assignment yang menunggu jawaban dan jumlah diterima + menunggu masih dapat memenuhi kebutuhan. |
| `KURANG_PERSONEL` | Jumlah diterima + menunggu konfirmasi masih kurang dari `requiredMemberCount`; perlu tindakan admin untuk memenuhi kekurangan. |
| `TERPENUHI` | `acceptedCount >= requiredMemberCount`. |

Urutan perhitungan agar hasil deterministik:

1. Jika tidak ada Assignment sepanjang histori → `BELUM_DITUGASKAN`.
2. Jika `acceptedCount >= requiredMemberCount` → `TERPENUHI`.
3. Jika `acceptedCount + pendingCount < requiredMemberCount` → `KURANG_PERSONEL`.
4. Jika `pendingCount > 0` → `MENUNGGU_KONFIRMASI`.
5. Kondisi fallback tanpa Assignment aktif tetapi ada histori penolakan/pembatalan juga → `KURANG_PERSONEL`.

`staffingStatus` tidak mengubah `EventTask.status`. Contoh: jika pekerjaan berstatus `BERJALAN` lalu satu anggota menolak atau dibatalkan, status lifecycle tetap `BERJALAN`, sementara `staffingStatus` dapat menjadi `KURANG_PERSONEL`.

## 4. Metrik Personel

Metrik dihitung dari seluruh Assignment yang terkait dengan EventTask; tidak disimpan redundan.

| Metrik | Rumus |
|---|---|
| `requiredMemberCount` | Field EventTask yang ditetapkan ADMIN, minimal 1 |
| `pendingCount` | Jumlah Assignment `MENUNGGU_KONFIRMASI` |
| `acceptedCount` | Jumlah Assignment `DITERIMA` + `BERJALAN` + `SELESAI` |
| `rejectedCount` | Jumlah Assignment `DITOLAK` (historis) |
| `workingCount` | Jumlah Assignment `BERJALAN` |
| `completedCount` | Jumlah Assignment `SELESAI` |
| `shortageCount` | `max(0, requiredMemberCount - acceptedCount)` |
| `availableSlots` | `max(0, requiredMemberCount - acceptedCount - pendingCount)` |

`shortageCount` menunjukkan selisih terhadap personel yang sudah menerima/menjalankan/menyelesaikan tugas. `availableSlots` menunjukkan berapa Assignment tambahan yang masih boleh dibuat dengan memperhitungkan Assignment yang masih menunggu konfirmasi.

Contoh: kebutuhan 3 orang, 1 diterima, 1 menunggu, 1 ditolak. Maka `acceptedCount=1`, `pendingCount=1`, `rejectedCount=1`, `shortageCount=2`, dan `availableSlots=1`. Admin boleh menunjuk satu anggota pengganti karena satu slot belum terisi potensi.

## 5. Status Assignment (penugasan individual)

```text
MENUNGGU_KONFIRMASI ──TERIMA──► DITERIMA ──mulai──► BERJALAN ──selesai──► SELESAI
       │
       └──TOLAK + alasan wajib──► DITOLAK

ADMIN: Assignment yang masih aktif ──► DIBATALKAN
```

| Dari | Ke | Aktor | Syarat |
|---|---|---|---|
| `MENUNGGU_KONFIRMASI` | `DITERIMA` | ANGGOTA pemilik | Assignment miliknya |
| `MENUNGGU_KONFIRMASI` | `DITOLAK` | ANGGOTA pemilik | `rejectionReason` wajib, 1–500 karakter |
| `DITERIMA` | `BERJALAN` | ANGGOTA pemilik | — |
| `BERJALAN` | `SELESAI` | ANGGOTA pemilik | — |
| Assignment aktif | `DIBATALKAN` | ADMIN | Alasan/aksi tercatat sesuai kebijakan audit |

Transisi lain ditolak (`409 INVALID_STATUS_TRANSITION`): `DITERIMA → DITOLAK`, perubahan dari status terminal, `BERJALAN → DITERIMA`, serta ADMIN memaksa `DITERIMA`/`DITOLAK` atas nama anggota (Q20). Anggota yang mencoba mengubah Assignment milik orang lain menerima `404`.

## 6. Aturan Multi-Anggota dan Penggantian

1. Satu EventTask dapat memiliki beberapa Assignment; jumlah kebutuhan ditentukan `requiredMemberCount`.
2. Satu anggota maksimal memiliki satu Assignment aktif pada EventTask yang sama. Status aktif untuk constraint `active_flag`: `MENUNGGU_KONFIRMASI`, `DITERIMA`, `BERJALAN`.
3. Anggota yang pernah menolak boleh ditugaskan kembali oleh ADMIN; Assignment lama tetap menjadi histori dan penugasan baru dibuat sebagai record baru.
4. Kapasitas penugasan: hanya boleh membuat Assignment baru jika `acceptedCount + pendingCount < requiredMemberCount`. Jika sudah penuh, respons `409 TASK_STAFFING_FULL`. Untuk kebutuhan lebih besar, ADMIN harus mengubah `requiredMemberCount` terlebih dahulu.
5. Penugasan hanya kepada Member yang terhubung dengan akun ANGGOTA aktif (`MEMBER_HAS_NO_ACCOUNT` bila tidak memenuhi).
6. Penggantian dilakukan dengan menunggu penolakan atau ADMIN membatalkan Assignment aktif, kemudian membuat Assignment baru untuk pengganti. Pengganti wajib melakukan konfirmasi sendiri.
7. Penolakan satu anggota tidak mengubah Assignment anggota lain dan tidak otomatis membatalkan EventTask atau Event.

## 7. Riwayat dan Histori

1. Assignment `DITOLAK`, `DIBATALKAN`, dan `SELESAI` tidak dihapus atau ditimpa. Penggantian selalu membuat record baru.
2. `assignment_status_history` mencatat setiap transisi: status asal/tujuan, alasan penolakan bila ada, pelaku, dan waktu.
3. Detail EventTask menampilkan semua Assignment historis, termasuk anggota yang menolak dan anggota pengganti.
4. Operasi normal tidak boleh menghapus histori. Retensi/pengarsipan histori permanen belum disepakati dan tidak boleh diasumsikan sebagai penghapusan otomatis.

## 8. Deadline Konfirmasi dan Tenggat Personel

| Konsep | Field | Level | Makna | Efek saat terlewat |
|---|---|---|---|---|
| Deadline konfirmasi | `Assignment.confirmationDeadline` | Per Assignment | Batas anggota merespons tugas | Status tetap `MENUNGGU_KONFIRMASI`; tampilkan peringatan dan reminder. Tidak otomatis `DITOLAK`. |
| Tenggat personel | `EventTask.staffingDeadline` | Per EventTask | Batas waktu kebutuhan personel dipenuhi | Peringatan dashboard ADMIN. Tidak membatalkan pekerjaan dan tidak mengubah Assignment. |

## 9. Reminder Konfirmasi

- Reminder in-app `ASSIGNMENT_CONFIRMATION_REMINDER` dikirim kepada pemilik Assignment yang masih `MENUNGGU_KONFIRMASI`.
- Reminder hanya mengingatkan dan tidak mengubah status Assignment.
- Rincian interval, batas jumlah, deduplikasi, dan scheduler ada di `NOTIFICATION_DESIGN.md` §8. Angka 6 jam dan maksimal 3 reminder masih parameter usulan yang perlu dikonfirmasi sebelum implementasi.

## 10. Visibilitas dan Filter

Semua endpoint tetap tunduk pada role dan ownership. ANGGOTA hanya dapat melihat Assignment miliknya sendiri.

**ANGGOTA:**

| Kebutuhan | Mekanisme |
|---|---|
| Tugas menunggu respons | `GET /api/assignments/my?status=MENUNGGU_KONFIRMASI` |
| Daftar tugas dan riwayat | `GET /api/assignments/my?upcoming=true` / `history=true` |
| Detail tugas | `GET /api/assignments/:id` dengan ownership check |

**ADMIN:**

| Kebutuhan | Mekanisme |
|---|---|
| Filter siklus pekerjaan | `GET /api/tasks?status=BELUM_DIMULAI` (atau nilai lifecycle lain) |
| Pekerjaan belum pernah ditugaskan | `GET /api/tasks?staffingStatus=BELUM_DITUGASKAN` |
| Pekerjaan menunggu konfirmasi | `GET /api/tasks?staffingStatus=MENUNGGU_KONFIRMASI` |
| Kekurangan personel | `GET /api/tasks?staffingStatus=KURANG_PERSONEL` atau `shortageOnly=true` |
| Tenggat personel terlewat | `GET /api/tasks?overdueStaffing=true` |
| Riwayat semua anggota | `GET /api/tasks/:id` |
| Monitoring konfirmasi | `GET /api/assignments?status=MENUNGGU_KONFIRMASI` |

`status` hanya memfilter lifecycle. `staffingStatus`, `shortageOnly`, dan `overdueStaffing` memfilter kondisi pemenuhan personel. Dashboard ADMIN menampilkan keduanya sebagai metrik terpisah.

## 11. Pengaturan Jadwal dan Pencegahan Benturan

1. Validasi benturan dilakukan dalam transaksi dengan lock baris terkait dan `SELECT ... FOR UPDATE`; konflik dikembalikan sebagai `409`.
2. Benturan jadwal anggota diperiksa terhadap Assignment aktif (`MENUNGGU_KONFIRMASI`, `DITERIMA`, `BERJALAN`) melalui `Assignment → EventTask → Event`.
3. Assign batch memvalidasi akun aktif, Assignment aktif ganda, benturan jadwal, dan kapasitas personel. Jika satu anggota gagal, seluruh batch dibatalkan.
4. Perubahan jadwal Event harus memvalidasi ulang seluruh Assignment aktif dan kapasitas peralatan. Konflik menghasilkan `409` beserta detail; perubahan valid disimpan dan notifikasi dikirim kepada anggota terdampak.
5. Pembatalan Event bersifat soft: Event menjadi `DIBATALKAN`, EventTask dan Assignment aktif terkait dibatalkan, notifikasi dikirim, dan histori dipertahankan.
6. Kapasitas peralatan dihitung berdasarkan jumlah peralatan dan rentang waktu event yang tumpang tindih.

## 12. Skenario Uji Penting

1. Buat EventTask tanpa Assignment: `EventTask.status=BELUM_DIMULAI`, `staffingStatus=BELUM_DITUGASKAN`.
2. Assign A, B, C untuk kebutuhan 3 orang: tiga Assignment `MENUNGGU_KONFIRMASI`; lifecycle tetap `BELUM_DIMULAI`; staffing `MENUNGGU_KONFIRMASI`.
3. B menolak: hanya Assignment B menjadi `DITOLAK`; A dan C tetap; lifecycle tetap `BELUM_DIMULAI`; karena `acceptedCount + pendingCount = 2 < requiredMemberCount = 3`, staffing menjadi `KURANG_PERSONEL` dan satu slot masih dapat diisi pengganti.
4. A menerima, C menerima, lalu B ditolak: `acceptedCount=2`, `pendingCount=0`, `shortageCount=1`; staffing `KURANG_PERSONEL`; lifecycle tidak berubah otomatis.
5. Admin menunjuk D sebagai pengganti: Assignment D baru `MENUNGGU_KONFIRMASI`; histori B tetap.
6. Tiga anggota menerima: staffing `TERPENUHI`; EventTask tetap `BELUM_DIMULAI` sampai lifecycle diubah secara eksplisit.
7. ADMIN mengubah lifecycle menjadi `SIAP_DIKERJAKAN`, lalu `BERJALAN`, lalu `SELESAI` sesuai progres operasional.
8. Penolakan saat EventTask `BERJALAN`: lifecycle tetap `BERJALAN`; staffing dihitung ulang menjadi `KURANG_PERSONEL` bila kekurangan terbukti.
9. Assign saat `acceptedCount + pendingCount >= requiredMemberCount`: `409 TASK_STAFFING_FULL`.
10. Anggota yang pernah menolak ditugaskan kembali: berhasil sebagai Assignment baru jika tidak ada Assignment aktif lain.
11. Member tanpa akun aktif: penugasan ditolak.
12. `confirmationDeadline` terlewat: status tetap `MENUNGGU_KONFIRMASI`; reminder tidak mengubah status.
13. `staffingDeadline` terlewat: hanya peringatan dashboard.
14. Perubahan jadwal yang menimbulkan benturan: `409` beserta daftar konflik.
15. Pembatalan Event: soft cancel; EventTask dan Assignment aktif dibatalkan; histori tetap tersedia.
16. Anggota mengakses Assignment orang lain: `404`; ADMIN tidak dapat memaksa konfirmasi.
17. Detail EventTask menampilkan semua Assignment terdahulu, alasan penolakan, dan penggantian.
