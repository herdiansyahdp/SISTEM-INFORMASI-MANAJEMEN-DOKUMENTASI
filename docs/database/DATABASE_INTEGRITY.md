# DB-05 — Pengujian integritas database SIMDOK

Pengujian ini memeriksa relasi data demo DB-03 dan DB-04 serta dua aturan pada tabel `assignments`. Mode baca memakai `simdok_dev`. Mode tulis menjalankan setiap percobaan dalam transaksi terpisah di `simdok_integrity_test`.

## Hasil verifikasi lokal

| Pemeriksaan | Hasil yang diamati |
| --- | --- |
| Uji unit | 10 lulus, 0 gagal |
| Uji baca | 1 lulus. Sebanyak 15 akun, 10 kegiatan, 20 penugasan, 10 relasi layanan dan 20 alokasi sesuai data contoh. |
| Migrasi database uji | Empat migrasi berhasil diterapkan. Prisma melaporkan skema terkini. |
| Keunikan penugasan | Prisma mengembalikan P2002 ketika pasangan kegiatan dan anggota yang sama dimasukkan dua kali. |
| Referensi anggota | Prisma mengembalikan P2003 ketika penugasan merujuk ke anggota yang tidak ada. |
| Rollback | Setelah kedua percobaan, tabel members, events dan assignments masing-masing berisi 0 baris. |

Pada mode tulis, Node melaporkan tiga tes lulus karena menghitung satu tes induk dan dua subtes. Setiap subtes membuat kegiatan, anggota dan penugasan sementara. Setelah kode kesalahan sesuai, pengujian sengaja membatalkan transaksi lalu memastikan kegiatan dan anggota bertanda unik tidak tersimpan.

## Menjalankan kembali pengujian

Jalankan perintah PowerShell dari direktori `backend` dengan dependensi dan Prisma Client yang sudah tersedia. Gunakan MariaDB lokal pada port 3306. Contoh memakai akun lokal XAMPP tanpa sandi. Sesuaikan akses dengan konfigurasi lokal dan jangan menyimpan kredensial pribadi di Git.

### 1. Uji unit

```powershell
node --test test/database-integrity.test.js
```

Uji unit memakai data dalam memori. Skenarionya mencakup pembatasan tujuan database, jadwal bersebelahan, benturan jadwal, relasi yang hilang, duplikasi dan stok yang kurang.

### 2. Periksa data demo

Siapkan data sesuai [panduan akun anggota](DEVELOPMENT_SEED.md) dan [panduan kegiatan](ACTIVITY_SEED.md). Tetapkan variabel di terminal karena berkas pengujian membaca lingkungan proses secara langsung.

```powershell
$env:NODE_ENV = "development"
$env:DATABASE_URL = "mysql://root@127.0.0.1:3306/simdok_dev"
$env:SIMDOK_DB05_MODE = "read"
try {
    node --test test/database-integrity.integration.test.js
} finally {
    Remove-Item Env:SIMDOK_DB05_MODE -ErrorAction SilentlyContinue
}
```

Mode baca memeriksa anggota, layanan dan alat yang terkait dengan setiap kegiatan contoh. Perhitungan benturan dan pemakaian puncak alat hanya mencakup kegiatan dalam rencana DB-04. Dua jadwal boleh bersentuhan tepat di batas akhir dan awal. Pemeriksaan menggunakan waktu yang tersimpan, sehingga tanggal pengujian tidak perlu sama dengan tanggal pembuatan data.

Jika tim mengubah data demo, periksa perbedaan terhadap rencana seed sebelum menyimpulkan ada kerusakan relasi. Pemeriksaan ini tidak mencakup seluruh data operasional.

### 3. Siapkan database uji terpisah

Pada penggunaan pertama, buat database kosong khusus pengujian. Lewati perintah pembuatan bila database uji tersebut sudah tersedia.

```powershell
& "C:\xampp\mysql\bin\mysql.exe" -u root -h 127.0.0.1 -P 3306 -e "CREATE DATABASE simdok_integrity_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

### 4. Uji aturan database dan rollback

Jalankan blok berikut setelah langkah 2. Blok ini memulihkan variabel koneksi sebelumnya saat selesai. Migrasi membuat struktur tabel dan tetap tersimpan setelah transaksi pengujian dibatalkan.

```powershell
$oldUrl = $env:DATABASE_URL
$oldNodeEnv = $env:NODE_ENV
try {
    $env:NODE_ENV = "test"
    $env:DATABASE_URL = "mysql://root@127.0.0.1:3306/simdok_integrity_test"
    node --input-type=module -e "import { target } from './test-support/database-integrity.js'; console.log(target({...process.env, SIMDOK_DB05_MODE:'write'}))"
    if ($LASTEXITCODE -ne 0) { throw "Tujuan pengujian tidak sesuai" }
    npx prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw "Migrasi gagal" }
    npx prisma migrate status
    if ($LASTEXITCODE -ne 0) { throw "Periksa status migrasi" }
    $env:SIMDOK_DB05_MODE = "write"
    node --test test/database-integrity.integration.test.js
    if ($LASTEXITCODE -ne 0) { throw "Uji integrasi gagal" }
} finally {
    Remove-Item Env:SIMDOK_DB05_MODE -ErrorAction SilentlyContinue
    $env:DATABASE_URL = $oldUrl
    $env:NODE_ENV = $oldNodeEnv
}
```

Tanpa `SIMDOK_DB05_MODE`, Node melewati uji integrasi. Pastikan hasil eksekusi yang dituju menunjukkan `skipped 0`.

### 5. Konfirmasi jumlah baris

```powershell
& "C:\xampp\mysql\bin\mysql.exe" -u root -h 127.0.0.1 -P 3306 simdok_integrity_test -e "
SELECT 'members' AS tabel, COUNT(*) AS total FROM members
UNION ALL SELECT 'events', COUNT(*) FROM events
UNION ALL SELECT 'assignments', COUNT(*) FROM assignments;"
```

Pada database uji yang semula kosong, hasil setiap tabel harus nol. Jika sudah ada data, bandingkan dengan jumlah sebelum pengujian. Jangan menghapus data untuk memperoleh hasil nol.
