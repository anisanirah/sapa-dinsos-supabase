-- ======================================================================
-- FILE: supabase/14_riwayat_perubahan.sql
-- DESKRIPSI: RIWAYAT PERUBAHAN DATA (audit log / jejak audit).
--   Setiap kali data ditambah, diubah, atau dihapus, database OTOMATIS mencatat:
--     - kapan terjadi
--     - siapa yang melakukan (nama akun; "Sistem" jika dijalankan otomatis)
--     - data apa (antrean, profil, layanan, akun login)
--     - apa yang berubah: nilai lama -> nilai baru
--   Pencatatan memakai TRIGGER, jadi tidak bisa dilewati dari aplikasi
--   dan tidak bisa diubah/dihapus oleh pengguna.
--   Berguna untuk pengujian grey box (cek data di database setelah mencoba
--   fitur di aplikasi) dan sebagai bukti bila ada keluhan.
-- Kata sandi TIDAK pernah dicatat isinya, hanya keterangan "kata sandi diganti".
-- Catatan: di file SQL, komentar ditulis dengan "--" (setara "//" di JavaScript).
-- Cara pakai: jalankan KEEMPAT BELAS, setelah 13_daftar_ditolak.sql.
-- Aman dijalankan berulang kali.
-- ======================================================================

-- ----------------------------------------------------------------------
-- 1. TABEL riwayat_perubahan
-- ----------------------------------------------------------------------
create table if not exists public.riwayat_perubahan (
  id            bigint generated always as identity primary key,
  waktu         timestamptz not null default now(),
  -- Akun yang melakukan perubahan (NULL = sistem / dashboard Supabase)
  pengguna_id   uuid,
  -- Nama akun saat perubahan terjadi (disimpan agar tetap terbaca walau nama diganti)
  pengguna_nama text not null default 'Sistem',
  -- Data yang berubah: antrean, profil, layanan, akun
  jenis_data    text not null,
  -- tambah / ubah / hapus
  aksi          text not null check (aksi in ('tambah', 'ubah', 'hapus')),
  -- ID baris yang berubah
  data_id       text,
  -- Kalimat singkat yang mudah dibaca, misal "A005: status dipanggil → dilayani"
  ringkasan     text not null,
  -- Rincian per kolom: { "status": { "lama": "dipanggil", "baru": "dilayani" } }
  perubahan     jsonb not null default '{}'::jsonb
);

-- Indeks agar pencarian per tanggal & per jenis data cepat
create index if not exists riwayat_perubahan_waktu on public.riwayat_perubahan (waktu desc);
create index if not exists riwayat_perubahan_jenis on public.riwayat_perubahan (jenis_data, waktu desc);

-- Kunci tabel: tidak bisa dibaca/diubah langsung dari aplikasi.
-- Petugas membaca lewat fungsi daftar_riwayat() di bawah. Tidak ada yang bisa mengubah/menghapus.
alter table public.riwayat_perubahan enable row level security;
revoke all on public.riwayat_perubahan from public, anon, authenticated;

-- ----------------------------------------------------------------------
-- 2. FUNGSI BANTU
-- ----------------------------------------------------------------------
-- Nama akun dari id (NULL -> NULL)
create or replace function public._nama_akun(p_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select nama from public.profiles where id = p_id;
$$;

-- Mengubah nilai kolom menjadi teks yang mudah dibaca:
-- kolom *_oleh / user_id (uuid akun) diganti nama akunnya
create or replace function public._nilai_terbaca(p_kolom text, p_nilai jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_nilai is null or p_nilai = 'null'::jsonb then
    return 'null'::jsonb;
  end if;
  if (p_kolom like '%\_oleh' or p_kolom = 'user_id') and jsonb_typeof(p_nilai) = 'string' then
    return to_jsonb(coalesce(public._nama_akun((p_nilai #>> '{}')::uuid), p_nilai #>> '{}'));
  end if;
  return p_nilai;
end;
$$;

-- ----------------------------------------------------------------------
-- 3. TRIGGER untuk tabel antreans, profiles, layanans
-- ----------------------------------------------------------------------
create or replace function public._catat_perubahan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lama   jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else '{}'::jsonb end;
  v_baru   jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else '{}'::jsonb end;
  v_data   jsonb := case when tg_op = 'DELETE' then v_lama else v_baru end;
  v_aksi   text  := case tg_op when 'INSERT' then 'tambah' when 'UPDATE' then 'ubah' else 'hapus' end;
  v_jenis  text  := case tg_table_name when 'antreans' then 'antrean' when 'profiles' then 'profil' when 'layanans' then 'layanan' else tg_table_name end;
  v_uid    uuid  := auth.uid();
  v_diff   jsonb;
  v_kolom  text;
  v_label  text;
  v_ring   text;
begin
  -- Hitung kolom yang berubah (abaikan kolom waktu otomatis)
  select coalesce(jsonb_object_agg(k,
           jsonb_build_object('lama', public._nilai_terbaca(k, v_lama -> k),
                              'baru', public._nilai_terbaca(k, v_baru -> k))), '{}'::jsonb)
    into v_diff
    from (select jsonb_object_keys(v_lama || v_baru) as k) t
   where k not in ('updated_at', 'created_at')
     and (v_lama -> k) is distinct from (v_baru -> k);

  -- Ubah tanpa perubahan berarti -> tidak dicatat
  if tg_op = 'UPDATE' and v_diff = '{}'::jsonb then
    return null;
  end if;

  -- Label baris agar mudah dikenali
  v_label := case v_jenis
    when 'antrean' then coalesce(v_data ->> 'nomor_antrean', '#' || (v_data ->> 'id'))
                        || coalesce(' (' || (v_data ->> 'tanggal') || ')', '')
    when 'profil'  then coalesce(v_data ->> 'nama', 'akun')
    when 'layanan' then coalesce(v_data ->> 'nama_layanan', 'layanan')
    else coalesce(v_data ->> 'id', '') end;

  -- Ringkasan kalimat
  if tg_op = 'INSERT' then
    v_ring := case v_jenis
      when 'antrean' then format('Antrean %s dibuat untuk %s', v_label, coalesce(v_data ->> 'nama_pengunjung', '-'))
      when 'profil'  then format('Akun baru: %s (%s)', v_label, coalesce(v_data ->> 'role', '-'))
      else format('%s %s ditambahkan', initcap(v_jenis), v_label) end;
  elsif tg_op = 'DELETE' then
    v_ring := format('%s %s dihapus', initcap(v_jenis), v_label);
  elsif v_diff ? 'status' then
    -- Perubahan status antrean dibuat paling jelas
    v_ring := format('%s: status %s → %s', v_label, v_lama ->> 'status', v_baru ->> 'status')
              || coalesce(' (' || (v_baru ->> 'hasil') || ')', '');
  else
    select string_agg(k, ', ' order by k) into v_kolom from jsonb_object_keys(v_diff) k;
    v_ring := format('%s %s diubah: %s', initcap(v_jenis), v_label, v_kolom);
  end if;

  insert into public.riwayat_perubahan (pengguna_id, pengguna_nama, jenis_data, aksi, data_id, ringkasan, perubahan)
  values (v_uid, coalesce(public._nama_akun(v_uid), 'Sistem'), v_jenis, v_aksi, v_data ->> 'id', v_ring,
          case when tg_op = 'UPDATE' then v_diff else '{}'::jsonb end);

  return null;
end;
$$;

-- Pasang trigger (setelah data berubah) pada tiga tabel utama
drop trigger if exists antreans_riwayat on public.antreans;
create trigger antreans_riwayat after insert or update or delete on public.antreans
  for each row execute function public._catat_perubahan();

drop trigger if exists profiles_riwayat on public.profiles;
create trigger profiles_riwayat after insert or update or delete on public.profiles
  for each row execute function public._catat_perubahan();

drop trigger if exists layanans_riwayat on public.layanans;
create trigger layanans_riwayat after insert or update or delete on public.layanans
  for each row execute function public._catat_perubahan();

-- ----------------------------------------------------------------------
-- 4. TRIGGER untuk akun login (auth.users): ganti email & ganti kata sandi
--    Isi kata sandi TIDAK dicatat, hanya keterangan bahwa kata sandi diganti.
-- ----------------------------------------------------------------------
create or replace function public._catat_perubahan_akun()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  -- Ganti email/kata sandi dilakukan pemilik akun sendiri (lewat Supabase Auth)
  v_uid  uuid := coalesce(auth.uid(), new.id);
  v_nama text := coalesce(public._nama_akun(new.id), new.email);
begin
  if new.email is distinct from old.email then
    insert into public.riwayat_perubahan (pengguna_id, pengguna_nama, jenis_data, aksi, data_id, ringkasan, perubahan)
    values (v_uid, coalesce(public._nama_akun(v_uid), 'Sistem'), 'akun', 'ubah', new.id::text,
            format('Email akun %s diganti: %s → %s', v_nama, old.email, new.email),
            jsonb_build_object('email', jsonb_build_object('lama', old.email, 'baru', new.email)));
  end if;
  if new.encrypted_password is distinct from old.encrypted_password then
    insert into public.riwayat_perubahan (pengguna_id, pengguna_nama, jenis_data, aksi, data_id, ringkasan, perubahan)
    values (v_uid, coalesce(public._nama_akun(v_uid), 'Sistem'), 'akun', 'ubah', new.id::text,
            format('Kata sandi akun %s diganti', v_nama),
            jsonb_build_object('kata_sandi', jsonb_build_object('lama', '(dirahasiakan)', 'baru', '(dirahasiakan)')));
  end if;
  return null;
end;
$$;

drop trigger if exists users_riwayat on auth.users;
create trigger users_riwayat after update of email, encrypted_password on auth.users
  for each row execute function public._catat_perubahan_akun();

-- ----------------------------------------------------------------------
-- 5. FUNGSI daftar_riwayat: dipakai halaman "Riwayat Perubahan" (khusus petugas)
--    p_jenis: NULL = semua; 'antrean' / 'profil' / 'layanan' / 'akun'
-- ----------------------------------------------------------------------
create or replace function public.daftar_riwayat(p_dari date default null, p_sampai date default null, p_jenis text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_dari   date := coalesce(p_dari, public._hari_ini());
  v_sampai date := coalesce(p_sampai, p_dari, public._hari_ini());
  v_hasil  jsonb;
begin
  -- Hanya petugas yang boleh melihat riwayat
  perform public._peran(array['petugas_pendaftaran', 'petugas_pelayanan']);

  if v_dari > v_sampai then
    perform public._galat('Tanggal awal tidak boleh setelah tanggal akhir.', 'validasi');
  end if;
  if v_sampai - v_dari > 366 then
    perform public._galat('Rentang maksimal 1 tahun.', 'validasi');
  end if;

  -- Maksimal 500 catatan terbaru agar halaman tetap ringan
  select coalesce(jsonb_agg(to_jsonb(r) order by r.waktu desc), '[]'::jsonb)
    into v_hasil
    from (
      select id, waktu, pengguna_nama, jenis_data, aksi, data_id, ringkasan, perubahan
        from public.riwayat_perubahan
       where (waktu at time zone 'Asia/Jakarta')::date between v_dari and v_sampai
         and (p_jenis is null or jenis_data = p_jenis)
       order by waktu desc
       limit 500
    ) r;

  return jsonb_build_object('dari', v_dari, 'sampai', v_sampai, 'data', v_hasil);
end;
$$;

revoke execute on function public.daftar_riwayat(date, date, text) from public, anon;
grant execute on function public.daftar_riwayat(date, date, text) to authenticated;

-- Fungsi bantu & trigger tidak boleh dipanggil langsung dari aplikasi
revoke execute on function public._nama_akun(uuid) from public, anon, authenticated;
revoke execute on function public._nilai_terbaca(text, jsonb) from public, anon, authenticated;
revoke execute on function public._catat_perubahan() from public, anon, authenticated;
revoke execute on function public._catat_perubahan_akun() from public, anon, authenticated;
