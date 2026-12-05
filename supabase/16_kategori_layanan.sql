-- ======================================================================
-- FILE: 16_kategori_layanan.sql
-- DESKRIPSI: Menambah kolom JENIS (kategori) dan URUTAN pada tabel layanans,
--            supaya pilihan layanan bisa tampil berkelompok, contoh:
--              REHABILITASI SOSIAL
--                 - Sub layanan 1
--                 - Sub layanan 2
-- Aman dijalankan berulang (pakai "if not exists"). Tidak menghapus data apa pun.
-- Jalankan di Supabase > SQL Editor > Run.
-- ======================================================================

-- Kolom jenis layanan (judul kelompok). Boleh kosong: layanan tanpa jenis tampil di daftar biasa.
alter table public.layanans add column if not exists kategori text;

-- Kolom urutan tampil di dalam satu jenis (angka kecil tampil lebih dulu)
alter table public.layanans add column if not exists urutan integer not null default 0;
