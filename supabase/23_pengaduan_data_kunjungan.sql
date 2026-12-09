-- ======================================================================
-- FILE: supabase/23_pengaduan_data_kunjungan.sql
-- DESKRIPSI: Persiapan simulasi (masukan 9 Desember 2026):
--   1. Menambah jenis layanan "Pengaduan" (masukan Teh Yosi). Layanan ini TIDAK dikhususkan
--      ke loket tertentu, jadi boleh dilayani di loket mana pun (fleksibel).
--   2. Merapikan akun petugas pendaftaran agar tampil profesional saat simulasi:
--      nama diganti "Petugas Pendaftaran" dan foto profil dikosongkan.
--   3. Fungsi data_kunjungan: daftar SEMUA pengunjung pada rentang tanggal
--      (nama, nomor HP, kecamatan, desa/kelurahan, layanan, status, diterima/ditolak, petugas)
--      beserta rekap jumlah yang dilayani SETIAP petugas pelayanan.
--      Dipakai halaman "Data Kunjungan" (bisa diunduh Excel dan PDF).
-- Catatan: di file SQL, komentar ditulis dengan "--" (setara "//" di JavaScript).
-- Cara pakai: jalankan KEDUA PULUH TIGA, setelah 22_akun_loket5.sql.
-- Aman dijalankan berulang kali.
-- ======================================================================

-- ----------------------------------------------------------------------
-- 1. Layanan Pengaduan (boleh dipilih pengunjung maupun petugas)
-- ----------------------------------------------------------------------
insert into public.layanans (kode, nama_layanan, kategori, urutan, deskripsi, persyaratan, khusus_petugas)
values (
  'PENGADUAN',
  'Pengaduan',
  'Pengaduan',
  1,
  'Penyampaian pengaduan masyarakat terkait pelayanan dan program sosial Dinas Sosial.',
  'Kartu Tanda Penduduk (KTP) atau Kartu Keluarga (KK)',
  false
)
on conflict (kode) do update
   set nama_layanan   = excluded.nama_layanan,
       kategori       = excluded.kategori,
       deskripsi      = excluded.deskripsi,
       khusus_petugas = false;

-- ----------------------------------------------------------------------
-- 2. Akun petugas pendaftaran: nama umum + tanpa foto pribadi
-- ----------------------------------------------------------------------
update public.profiles
   set nama = 'Petugas Pendaftaran',
       foto_path = null
 where role = 'petugas_pendaftaran';

-- ----------------------------------------------------------------------
-- 3. Fungsi data_kunjungan (hanya untuk petugas)
-- ----------------------------------------------------------------------
create or replace function public.data_kunjungan(p_dari date default null, p_sampai date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  -- Kosong = hari ini (jam WIB)
  v_dari    date := coalesce(p_dari, public._hari_ini());
  v_sampai  date := coalesce(p_sampai, p_dari, public._hari_ini());
  v_data    jsonb;
  v_petugas jsonb;
begin
  -- Hanya petugas (pendaftaran & pelayanan) yang boleh melihat data pengunjung
  perform public._peran(array['petugas_pendaftaran', 'petugas_pelayanan']);

  -- Tanggal awal tidak boleh setelah tanggal akhir
  if v_dari > v_sampai then
    perform public._galat('Tanggal awal tidak boleh setelah tanggal akhir.', 'validasi');
  end if;

  -- Batasi rentang maksimal 1 tahun agar ringan
  if v_sampai - v_dari > 366 then
    perform public._galat('Rentang maksimal 1 tahun.', 'validasi');
  end if;

  -- (a) Daftar semua kunjungan, urut tanggal lalu nomor antrean
  select coalesce(jsonb_agg(baris order by (baris->>'tanggal'), (baris->>'nomor_antrean')), '[]'::jsonb)
    into v_data
    from (
      select jsonb_build_object(
               'id',                a.id,
               'tanggal',           a.tanggal,
               'nomor_antrean',     a.nomor_antrean,
               'waktu_daftar',      a.created_at,
               'jenis_pendaftaran', a.jenis_pendaftaran,
               'nama_pengunjung',   a.nama_pengunjung,
               'no_telp',           a.no_telp_pengunjung,
               'kecamatan',         a.kecamatan,
               'desa_kelurahan',    a.desa_kelurahan,
               'keperluan',         a.keperluan,
               'kategori',          l.kategori,
               'nama_layanan',      l.nama_layanan,
               'status',            a.status,
               'hasil',             a.hasil,
               'syarat_kurang',     coalesce(to_jsonb(a.syarat_kurang), '[]'::jsonb),
               'catatan_hasil',     a.catatan_hasil,
               'alasan_batal',      a.alasan_batal,
               'loket',             a.loket,
               'petugas',           p.nama,
               'waktu_dipanggil',   a.waktu_dipanggil,
               'waktu_selesai',     a.waktu_selesai
             ) as baris
        from public.antreans a
        join public.layanans l on l.id = a.layanan_id
        left join public.profiles p on p.id = a.dilayani_oleh
       where a.tanggal between v_dari and v_sampai
    ) t;

  -- (b) Rekap per petugas pelayanan: berapa pengunjung yang ditangani masing-masing
  select coalesce(jsonb_agg(r order by (r->>'ditangani')::int desc, r->>'nama'), '[]'::jsonb)
    into v_petugas
    from (
      select jsonb_build_object(
               'nama',        p.nama,
               'loket',       string_agg(distinct a.loket::text, ', '),
               'ditangani',   count(*),
               'diterima',    count(*) filter (where a.status = 'selesai' and a.hasil = 'diterima'),
               'ditolak',     count(*) filter (where a.status = 'selesai' and a.hasil = 'ditolak'),
               'tidak_hadir', count(*) filter (where a.status = 'dibatalkan'),
               'berjalan',    count(*) filter (where a.status in ('dipanggil', 'dilayani'))
             ) as r
        from public.antreans a
        join public.profiles p on p.id = a.dilayani_oleh
       where a.tanggal between v_dari and v_sampai
       group by p.id, p.nama
    ) t;

  return jsonb_build_object('dari', v_dari, 'sampai', v_sampai, 'data', v_data, 'petugas', v_petugas);
end;
$$;

-- Hanya pengguna yang sudah login boleh menjalankan (peran diperiksa di dalam fungsi)
revoke execute on function public.data_kunjungan(date, date) from public, anon;
grant execute on function public.data_kunjungan(date, date) to authenticated;
