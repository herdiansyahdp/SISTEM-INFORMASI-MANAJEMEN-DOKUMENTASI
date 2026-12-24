# PRD — Sistem Informasi Manajemen Dokumentasi (SIMDOK)

| Informasi | Keterangan |
| --- | --- |
| Versi | 1.1 |
| Tanggal revisi | 24 Desember 2026 |
| Status | Rancangan kebutuhan UAS untuk ditinjau tim |
| Ruang lingkup | Penugasan sederhana |
| Platform | Aplikasi web |

## 1. Latar belakang

Pengelolaan kegiatan dokumentasi melibatkan penjadwalan kegiatan, pembagian anggota, pemilihan layanan, serta penggunaan peralatan. Pencatatan yang terpisah berpotensi menyebabkan data sulit ditemukan, benturan jadwal anggota, dan alokasi peralatan melebihi persediaan.

SIMDOK bertujuan menyediakan satu aplikasi web untuk membantu admin mengelola kebutuhan tersebut dan membantu anggota mengetahui tugas dokumentasi yang diberikan kepadanya.

## 2. Tujuan dan indikator keberhasilan

- Admin dapat mengelola kegiatan, anggota, akun, penugasan, dan inventaris peralatan dari satu sistem.
- Anggota dapat masuk dan melihat penugasan pribadinya tanpa mengakses data penugasan anggota lain.
- Sistem menolak penugasan duplikat, benturan jadwal anggota, dan alokasi peralatan yang tidak dapat dipenuhi.
- Frontend dan backend dapat dikembangkan secara paralel berdasarkan kontrak API yang disepakati.
- Alur utama ADMIN dan ANGGOTA dapat didemonstrasikan dengan data uji yang tersimpan di database.

Keberhasilan UAS diukur melalui pemenuhan kriteria penerimaan P0 pada bagian 5 dan pengujian bersama pada bagian 10, bukan jumlah fitur tambahan.

## 3. Pengguna dan hak akses

| Kemampuan | ADMIN | ANGGOTA |
| --- | --- | --- |
| Login, logout, profil, ganti password | Ya | Ya |
| Melihat dashboard sesuai role | Ya | Ya |
| Membuat/mengelola akun anggota | Ya | Tidak |
| Mengelola data anggota | Ya | Tidak |
| Mengelola kegiatan | Ya | Tidak |
| Melihat katalog layanan untuk pengelolaan kegiatan | Ya | Tidak wajib |
| Mengelola penugasan | Ya | Tidak |
| Melihat penugasan pribadi dan informasi kegiatan terkait | Tidak diperlukan | Ya |
| Mengelola peralatan dan alokasi | Ya | Tidak |
| Konfirmasi atau perubahan status tugas oleh anggota | Di luar P0 | Di luar P0 |

Matriks ini adalah target kebutuhan, bukan klaim bahwa seluruh pembatasan akses sudah diterapkan. Backend wajib menegakkan hak akses dan kepemilikan data; pembatasan menu di frontend saja tidak cukup.

## 4. Ruang lingkup dan prioritas

### P0 — Wajib untuk demonstrasi UAS

Autentikasi, manajemen akun anggota, manajemen anggota, katalog layanan baca saja, manajemen kegiatan, penugasan sederhana, ketersediaan anggota, master peralatan, alokasi peralatan, dashboard kedua role, integrasi frontend–backend, dan pengujian alur inti.

### P1 — Pengembangan apabila kebutuhan P0 telah stabil

- Penyempurnaan manajemen tugas per layanan (EventTask), termasuk keterkaitan tugas dengan penugasan anggota.
- Konfirmasi penerimaan atau penolakan penugasan oleh anggota.
- Perubahan status pekerjaan dan riwayat status.
- Pemenuhan kebutuhan personel per tugas, apabila data dan alurnya sudah konsisten.

CRUD EventTask dan sebagian struktur workflow sudah ada di backend. Tidak perlu menghapusnya; namun frontend P0 tidak wajib bergantung pada workflow tersebut.

### P2 — Di luar ruang lingkup UAS saat ini

- Notifikasi, reminder otomatis, dan notifikasi real-time.
- Workflow persetujuan dan histori audit yang kompleks.
- Microservices, orkestrasi container, dan infrastruktur enterprise.
- Refaktor skema atau migrasi/backfill besar yang tidak diperlukan alur P0.

Istilah manajemen dokumentasi dalam PRD ini mengacu pada pengelolaan operasional kegiatan dokumentasi. Penyimpanan atau pengunggahan berkas hasil dokumentasi tidak menjadi kebutuhan P0 pada rancangan ini; konfirmasi kembali apabila diwajibkan oleh dosen.

## 5. Kebutuhan fungsional dan kriteria penerimaan

Semua kebutuhan pada tabel ini berprioritas P0. ID digunakan sebagai acuan backlog dan pengujian.

| ID | Kebutuhan | Kriteria penerimaan |
| --- | --- | --- |
| FR-01 | Autentikasi | Pengguna aktif dapat login menggunakan username atau email dan password yang valid; kredensial salah ditolak; sesi dapat diakhiri dengan logout. |
| FR-02 | Profil dan password | Pengguna dapat membaca profil dan mengganti password dengan password saat ini yang valid. Akun dengan kewajiban mengganti password diarahkan ke alur tersebut sebelum mengakses fitur lain. |
| FR-03 | Hak akses | Pengguna tanpa autentikasi ditolak dari endpoint terlindungi. ANGGOTA tidak dapat melakukan operasi khusus ADMIN atau membaca penugasan milik anggota lain melalui API. |
| FR-04 | Akun anggota | ADMIN dapat membuat akun yang terhubung dengan data anggota, menampilkan daftar akun, mengaktifkan/menonaktifkan akun, dan mereset password sesuai aturan backend. Tidak ada registrasi publik pada P0. |
| FR-05 | Data anggota | ADMIN dapat melihat, menambah, mengubah, dan menghapus anggota jika aturan relasi data mengizinkan. Input yang tidak valid ditolak. |
| FR-06 | Katalog layanan | ADMIN dapat memilih layanan dokumentasi yang tersedia dari katalog. Katalog bersifat baca saja pada P0; perubahan katalog bukan fitur CRUD pengguna. |
| FR-07 | Kegiatan | ADMIN dapat melihat, menambah, mengubah, dan menghapus kegiatan sesuai aturan relasi. Nama, waktu mulai, waktu selesai, dan pilihan layanan tervalidasi; waktu selesai harus setelah waktu mulai. |
| FR-08 | Penugasan | ADMIN dapat menugaskan seorang anggota pada kegiatan, melihat penugasan, mengubahnya, dan menghapusnya sesuai aturan relasi. Penugasan anggota yang sama pada kegiatan yang sama atau kegiatan lain dengan jadwal bertumpang tindih ditolak. |
| FR-09 | Penugasan pribadi | ANGGOTA dapat melihat penugasan miliknya dan informasi kegiatan terkait tanpa perlu menekan tombol terima/tolak. Penugasan baru dapat dilihat setelah dibuat oleh ADMIN. |
| FR-10 | Ketersediaan anggota | ADMIN dapat mengetahui ketersediaan anggota berdasarkan jadwal kegiatan: BERTUGAS jika sedang berlangsung, AKAN_BERTUGAS jika ada jadwal mendatang dan tidak sedang bertugas, KOSONG jika tidak keduanya. |
| FR-11 | Master peralatan | ADMIN dapat melihat, menambah, mengubah, dan menghapus peralatan sesuai aturan relasi. Nama dan jumlah persediaan tervalidasi. |
| FR-12 | Alokasi peralatan | ADMIN dapat melihat, menambah/memperbarui jumlah alokasi peralatan per kegiatan dan menghapus alokasi. Sistem menolak jumlah tidak valid dan alokasi yang melebihi persediaan pada jadwal kegiatan yang bertumpang tindih. |
| FR-13 | Dashboard ADMIN | Menampilkan ringkasan kegiatan, penugasan, ketersediaan anggota, serta informasi persediaan yang tersedia dan sesuai kontrak API. Tidak mewajibkan metrik konfirmasi maupun rekrutmen pengganti. |
| FR-14 | Dashboard ANGGOTA | Menampilkan informasi penugasan pribadi dan kegiatan terkait, minimal tugas yang masih relevan dengan jadwal. Tidak mewajibkan panel konfirmasi maupun notifikasi. |

Jika penghapusan data tidak diizinkan karena masih memiliki relasi, sistem memberikan pesan yang jelas; penghapusan paksa bukan kriteria penerimaan.

## 6. Alur bisnis utama

### 6.1 ADMIN membuat penugasan

1. ADMIN login dan menyelesaikan kewajiban perubahan password jika berlaku.
2. ADMIN menyiapkan data anggota beserta akun anggota.
3. ADMIN membuat kegiatan, memilih layanan, dan menentukan waktu mulai serta selesai.
4. ADMIN memilih anggota untuk ditugaskan pada kegiatan.
5. Backend memvalidasi keberadaan anggota dan kegiatan, penugasan duplikat, serta benturan jadwal.
6. Jika valid, penugasan disimpan. Jika terjadi konflik, penugasan ditolak dan frontend menampilkan pesan dari API.
7. ANGGOTA dapat melihat penugasan tersebut melalui halaman pribadi.

### 6.2 ANGGOTA melihat penugasan

1. ANGGOTA login menggunakan akun yang dibuat ADMIN.
2. Jika wajib mengganti password, ANGGOTA terlebih dahulu mengganti password.
3. ANGGOTA membuka dashboard atau halaman tugas pribadi.
4. Backend mengambil penugasan berdasarkan identitas anggota dari sesi autentikasi.
5. ANGGOTA melihat informasi kegiatan dan jadwalnya. Tidak ada konfirmasi penerimaan atau perubahan progres yang diwajibkan pada P0.

### 6.3 ADMIN mengalokasikan peralatan

1. ADMIN memilih kegiatan dan peralatan dari katalog.
2. ADMIN menentukan jumlah kebutuhan peralatan.
3. Backend memeriksa persediaan terhadap jadwal kegiatan dan alokasi yang berkaitan.
4. Alokasi yang valid disimpan; alokasi yang tidak dapat dipenuhi ditolak dengan pesan konflik.
5. ADMIN dapat memperbarui atau melepas alokasi sesuai kebutuhan.

## 7. Aturan bisnis

- Kegiatan memiliki waktu mulai dan selesai; waktu selesai harus setelah waktu mulai.
- Kegiatan harus memiliki sedikitnya satu layanan yang valid.
- Katalog layanan menggunakan data yang disiapkan backend (FOTOGRAFI, VIDEOGRAFI, BROADCAST, DRONE, LED).
- Penugasan P0 menghubungkan anggota dengan kegiatan, bukan mewajibkan hubungan dengan EventTask.
- Satu anggota tidak boleh memiliki penugasan ganda pada kegiatan yang sama maupun jadwal kegiatan yang bertumpang tindih.
- Ketersediaan anggota ditentukan dari jadwal, bukan dari konfirmasi penerimaan tugas.
- Enum status Assignment dan EventTask yang sudah terdapat dalam skema database tidak berarti workflow perubahan status sudah tersedia. Frontend P0 tidak boleh menampilkan aksi konfirmasi atau perubahan status yang belum didukung API.
- Dashboard P0 tidak boleh menafsirkan status default MENUNGGU_KONFIRMASI sebagai kewajiban konfirmasi anggota atau menggunakan metrik workflow belum lengkap sebagai progres nyata.
- Jumlah peralatan yang dialokasikan harus positif dan mematuhi ketersediaan pada jadwal terkait.
- Perubahan jadwal kegiatan perlu diuji ulang terhadap benturan anggota dan alokasi peralatan.
- Pembatasan hak akses diputuskan di backend berdasarkan identitas yang terautentikasi.

## 8. Kebutuhan nonfungsional

| ID | Kebutuhan | Kriteria |
| --- | --- | --- |
| NFR-01 | Keamanan akun | Password disimpan dalam bentuk hash, token diperlukan pada endpoint terlindungi, rahasia konfigurasi tidak masuk repository. |
| NFR-02 | Validasi dan konsistensi | Input divalidasi pada backend; perubahan yang ditolak tidak menghasilkan data penugasan atau alokasi yang tidak valid. |
| NFR-03 | Kemudahan penggunaan | Halaman utama dapat digunakan pada desktop dan perangkat seluler; tersedia indikator loading, keadaan kosong, sukses, dan error yang relevan. |
| NFR-04 | Pemeliharaan | Pertahankan pemisahan route, controller, validator, middleware, service, dan database; dokumentasi API diperbarui bersama perubahan kontrak. |
| NFR-05 | Reproduksibilitas | Tim dapat menyiapkan lingkungan lokal menggunakan panduan, konfigurasi contoh tanpa rahasia, migrasi, dan data demo. |
| NFR-06 | Pengujian | Alur utama, validasi, konflik bisnis, serta pembatasan hak akses diperiksa sebelum demonstrasi. |

## 9. Teknologi dan kerja paralel

| Bagian | Teknologi / pendekatan |
| --- | --- |
| Backend | Node.js, Express, Prisma, Zod |
| Database | MySQL / MariaDB |
| API | REST, JSON, JWT Bearer Token |
| Frontend (rencana) | React, Vite, TypeScript |
| Struktur | Monorepo dengan folder backend, frontend (direncanakan), dan docs |
| Dokumentasi teknis | OpenAPI |

**Backend Developer:** menjaga skema, validasi, otorisasi, logika bisnis, endpoint, kontrak API, dan pengujian backend.

**Frontend Developer:** mengembangkan layout, halaman sesuai role, form, routing, mock data yang sesuai kontrak, keadaan UI, dan integrasi secara bertahap.

**Bersama:** menyepakati perubahan kontrak sebelum implementasi yang bergantung padanya, menguji alur end-to-end, dan menyiapkan demo.

PRD menentukan kebutuhan produk. [OpenAPI](../api/openapi.yaml) menentukan kontrak teknis setelah diverifikasi terhadap route, validator, controller, service, serta pengujian backend. Endpoint yang belum tersedia harus ditandai sebagai rencana dan dapat dimock, bukan dianggap sudah berjalan.

## 10. Kriteria selesai dan skenario demo

- [ ] Backend dan frontend dapat dijalankan pada lingkungan lokal berdasarkan panduan tim.
- [ ] ADMIN dan ANGGOTA dapat login, logout, dan mengakses halaman sesuai hak akses.
- [ ] ADMIN dapat membuat anggota, akun, dan kegiatan dengan layanan yang valid.
- [ ] ADMIN dapat membuat penugasan; anggota yang sesuai dapat melihatnya.
- [ ] Penugasan duplikat dan benturan jadwal anggota ditolak.
- [ ] ANGGOTA tidak dapat melihat penugasan anggota lain atau memanggil operasi khusus ADMIN.
- [ ] ADMIN dapat membuat peralatan dan mengalokasikannya; konflik persediaan ditolak.
- [ ] Dashboard menampilkan informasi yang sesuai dengan data dan ruang lingkup penugasan sederhana.
- [ ] FR dan NFR P0 diverifikasi, kontrak API disinkronkan, dan pengujian utama lulus.
- [ ] Data contoh serta urutan demo siap digunakan tanpa bergantung pada fitur P1 atau P2.

## 11. Status implementasi dan catatan revisi

Audit awal atas branch main (commit 18f1d6fff0e429e5e08b49e2e66950b1e013cf44) menemukan:

- Auth, akun, anggota, layanan, kegiatan, EventTask, assignment, equipment, alokasi equipment, dan dashboard telah memiliki implementasi kode.
- Assignment CRUD menerima memberId dan eventId; workflow konfirmasi, progres, serta penugasan per EventTask belum menjadi bagian kontrak P0.
- Dashboard anggota telah memiliki query berdasarkan memberId. Namun endpoint baca assignment umum belum menegakkan kepemilikan anggota; FR-03 dan FR-09 perlu diverifikasi dan diperbaiki sebelum dinyatakan terpenuhi.
- Beberapa metrik dashboard masih menggunakan status workflow yang belum dapat diubah lewat API; perlu diselaraskan dengan kebutuhan penugasan sederhana.
- Modul notifikasi belum tersedia; nilai kosong pada dashboard bukan bukti implementasi notifikasi.
- Frontend belum tersedia pada branch yang diaudit.

Temuan merupakan hasil audit statis, bukan hasil menjalankan aplikasi atau seluruh test. Status selesai ditentukan setelah verifikasi kode dan pengujian.

## 12. Dokumen terkait

- [Roadmap pengembangan](DEVELOPMENT_ROADMAP.md)
- [Kontrak API](../api/openapi.yaml)
- [Panduan backend](../guides/BACKEND_GUIDE.md)
- [Panduan frontend](../guides/FRONTEND_GUIDE.md)
- [Panduan integrasi](../guides/INTEGRATION_GUIDE.md)

Dokumen terkait yang belum sinkron perlu diperbarui setelah PRD ditinjau. Tidak ada migrasi database atau perubahan kode yang diwajibkan semata-mata karena revisi dokumen ini.
