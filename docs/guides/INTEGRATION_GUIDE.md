# Panduan Integrasi Frontend–Backend SIMDOK

Panduan ini menjadi prosedur kerja bersama untuk mengembangkan frontend dan backend secara paralel, menyambungkan API per modul, dan menguji alur MVP penugasan sederhana.

| Acuan | Fungsi |
| --- | --- |
| [PRD](../planning/PRD.md) | Kebutuhan produk dan batas ruang lingkup P0. |
| [OpenAPI](../api/openapi.yaml) | Kontrak request, response, schema, status HTTP, dan kode error. |
| [API Status](../api/API_STATUS.md) | Kesiapan integrasi setiap operasi dan daftar blocker backend. |
| [Backend Guide](BACKEND_GUIDE.md) | Setup, implementasi, migrasi, dan pengujian backend. |
| [Frontend Guide](FRONTEND_GUIDE.md) | Setup frontend, pemetaan halaman, state sesi, dan strategi mock. |

Kontrak API yang tersedia tidak otomatis berarti endpoint sudah siap untuk integrasi nyata. Bila dokumen dan perilaku runtime berbeda, catat ketidaksesuaian dan sepakati penyelesaiannya; jangan mengubah kontrak secara sepihak.

## 1. Lingkungan pengembangan

| Komponen | Alamat / konfigurasi lokal |
| --- | --- |
| Frontend (setelah dibuat) | http://localhost:5173 (port default Vite, dapat berbeda) |
| Backend | http://localhost:3000 |
| Base URL API | http://localhost:3000/api |
| Database | MySQL lokal khusus pengembangan/pengujian, hanya diakses backend |

Konfigurasi frontend:

```dotenv
VITE_API_BASE_URL=http://localhost:3000/api
```

Base URL sudah memuat /api. Gabungkan path relatif tanpa menggandakan prefix, misalnya `GET /auth/me` menjadi `GET http://localhost:3000/api/auth/me`.

### Menjalankan backend

Ikuti konfigurasi, perintah migrasi, dan seed pada [Backend Guide](BACKEND_GUIDE.md#2-menyiapkan-lingkungan-pengembangan). Pastikan konfigurasi database menunjuk lingkungan lokal yang benar. Jangan menimpa .env yang sudah ada.

Dari root repositori, setelah setup selesai:

```powershell
cd backend
npm run dev
```

Uji server dari terminal lain:

```powershell
Invoke-RestMethod http://localhost:3000/api/health
```

Health memeriksa respons aplikasi HTTP, bukan koneksi database. Login atau endpoint yang benar-benar membaca database diperlukan untuk memverifikasi akses data. Pada database baru, BE-01 telah memperbaiki seed; jalankan seluruh migrasi (termasuk sesi BE-07), seed dan generate client, lalu pastikan role akun awal ADMIN sebelum menguji alur.

### Menjalankan frontend

Pada baseline revisi panduan ini, folder frontend belum tersedia di main. Ikuti proses scaffold React + Vite + TypeScript di [Frontend Guide](FRONTEND_GUIDE.md#1-teknologi-dan-setup-lokal) bila belum dibuat. Setelah frontend tersedia, dari root repositori pada terminal terpisah:

```powershell
cd frontend
npm ci
npm run dev
```

Gunakan npm ci jika package-lock.json sudah tersedia. Untuk setup pertama tanpa lockfile, gunakan npm install dan simpan lockfile bersama perubahan frontend.

Backend saat ini menggunakan CORS tanpa pembatasan origin. Sebelum deployment, batasi origin ke frontend yang diizinkan. Jangan menyimpan DATABASE_URL, JWT_SECRET, token asli, atau password dalam variabel VITE_*, fixture, log, ataupun repository. Untuk pengembangan bersama, gunakan data uji fiktif dan jangan membuka database langsung kepada browser.

## 2. Konvensi komunikasi API

Gunakan satu HTTP client dengan base URL terpusat dan adapter yang dapat memilih mock atau API nyata pada lingkungan pengembangan.

| Aspek | Konvensi |
| --- | --- |
| Body | JSON untuk operasi dengan request body; Content-Type: application/json. |
| Autentikasi | Authorization: Bearer diikuti accessToken untuk endpoint terlindungi. Health dan login bersifat publik. |
| Sukses bisnis | success: true dan data sesuai schema operasi. |
| Daftar berpaginasi | data.items dan data.pagination. |
| Katalog layanan, alokasi per kegiatan | data.items tanpa pagination. |
| Health | status, service, timestamp langsung pada body, tanpa envelope bisnis. |
| Error | success: false dan error.code, error.message, serta details apabila tersedia. |
| Tanggal/waktu | ISO 8601 dengan offset yang jelas; format tampilan dilakukan di frontend. |
| ID dan enum | ID integer; nilai enum persis seperti OpenAPI. |

Untuk daftar yang mendukung pagination, default page=1 dan limit=20, maksimum limit=100. Response pagination memuat page, limit, total, totalPages. Kirim hanya parameter yang dinyatakan dalam kontrak; GET /assignments tidak mendukung filter memberId atau upcoming. Katalog dan alokasi tidak perlu pagination buatan.

Contoh pola request dengan token yang diperoleh melalui login nyata (placeholder, bukan kredensial):

```http
GET /api/auth/me HTTP/1.1
Host: localhost:3000
Authorization: Bearer <accessToken>
```

Contoh body penugasan sederhana untuk POST /assignments:

```json
{
  "memberId": 1,
  "eventId": 2
}
```

ID pada contoh bersifat simulasi. Pada API nyata, ambil ID anggota dan kegiatan yang sudah ada pada sumber data yang sama. Jangan mengirim eventTaskId, status, atau confirmationDeadline pada form penugasan P0. Gunakan contoh lengkap dan definisi setiap field dari OpenAPI.

## 3. Integrasi autentikasi dan sesi

1. Kirim identifier (username atau email) dan password ke POST /auth/login.
2. Baca data.accessToken, data.tokenType, data.expiresIn, dan data.user. Masa berlaku token mengikuti konfigurasi backend (default 8h), bukan timer tetap di UI.
3. Gunakan profil dari server untuk menentukan role ADMIN atau ANGGOTA. Bila sesi tersedia dan perlu divalidasi, panggil GET /auth/me.
4. Bila mustChangePassword=true, arahkan ke halaman ganti password; pertahankan token valid dan batasi akses fitur bisnis.
5. Kirim currentPassword dan newPassword ke PATCH /auth/me/password. Setelah sukses, token saat ini tetap valid dan sesi lain dicabut. Ambil profil terbaru melalui GET /auth/me dan lanjutkan sesuai role. Reset password atau perubahan status akun mencabut seluruh sesi terdahulu; pengguna perlu login ulang.
6. Pada logout, panggil POST /auth/logout untuk mencabut token. Bersihkan token, profil, dan cache data lokal setelah sukses. Jika request gagal, nyatakan pencabutan token belum terkonfirmasi; tetap sediakan opsi mengakhiri sesi lokal.
7. Bila akun berganti, jangan menyajikan data cache dari akun sebelumnya.

Penyimpanan token belum menjadi keputusan final. Rekomendasi awal adalah penyimpanan di memori AuthProvider; pengguna perlu login ulang setelah reload. Persistensi sesi harus disepakati bersama dengan mempertimbangkan risiko keamanan. Jangan menaruh token dalam URL atau mengasumsikan backend sudah mendukung cookie HttpOnly.

### Penanganan respons gagal

| Status / kode | Perlakuan frontend |
| --- | --- |
| 400 VALIDATION_ERROR | Tampilkan informasi input yang salah; details opsional, path biasanya array. |
| 400 INVALID_JSON | Periksa body dan Content-Type; tampilkan pesan yang dapat dipahami. |
| 401 INVALID_CREDENTIALS | Tetap pada form login. |
| 401 INVALID_CURRENT_PASSWORD | Tetap pada form ganti password. |
| 401 MUST_CHANGE_PASSWORD | Arahkan ke ganti password tanpa menghapus token valid. |
| 401 AUTHENTICATION_REQUIRED, INVALID_TOKEN, TOKEN_REVOKED | Bersihkan sesi yang tidak valid dan kembali ke login. |
| 403 FORBIDDEN | Tampilkan akses ditolak; jangan menyajikan data terlarang. |
| 403 ACCOUNT_INACTIVE | Tampilkan informasi akun nonaktif dan akhiri akses terlindungi. |
| 404 | Tampilkan data tidak ditemukan; periksa path dan ID jika terjadi kesalahan integrasi. |
| 409 | Tampilkan konflik bisnis berdasarkan error.code; jangan mengasumsikan details tersedia. |
| 500 / jaringan gagal | Tampilkan pesan generik; beri opsi mencoba ulang yang sesuai. |

Jangan mengulang mutasi secara otomatis ketika hasil request sebelumnya tidak diketahui. Muat ulang data terkait terlebih dahulu untuk menghindari duplikasi. Route guard frontend hanya membantu navigasi; otorisasi wajib ditegakkan oleh backend.

## 4. Pengembangan paralel dengan mock

Frontend dapat mengembangkan layout, navigasi, form, tabel, dan state error sebelum seluruh backend selesai.

1. Bentuk tipe dan fixture mengikuti schema serta example OpenAPI, termasuk response error dan nilai nullable.
2. Gunakan identitas simulasi ADMIN dan minimal dua ANGGOTA. Jangan memakai kredensial atau token asli sebagai fixture.
3. Pisahkan adapter mock dari HTTP client. Mode mock hanya tersedia untuk pengembangan; tim boleh memilih fixture JSON atau MSW sesuai kebutuhan.
4. Gunakan mock pada operasi kandidat, terblokir, atau perlu review akses sampai verifikasi lokal. Auth, dashboard, daftar/pembuatan akun, daftar/detail/pembuatan penugasan dan upsert alokasi siap-integrasi lokal sesuai API Status. Tetap gunakan AccountListItem tanpa phone dan sumber ID yang nyata pada satu alur.
5. Pertahankan konsistensi sumber data satu alur. Jika tabel penugasan masih mock, jangan mengirim mutasi nyata dengan ID mock atau menampilkan daftar mock sebagai hasil mutasi nyata. Pilih mode pada domain/alur yang berkaitan sampai seluruh dependensi siap.
6. Uji loading, data kosong, validasi, konflik, izin, dan kegagalan jaringan menggunakan mock.
7. Jika beralih dari auth mock ke auth nyata, bersihkan sesi dan cache simulasi. Token mock tidak boleh dikirim ke backend.

### Gerbang penggantian mock ke API nyata

Gunakan status setiap operasi di [API Status](../api/API_STATUS.md):

| Status | Tindakan |
| --- | --- |
| siap-integrasi | Backend lulus pengujian runtime terkait; sambungkan UI sesuai role dan kontrak lalu jalankan uji frontend. |
| kandidat | Uji request/response aktual dan aturan bisnis sebelum menyambungkan UI. |
| perlu-review-akses | Sepakati serta uji batas role dan kepemilikan di server; mock untuk pengembangan sementara. |
| terblokir | Jangan gunakan dalam integrasi final. Selesaikan blocker dan uji regresi. |
| terbatas | Integrasikan hanya field P0 yang benar maknanya setelah diuji. |
| di-luar-p0 | Tidak menjadi dependensi pengembangan MVP. |

Suatu modul dapat beralih ke API nyata jika dependensinya telah diuji, blocker terkait sudah selesai, respons sesuai kontrak, pengujian negatif/akses lulus, dan frontend menangani loading, empty, error, serta refresh akibat mutasi. Catat hasil aktual pada PR; perbarui status pada matriks API dan atribut OpenAPI melalui perubahan yang disepakati tim. Jangan menandai operasi siap hanya karena request happy path berhasil.

## 5. Urutan penyambungan modul

Urutan berikut mengikuti kebutuhan dan daftar kerja BE-01 sampai BE-08 pada API Status. Frontend tidak perlu menunggu seluruh tahap untuk mulai membuat UI.

| Tahap | Backend | Frontend | Syarat beralih ke API nyata |
| --- | --- | --- | --- |
| 1. Fondasi | Seed admin, autentikasi, password, logout. | HTTP client, AuthProvider, login, guard role. | BE-01 dan BE-07 lulus, identitas kedua role dan lifecycle sesi diuji. |
| 2. Anggota & akun | CRUD anggota, akun, review akses. | Form dan tabel anggota/akun. | BE-02 dan akses terkait BE-04 terverifikasi. |
| 3. Kegiatan & layanan | CRUD event dan katalog, validasi jadwal. | Form event dengan serviceIds, jadwal, detail. | Relasi layanan, konflik jadwal, dan izin baca lulus. |
| 4. Penugasan | CRUD sederhana dan akses assignment. | Form ADMIN, tabel/detail, tugas pribadi ANGGOTA. | BE-03 selesai; akses lintas akun dan konflik jadwal lulus. |
| 5. Peralatan | CRUD master, alokasi, overlap dan stok. | Tabel alat dan panel alokasi di detail event. | Upsert, konflik stok dan izin objek lulus. |
| 6. Dashboard | Verifikasi arti metrik dan scope. | Ringkasan ADMIN dan tugas pribadi. | BE-05 lulus untuk metrik P0 dan scope data. |
| 7. Uji bersama | Uji integrasi dengan database uji. | Nonaktifkan mock, uji lintas role dan build. | Alur P0 memakai API nyata, tanpa blocker terbuka terkait alur. |

Tidak perlu menunggu EventTask, notifikasi, konfirmasi tugas, riwayat lengkap, atau perubahan progres untuk menyelesaikan P0. Tidak ada route /assignments/my; tugas pribadi diambil melalui GET /dashboard/me.

## 6. Skenario uji integrasi end-to-end

Gunakan database khusus uji, konfigurasi yang valid, akun ADMIN aktif, dua akun ANGGOTA berbeda, dan jadwal fixture yang belum berakhir. Gunakan sesi browser terpisah (misalnya profil browser berbeda) agar pengujian tidak mencampur token. Verifikasi juga dengan request HTTP langsung untuk membuktikan keamanan backend, bukan hanya perilaku UI.

Skenario berikut merupakan target pengujian setelah perbaikan yang terkait selesai, bukan hasil pengujian yang sudah lulus.

| ID | Skenario | Hasil yang diharapkan |
| --- | --- | --- |
| INT-01 | ADMIN login dan GET /auth/me. Uji kredensial salah. | Login valid 200; profil/role benar, kredensial salah 401 dan UI tetap pada form. |
| INT-02 | ADMIN membuat dua anggota dan akun anggota. Akun baru login. | Akun terkait member yang benar; wajib ganti password. Daftar akun dapat dibaca ADMIN tanpa password hash. |
| INT-03 | ANGGOTA mengakses route bisnis sebelum ganti password, memasukkan currentPassword yang salah, lalu mengganti password dengan benar. | 401 MUST_CHANGE_PASSWORD, 401 INVALID_CURRENT_PASSWORD tidak menghapus sesi, perubahan valid dan profil terbaru membuka dashboard sesuai role. |
| INT-04 | ADMIN mengambil katalog layanan, membuat kegiatan dengan jadwal valid dan serviceIds, lalu menguji waktu/relasi tidak valid. | Kegiatan tersimpan; input gagal ditolak sesuai kontrak. |
| INT-05 | ADMIN menugaskan ANGGOTA A ke kegiatan. Coba pasangan duplikat dan penugasan jadwal bertumpuk untuk A. | Penugasan baru 201; duplikat 409 ASSIGNMENT_ALREADY_EXISTS, benturan 409 ASSIGNMENT_SCHEDULE_CONFLICT. |
| INT-06 | ANGGOTA A dan B membuka GET /dashboard/me. Uji akses langsung daftar/detail assignment umum dari kedua akun. | Hanya data milik masing-masing tampil; route umum menolak ANGGOTA sesuai kebijakan BE-03 yang disepakati. |
| INT-07 | ADMIN membuat alat, mengalokasikan ke kegiatan, mengirim ulang pasangan event/alat dengan angka berbeda, mencoba jumlah yang melampaui stok pada jadwal tumpang tindih. | POST alokasi 200; jumlah mengganti nilai lama; stok berlebih ditolak dengan 409 EQUIPMENT_STOCK_INSUFFICIENT. |
| INT-08 | ADMIN mencoba mengubah jadwal event yang memiliki assignment/alokasi atau menghapus data dengan relasi aktif. | Perubahan jadwal terkunci ditolak sesuai kontrak. Konflik relasi ditangani tanpa kehilangan data. |
| INT-09 | Uji route data manajemen dan PATCH akun menggunakan role dan target yang tidak sah. | Server menolak akses yang melanggar kebijakan BE-04, termasuk target akun ADMIN melalui alur akun anggota. |
| INT-10 | Cocokkan dashboard kedua role dengan fixture kegiatan, anggota, penugasan, dan alokasi. | Ringkasan hanya memakai metrik P0; upcomingAssignments terbatas pada anggota terautentikasi dan kegiatan yang belum berakhir. activeAssignmentsCount dan activeAssignments hanya menghitung penugasan nonterminal yang jadwalnya berlangsung. |
| INT-11 | Logout, lalu ulangi request dengan token lama. Uji token kedaluwarsa dan akun nonaktif. | Token dicabut ditolak dengan 401 TOKEN_REVOKED; token invalid/kedaluwarsa dan akun nonaktif diperlakukan sesuai kontrak; sesi lama tidak tampil. |

Untuk BE-07, jalankan migrasi sesi lalu uji login dua sesi, perubahan password sendiri, reset, nonaktif/aktif ulang, token kedaluwarsa, dan logout. Token lama harus ditolak, sesi pengubah password sendiri tetap valid.

Untuk BE-06, uji penghapusan anggota berakun, kegiatan dengan EventTask, dan penugasan berhistori: 409, data terkait tetap ada. Uji alokasi kegiatan yang bersinggungan dengan dua kegiatan lain yang tidak berjalan bersamaan: jumlah yang masih muat pada puncak penggunaan harus diterima. Pertahankan uji paralel assignment dan alokasi sesuai Backend Guide. Verifikasi pagination, bentuk response, nullable, status HTTP, error.code, dan tidak adanya field sensitif. Lakukan pembersihan fixture pada database khusus uji; jangan menghapus data dari lingkungan bersama tanpa koordinasi.

### Data dashboard yang digunakan

- ADMIN: upcomingEventsCount (termasuk kegiatan berjalan), activeAssignmentsCount (nonterminal, startTime <= sekarang < endTime), membersByStatus dan indikasi lowStockEquipment; total penugasan dari pagination.total daftar ADMIN. Metrik aktif telah terverifikasi melalui BE-05.
- ANGGOTA: upcomingAssignments dan subset activeAssignments dari /dashboard/me. Gunakan nama dan waktu event; eventTask dapat null. Jangan mengakses detail assignment global untuk mengambil tugas pribadi.
- Jangan menampilkan tombol konfirmasi, perubahan progres atau indikator notifikasi sebagai fitur yang telah berfungsi.

## 7. Pencatatan dan troubleshooting

Gunakan template ringkas berikut saat menemukan ketidaksesuaian atau saat mengajukan PR integrasi:

```markdown
- Modul dan commit yang diuji:
- Mode data: mock / API nyata
- Environment: lokal / database uji
- Role dan skenario:
- Method + path:
- Expected status, response atau error.code:
- Actual status, response atau error.code (rahasia disamarkan):
- Hasil: lulus / gagal / belum diuji
- Tindak lanjut atau referensi issue:
```

| Gejala | Pemeriksaan awal |
| --- | --- |
| Backend tidak dapat dihubungi | Port, server berjalan, base URL dan /health. |
| Error CORS / network | Periksa origin dan tab Network browser, konfigurasi CORS, serta koneksi server. |
| 404 route | Cek prefix /api yang terduplikasi, method, path, dan ID. |
| 401 / 403 | Cek token, error.code, mustChangePassword, role dan status akun; jangan bypass middleware. |
| 500 daftar akun | Periksa log backend dan uji regresi BE-02; catat regresi jika ditemukan. |
| Data UI tidak sesuai database | Cek mode mock/API, cache, sumber ID, pagination, dan respons aktual. |

Jika kontrak berubah, backend dan frontend menyepakati bentuk baru, perbarui OpenAPI serta API Status, dan sinkronkan tipe, fixture, serta pengujian. Jelaskan perubahan pada PR; hindari mengirim token, password, atau kredensial database di issue maupun screenshot.

## 8. Checklist kesiapan integrasi P0

- [ ] Backend dan frontend berjalan dengan konfigurasi lokal yang benar.
- [ ] Operasi yang digunakan telah menjalani verifikasi runtime sesuai API Status.
- [ ] Tipe data, method, path, envelope, error, pagination, dan waktu sesuai OpenAPI.
- [ ] Sesi kedua role, wajib ganti password, logout, dan pembatasan akses langsung teruji.
- [ ] ADMIN dapat mengelola anggota, akun, kegiatan, penugasan, master peralatan dan alokasi.
- [ ] ANGGOTA hanya melihat penugasan pribadinya pada alur P0.
- [ ] Duplikasi, konflik jadwal, kekurangan stok, dan konflik relasi ditangani.
- [ ] Loading, empty, error, konfirmasi hapus, refresh data dan tampilan mobile diuji.
- [ ] Mock tidak aktif pada alur integrasi final; tidak ada ID/token simulasi atau rahasia dalam build.
- [ ] Hasil pengujian dan gap yang tersisa dicatat; perubahan kontrak disetujui kedua pengembang.

Panduan ini tidak mengubah kode, menambahkan endpoint, atau menyatakan hasil pengujian runtime telah lulus.
