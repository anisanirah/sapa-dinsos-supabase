-- ======================================================================
-- FILE: supabase/20_hapus_latihan_hari_ini.sql
-- DESKRIPSI: Menghapus SEMUA antrean LATIHAN yang dibuat HARI INI SEBELUM JAM BATAS
--   (bawaan: jam 13.00 WIB), supaya saat pelayanan sungguhan dimulai,
--   pengunjung pertama mendapat nomor 001 dan rekap hari ini bersih.
--
-- PENGAMAN: antrean yang dibuat SETELAH jam batas (pengunjung asli) TIDAK disentuh.
--   Jika pelayanan sungguhan dimulai lebih awal (misal 12.30), ubah jam batas di bawah
--   (baris v_batas) SEBELUM menekan Run.
-- Waktu terbaik menjalankan: setelah selesai latihan, SEBELUM pengunjung asli pertama didaftarkan.
-- Catatan: di file SQL, komentar ditulis dengan "--" (setara "//" di JavaScript).
-- ======================================================================

do $$
declare
  -- JAM BATAS (WIB): antrean yang dibuat sebelum jam ini dianggap LATIHAN
  v_batas  time := '13:00';
  -- Jam batas hari ini dalam bentuk tanggal+jam lengkap (zona Asia/Jakarta)
  v_waktu  timestamptz := (public._hari_ini() + v_batas) at time zone 'Asia/Jakarta';
  v_hapus  integer;
  v_sisa   integer;
begin
  -- Hapus antrean latihan hari ini (dibuat sebelum jam batas)
  delete from public.antreans
   where tanggal = public._hari_ini()
     and created_at < v_waktu;
  get diagnostics v_hapus = row_count;

  -- Hapus catatan riwayat kegiatan latihan hari ini (sebelum jam batas)
  delete from public.riwayat_perubahan
   where jenis_data = 'antrean'
     and waktu >= (public._hari_ini()::timestamp at time zone 'Asia/Jakarta')
     and waktu < v_waktu;

  select count(*) into v_sisa from public.antreans where tanggal = public._hari_ini();
  raise notice 'Antrean latihan dihapus: %. Antrean asli (setelah jam %) tetap aman: %.', v_hapus, v_batas, v_sisa;
end;
$$;

-- Cek hasil: jumlah antrean hari ini yang tersisa (0 = bersih, pengunjung pertama dapat 001)
select count(*) as antrean_hari_ini from public.antreans where tanggal = public._hari_ini();
