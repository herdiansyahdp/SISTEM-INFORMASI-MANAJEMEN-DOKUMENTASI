# Verifikasi Database Lokal SIMDOK

## 1. Tujuan

Dokumen ini mencatat hasil verifikasi lingkungan database lokal
untuk memastikan konfigurasi koneksi, skema Prisma, dan riwayat
migrasi dapat digunakan dalam pengembangan SIMDOK.

## 2. Lingkungan Pengembangan

| Komponen | Keterangan |
|---|---|
| Sistem operasi | Windows |
| Database lokal | MariaDB melalui XAMPP |
| Versi client MariaDB | 10.11.20 |
| ORM | Prisma 6.19.3 |
| Node.js | 26.15.1 |
| npm | 11.21.3 |
| Database | simdok |
| Host | 127.0.0.1 |
| Port | 3306 |

## 3. Hasil Verifikasi

Tanggal pengujian: 28 Desember 2026

Commit acuan: ff36e86

| Pengujian | Hasil |
|---|---|
| Koneksi database lokal | Berhasil |
| Validasi Prisma Schema | Berhasil |
| Pemeriksaan status migrasi | Berhasil |
| Generate Prisma Client | Berhasil |
| Pembacaan DATABASE_URL dari .env | Berhasil |

## 4. Verifikasi Prisma Schema

Perintah dijalankan dari direktori backend.

```bash
npx prisma validate
```

Hasil pengujian:

```text
The schema at prisma\schema.prisma is valid
```

Skema Prisma berhasil melewati proses validasi.

## 5. Verifikasi Migrasi

```bash
npx prisma migrate status
```

Hasil pengujian:

```text
4 migrations found in prisma/migrations

Database schema is up to date!
```

Seluruh migrasi yang tersedia telah tercatat sebagai
diterapkan pada database lokal.

## 6. Generate Prisma Client

```bash
npm run prisma:generate
```

Hasil pengujian:

```text
Generated Prisma Client (v6.19.3)
```

Prisma Client berhasil dihasilkan berdasarkan skema yang tersedia.

## 7. Penanganan Kendala

### Error P1000 — Authentication Failed

Pada pengujian awal, Prisma gagal melakukan autentikasi
karena DATABASE_URL masih menggunakan kredensial contoh.

Langkah penyelesaian:

1. Memastikan layanan database XAMPP berjalan.
2. Memeriksa koneksi menggunakan client MariaDB.
3. Memastikan database simdok tersedia.
4. Menyesuaikan DATABASE_URL pada backend/.env.
5. Menghapus konfigurasi DATABASE_URL sementara pada PowerShell.
6. Menjalankan ulang pemeriksaan status migrasi.

Setelah konfigurasi diperbaiki, Prisma berhasil terhubung
menggunakan konfigurasi lokal dari file .env.

Kredensial database dan nilai rahasia tidak disimpan
dalam dokumentasi maupun repository.

## 8. Kesimpulan

Lingkungan database lokal telah berhasil dikonfigurasi
dan dapat digunakan untuk tahap pengembangan data contoh.

Pengujian integritas relasi, pengujian development seed,
dan evaluasi performa query akan dilakukan pada tahap berikutnya.

## 9. Referensi

- [Database Design](../architecture/DATABASE_DESIGN.md)
- [Backend Guide](../guides/BACKEND_GUIDE.md)
- [Prisma Schema](../../backend/prisma/schema.prisma)
- [Database Migrations](../../backend/prisma/migrations)