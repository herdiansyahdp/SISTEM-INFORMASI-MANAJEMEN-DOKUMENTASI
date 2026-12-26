# Roadmap Pengembangan SIMDOK

Roadmap ini mengarahkan tim menuju MVP SIMDOK dengan penugasan sederhana. Fokus pengembangan adalah alur operasional ADMIN dan ANGGOTA, konsistensi data, serta integrasi frontend–backend yang dapat diuji.

## 1. Prinsip pengembangan

- Prioritaskan kebutuhan P0 pada [PRD](PRD.md). Pertahankan arsitektur dan skema yang ada selama masih memenuhi kebutuhan.
- Gunakan [OpenAPI](../api/openapi.yaml) sebagai kontrak bersama dan [API Status](../api/API_STATUS.md) sebagai daftar pekerjaan backend, status operasi, serta blocker integrasi. Tidak perlu membuat daftar pekerjaan backend yang terpisah.
- Kerjakan frontend dan backend secara paralel. Frontend dapat memulai UI menggunakan mock yang sesuai kontrak; jangan menunggu semua endpoint selesai.
- Uji dan integrasikan per modul. Perbaiki masalah berdasarkan kebutuhan fungsional, keamanan, konsistensi data, dan temuan pengujian.
- Jangan melakukan migrasi destruktif, refaktor besar, atau perubahan kontrak sepihak.
- Roadmap berbasis hasil dan dependensi, bukan tenggat tetap. Estimasi waktu disepakati tim setelah memeriksa kapasitas serta kondisi lingkungan pengembangan.

## 2. Kondisi handover

| Bagian | Status pada 26 Desember 2026 |
| --- | --- |
| Backend | Modul inti tersedia dan perbaikan BE-01–BE-07 telah diimplementasikan; BE-04 menunggu bukti integrasi MySQL. Handover frontend dapat dimulai menggunakan status per operasi. |
| Frontend | Belum terdapat folder frontend pada main. React, Vite, dan TypeScript merupakan rencana pengembangan. |
| Dokumentasi | PRD, arsitektur, desain basis data, kontrak API, status API, serta panduan backend, frontend, dan integrasi telah direvisi. |
| Verifikasi runtime | Regresi 192 lulus, 0 gagal, 8 integrasi opt-in dilewati; lifecycle autentikasi MySQL 1/1 lulus terpisah, migrasi keempat berhasil. BE-04 dan pengujian ulang integrasi lain ditunda sampai integrasi bersama. |

Baseline: main pada commit `8b5fe5582bd33e521c3bd39d2b752ae4d71084c2`. Status kesiapan aktual setiap API mengikuti API Status, bukan keberadaan route atau dokumen saja.

## 3. Tahapan pengembangan

Fokus saat handover: mulai scaffold dan integrasi auth/dashboard yang terverifikasi; lanjutkan modul ADMIN dengan mock sampai dependensi API yang masih kandidat atau perlu-review-akses telah diuji. Perbaikan backend selanjutnya dipicu temuan integrasi, bukan perluasan fitur.

Tahap-tahap berikut disusun berdasarkan dependensi. Frontend dapat mengerjakan UI tahap berikutnya menggunakan mock sebelum tahap backend sebelumnya selesai.

### Tahap 1 — Fondasi dan autentikasi

| Backend Developer | Frontend Developer |
| --- | --- |
| Siapkan database lokal/uji, verifikasi migrasi, perbaiki seed ADMIN (BE-01), dan uji autentikasi (BE-07). Verifikasi health, login, profil, wajib ganti password, logout, dan penolakan akses. | Buat scaffold React + Vite + TypeScript, konfigurasi API client dan adapter mock, layout kedua role, navigasi, login, ganti password, route guard dan state sesi. |

**Hasil:** lingkungan lokal dapat dijalankan; autentikasi ADMIN dan ANGGOTA telah diuji pada database nyata; frontend dapat bekerja dengan kontrak API yang sama.

### Tahap 2 — Data inti dan keamanan akses

| Modul | Backend Developer | Frontend Developer |
| --- | --- | --- |
| Anggota dan akun | Perbaiki query daftar akun (BE-02), sepakati hak akses dan target manajemen akun (BE-04), verifikasi CRUD dan relasi. | Buat tabel dan form anggota/akun, validasi, pagination, reset/nonaktif akun. |
| Kegiatan dan layanan | Verifikasi katalog baca saja, CRUD kegiatan, layanan terkait, waktu dan konflik relasi (BE-04, BE-06). | Buat daftar/detail kegiatan dan form dengan pilihan layanan, waktu, serta penanganan konflik. |

**Hasil:** ADMIN dapat mengelola data anggota, akun, dan kegiatan melalui API yang telah diuji; katalog layanan digunakan tanpa menambah fitur CRUD katalog. Route yang belum lulus review akses tetap menggunakan mock pada frontend sementara.

### Tahap 3 — Penugasan, peralatan, dan dashboard

| Modul | Backend Developer | Frontend Developer |
| --- | --- | --- |
| Penugasan sederhana | Selesaikan BE-03: sepakati dan tegakkan akses daftar/detail assignment umum, verifikasi penugasan pribadi berdasarkan sesi, duplikasi, jadwal bertumpuk, dan konkurensi. | Buat form dan daftar penugasan ADMIN berdasarkan memberId/eventId, serta tugas pribadi ANGGOTA melalui /dashboard/me. |
| Peralatan dan alokasi | Uji CRUD master, upsert alokasi, overlap jadwal, konflik stok dan relasi (BE-04, BE-06). | Buat daftar/form peralatan serta panel alokasi pada detail kegiatan. |
| Dashboard | Verifikasi makna metrik P0 dan scope pengguna (BE-05). | Tampilkan ringkasan ADMIN dan penugasan pribadi ANGGOTA berdasarkan field P0 yang teruji. |

**Hasil:** ADMIN dapat menugaskan anggota dan mengalokasikan alat tanpa benturan yang tidak valid. ANGGOTA hanya dapat mengakses penugasan miliknya sesuai aturan backend. Dashboard menggunakan data yang bermakna untuk MVP, tanpa ketergantungan pada workflow konfirmasi.

### Tahap 4 — Integrasi end-to-end dan validasi MVP

- Ganti mock dengan API nyata per modul setelah blocker terkait selesai dan dependensi teruji.
- Jalankan pengujian backend pada database uji terpisah, termasuk skenario autentikasi, role/objek, duplikasi, konkurensi, konflik jadwal, persediaan, dan relasi.
- Jalankan build frontend dan verifikasi navigasi, tampilan responsif, loading, keadaan kosong, validasi, error, serta perubahan data setelah mutasi.
- Uji alur bersama menggunakan satu ADMIN dan minimal dua ANGGOTA berbeda, termasuk request langsung yang mencoba melewati pembatasan akses.
- Sinkronkan PRD, OpenAPI dan API Status apabila ada perubahan yang disepakati; catat hasil pengujian dan gap tersisa.
- Siapkan data uji serta prosedur menjalankan dan mendemonstrasikan alur utama.

**Hasil:** MVP memenuhi kriteria penerimaan P0 dan menggunakan backend nyata pada alur utama. Penyelesaian tahap ini tidak otomatis menyatakan sistem siap untuk deployment produksi.

## 4. Alur kolaborasi tim

| Backend | Frontend | Bersama |
| --- | --- | --- |
| Mendampingi integrasi, menyelesaikan verifikasi BE-04 dan operasi kandidat, memperbaiki regresi yang terbukti. | Implementasi UI, mock, state, integrasi per modul, responsivitas. | Sepakati kontrak sebelum perubahan; uji end-to-end; review PR. |

1. Buat branch berdasarkan pekerjaan yang jelas dan gunakan PR untuk review perubahan.
2. Frontend membaca schema OpenAPI dan status operasi untuk menentukan sumber data mock/nyata. Backend mengutamakan blocker yang menghambat modul yang sedang dikembangkan.
3. Jika kontrak berubah, koordinasikan sebelum digabungkan; sinkronkan dokumentasi, tipe frontend dan contoh mock pada perubahan terkait.
4. Laporkan hasil pengujian yang benar-benar dijalankan dan status pekerjaan yang belum selesai pada PR.
5. Catat pekerjaan lanjutan dari temuan pengujian pada issue atau daftar kerja yang sama; hindari duplikasi dengan API Status.

Panduan praktik: [Backend Guide](../guides/BACKEND_GUIDE.md), [Frontend Guide](../guides/FRONTEND_GUIDE.md), dan [Integration Guide](../guides/INTEGRATION_GUIDE.md).

## 5. Kriteria penyelesaian MVP

- [ ] Backend dan frontend dapat dijalankan ulang berdasarkan panduan setup.
- [ ] Kebutuhan FR-01 sampai FR-14 serta NFR P0 pada PRD diverifikasi.
- [ ] Blocker BE-01 sampai BE-07 diselesaikan dan operasi P0 yang digunakan telah diverifikasi runtime.
- [ ] Hak akses dan kepemilikan data diuji melalui HTTP langsung, tidak hanya melalui menu UI.
- [ ] Alur ADMIN membuat anggota, akun, kegiatan, penugasan dan alokasi alat berjalan dengan data nyata pada database uji.
- [x] Alur API ANGGOTA untuk login, ganti password, dan tugas pribadi terverifikasi (BE-03/05/07); alur UI masih perlu diuji.
- [ ] Validasi konflik jadwal, duplikasi penugasan, stok peralatan dan relasi berhasil.
- [ ] Dashboard kedua role, pengujian end-to-end, dan build frontend terverifikasi; tidak ada mock tersembunyi pada alur MVP.
- [ ] Dokumentasi dan kontrak sesuai perilaku API aktual.

Checklist ini merupakan target penyelesaian sistem terintegrasi, bukan klaim bahwa semua API dan UI telah lulus. Hasil backend tercatat pada API Status; yang belum dicentang tetap menjadi pekerjaan integrasi.

## 6. Pengembangan setelah MVP

**P1:** penyempurnaan EventTask, konfirmasi penugasan, alur perubahan status, riwayat status, dan pemenuhan personel (BE-08). Pertahankan implementasi yang ada tanpa menjadikannya dependensi P0.

**P2:** notifikasi/reminder otomatis, histori audit kompleks, perubahan skema besar yang tidak diperlukan, serta perluasan infrastruktur. Penyimpanan berkas hasil dokumentasi juga bukan kebutuhan P0; evaluasi tersendiri bila dibutuhkan.

Fitur lanjutan dikerjakan setelah kebutuhan P0 stabil dan tim menyepakati ruang lingkupnya.
