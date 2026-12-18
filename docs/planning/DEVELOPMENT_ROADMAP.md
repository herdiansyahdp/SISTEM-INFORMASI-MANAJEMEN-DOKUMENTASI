# SIMDOK — Roadmap Penyelesaian UAS

## Prinsip

Kerjakan yang diperlukan agar aplikasi berfungsi dan siap didemonstrasikan. Jangan menambah kompleksitas atau menjalankan refaktor database besar tanpa kebutuhan nyata.

## Tahap 1 — Stabilkan Backend

- Jalankan backend secara lokal.
- Pastikan koneksi database dan seed berjalan.
- Jalankan seluruh test backend.
- Perbaiki hanya error yang menghambat fitur inti.
- Jangan mengubah `.env` atau menjalankan migration destruktif tanpa backup dan alasan yang jelas.

**Hasil:** backend dapat dijalankan dan endpoint inti lulus pengujian.

## Tahap 2 — Cocokkan Kontrak API

- Cocokkan endpoint, method, request body, response, dan role dengan implementasi backend.
- Jadikan implementasi backend aktual sebagai bahan verifikasi.
- Perbarui `api/openapi.yaml` bila ada perbedaan.
- Berikan kontrak API yang sudah diverifikasi kepada pengembang frontend.

**Hasil:** frontend dan backend menggunakan nama endpoint serta bentuk data yang sama.

## Tahap 3 — Integrasi Frontend

- Hubungkan halaman frontend ke endpoint backend.
- Uji login untuk ADMIN dan ANGGOTA.
- Uji CRUD kegiatan, anggota, penugasan, layanan, dan peralatan.
- Uji dashboard kedua role.
- Perbaiki masalah integrasi berdasarkan error yang benar-benar ditemukan.

**Hasil:** alur utama aplikasi dapat digunakan dari frontend.

## Tahap 4 — Pengujian dan Demo UAS

- Uji alur ADMIN membuat kegiatan dan penugasan.
- Uji anggota melihat penugasan.
- Uji validasi benturan jadwal dan alokasi peralatan.
- Uji pembatasan akses antar-role.
- Siapkan data contoh dan akun demo.
- Siapkan urutan demonstrasi dan dokumentasi singkat.

**Hasil:** aplikasi stabil untuk demonstrasi UAS.

## Di luar Fokus UAS

Fitur berikut tidak perlu dikerjakan kecuali memang diwajibkan dosen atau diperlukan oleh alur aplikasi:
- Notifikasi dan reminder otomatis yang kompleks.
- Workflow penugasan lanjutan dan histori audit yang kompleks.
- Migrasi M2b/M2c dan perubahan struktur database besar.
- Arsitektur microservices atau infrastruktur enterprise.

## Catatan

Roadmap ini adalah rencana praktis. Tandai fitur sebagai selesai hanya setelah diverifikasi di kode dan diuji pada lingkungan proyek.
