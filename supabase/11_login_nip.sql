-- ======================================================================
-- FILE: supabase/11_login_nip.sql
-- DESKRIPSI: LOGIN DENGAN NIP untuk pegawai (khusus petugas pelayanan).
--   Petugas pendaftaran tetap seperti sekarang (email / nomor HP).
--   1. Kolom baru profiles.nip (18 angka, tidak boleh dobel)
--   2. Fungsi email_untuk_login_nip(): mencari akun dari NIP + memeriksa kata sandi
--      (sama seperti login nomor HP: gagal 5x -> dikunci 15 menit)
--   3. data_saya() ikut mengirim NIP agar tampil di Profil Saya
-- Akun pegawai baru dibuat dengan file 12_akun_pegawai_nip.sql.
-- Catatan: di file SQL, komentar ditulis dengan "--" (setara "//" di JavaScript).
-- Cara pakai: jalankan KESEBELAS, setelah 10_tampilan_pantau.sql.
-- Aman dijalankan berulang kali.
-- ======================================================================

-- ----------------------------------------------------------------------
-- 1. KOLOM NIP
-- ----------------------------------------------------------------------
-- NIP PNS/PPPK = 18 angka. Kosong untuk akun tanpa NIP (pengunjung, PKL, akun umum).
alter table public.profiles add column if not exists nip text;

-- Hanya boleh 18 angka (atau kosong)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_nip_valid') then
    alter table public.profiles
      add constraint profiles_nip_valid check (nip is null or nip ~ '^[0-9]{18}$');
  end if;
end $$;

-- Satu NIP hanya untuk satu akun
create unique index if not exists profiles_nip_unik on public.profiles (nip) where nip is not null;

-- ----------------------------------------------------------------------
-- 2. FUNGSI email_untuk_login_nip
-- Dipanggil halaman Login saat yang diketik berupa 18 angka.
-- Mengembalikan email akun HANYA jika NIP & kata sandi benar (selain itu NULL),
-- jadi orang lain tidak bisa mengetahui email dari NIP.
-- ----------------------------------------------------------------------
create or replace function public.email_untuk_login_nip(p_nip text, p_password text)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  -- Buang spasi/titik/tanda hubung, misal "19931204 202421 2 015"
  v_nip    text := regexp_replace(coalesce(p_nip, ''), '[^0-9]', '', 'g');
  v_kunci  text;
  v_jumlah integer;
  v_awal   timestamptz;
  v_email  text;
  v_hash   text;
begin
  if v_nip !~ '^[0-9]{18}$' then
    perform public._galat('NIP harus 18 angka.', 'validasi',
      jsonb_build_array(jsonb_build_array('login', 'NIP harus 18 angka.')));
  end if;

  -- Kunci catatan gagal dibedakan dari nomor HP
  v_kunci := 'nip:' || v_nip;

  -- Hapus catatan gagal yang sudah lebih dari 15 menit
  delete from public.login_gagal where waktu < now() - interval '15 minutes';

  -- Sudah 5 kali gagal -> tolak sementara
  select count(*), min(waktu) into v_jumlah, v_awal from public.login_gagal where kunci = v_kunci;
  if v_jumlah >= 5 then
    perform public._galat(
      format('Terlalu banyak percobaan login. Coba lagi dalam %s detik.',
             greatest(1, ceil(extract(epoch from (v_awal + interval '15 minutes' - now())))::integer)),
      'terlalu_banyak_percobaan');
  end if;

  -- Cari akun berdasarkan NIP
  select u.email, u.encrypted_password into v_email, v_hash
    from public.profiles p
    join auth.users u on u.id = p.id
   where p.nip = v_nip;

  if v_hash is not null and v_hash = extensions.crypt(coalesce(p_password, ''), v_hash) then
    -- Benar: hapus catatan gagal
    delete from public.login_gagal where kunci = v_kunci;
    return v_email;
  end if;

  -- Akun tidak ada: tetap hitung hash agar waktu respons sama (tidak bisa ditebak)
  if v_hash is null then
    perform extensions.crypt(coalesce(p_password, ''), extensions.gen_salt('bf'));
  end if;

  -- Salah: catat percobaan gagal
  insert into public.login_gagal (kunci) values (v_kunci);
  return null;
end;
$$;

-- Boleh dipanggil sebelum login (halaman Login)
revoke all on function public.email_untuk_login_nip(text, text) from public;
grant execute on function public.email_untuk_login_nip(text, text) to anon, authenticated;

-- ----------------------------------------------------------------------
-- 3. data_saya() DIPERBARUI: ikut mengirim NIP
-- Isi sama dengan versi di 07_foto_profil.sql, hanya ditambah 'nip'.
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
             'nip', p.nip))
    into v
    from auth.users u
    join public.profiles p on p.id = u.id
   where u.id = v_uid;
  return v;
end;
$$;

-- Pemberitahuan di tab "Results" setelah file ini dijalankan
do $$ begin raise notice 'Login dengan NIP siap. Buat akun pegawai dengan 12_akun_pegawai_nip.sql.'; end $$;
