-- ======================================================================
-- FILE: supabase/19_hapus_antrean_coba.sql
-- DESKRIPSI: Menghapus SATU antrean percobaan yang terlanjur dibuat pagi ini
--   (sebelum ada pengunjung asli), supaya pengunjung pertama tetap mendapat nomor 001.
-- PENGAMAN: hanya berjalan jika antrean hari ini baru ADA SATU.
--   Jika sudah ada pengunjung asli (2 antrean atau lebih), TIDAK ADA yang dihapus.
-- Catatan: di file SQL, komentar ditulis dengan "--" (setara "//" di JavaScript).
-- ======================================================================

do $$
declare
  -- Jumlah antrean hari ini
  v_jumlah integer;
begin
  select count(*) into v_jumlah from public.antreans where tanggal = public._hari_ini();

  if v_jumlah = 0 then
    raise exception 'Tidak ada antrean hari ini. Tidak ada yang dihapus.';
  elsif v_jumlah > 1 then
    raise exception 'Sudah ada % antrean hari ini (kemungkinan ada pengunjung asli). Tidak ada yang dihapus. Batalkan saja antrean percobaan lewat tombol Batal.', v_jumlah;
  end if;

  -- Hapus satu-satunya antrean hari ini (antrean percobaan)
  delete from public.antreans where tanggal = public._hari_ini();
  -- Hapus juga catatan riwayatnya
  delete from public.riwayat_perubahan where jenis_data = 'antrean' and waktu > now() - interval '1 day';
  raise notice 'Antrean percobaan dihapus. Pengunjung pertama akan mendapat nomor 001.';
end;
$$;

-- Cek: harus 0
select count(*) as antrean_hari_ini from public.antreans where tanggal = public._hari_ini();
