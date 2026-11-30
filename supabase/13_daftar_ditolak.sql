-- ======================================================================
-- FILE: supabase/13_daftar_ditolak.sql
-- DESKRIPSI: Fungsi untuk halaman "Usulan Ditolak".
--   Halaman Rekap Layanan hanya menampilkan data bersih (tanpa usulan ditolak).
--   Usulan yang ditolak karena syarat belum lengkap dilihat di halaman tersendiri,
--   lengkap dengan syarat yang kurang, catatan, dan nama petugas yang memeriksa.
-- Catatan: di file SQL, komentar ditulis dengan "--" (setara "//" di JavaScript).
-- Cara pakai: jalankan KETIGA BELAS, setelah 12_akun_pegawai_nip.sql.
-- Aman dijalankan berulang kali. Hanya MEMBACA data.
-- ======================================================================

create or replace function public.daftar_ditolak(p_dari date default null, p_sampai date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  -- Kosong = hari ini (jam WIB)
  v_dari   date := coalesce(p_dari, public._hari_ini());
  v_sampai date := coalesce(p_sampai, p_dari, public._hari_ini());
  v_hasil  jsonb;
begin
  -- Hanya petugas (pendaftaran & pelayanan) yang boleh melihat
  perform public._peran(array['petugas_pendaftaran', 'petugas_pelayanan']);

  -- Tanggal awal tidak boleh setelah tanggal akhir
  if v_dari > v_sampai then
    perform public._galat('Tanggal awal tidak boleh setelah tanggal akhir.', 'validasi');
  end if;

  -- Batasi rentang maksimal 1 tahun agar ringan
  if v_sampai - v_dari > 366 then
    perform public._galat('Rentang maksimal 1 tahun.', 'validasi');
  end if;

  -- Daftar usulan ditolak, terbaru di atas
  select coalesce(jsonb_agg(baris order by baris->>'waktu_selesai' desc), '[]'::jsonb)
    into v_hasil
    from (
      select jsonb_build_object(
               'id',              a.id,
               'tanggal',         a.tanggal,
               'nomor_antrean',   a.nomor_antrean,
               'nama_pengunjung', a.nama_pengunjung,
               'desa_kelurahan',  a.desa_kelurahan,
               'kecamatan',       a.kecamatan,
               'jenis_pendaftaran', a.jenis_pendaftaran,
               'kode_layanan',    l.kode,
               'nama_layanan',    l.nama_layanan,
               'syarat_kurang',   coalesce(to_jsonb(a.syarat_kurang), '[]'::jsonb),
               'catatan_hasil',   a.catatan_hasil,
               'loket',           a.loket,
               'petugas',         p.nama,
               'waktu_selesai',   a.waktu_selesai
             ) as baris
        from public.antreans a
        join public.layanans l on l.id = a.layanan_id
        left join public.profiles p on p.id = a.dilayani_oleh
       where a.status = 'selesai'
         and a.hasil = 'ditolak'
         and a.tanggal between v_dari and v_sampai
    ) t;

  return jsonb_build_object('dari', v_dari, 'sampai', v_sampai, 'data', v_hasil);
end;
$$;

-- Hanya pengguna yang sudah login boleh menjalankan (peran diperiksa di dalam fungsi)
revoke execute on function public.daftar_ditolak(date, date) from public, anon;
grant execute on function public.daftar_ditolak(date, date) to authenticated;
