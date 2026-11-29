-- ======================================================================
-- FILE: supabase/09_hasil_layanan.sql
-- DESKRIPSI: Fitur HASIL PEMERIKSAAN BERKAS (masukan Bu Yosi, Dinsos).
--   Petugas pelayanan memeriksa berkas persyaratan pengunjung di loket, lalu
--   menutup pelayanan dengan salah satu hasil:
--     - DITERIMA : berkas lengkap, usulan diproses
--     - DITOLAK  : syarat belum lengkap, usulan tidak diproses
--                  (petugas mencentang syarat yang kurang dan/atau menulis catatan)
--   1. Kolom baru di tabel antreans: hasil, syarat_kurang, catatan_hasil
--   2. Fungsi selesai_layani() diperbarui: menerima hasil pemeriksaan
--   3. Fungsi rekap_layanan() diperbarui: menghitung diterima & ditolak
-- Status antrean tetap "selesai" untuk keduanya, jadi aturan status lama tidak berubah.
-- Antrean "selesai" sebelum fitur ini (hasil kosong) dihitung sebagai DITERIMA.
-- Catatan: di file SQL, komentar ditulis dengan "--" (setara "//" di JavaScript).
-- Cara pakai: jalankan KESEMBILAN, setelah 08_layar_antrean.sql.
-- Aman dijalankan berulang kali.
-- ======================================================================

-- ----------------------------------------------------------------------
-- 1. KOLOM BARU
-- ----------------------------------------------------------------------
-- hasil         : 'diterima' atau 'ditolak' (kosong jika belum selesai)
-- syarat_kurang : daftar syarat yang belum dibawa/belum lengkap
-- catatan_hasil : catatan petugas untuk pengunjung (misal "bawa KK asli")
alter table public.antreans add column if not exists hasil text;
alter table public.antreans add column if not exists syarat_kurang text[];
alter table public.antreans add column if not exists catatan_hasil text;

-- Nilai hasil hanya boleh 'diterima' / 'ditolak' (atau kosong)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'antreans_hasil_valid') then
    alter table public.antreans
      add constraint antreans_hasil_valid check (hasil is null or hasil in ('diterima', 'ditolak'));
  end if;
end $$;

-- ----------------------------------------------------------------------
-- 2. FUNGSI selesai_layani (versi baru)
-- PUT /api/antreans/{id}/selesai -> DILAYANI -> SELESAI + hasil pemeriksaan berkas
--   p_hasil         : 'diterima' (bawaan) atau 'ditolak'
--   p_syarat_kurang : syarat yang kurang (wajib diisi salah satu dengan catatan jika ditolak)
--   p_catatan       : catatan petugas (maks. 300 huruf)
-- ----------------------------------------------------------------------
-- Hapus versi lama (hanya p_id) agar tidak ada dua fungsi bernama sama
drop function if exists public.selesai_layani(bigint);

create or replace function public.selesai_layani(
  p_id bigint,
  p_hasil text default 'diterima',
  p_syarat_kurang text[] default null,
  p_catatan text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := public._peran(array['petugas_pelayanan']);
  a         public.antreans := public._cari_antrean(p_id);
  v_hasil   text := lower(btrim(coalesce(p_hasil, 'diterima')));
  -- Rapikan catatan: buang spasi berlebih, kosong -> null
  v_catatan text := nullif(regexp_replace(btrim(coalesce(p_catatan, '')), '\s+', ' ', 'g'), '');
  -- Rapikan daftar syarat: buang yang kosong & yang dobel
  v_syarat  text[];
begin
  select array_agg(distinct s order by s) into v_syarat
    from (select btrim(x) as s from unnest(coalesce(p_syarat_kurang, '{}'::text[])) x) t
   where s <> '';

  -- Hanya petugas yang mengambil antrean ini
  if a.dilayani_oleh is distinct from v_uid then
    perform public._galat('Antrean ini bukan antrean yang Anda ambil.', 'tidak_berhak');
  end if;

  -- Hanya antrean yang sedang dilayani yang bisa diselesaikan
  if not public._boleh_pindah(a.status, 'selesai') then
    perform public._galat(format('Status antrean saat ini (%s) tidak bisa diselesaikan.', a.status), 'status_tidak_sesuai');
  end if;

  -- Validasi hasil pemeriksaan
  if v_hasil not in ('diterima', 'ditolak') then
    perform public._galat('Hasil pemeriksaan harus "diterima" atau "ditolak".', 'validasi');
  end if;
  if v_hasil = 'ditolak' and coalesce(array_length(v_syarat, 1), 0) = 0 and v_catatan is null then
    perform public._galat('Pilih syarat yang belum lengkap atau tulis catatan untuk pengunjung.', 'validasi');
  end if;
  if length(coalesce(v_catatan, '')) > 300 then
    perform public._galat('Catatan terlalu panjang (maksimal 300 huruf).', 'validasi');
  end if;
  if coalesce(array_length(v_syarat, 1), 0) > 20 then
    perform public._galat('Daftar syarat terlalu banyak.', 'validasi');
  end if;

  -- Berkas lengkap: syarat kurang dikosongkan (catatan tetap boleh)
  if v_hasil = 'diterima' then
    v_syarat := null;
  end if;

  -- ATOMIK: hanya jika status & pemilik masih sama seperti tadi
  update public.antreans
     set status        = 'selesai',
         waktu_selesai = now(),
         hasil         = v_hasil,
         syarat_kurang = v_syarat,
         catatan_hasil = v_catatan
   where id = a.id
     and status = a.status
     and dilayani_oleh = v_uid
  returning * into a;

  if not found then
    perform public._galat('Status antrean baru saja berubah. Muat ulang daftar.', 'status_berubah');
  end if;

  return jsonb_build_object(
    'message', case when v_hasil = 'diterima'
                    then format('Antrean %s selesai. Berkas lengkap, usulan DITERIMA.', a.nomor_antrean)
                    else format('Antrean %s selesai. Usulan DITOLAK karena syarat belum lengkap.', a.nomor_antrean) end,
    'antrean', public._antrean_json(a, false));
end;
$$;

-- Hanya pengguna yang sudah login boleh menjalankan (peran diperiksa di dalam fungsi)
revoke execute on function public.selesai_layani(bigint, text, text[], text) from public, anon;
grant execute on function public.selesai_layani(bigint, text, text[], text) to authenticated;

-- ----------------------------------------------------------------------
-- 3. FUNGSI rekap_layanan (versi baru: + diterima & ditolak)
-- Sama seperti di 05_rekap_layanan.sql, ditambah:
--   diterima          = selesai dengan berkas lengkap (atau selesai sebelum fitur ini)
--   ditolak           = selesai tetapi syarat belum lengkap
--   diterima_online / diterima_langsung = cara daftar khusus yang diterima
-- PDF laporan hanya memakai angka DITERIMA (data bersih).
-- ----------------------------------------------------------------------
create or replace function public.rekap_layanan(p_dari date default null, p_sampai date default null)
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
  v_layanan jsonb;
  v_total   jsonb;
begin
  -- Cek login, akun aktif, dan peran
  perform public._peran(array['petugas_pendaftaran', 'petugas_pelayanan']);

  -- Tanggal awal tidak boleh setelah tanggal akhir
  if v_dari > v_sampai then
    perform public._galat('Tanggal awal tidak boleh setelah tanggal akhir.', 'validasi');
  end if;

  -- Batasi rentang maksimal 1 tahun agar ringan
  if v_sampai - v_dari > 366 then
    perform public._galat('Rentang rekap maksimal 1 tahun.', 'validasi');
  end if;

  -- Hitung per layanan (urut abjad kode); layanan tanpa permohonan tetap tampil dengan angka 0
  select coalesce(jsonb_agg(baris order by baris->>'kode'), '[]'::jsonb)
    into v_layanan
    from (
      select jsonb_build_object(
               'id',           l.id,
               'kode',         coalesce(l.kode, upper(regexp_replace(l.nama_layanan, '\s+', '-', 'g'))),
               'nama_layanan', l.nama_layanan,
               'total',        count(a.id) filter (where a.status <> 'dibatalkan'),
               'menunggu',     count(a.id) filter (where a.status in ('menunggu', 'terverifikasi')),
               'diproses',     count(a.id) filter (where a.status in ('dipanggil', 'dilayani')),
               'selesai',      count(a.id) filter (where a.status = 'selesai'),
               'diterima',     count(a.id) filter (where a.status = 'selesai' and coalesce(a.hasil, 'diterima') = 'diterima'),
               'ditolak',      count(a.id) filter (where a.status = 'selesai' and a.hasil = 'ditolak'),
               'dibatalkan',   count(a.id) filter (where a.status = 'dibatalkan'),
               'online',       count(a.id) filter (where a.status <> 'dibatalkan' and a.jenis_pendaftaran = 'online'),
               'langsung',     count(a.id) filter (where a.status <> 'dibatalkan' and a.jenis_pendaftaran = 'langsung'),
               'diterima_online',   count(a.id) filter (where a.status = 'selesai' and coalesce(a.hasil, 'diterima') = 'diterima' and a.jenis_pendaftaran = 'online'),
               'diterima_langsung', count(a.id) filter (where a.status = 'selesai' and coalesce(a.hasil, 'diterima') = 'diterima' and a.jenis_pendaftaran = 'langsung')
             ) as baris
        from public.layanans l
        left join public.antreans a
          on a.layanan_id = l.id
         and a.tanggal between v_dari and v_sampai
       group by l.id, l.kode, l.nama_layanan
    ) t;

  -- Jumlah keseluruhan untuk ringkasan di atas kotak-kotak layanan
  select jsonb_build_object(
           'total',      count(*) filter (where status <> 'dibatalkan'),
           'menunggu',   count(*) filter (where status in ('menunggu', 'terverifikasi')),
           'diproses',   count(*) filter (where status in ('dipanggil', 'dilayani')),
           'selesai',    count(*) filter (where status = 'selesai'),
           'diterima',   count(*) filter (where status = 'selesai' and coalesce(hasil, 'diterima') = 'diterima'),
           'ditolak',    count(*) filter (where status = 'selesai' and hasil = 'ditolak'),
           'dibatalkan', count(*) filter (where status = 'dibatalkan'))
    into v_total
    from public.antreans
   where tanggal between v_dari and v_sampai;

  return jsonb_build_object(
    'dari',    v_dari,
    'sampai',  v_sampai,
    'total',   v_total,
    'layanan', v_layanan);
end;
$$;

-- Hanya pengguna yang sudah login boleh menjalankan (peran diperiksa di dalam fungsi)
revoke execute on function public.rekap_layanan(date, date) from public, anon;
grant execute on function public.rekap_layanan(date, date) to authenticated;
