# Dokumentasi SIMDOK (Versi Ringkas UAS)

Dokumentasi ini dipangkas agar fokus pada kebutuhan implementasi dan demonstrasi UAS.

## Isi
- `api/openapi.yaml`: referensi kontrak API.
- `guides/`: panduan backend, frontend, dan integrasi.
- `planning/PRD.md`: kebutuhan inti proyek UAS.
- `planning/DEVELOPMENT_ROADMAP.md`: tahapan penyelesaian.
- `references/SIMDOK_Presentasi.pptx`: bahan presentasi.

## Catatan penting tentang OpenAPI

`api/openapi.yaml` dipertahankan dari dokumentasi sumber dan **belum diverifikasi ulang secara menyeluruh terhadap seluruh route backend terbaru**. Sebelum dipakai sebagai acuan final frontend, cocokkan setiap path, HTTP method, request, response, role, dan error code dengan implementasi backend aktual.

Beberapa perbedaan yang sudah diketahui dari audit sebelumnya:
- Alokasi peralatan menggunakan route bersarang `/api/events/:eventId/equipment`, sedangkan spesifikasi lama mendeskripsikan `/api/equipment/allocations`.
- Kode error stok pada implementasi dan dokumen lama berbeda.
- Endpoint `POST /api/services` tercantum pada spesifikasi lama, tetapi implementasi layanan menggunakan data seed dan endpoint baca.

Jangan menganggap endpoint yang hanya tercantum di OpenAPI otomatis sudah tersedia di backend.

## Prinsip penggunaan

- `schema.prisma` dan kode backend aktual menjadi acuan kondisi implementasi.
- Dokumen kebutuhan dan roadmap menjelaskan target sederhana UAS.
- Fitur yang belum ada jangan ditulis seolah sudah selesai.
- Jangan menjalankan migration destruktif atau menghapus data hanya berdasarkan dokumen perencanaan.
