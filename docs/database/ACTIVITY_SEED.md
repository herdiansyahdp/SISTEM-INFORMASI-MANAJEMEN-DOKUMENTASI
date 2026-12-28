# Development Activity Seed SIMDOK

## 1. Tujuan

Development activity seed menyediakan data contoh kegiatan,
layanan, penugasan anggota, inventaris, dan alokasi peralatan
untuk mendukung pengembangan serta pengujian aplikasi SIMDOK.

## 2. Prasyarat

- Database lokal simdok_dev tersedia.
- Seluruh migrasi Prisma telah diterapkan.
- Development seed anggota telah dijalankan.
- NODE_ENV bernilai development.
- DATABASE_URL mengarah ke simdok_dev.
- Tabel kegiatan dan peralatan kosong pada pengisian pertama.

## 3. Struktur File

| File | Fungsi |
|---|---|
| backend/prisma/development-activities.js | Menyiapkan data dan aturan penyimpanan |
| backend/prisma/seed-activities.js | Menjalankan development seed |
| backend/test/development-activities.test.js | Pengujian otomatis |

## 4. Data Contoh

| Entitas | Jumlah |
|---|---:|
| Kegiatan | 10 |
| Layanan | 5 |
| Relasi kegiatan dan layanan | 10 |
| Penugasan anggota | 20 |
| Jenis peralatan | 15 |
| Alokasi peralatan | 20 |

## 5. Aturan Pengisian Data

- Setiap kegiatan memiliki dua anggota.
- Setiap kegiatan memiliki satu layanan.
- Setiap kegiatan menggunakan dua jenis peralatan.
- Durasi kegiatan adalah dua jam.
- Jadwal kegiatan dimulai pukul 09.00 WIB.
- Setiap jenis peralatan memiliki persediaan dua unit.
- Penyimpanan data dilakukan dalam transaksi database.
- Data yang sudah tersedia tidak ditimpa secara otomatis.

## 6. Menjalankan Seed

Jalankan perintah berikut dari direktori backend.

### Pratinjau data

```bash
node prisma/seed-activities.js
```

### Penyimpanan data

```bash
node prisma/seed-activities.js --apply
```

## 7. Hasil Pengujian Integrasi

### Pengujian pertama

```text
{ events: 10, equipment: 15, services: 5 }
```

Data kegiatan dan peralatan berhasil dibuat beserta
relasi yang diperlukan.

### Pengujian kedua

```text
{
  created: 0,
  reason: 'Nama kegiatan dan alat sudah ada. Relasi tidak diubah.'
}
```

Eksekusi ulang tidak menambahkan data baru.

Pemeriksaan seed ulang menggunakan kecocokan nama kegiatan
dan peralatan. Perubahan atau kehilangan relasi yang sudah
tersimpan tidak diperbaiki secara otomatis.

## 8. Verifikasi Database

| Tabel | Jumlah |
|---|---:|
| members | 15 |
| users | 15 |
| events | 10 |
| services | 5 |
| event_services | 10 |
| assignments | 20 |
| equipment | 15 |
| event_equipment | 20 |
| Total | 110 |

## 9. Unit Testing

```bash
node --test test/development-activities.test.js
```

| Pengujian | Status |
|---|---|
| Pembatasan database development | Lulus |
| Penjadwalan tanpa benturan | Lulus |
| Relasi dan penggunaan peralatan | Lulus |
| Pencegahan duplikasi | Lulus |
| Perlindungan data yang berbeda | Lulus |
| Validasi anggota sebelum penyimpanan | Lulus |

Total pengujian: 6
Lulus: 6
Gagal: 0

## 10. Kesimpulan

Development activity seed berhasil dijalankan pada
database MariaDB lokal. Jumlah data pada delapan tabel
sesuai dengan rancangan pengujian.

Verifikasi integritas relasi secara menyeluruh dilakukan
pada tahap pengujian database berikutnya.

## Referensi

- [Development Seed](DEVELOPMENT_SEED.md)
- [Database Verification](DATABASE_VERIFICATION.md)
- [Database Design](../architecture/DATABASE_DESIGN.md)