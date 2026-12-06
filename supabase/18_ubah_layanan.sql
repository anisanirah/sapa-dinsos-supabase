-- ======================================================================
-- FILE: supabase/18_ubah_layanan.sql
-- DESKRIPSI: Fungsi agar PETUGAS PELAYANAN bisa MENGUBAH JENIS LAYANAN antrean
--   yang sedang ia pegang (status Dipanggil / Dilayani).
--   Contoh: pengunjung daftar "Konsultasi Bansos", setelah dikonsultasikan ternyata
--   yang dibutuhkan "Re Aktivasi PBI APBN" -> petugas mengganti jenis layanannya
--   supaya rekap layanan tercatat benar.
-- Perubahan otomatis tercatat di tabel riwayat_perubahan (trigger dari file 14).
-- Catatan: di file SQL, komentar ditulis dengan "--" (setara "//" di JavaScript).
-- ======================================================================

-- PUT /api/antreans/{id}/layanan -> supabase.rpc('ubah_layanan_antrean', ...)
create or replace function public.ubah_layanan_antrean(p_id bigint, p_layanan_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  -- Hanya petugas pelayanan yang boleh
  v_uid  uuid := public._peran(array['petugas_pelayanan']);
  a      public.antreans := public._cari_antrean(p_id);
  v_nama text;
begin
  -- Hanya antrean hari ini yang sedang dipegang petugas ini
  if a.tanggal <> public._hari_ini()
     or a.dilayani_oleh is distinct from v_uid
     or a.status not in ('dipanggil', 'dilayani') then
    perform public._galat('Antrean ini tidak sedang Anda layani.', 'bukan_milik_saya');
  end if;

  -- Jenis layanan tujuan harus ada
  select nama_layanan into v_nama from public.layanans where id = p_layanan_id;
  if v_nama is null then
    perform public._galat('Jenis layanan tidak ditemukan.', 'layanan_tidak_ada');
  end if;

  -- Simpan jenis layanan yang baru
  update public.antreans
     set layanan_id = p_layanan_id
   where id = a.id;

  return jsonb_build_object('message', format('Jenis layanan diubah menjadi %s.', v_nama));
end;
$$;

revoke all on function public.ubah_layanan_antrean(bigint, bigint) from public, anon;
grant execute on function public.ubah_layanan_antrean(bigint, bigint) to authenticated;

-- Pemberitahuan di tab "Results"
do $$ begin raise notice 'Petugas pelayanan sekarang bisa mengubah jenis layanan.'; end $$;
