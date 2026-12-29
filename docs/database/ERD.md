# Relasi database SIMDOK

[Beranda database](README.md) · [Kamus data](DATA_DICTIONARY.md)

Setiap garis mewakili satu foreign key. Lingkaran berarti hubungan opsional, garis tegak berarti satu, dan ujung bercabang berarti banyak. Label menunjukkan kolom pada tabel anak.

## Akun dan akses

```mermaid
erDiagram
    members |o..o| users : member_id
    users ||..o{ revoked_tokens : user_id
```

Akun dapat berdiri sendiri, misalnya untuk administrator. Kolom unik `users.member_id` membatasi satu profil anggota ke paling banyak satu akun. Token yang dicabut terkait dengan satu akun.

## Kegiatan, layanan, dan alat

```mermaid
erDiagram
    events ||--o{ event_services : event_id
    services ||--o{ event_services : service_id
    events ||..o{ event_tasks : event_id
    services ||..o{ event_tasks : service_id
    events ||--o{ event_equipment : event_id
    equipment ||--o{ event_equipment : equipment_id
```

Tabel penghubung menyimpan pasangan unik kegiatan dan layanan atau kegiatan dan alat. Jumlah unit yang digunakan dicatat di `event_equipment.quantity`. Tugas memiliki ID sendiri sehingga satu kegiatan dapat memuat beberapa tugas untuk layanan yang sama.

## Penugasan dan perubahan status

```mermaid
erDiagram
    events ||..o{ assignments : event_id
    members ||..o{ assignments : member_id
    event_tasks |o..o{ assignments : event_task_id
    assignments ||..o{ assignment_status_history : assignment_id
    users |o..o{ assignment_status_history : changed_by_user_id
```

Satu anggota hanya boleh mendapat satu penugasan per kegiatan. Relasi tugas bersifat opsional. Saat tugas diisi, kesesuaian kegiatan pada tugas dan penugasan perlu dijaga oleh aplikasi karena kedua foreign key diperiksa secara terpisah.

## Dampak penghapusan

- **Restrict** mencegah penghapusan induk yang masih dirujuk. Contohnya, penugasan yang sudah memiliki riwayat status dilindungi.
- **Cascade** menghapus baris anak terkait jika seluruh operasi diizinkan. Contohnya, menghapus kegiatan dapat menghapus alokasi peralatannya.
- **SetNull** mengosongkan identitas pengubah jika akun pengubah dihapus. Riwayat status tetap tersedia.

Aturan API dapat lebih ketat daripada tindakan foreign key. Gunakan endpoint aplikasi untuk operasi harian agar validasi jadwal dan perlindungan data terkait tetap dijalankan.
