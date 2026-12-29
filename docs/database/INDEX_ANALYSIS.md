# DB-06 — Evaluasi indeks dan rencana eksekusi SIMDOK

**Keputusan DB-06**

Pertahankan indeks saat ini. Belum ada bukti yang cukup untuk membuat migrasi. Prioritas pengujian berikutnya adalah filter waktu selesai pada Q02.

## Lingkup pengamatan

Hasil berasal dari lima perintah EXPLAIN pada MariaDB lokal, database `simdok_dev`, dengan empat migrasi terpasang dan Prisma CLI serta Client 6.19.3. SQL mewakili skenario penggunaan aplikasi. SQL persis yang dihasilkan Prisma belum direkam.

Inventaris mencatat 34 indeks pada tabel aplikasi, termasuk primary key dan indeks unik, serta satu primary key pada `_prisma_migrations`. Delapan tabel yang dihitung memuat 110 baris.

| Anggota | Akun | Kegiatan | Layanan | Relasi layanan | Penugasan | Alat | Alokasi |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 15 | 15 | 10 | 5 | 10 | 20 | 15 | 20 |

## Rencana yang teramati

Kolom rows adalah perkiraan optimizer untuk setiap langkah akses. Pada join, perkiraan untuk tabel kedua berlaku per pencarian dari tabel pertama. EXPLAIN tidak mengukur waktu eksekusi.

| Kueri | Tabel | type | key | rows | Extra |
| --- | --- | --- | --- | ---: | --- |
| Q01 | assignments | ref | assignments_member_id_idx | 1 | Using temporary; Using filesort |
| Q01 | events | eq_ref | PRIMARY | 1 | — |
| Q02 | events | index | events_start_time_end_time_idx | 10 | Using where; Using index |
| Q03 | event_equipment | ref | event_equipment_equipment_id_idx | 2 | — |
| Q03 | events | eq_ref | PRIMARY | 1 | Using where |
| Q04 | members | ref | members_division_idx | 3 | Using index condition |
| Q05 | assignments | ref | assignments_member_id_idx | 1 | Using where |

Tidak ada akses bertipe `ALL` pada kelima rencana. Q02 tetap memindai seluruh indeks.

### Q01 — Jadwal anggota

MariaDB mencari penugasan berdasarkan anggota, lalu membaca kegiatan lewat primary key. Pengurutan memakai kolom dari dua tabel, yaitu waktu mulai kegiatan dan ID penugasan. Rencana menunjukkan tabel sementara dan pengurutan tambahan. Istilah filesort sendiri tidak membuktikan penulisan ke disk. Uji lagi dengan anggota yang mempunyai banyak penugasan sebelum mengubah urutan atau indeks.

### Q02 — Kegiatan yang belum selesai

Filter hanya menggunakan `end_time`. Indeks yang tersedia diawali `start_time`, sehingga rencana ini memindai indeks gabungan dan menyaring entri. Kolom yang diperlukan sudah tersedia di indeks. Hal ini menjelaskan mengapa possible_keys bernilai NULL sementara key tetap terisi. Sepuluh entri belum cukup untuk menilai biaya pada skala besar.

Jika riwayat kegiatan bertambah, bandingkan indeks saat ini dengan kandidat indeks berawalan `end_time` di database uji terpisah. Gunakan waktu acuan tetap serta skenario dengan sedikit dan banyak kegiatan yang belum selesai. Pertahankan kandidat hanya jika hasil hitungan identik dan pengukuran berulang menunjukkan manfaat yang sepadan dengan biaya tulis dan penyimpanan.

### Q03 — Alokasi peralatan

Indeks equipment_id mempersempit pencarian menjadi sekitar dua alokasi. MariaDB kemudian memeriksa rentang waktu kegiatan lewat primary key. Kueri mengambil alokasi yang bertumpang tindih. Perhitungan puncak pemakaian alat berada di luar pengujian ini.

### Q04 — Filter divisi

MariaDB memilih indeks division dengan estimasi tiga anggota. Uji lagi jika distribusi anggota antardivisi berubah secara signifikan.

### Q05 — Anggota dan status

MariaDB mempertimbangkan indeks gabungan (member_id, status), lalu memilih indeks tunggal member_id dan memeriksa status setelah pencarian. Estimasi satu baris membuat manfaat tambahan dari filter status sulit dinilai. Q01 dan Q05 belum membuktikan bahwa salah satu indeks dapat dihapus. Bandingkan pada anggota dengan banyak penugasan dan status beragam, lalu periksa kebutuhan foreign key sebelum mempertimbangkan penghapusan.

## Menjalankan ulang

Jalankan dari direktori utama repositori menggunakan PowerShell dan klien MariaDB XAMPP lokal. Sesuaikan akun bila diperlukan. Gunakan opsi -p jika akun meminta sandi.

```powershell
Get-Content -Raw .\docs\database\query-plans.sql |
    & "C:\xampp\mysql\bin\mysql.exe" -u root -h 127.0.0.1 -P 3306 --table simdok_dev
```

Skrip hanya menjalankan SELECT dan EXPLAIN. Periksa versi server, waktu UTC, jumlah penugasan anggota 1 dan alokasi alat 1 di awal keluaran. Q02 mengikuti waktu server. Q03 memakai rentang tetap dari 29 Desember 2026 hingga 5 Januari 2027 pukul 12.00. Jika ID atau jadwal seed berbeda, catat parameter pengganti sebelum membandingkan hasil. Rencana bisa berubah mengikuti statistik, data dan versi server.
