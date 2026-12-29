-- DB-06 | MariaDB | Baca saja. Jalankan pada simdok_dev setelah seed DB-03 dan DB-04.
SELECT DATABASE() AS basis_data, VERSION() AS versi, UTC_TIMESTAMP() AS waktu_utc;

-- Periksa apakah contoh ID dan jendela waktu masih mewakili data lokal.
SELECT COUNT(*) AS total_kegiatan,
       COUNT(CASE WHEN end_time > UTC_TIMESTAMP() THEN 1 END) AS belum_selesai
FROM events;
SELECT status, COUNT(*) AS jumlah FROM assignments WHERE member_id = 1 GROUP BY status;
SELECT COUNT(*) AS alokasi_alat_1 FROM event_equipment WHERE equipment_id = 1;

SELECT 'Q01 - Jadwal anggota' AS skenario;
EXPLAIN
SELECT a.id, a.member_id, a.status, e.name, e.start_time, e.end_time
FROM assignments a JOIN events e ON a.event_id = e.id
WHERE a.member_id = 1
ORDER BY e.start_time ASC, a.id ASC;

SELECT 'Q02 - Kegiatan yang belum selesai' AS skenario;
EXPLAIN
SELECT COUNT(*) FROM events WHERE end_time > UTC_TIMESTAMP();

SELECT 'Q03 - Alokasi alat dalam rentang waktu' AS skenario;
EXPLAIN
SELECT ee.quantity, e.start_time, e.end_time
FROM event_equipment ee JOIN events e ON ee.event_id = e.id
WHERE ee.equipment_id = 1
  AND e.start_time < '2027-01-05 12:00:00'
  AND e.end_time > '2026-12-29 00:00:00';

SELECT 'Q04 - Anggota satu divisi' AS skenario;
EXPLAIN
SELECT id, full_name, division FROM members WHERE division = 'FOTOGRAFI';

SELECT 'Q05 - Penugasan menurut anggota dan status' AS skenario;
EXPLAIN
SELECT id, event_id, member_id, status FROM assignments
WHERE member_id = 1 AND status = 'MENUNGGU_KONFIRMASI';
