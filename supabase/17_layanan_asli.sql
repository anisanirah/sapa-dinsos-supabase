-- ======================================================================
-- FILE: supabase/17_layanan_asli.sql
-- DESKRIPSI: Persiapan uji coba di Dinsos (Senin, 7 Desember 2026).
--   1. MENGHAPUS SEMUA DATA ANTREAN LATIHAN (antrean percobaan sebelum uji coba)
--      beserta catatan riwayat perubahannya, supaya rekap hari Senin bersih.
--   2. MENGGANTI daftar jenis layanan dengan daftar resmi dari Dinsos:
--        PENGUSULAN PBI JK : Pengusulan PBI Jamkesda, Re Aktivasi PBI APBN
--        DTSEN             : Pengecekan Desil, Penerbitan Suket DTSEN
--        KONSULTASI BANSOS : Konsultasi Bansos
--   Akun pengguna (pengunjung & petugas) TIDAK disentuh.
--
-- PENGAMAN: file ini MENOLAK berjalan jika sudah ada antrean tanggal 7 Desember 2026
-- atau sesudahnya (data asli), jadi data uji coba tidak akan ikut terhapus.
-- Persyaratan tiap layanan masih CONTOH umum: sesuaikan dengan ketentuan resmi Dinsos.
-- Catatan: di file SQL, komentar ditulis dengan "--" (setara "//" di JavaScript).
-- ======================================================================

do $$
declare
  v_hapus integer;
begin
  -- PENGAMAN: hentikan jika sudah ada antrean asli (mulai hari uji coba)
  if exists (select 1 from public.antreans where tanggal >= date '2026-12-07') then
    raise exception 'Dibatalkan: sudah ada antrean tanggal 7 Desember 2026 atau sesudahnya (data asli). Tidak ada yang dihapus.';
  end if;

  -- 1. Hapus semua antrean latihan
  delete from public.antreans;
  get diagnostics v_hapus = row_count;
  raise notice 'Antrean latihan dihapus: % data.', v_hapus;

  -- 2. Hapus jenis layanan lama yang tidak dipakai lagi
  delete from public.layanans
   where nama_layanan not in ('Pengusulan PBI Jamkesda', 'Re Aktivasi PBI APBN',
                              'Pengecekan Desil', 'Penerbitan Suket DTSEN', 'Konsultasi Bansos');

  -- 3. Masukkan jenis layanan resmi (kategori = judul kelompok, urutan = urutan tampil)
  insert into public.layanans (nama_layanan, kode, kategori, urutan, deskripsi, persyaratan) values
    ('Pengusulan PBI Jamkesda', 'PBI-JAMKESDA', 'Pengusulan PBI JK', 1,
     'Pengusulan peserta Penerima Bantuan Iuran (PBI) Jaminan Kesehatan Daerah.',
     E'Fotokopi Kartu Tanda Penduduk (KTP)\nFotokopi Kartu Keluarga (KK)\nSurat Keterangan Tidak Mampu (SKTM) dari Desa/Kelurahan'),
    ('Re Aktivasi PBI APBN', 'PBI-APBN', 'Pengusulan PBI JK', 2,
     'Pengaktifan kembali kepesertaan PBI Jaminan Kesehatan yang dibiayai APBN.',
     E'Fotokopi Kartu Tanda Penduduk (KTP)\nFotokopi Kartu Keluarga (KK)\nFotokopi kartu BPJS Kesehatan/KIS\nSurat keterangan sakit/rujukan (jika ada)'),
    ('Pengecekan Desil', 'DESIL', 'DTSEN', 1,
     'Pengecekan peringkat kesejahteraan (desil) dalam Data Tunggal Sosial dan Ekonomi Nasional (DTSEN).',
     E'Kartu Tanda Penduduk (KTP)\nKartu Keluarga (KK)'),
    ('Penerbitan Suket DTSEN', 'SUKET-DTSEN', 'DTSEN', 2,
     'Penerbitan surat keterangan terdaftar dalam Data Tunggal Sosial dan Ekonomi Nasional (DTSEN).',
     E'Fotokopi Kartu Tanda Penduduk (KTP)\nFotokopi Kartu Keluarga (KK)\nSurat pengantar dari Desa/Kelurahan (jika diperlukan)'),
    ('Konsultasi Bansos', 'KONSUL-BANSOS', 'Konsultasi Bansos', 1,
     'Konsultasi seputar program bantuan sosial (bansos).',
     E'Kartu Tanda Penduduk (KTP)\nKartu Keluarga (KK)')
  on conflict (nama_layanan) do update
    set kode = excluded.kode, kategori = excluded.kategori, urutan = excluded.urutan,
        deskripsi = excluded.deskripsi, persyaratan = excluded.persyaratan;

  -- 4. Kosongkan catatan riwayat perubahan (isinya hanya kegiatan latihan)
  delete from public.riwayat_perubahan;

  raise notice 'Selesai: data latihan bersih dan 5 jenis layanan resmi siap dipakai.';
end;
$$;

-- Tampilkan hasil di tab "Results" untuk dicek
select kategori as jenis, nama_layanan as sub_layanan, kode
  from public.layanans
 order by kategori, urutan;
