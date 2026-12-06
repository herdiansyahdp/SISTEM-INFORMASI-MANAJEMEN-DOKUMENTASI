# OPEN_QUESTIONS — Pertanyaan yang Belum Diputuskan

**Status setelah finalisasi arsitektur:** seluruh Q1–Q25 telah diputuskan dan diterapkan pada dokumentasi. Beberapa rincian implementasi R1–R3 masih terbuka:

## Masih Terbuka

**Q15 — Library UI frontend.** *(BELUM DIPUTUSKAN)*
Sesuai arahan: **jangan memilih library sekarang.** Sebelum menentukan, tim harus menuntaskan evaluasi kebutuhan yang didokumentasikan di FRONTEND_GUIDE.md §10 (komponen yang dibutuhkan, aksesibilitas, responsif, tabel data, form, kalender). Kandidat akan dievaluasi setelah kebutuhan itu disepakati. Keputusan ini tidak memblokir pekerjaan backend maupun mock frontend.

**R1 — Interval dan batas reminder (nilai parametik).** Nilai usulan di NOTIFICATION_DESIGN.md §8 (6 jam, maks 3) adalah **[REKOMENDASI]** — konfirmasi angka final saat implementasi, sebelum job diaktifkan.

**R2 — Mekanisme dan aktor perubahan lifecycle EventTask.** Nilai lifecycle sudah diputuskan (ADR-28), tetapi aktor, endpoint, dan aturan operasional untuk mengubah ke `SIAP_DIKERJAKAN`, `BERJALAN`, dan `SELESAI` masih perlu dirinci. Perubahan Assignment tidak boleh otomatis mengubah `EventTask.status`. **[REKOMENDASI: ADMIN mengonfirmasi perubahan lifecycle secara eksplisit; `SELESAI` tidak otomatis hanya karena semua Assignment berstatus `SELESAI`.]**

**R3 — Strategi penyimpanan token final (memori+sessionStorage vs cookie httpOnly).** ADR-16 mengharuskan evaluasi risiko XSS sebelum memutuskan; evaluasi dituntaskan saat implementasi auth frontend (FRONTEND_GUIDE.md §4).

## Keputusan yang Sudah Diselesaikan (riwayat)

| ID | Keputusan final |
|---|---|
| Q1, Q2, Q5 | Status konfirmasi + notifikasi ke admin + pembatalan soft `DIBATALKAN` |
| Q3 | Member tanpa akun boleh dibuat, tidak dapat ditugaskan |
| Q4 | Password sementara + wajib ganti saat login pertama + reset |
| Q6 | Soft cancel event |
| Q13–Q14, Q16–Q17 | User.memberId; TypeScript; TanStack Query; polling 60 dtk |
| Q18 | confirmationDeadline per Assignment, tanpa auto-DITOLAK |
| Q19 | Reminder in-app, tanpa ubah status, terbatas |
| Q20 | Admin tidak boleh memaksa DITERIMA |
| Q21 | Migrasi dengan preview/backfill/verifikasi |
| Q22 | event_services dihapus; layanan diturunkan dari tasks |
| Q23 | Tenggat personel = indikator, tanpa pembatalan otomatis |
| Q24 | Multi-anggota per EventTask (requiredMemberCount) |
| Q25 | Pekerjaan belum ditugaskan tampil dashboard, tanpa notifikasi otomatis |
