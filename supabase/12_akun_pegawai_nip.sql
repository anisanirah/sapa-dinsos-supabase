-- ======================================================================
-- FILE: supabase/12_akun_pegawai_nip.sql
-- DESKRIPSI: TEMPLAT membuat akun PETUGAS PELAYANAN per pegawai yang login dengan NIP.
--   Jalankan setelah 11_login_nip.sql. Boleh dijalankan berkali-kali:
--   - NIP yang sudah punya akun  -> nama diperbarui, kata sandi TIDAK diubah
--   - NIP yang belum punya akun -> akun baru dibuat
--
-- !!! CARA MENGISI (ketik langsung di SQL Editor Supabase) !!!
--   1. Di bagian DAFTAR PEGAWAI, isi satu baris per pegawai:
--        ('Nama Lengkap dengan Gelar', 'NIP 18 angka')
--      Contoh: ('Budi Santoso, S.Sos.', '198001012010011001')
--      Pisahkan antarbaris dengan koma; baris terakhir TANPA koma.
--   2. Ganti GANTI_KATA_SANDI_AWAL dengan kata sandi awal buatanmu sendiri
--      (min. 8 karakter, ada huruf besar, huruf kecil, angka).
--      Semua akun baru memakai kata sandi awal ini, jadi minta setiap pegawai
--      SEGERA menggantinya di menu Pengaturan Akun setelah login pertama.
--   JANGAN kirim kata sandi ke chat siapa pun.
--
-- Email akun dibuat otomatis: <NIP>@pegawai.dinsos.test (hanya untuk sistem;
-- pegawai cukup login dengan NIP). Karena email ini bukan email asli,
-- "Lupa password" lewat email tidak berlaku untuk akun ini: jika pegawai lupa,
-- admin menjalankan ulang langkah atur ulang kata sandi.
-- Catatan: di file SQL, komentar ditulis dengan "--" (setara "//" di JavaScript).
-- ======================================================================

do $$
declare
  -- >>> GANTI tulisan di antara tanda kutip ini dengan kata sandi awal buatanmu <<<
  kata_sandi text := 'GANTI_KATA_SANDI_AWAL';

  -- >>> DAFTAR PEGAWAI: (nama lengkap dengan gelar, NIP) <<<
  daftar jsonb := jsonb_build_array(
    jsonb_build_array('Nama Pegawai Satu, S.Sos.', '000000000000000001'),
    jsonb_build_array('Nama Pegawai Dua, S.Kesos.', '000000000000000002')
  );

  v_baris jsonb;
  v_nama  text;
  v_nip   text;
  v_email text;
  v_uid   uuid;
  v_baru  integer := 0;
  v_ubah  integer := 0;
begin
  -- Tolak jika kata sandi belum diganti atau tidak memenuhi syarat
  if kata_sandi = 'GANTI_KATA_SANDI_AWAL' then
    raise exception 'Kata sandi belum diganti. Ganti tulisan GANTI_KATA_SANDI_AWAL terlebih dahulu.';
  end if;
  if length(kata_sandi) < 8 or kata_sandi !~ '[A-Z]' or kata_sandi !~ '[a-z]' or kata_sandi !~ '[0-9]' then
    raise exception 'Kata sandi harus minimal 8 karakter dan mengandung huruf besar, huruf kecil, dan angka.';
  end if;

  for v_baris in select * from jsonb_array_elements(daftar) loop
    v_nama := btrim(v_baris->>0);
    v_nip  := regexp_replace(coalesce(v_baris->>1, ''), '[^0-9]', '', 'g');

    -- Cegah data contoh ikut dibuat
    if v_nip ~ '^0+[0-9]$' then
      raise exception 'Baris contoh (%) belum diganti dengan data pegawai asli.', v_nama;
    end if;
    if v_nama = '' then
      raise exception 'Nama pegawai dengan NIP % masih kosong.', v_nip;
    end if;
    if v_nip !~ '^[0-9]{18}$' then
      raise exception 'NIP untuk % harus 18 angka (tertulis: %).', v_nama, v_baris->>1;
    end if;

    -- Sudah punya akun? -> perbarui nama saja
    select id into v_uid from public.profiles where nip = v_nip;
    if v_uid is not null then
      update public.profiles set nama = v_nama, role = 'petugas_pelayanan', is_active = true where id = v_uid;
      v_ubah := v_ubah + 1;
      continue;
    end if;

    v_email := v_nip || '@pegawai.dinsos.test';
    v_uid   := gen_random_uuid();

    -- Buat akun login di Supabase Auth (email langsung dianggap terverifikasi)
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
      v_email, extensions.crypt(kata_sandi, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('nama', v_nama),
      now(), now(), '', '', '', ''
    );

    -- Identitas login email (wajib ada agar bisa masuk dengan email + kata sandi)
    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), v_uid, v_uid::text,
      jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true),
      'email', now(), now(), now()
    );

    -- Profil (dibuat otomatis oleh trigger) diatur jadi petugas pelayanan + NIP
    insert into public.profiles (id, nama, role, nip)
    values (v_uid, v_nama, 'petugas_pelayanan', v_nip)
    on conflict (id) do update
      set nama = excluded.nama, role = excluded.role, nip = excluded.nip, is_active = true;

    v_baru := v_baru + 1;
  end loop;

  raise notice 'Selesai: % akun baru dibuat, % akun diperbarui. Login di halaman Login dengan NIP.', v_baru, v_ubah;
end;
$$;
