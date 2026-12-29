# Database SIMDOK

Frontend mengakses data melalui REST API. Backend memeriksa hak akses dan aturan bisnis, lalu menggunakan Prisma Client untuk membaca dan menulis ke MariaDB melalui konektor MySQL. Simpan kredensial database dan JWT hanya di backend.

| Kebutuhan | Panduan |
|---|---|
| Menelusuri relasi dan aturan penghapusan | [Diagram relasi](ERD.md) |
| Mencari nama kolom, tipe, enum, dan indeks Prisma | [Kamus data](DATA_DICTIONARY.md) |
| Menyiapkan database lokal | [Verifikasi database](DATABASE_VERIFICATION.md) |
| Mengisi data contoh | [Akun anggota](DEVELOPMENT_SEED.md) dan [kegiatan](ACTIVITY_SEED.md) |
| Memeriksa integritas dan rollback | [Uji DB-05](DATABASE_INTEGRITY.md) |
| Memeriksa rencana eksekusi | [Analisis indeks](INDEX_ANALYSIS.md) dan [skrip SQL](query-plans.sql) |

## Pilih database

| Nama lokal | Tujuan |
|---|---|
| `simdok` | Database utama lokal untuk aplikasi |
| `simdok_dev` | Data demo, uji baca DB-05, dan evaluasi indeks |
| `simdok_integrity_test` | Percobaan penulisan dan rollback DB-05 |

Setiap laptop menyimpan data sendiri. Git membawa skema, migrasi, dan skrip seed. Untuk menggunakan backend bersama, arahkan frontend ke URL API yang disepakati tim. Hindari membuka port MariaDB untuk pengguna frontend.

## Instalasi awal di Windows

Gunakan Node.js, npm, dan MariaDB yang aktif. Jalankan PowerShell dari akar repositori. Langkah instalasi ini ditujukan untuk salinan baru.

```powershell
Set-Location backend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm ci
code .env
```

Isi DATABASE_URL dengan format `mysql://USER:PASSWORD@127.0.0.1:3306/simdok_dev`. Sesuaikan akun lokal dan gunakan pengodean URL untuk karakter khusus. Ganti JWT_SECRET dengan nilai acak pribadi minimal 32 karakter. Isi variabel SIMDOK_ADMIN_* jika membutuhkan administrator. Jangan menyertakan .env dalam commit atau tangkapan layar.

Buat database demo jika belum tersedia. Contoh ini meminta sandi MariaDB di terminal.

```powershell
& "C:\xampp\mysql\bin\mysql.exe" -u root -p -h 127.0.0.1 -P 3306 -e "CREATE DATABASE IF NOT EXISTS simdok_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

## Verifikasi tujuan dan migrasi

Semua perintah selanjutnya dijalankan dari `backend`. Variabel PowerShell dapat mengesampingkan nilai .env. Periksa host dan nama database sebelum menerapkan migrasi. Untuk panduan demo ini gunakan 127.0.0.1 atau localhost dan /simdok_dev.

```powershell
node -r dotenv/config -e "const u=new URL(process.env.DATABASE_URL); console.log(u.hostname,u.port,u.pathname)"
.\node_modules\.bin\prisma.cmd validate
```

Jika tujuan sudah benar dan skema valid, terapkan migrasi yang tersedia dan buat Prisma Client.

```powershell
.\node_modules\.bin\prisma.cmd migrate deploy
.\node_modules\.bin\prisma.cmd migrate status
npm run prisma:generate
```

Pada verifikasi DB-07, repositori menggunakan Prisma 6.19.3. Hasil uji lokal sebelumnya menunjukkan empat migrasi diterapkan. Selalu ikuti riwayat migrasi pada branch aktif.

## Data contoh dan akses aplikasi

Untuk menyiapkan administrator dan katalog layanan, periksa kredensial admin lalu jalankan `npm run prisma:seed`. Langkah ini opsional untuk uji anggota. Akun admin tambahan dapat mengubah jumlah baris users.

Untuk data demo anggota, jalankan pratinjau terlebih dahulu.

```powershell
$env:NODE_ENV = "development"
node prisma/seed-development.js
node prisma/seed-activities.js
```

Jika tujuan dan pratinjau sesuai, gunakan sandi demo yang berbeda dari sandi admin. Gunakan minimal delapan karakter dan maksimal 72 byte UTF-8.

```powershell
$env:SIMDOK_DEMO_PASSWORD = [System.Net.NetworkCredential]::new("", (Read-Host "Sandi demo" -AsSecureString)).Password
try {
    node prisma/seed-development.js --apply
    if ($LASTEXITCODE -ne 0) { throw "Periksa seed anggota" }
    node prisma/seed-activities.js --apply
} finally {
    Remove-Item Env:SIMDOK_DEMO_PASSWORD -ErrorAction SilentlyContinue
}
```

Pada database demo baru, periksa 15 akun anggota, 10 kegiatan, 20 penugasan dan 20 alokasi. Seed ulang mempertahankan jadwal yang sudah tersimpan. Untuk menjalankan API gunakan `npm run dev`. Anggota dapat melihat jadwal sendiri melalui `GET /api/dashboard/me`. Administrator menggunakan `GET /api/dashboard/admin`.

## Pengujian dan pemecahan masalah

```powershell
node --test test/development-members.test.js test/development-activities.test.js test/database-integrity.test.js
```

Lanjutkan dengan [uji integrasi DB-05](DATABASE_INTEGRITY.md). Tetapkan DATABASE_URL secara eksplisit di terminal untuk pengujian tersebut. Jalankan mode tulis hanya di simdok_integrity_test. Untuk mengulang lima EXPLAIN, ikuti [instruksi DB-06](INDEX_ANALYSIS.md) dari akar repositori.

| Gejala | Langkah pemeriksaan |
|---|---|
| P1000 | Periksa akun dan sandi di backend/.env serta variabel DATABASE_URL pada terminal. Pastikan USER dan PASSWORD sudah diganti. |
| Prisma menawarkan pemasangan versi lain | Pindah ke backend dan gunakan CLI lokal pada langkah verifikasi. |
| Koneksi gagal | Periksa layanan MySQL di XAMPP, host dan port. |
| Uji integrasi dilewati | Periksa SIMDOK_DB05_MODE dan tujuan yang diizinkan dalam panduan DB-05. |
| Seed mendeteksi data yang berbeda | Periksa hubungan akun dan kegiatan. Hindari reset database yang masih digunakan tim. |

## Pemeliharaan

Saat [skema Prisma](../../backend/prisma/schema.prisma) berubah, tinjau migrasi terkait, perbarui diagram dan kamus data, lalu ulangi pengujian yang terdampak. Pisahkan hasil pengamatan pada data demo dari kesimpulan performa pada skala lebih besar.
