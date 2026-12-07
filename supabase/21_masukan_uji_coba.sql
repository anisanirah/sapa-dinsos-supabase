-- ======================================================================
-- FILE: supabase/21_masukan_uji_coba.sql
-- DESKRIPSI: Perubahan sesuai MASUKAN UJI COBA di Dinsos (Senin, 7 Desember 2026):
--   1. Jenis layanan TAMBAHAN + PERSYARATAN RESMI dari Teh Yosi:
--        - Penerbitan Surat Rekomendasi JPKM
--        - Disposisi Bidang (KHUSUS PETUGAS: dipilih petugas pelayanan setelah konsultasi,
--          tidak muncul di pilihan pengunjung / meja pendaftaran)
--   2. Kolom LOKET di akun petugas pelayanan: setiap akun otomatis memakai loketnya sendiri,
--      dan NAMA PETUGAS tampil di kartu loket pada layar TV (permintaan Kabid).
--   3. Layar TV menampilkan loket sebanyak loket yang dipakai (sekarang 5 loket).
--
-- Aman dijalankan berulang. TIDAK menghapus data antrean.
-- Daftar petugas per loket ada di BAGIAN 2 (bisa diubah sebelum Run bila ada pergantian).
-- Catatan: di file SQL, komentar ditulis dengan "--" (setara "//" di JavaScript).
-- ======================================================================

-- ----------------------------------------------------------------------
-- BAGIAN 1. JENIS LAYANAN
-- ----------------------------------------------------------------------

-- Kolom penanda layanan yang hanya boleh dipilih petugas pelayanan (bukan pengunjung)
alter table public.layanans add column if not exists khusus_petugas boolean not null default false;

-- Tambah / perbarui layanan beserta persyaratan resmi (satu syarat per baris)
insert into public.layanans (nama_layanan, kode, kategori, urutan, deskripsi, persyaratan, khusus_petugas) values
  ('Pengusulan PBI Jamkesda', 'PBI-JAMKESDA', 'Pengusulan PBI JK', 1,
   'Pengusulan peserta Penerima Bantuan Iuran (PBI) Jaminan Kesehatan Daerah.',
   E'Kartu Keluarga (KK)\nKartu Tanda Penduduk (KTP)\nSurat Keterangan Tidak Mampu (SKTM)\nSurat Rujukan / Surat Kontrol / Surat Keterangan Kehamilan\nBuku KIA (bagi ibu hamil)', false),
  ('Re Aktivasi PBI APBN', 'PBI-APBN', 'Pengusulan PBI JK', 2,
   'Pengaktifan kembali kepesertaan PBI Jaminan Kesehatan yang dibiayai APBN.',
   E'Kartu Keluarga (KK)\nKartu Tanda Penduduk (KTP)\nSurat Keterangan Tidak Mampu (SKTM)\nSurat Rujukan / Surat Kontrol / Surat Keterangan Kehamilan\nBuku KIA (bagi ibu hamil)', false),
  ('Pengecekan Desil', 'DESIL', 'DTSEN', 1,
   'Pengecekan peringkat kesejahteraan (desil) dalam Data Tunggal Sosial dan Ekonomi Nasional (DTSEN).',
   E'Kartu Keluarga (KK)\nKartu Tanda Penduduk (KTP)\nSurat Keterangan Tidak Mampu (SKTM)', false),
  ('Penerbitan Suket DTSEN', 'SUKET-DTSEN', 'DTSEN', 2,
   'Penerbitan surat keterangan terdaftar dalam Data Tunggal Sosial dan Ekonomi Nasional (DTSEN).',
   E'Kartu Keluarga (KK)\nKartu Tanda Penduduk (KTP)\nSurat Keterangan Tidak Mampu (SKTM)', false),
  ('Konsultasi Bansos', 'KONSUL-BANSOS', 'Konsultasi Bansos', 1,
   'Konsultasi seputar program bantuan sosial (bansos).',
   E'Kartu Keluarga (KK) atau Kartu Tanda Penduduk (KTP)', false),
  ('Penerbitan Surat Rekomendasi JPKM', 'REKOM-JPKM', 'Penerbitan Surat Rekomendasi JPKM', 1,
   'Penerbitan surat rekomendasi Jaminan Pemeliharaan Kesehatan Masyarakat (JPKM).',
   E'Kartu Keluarga (KK)\nKartu Tanda Penduduk (KTP)\nSurat Keterangan Tidak Mampu (SKTM)\nSurat Rujukan dari Faskes 1', false),
  ('Disposisi Bidang', 'DISPOSISI', 'Disposisi Bidang', 1,
   'Pengunjung diarahkan (didisposisikan) ke bidang lain setelah konsultasi.',
   null, true)
on conflict (nama_layanan) do update
  set kode = excluded.kode, kategori = excluded.kategori, urutan = excluded.urutan,
      deskripsi = excluded.deskripsi, persyaratan = excluded.persyaratan,
      khusus_petugas = excluded.khusus_petugas;

-- ----------------------------------------------------------------------
-- BAGIAN 2. LOKET & NAMA PETUGAS PELAYANAN
-- ----------------------------------------------------------------------

-- Kolom nomor loket pada akun (hanya untuk petugas pelayanan, 1–9)
alter table public.profiles add column if not exists loket smallint;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_loket_valid') then
    alter table public.profiles
      add constraint profiles_loket_valid check (loket is null or loket between 1 and 9);
  end if;
end $$;

-- Daftar petugas per loket dari Teh Yosi (email akun -> nama tampil -> loket).
-- Akun pelayanan5 dibuat dengan file 22_akun_loket5.sql (jika belum ada, dilewati).
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('pelayanan1@dinsos.test', 'Iik',   1),
      ('pelayanan2@dinsos.test', 'Yosi',  2),
      ('pelayanan3@dinsos.test', 'Sarah', 3),
      ('pelayanan4@dinsos.test', 'Deri',  4),
      ('pelayanan5@dinsos.test', 'Ana',   5)
    ) as t(email, nama, loket)
  loop
    update public.profiles p
       set nama = r.nama, loket = r.loket
      from auth.users u
     where u.id = p.id and u.email = r.email and p.role = 'petugas_pelayanan';
    if not found then
      raise notice 'Akun % belum ada (dilewati).', r.email;
    end if;
  end loop;
end $$;

-- ----------------------------------------------------------------------
-- BAGIAN 3. DATA AKUN YANG LOGIN (ditambah "loket")
-- Isi sama dengan versi di 11_login_nip.sql, hanya ditambah 'loket'.
-- ----------------------------------------------------------------------
create or replace function public.data_saya()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := public._peran();
  v     jsonb;
begin
  select jsonb_build_object(
           'id', u.id,
           'name', p.nama,
           'email', u.email,
           -- NULL = email belum diverifikasi
           'email_verified_at', u.email_confirmed_at,
           'is_active', p.is_active,
           'profile', jsonb_build_object(
             'user_id', p.id, 'nama', p.nama, 'alamat', p.alamat,
             'no_telp', p.no_telp, 'role', p.role,
             -- Lokasi foto profil di bucket "foto-profil" (NULL = belum ada foto)
             'foto_path', p.foto_path,
             -- NIP pegawai (NULL jika akun tanpa NIP)
             'nip', p.nip,
             -- Nomor loket petugas pelayanan (NULL = belum ditentukan)
             'loket', p.loket))
    into v
    from auth.users u
    join public.profiles p on p.id = u.id
   where u.id = v_uid;
  return v;
end;
$$;

-- ----------------------------------------------------------------------
-- BAGIAN 4. LAYAR TV: jumlah loket mengikuti akun + nama petugas per loket
-- (versi baru dari fungsi di 08_layar_antrean.sql)
-- ----------------------------------------------------------------------
create or replace function public.layar_antrean()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with hari_ini as (
    -- Semua antrean hari ini beserta nama layanannya (tanpa data pribadi pengunjung)
    select a.id, a.nomor_antrean, a.status, a.loket, a.waktu_umumkan, l.nama_layanan
      from public.antreans a
      join public.layanans l on l.id = a.layanan_id
     where a.tanggal = public._hari_ini()
  ),
  petugas as (
    -- Petugas pelayanan aktif yang sudah punya nomor loket
    select loket, min(nama) as nama
      from public.profiles
     where role = 'petugas_pelayanan' and is_active and loket is not null
     group by loket
  )
  select jsonb_build_object(
    'tanggal', public._hari_ini(),
    'waktu_server', now(),

    -- Loket 1..N (N = nomor loket terbesar yang dipakai petugas, minimal 4)
    'loket', (
      select jsonb_agg(jsonb_build_object(
               'loket', n,
               'petugas', pt.nama,
               'nomor', x.nomor_antrean,
               'status', x.status,
               'layanan', x.nama_layanan) order by n)
        from generate_series(1, greatest(4, coalesce((select max(loket) from petugas), 0))) as n
        left join petugas pt on pt.loket = n
        left join lateral (
          select h.* from hari_ini h
           where h.loket = n and h.status in ('dipanggil', 'dilayani')
           order by h.waktu_umumkan desc nulls last
           limit 1
        ) x on true
    ),

    -- Panggilan terakhir (dipakai layar untuk menampilkan & mengumumkan)
    'panggilan', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id,
               'nomor', p.nomor_antrean,
               'loket', p.loket,
               'layanan', p.nama_layanan,
               'status', p.status,
               'waktu', p.waktu_umumkan) order by p.waktu_umumkan desc)
        from (
          select * from hari_ini
           where waktu_umumkan is not null
           order by waktu_umumkan desc
           limit 6
        ) p
    ), '[]'::jsonb),

    -- Ringkasan jumlah
    'menunggu', (select count(*) from hari_ini where status = 'terverifikasi'),
    'selesai',  (select count(*) from hari_ini where status = 'selesai')
  );
$$;

-- Boleh dibuka siapa saja (layar TV tidak perlu login)
revoke all on function public.layar_antrean() from public;
grant execute on function public.layar_antrean() to anon, authenticated;

-- Tampilkan hasil di tab "Results" untuk dicek
select l.loket, l.nama as petugas, u.email
  from public.profiles l
  join auth.users u on u.id = l.id
 where l.role = 'petugas_pelayanan'
 order by l.loket nulls last, u.email;
