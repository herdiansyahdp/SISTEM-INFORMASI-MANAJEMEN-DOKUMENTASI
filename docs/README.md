# Dokumentasi SIMDOK

Dokumentasi ini menjadi referensi bersama untuk pengembangan MVP penugasan sederhana, dari kebutuhan produk hingga pengujian integrasi. Mulai dari dokumen yang sesuai dengan tanggung jawab masing-masing.

## 1. Daftar dokumentasi

### Perencanaan produk

| Dokumen | Isi |
| --- | --- |
| [PRD](planning/PRD.md) | Kebutuhan pengguna, ruang lingkup P0/P1/P2, aturan bisnis, kriteria penerimaan. |
| [Development Roadmap](planning/DEVELOPMENT_ROADMAP.md) | Urutan prioritas, pembagian pekerjaan paralel, dan kriteria selesai MVP. |

### Arsitektur dan data

| Dokumen | Isi |
| --- | --- |
| [System Architecture](architecture/SYSTEM_ARCHITECTURE.md) | Struktur sistem dan tanggung jawab komponen. |
| [Database Design](architecture/DATABASE_DESIGN.md) | Model data, relasi, constraint, serta pertimbangan perubahan skema. |

### Kontrak dan kesiapan API

| Dokumen | Isi |
| --- | --- |
| [OpenAPI](api/openapi.yaml) | Kontrak REST API: endpoint, method, request, response, schema, status HTTP, serta role dan status integrasi. |
| [API Status](api/API_STATUS.md) | Matriks kesiapan 39 operasi yang diaudit, blocker, pekerjaan backend BE-01 sampai BE-08, dan prioritas integrasi. |

### Panduan pengembangan

| Dokumen | Isi |
| --- | --- |
| [Backend Guide](guides/BACKEND_GUIDE.md) | Setup, standar implementasi, autentikasi, aturan domain, migrasi, dan strategi pengujian. |
| [Frontend Guide](guides/FRONTEND_GUIDE.md) | Rencana teknologi, struktur frontend, halaman, pemetaan API, sesi, dan mock. |
| [Integration Guide](guides/INTEGRATION_GUIDE.md) | Penyambungan modul, pergantian mock, penanganan error, pengujian lintas role, serta checklist integrasi. |

### Referensi

- [SIMDOK_Presentasi.pptx](references/SIMDOK_Presentasi.pptx) — bahan presentasi yang disimpan sebagai referensi, bukan kontrak teknis atau bukti bahwa fitur sudah diimplementasikan.

## 2. Urutan membaca

**Backend Developer**

1. PRD dan Development Roadmap.
2. System Architecture dan Database Design.
3. OpenAPI dan API Status, terutama pekerjaan P0.
4. Backend Guide, kemudian Integration Guide untuk pengujian bersama.

**Frontend Developer**

1. PRD dan Development Roadmap.
2. Frontend Guide untuk mulai membuat frontend.
3. OpenAPI untuk tipe data dan fixture mock; API Status untuk menentukan operasi yang bisa diuji atau masih terblokir.
4. Integration Guide untuk mengganti mock per modul dan melakukan pengujian end-to-end.

Tidak perlu menunggu keseluruhan backend selesai untuk mengembangkan UI. Hindari memakai ID atau token simulasi pada API nyata.

## 3. Sumber acuan dan kesiapan integrasi

| Pertanyaan | Acuan |
| --- | --- |
| Apa yang perlu dibangun? | PRD. |
| Bagaimana sistem dan data dirancang? | System Architecture dan Database Design. |
| Seperti apa request dan respons yang disepakati? | OpenAPI. |
| Operasi mana yang belum siap atau perlu verifikasi? | API Status. |
| Kapan modul dapat diintegrasikan? | Integration Guide, Roadmap, dan hasil verifikasi runtime. |
| Bagaimana perilaku yang benar-benar berjalan? | Kode, schema Prisma, dan hasil pengujian aktual. |

OpenAPI telah diselaraskan melalui audit statis terhadap backend; pengujian runtime tetap diperlukan. Route yang tersedia tidak otomatis aman, lengkap, atau siap untuk integrasi nyata. Perhatikan atribut status integrasi dan daftar blocker pada API Status. Jika implementasi berbeda dengan kontrak yang disepakati, catat selisih dan sepakati perbaikan bersama, bukan mengubah spesifikasi secara sepihak.

## 4. Pemeliharaan dokumentasi

- Perbarui hanya dokumen yang terdampak ketika kebutuhan, arsitektur, model data, kontrak, atau alur pengembangan berubah.
- Sinkronkan OpenAPI dan API Status pada perubahan kontrak atau kesiapan operasi.
- Bedakan rancangan, kondisi implementasi, dan hasil pengujian. Jangan menyatakan fitur selesai tanpa verifikasi.
- Jangan menambahkan kredensial, token, atau data pribadi asli pada contoh.
- Perubahan dokumentasi tidak menjadi alasan untuk melakukan migrasi destruktif atau menghapus data.

Kembali ke [README utama](../README.md) untuk gambaran sistem dan cara menjalankan backend.
