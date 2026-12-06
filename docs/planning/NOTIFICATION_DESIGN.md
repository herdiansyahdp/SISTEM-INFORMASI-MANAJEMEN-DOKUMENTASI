# NOTIFICATION_DESIGN — Desain Notifikasi SIMDOK

**Status:** Dokumen final tahap perencanaan. Keputusan: polling 60 dtk fase 1 (ADR-06), notifikasi transaksional (ADR-07), reminder konfirmasi (Q19).

## 1. Jenis Notifikasi dan Pemicu

| Tipe | Pemicu | Penerima | Isi |
|---|---|---|---|
| `ASSIGNMENT_CREATED` | Admin menugaskan anggota (awal / pengganti / anggota ke-N pada pekerjaan multi-anggota) | User anggota yang ditugaskan | tugas baru + `confirmationDeadline` |
| `ASSIGNMENT_CONFIRMED` | Anggota TERIMA | User ADMIN (semua) | anggota menerima tugas X |
| `ASSIGNMENT_REJECTED` | Anggota TOLAK (alasan wajib) | User ADMIN | anggota menolak + alasan + indikasi pekerjaan kekurangan personel |
| `ASSIGNMENT_UPDATED` | Admin mengubah catatan/deadline penugasan | User anggota pemilik | perubahan |
| `ASSIGNMENT_CANCELLED` | Admin membatalkan penugasan/pekerjaan/event | User anggota pemilik | pembatalan |
| `ASSIGNMENT_STATUS_CHANGED` | Anggota → BERJALAN/SELESAI | User ADMIN | perkembangan |
| `ASSIGNMENT_CONFIRMATION_REMINDER` | Job reminder (Q19) — lihat §8 | User anggota pemilik assignment `MENUNGGU_KONFIRMASI` | pengingat respons |
| `EVENT_SCHEDULE_CHANGED` | Jadwal event berubah | semua user anggota dengan assignment aktif pada event | waktu lama → baru |
| `EVENT_CANCELLED` | Event dibatalkan (soft) | semua user anggota dengan assignment aktif | pembatalan |

Semua notifikasi penugasan/event dibuat **dalam transaksi database yang sama** dengan perubahan data terkait (ADR-07) — termasuk penulisan `assignment_status_history`. Perubahan Assignment dapat memicu perhitungan ulang `staffingStatus` dan metrik, tetapi **tidak mengubah `EventTask.status` secara otomatis**. Pengecualian: `ASSIGNMENT_CONFIRMATION_REMINDER` dibuat oleh job terjadwal terpisah (bukan bagian transaksi perubahan status) karena tidak merubah status apa pun.

Pada pekerjaan multi-anggota: satu `ASSIGNMENT_CREATED` per anggota (bukan satu massal), karena tiap anggota mengonfirmasi individual.

## 2. Struktur Database

Tabel `notifications`: `id`, `user_id` FK (penerima = akun), `type`, `title` VARCHAR(150), `body` VARCHAR(500) (memuat alasan penolakan bila relevan), `assignment_id` NULL FK, `event_id` NULL FK, `read_at` NULL, `created_at`, plus `dedup_key` VARCHAR(100) NULL UNIQUE (pencegahan duplikasi reminder — DATABASE_DESIGN.md §3.6). Index `(user_id, read_at)`, `(user_id, created_at DESC)`.

## 3. Status Dibaca / Belum Dibaca

- `read_at = NULL` → belum dibaca; unread-count selalu dihitung dari DB (aman lintas smartphone/laptop).
- Endpoint: `GET /api/notifications?unreadOnly=`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`.
- Hanya pemilik; milik lain → `404`.

## 4. Strategi Pengiriman — Keputusan Final (ADR-06)

- **Fase 1: in-app + polling 60 detik** saat aplikasi aktif (`visibilitychange` menahan polling saat tab tersembunyi). Paling sederhana, cocok XAMPP/Windows, stateless.
- **Fase berikutnya (opsional): SSE** `GET /api/notifications/stream` — tanpa perubahan skema/kontrak.
- Ditolak fase 1: Socket.IO, Web Push, email, SMS, WhatsApp.

## 5. Perilaku di Frontend

1. Bell + badge `unread-count` (polling 60 dtk, hanya tab aktif).
2. Panel dropdown (≤10 terbaru) + halaman riwayat terpaginasi; klik → navigasi ke assignment/event + auto `PATCH read`.
3. `ASSIGNMENT_CREATED` → klik langsung ke detail tugas dengan aksi TERIMA/TOLAK (alasan wajib saat TOLAK) dan tampilan `confirmationDeadline`.
4. `ASSIGNMENT_CONFIRMATION_REMINDER` → tampil menonjol (warna pengingat) di panel; tidak berbeda aksinya dari CREATED.
5. Toast singkat saat notifikasi baru terdeteksi.
6. Notifikasi reminder TIDAK mengubah apa pun pada tugas — murni informasi (Q19).

## 6. API Notifikasi

`GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all` — detail di openapi.yaml. Tidak ada endpoint untuk membuat notifikasi manual; notifikasi hanya diciptakan proses backend.

## 7. Penanganan Kegagalan dan Duplikasi

1. **Atomik**: notifikasi (non-reminder) + perubahan status + histori dalam satu transaksi; gagal → tidak ada yang tertulis.
2. **Idempotensi**: pemicu insert sekali per transaksi; retry yang gagal sebelum commit tidak menggandakan.
3. **Notifikasi massal** (admin > 1, ubah jadwal): satu `createMany`.
4. **No-op tidak memicu notifikasi** (cek diff nilai sebelum menulis).
5. **Gagal baca/poll**: stateless; hanya menunda badge.

## 8. Reminder Konfirmasi — Rancangan Final (Q19)

**Sifat:** reminder hanya mengingatkan; **tidak pernah mengubah status Assignment**, tidak membatalkan pekerjaan, tidak otomatis `DITOLAK` (selaras Q18).

**Mekanisme [REKOMENDASI rinci]:**

| Parameter | Nilai usulan |
|---|---|
| Pemicu | job terjadwal in-process (interval ringan, mis. tiap 15 menit; butuh scheduler sederhana — kebutuhan di BACKEND_GUIDE, tanpa menambah dependency sebelum implementasi disetujui) |
| Target | Assignment `status = MENUNGGU_KONFIRMASI` dan anggota belum merespons |
| Syarat waktu | sebelum `confirmation_deadline` (atau sebelum `event.start_time` bila deadline tidak diatur) |
| Interval antar reminder | 6 jam (nilai usulan, perlu konfirmasi implementasi) |
| Batas jumlah | maksimal **3 reminder per assignment** (nilai usulan, perlu konfirmasi implementasi) |
| Pencegahan duplikasi | `dedup_key` = `reminder:{assignmentId}:{n}` UNIQUE — job yang berjalan dobel atau dua instance tidak mengirim ganda |
| Penghentian | assignment berubah status (diterima/ditolak/dibatalkan) → tidak ada reminder lagi |

Pengiriman tetap mengikuti polling 60 dtk: reminder tersimpan di tabel, terlihat saat anggota membuka aplikasi. Tidak ada notifikasi otomatis untuk pekerjaan dengan `staffingStatus=BELUM_DITUGASKAN`; pekerjaan tersebut cukup tampil di dashboard ADMIN (Q25).
