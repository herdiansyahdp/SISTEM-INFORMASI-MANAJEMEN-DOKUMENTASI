# SIMDOK — Kebutuhan Proyek UAS

## 1. Gambaran Singkat

SIMDOK (Sistem Informasi Manajemen Dokumentasi) adalah aplikasi web untuk membantu pengelolaan kegiatan dokumentasi, anggota, penugasan, dan peralatan.

Proyek ini dibuat untuk kebutuhan UAS. Prioritasnya adalah fitur inti yang berjalan dan dapat didemonstrasikan, bukan arsitektur enterprise.

## 2. Pengguna

- **ADMIN**: mengelola data kegiatan, anggota, penugasan, layanan, peralatan, dan melihat dashboard.
- **ANGGOTA**: masuk ke sistem dan melihat dashboard serta penugasan miliknya.

## 3. Fitur Utama

### 3.1 Autentikasi
- Login dan logout.
- Melihat profil akun.
- Mengganti password.
- Pembatasan akses berdasarkan role.

### 3.2 Data Utama
- CRUD kegiatan (event).
- CRUD anggota.
- Daftar layanan dokumentasi.
- CRUD master peralatan.

### 3.3 Penugasan
- Admin membuat dan mengelola penugasan.
- Anggota memiliki status penugasan.
- Sistem memeriksa benturan jadwal anggota.
- Status ketersediaan anggota ditampilkan sebagai `KOSONG`, `BERTUGAS`, atau `AKAN_BERTUGAS`.

### 3.4 Peralatan
- Admin mengelola data peralatan.
- Admin mengalokasikan peralatan ke kegiatan.
- Sistem memeriksa ketersediaan stok pada jadwal kegiatan yang bertumpang tindih.

### 3.5 Dashboard
- Dashboard ADMIN menampilkan ringkasan kegiatan, penugasan, kebutuhan personel, anggota, dan peralatan.
- Dashboard ANGGOTA menampilkan penugasan yang relevan dengan akun anggota tersebut.

## 4. Teknologi

- Backend: Node.js, Express, Prisma.
- Database: MySQL/MariaDB.
- API: REST dengan autentikasi Bearer Token.
- Frontend: aplikasi web terpisah yang diintegrasikan dengan backend.

## 5. Prioritas dan Batasan

**Prioritas UAS**
1. Backend dapat dijalankan dan terhubung ke database.
2. Endpoint utama dapat digunakan frontend.
3. Login dan hak akses berjalan.
4. CRUD data utama dan penugasan berjalan.
5. Dashboard dapat menampilkan data.
6. Alur utama dapat diuji dan didemonstrasikan.

**Tidak menjadi prioritas UAS**
- Sistem notifikasi dan reminder otomatis yang kompleks.
- Workflow persetujuan dan histori yang kompleks di luar kebutuhan inti.
- Migrasi bertahap M2b/M2c atau refaktor skema yang tidak diperlukan untuk menjalankan aplikasi.
- Microservices, Docker/Kubernetes, dan infrastruktur enterprise.

## 6. Status Implementasi yang Diketahui

Berdasarkan checkpoint pengembangan backend:
- Auth, akun admin, event, member, assignment, dan event task telah dikerjakan.
- Endpoint layanan telah dibuat.
- CRUD master equipment telah dibuat.
- Alokasi equipment ke event telah dibuat.
- Dashboard ADMIN dan dashboard ANGGOTA telah dibuat.
- Pengujian backend untuk fitur-fitur tersebut telah dilaporkan lulus.

Status ini perlu dikonfirmasi kembali melalui pengujian pada repository dan lingkungan lokal sebelum demo. Dokumen ini bukan pengganti pemeriksaan kode aktual.
