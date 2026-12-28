# Development Seed SIMDOK

## 1. Tujuan

Development seed menyediakan data contoh anggota dan akun
pengguna untuk mendukung pengembangan frontend serta
pengujian integrasi backend.

## 2. Lingkungan Pengembangan

| Komponen | Keterangan |
|---|---|
| Database | simdok_dev |
| Database Server | MariaDB |
| ORM | Prisma 6.19.3 |
| Environment | development |

## 3. Struktur File

- prisma/development-members.js
- prisma/seed-development.js
- test/development-members.test.js

Seluruh lokasi file di atas relatif terhadap folder backend.

## 4. Distribusi Data Anggota

| Divisi | Jumlah |
|---|---:|
| FOTOGRAFI | 3 |
| VIDEOGRAFI | 3 |
| BROADCAST | 3 |
| DRONE | 3 |
| LED | 3 |
| Total | 15 |

Setiap anggota memiliki akun dengan role ANGGOTA.

## 5. Konfigurasi

Siapkan environment berikut sebelum menjalankan seed.

- NODE_ENV harus bernilai development.
- DATABASE_URL harus mengarah ke database lokal simdok_dev.
- SIMDOK_DEMO_PASSWORD digunakan sebagai password awal
  akun demo dan harus berbeda dari password administrator.

Password tidak boleh disimpan di repository.

## 6. Menjalankan Development Seed

Jalankan perintah dari direktori backend setelah seluruh
migrasi diterapkan.

### Pratinjau data

```bash
node prisma/seed-development.js
```

### Menyimpan data

```bash
node prisma/seed-development.js --apply
```

## 7. Hasil Pengujian

### Pengujian pertama

```text
{ created: 15, skipped: 0 }
```

Sebanyak 15 akun beserta data anggota berhasil dibuat.

### Pengujian kedua

```text
{ created: 0, skipped: 15 }
```

Seluruh akun yang sudah tersedia dilewati tanpa
menambahkan data duplikat.

### Verifikasi database

```sql
SELECT division, COUNT(*) AS total
FROM members
GROUP BY division;

SELECT role, COUNT(*) AS total
FROM users
GROUP BY role;
```

Hasil verifikasi menunjukkan terdapat 15 anggota dari
lima divisi dan 15 akun dengan role ANGGOTA.

## 8. Unit Testing

```bash
node --test test/development-members.test.js
```

| Pengujian | Status |
|---|---|
| Keunikan akun dan distribusi divisi | Lulus |
| Pembatasan environment dan database | Lulus |
| Validasi password | Lulus |
| Pencegahan duplikasi akun | Lulus |
| Perlindungan akun administrator | Lulus |

## 9. Kesimpulan

Development seed berhasil dijalankan pada database
pengembangan lokal. Pengujian berulang menunjukkan
bahwa data tidak mengalami duplikasi.

Pengujian autentikasi melalui API dan verifikasi
relasi secara menyeluruh dilakukan secara terpisah.
