-- ========================================
-- 15_nomor_tanpa_huruf.sql
-- Mengubah format nomor antrean dari "A001" menjadi "001" (tanpa huruf A).
-- Alasan: kantor memakai kartu nomor cetak 001–100 untuk pengunjung yang datang langsung,
-- sehingga nomor di sistem harus sama persis dengan nomor di kartu.
-- Nomor tetap mulai dari 001 setiap hari dan berurutan untuk pendaftaran online maupun langsung.
-- Jalankan sekali di Supabase > SQL Editor > Run. Aman dijalankan ulang.
-- ========================================

create or replace function public._buat_antrean(p jsonb, p_user uuid, p_jenis text, p_oleh uuid)
returns public.antreans
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tgl   date := public._hari_ini();
  v_maks  integer;
  v_urut  integer;
  v_nomor text;
  v_kode  text;
  v_baru  public.antreans;
begin
  -- KUNCI per tanggal: jika dua orang mendaftar di detik yang sama, mereka diproses
  -- bergiliran sehingga nomor antrean tidak pernah ganda.
  perform pg_advisory_xact_lock(hashtext('sapa-antrean-' || v_tgl::text));

  -- Angka terbesar hari ini, lalu tambah 1.
  -- regexp_replace membuang semua yang bukan angka, sehingga nomor lama berformat "A001"
  -- dan nomor baru berformat "001" tetap terbaca sama-sama sebagai angka 1.
  select coalesce(max(nullif(regexp_replace(nomor_antrean, '\D', '', 'g'), '')::integer), 0)
    into v_maks
    from public.antreans
   where tanggal = v_tgl;
  v_urut := v_maks + 1;
  -- Format 3 digit TANPA huruf: 001, 002, ... (sesuai kartu nomor cetak di kantor).
  -- Lebih dari 999 tetap ditulis lengkap (1000).
  v_nomor := case when v_urut < 1000 then lpad(v_urut::text, 3, '0') else v_urut::text end;

  -- Barcode acak; ulangi jika (sangat jarang) sudah dipakai
  loop
    v_kode := public._kode_barcode_baru();
    exit when not exists (select 1 from public.antreans where kode_barcode = v_kode);
  end loop;

  insert into public.antreans (
    user_id, nama_pengunjung, no_telp_pengunjung, desa_kelurahan, kecamatan, keperluan,
    layanan_id, jenis_pendaftaran, nomor_antrean, kode_barcode, status, tanggal, didaftarkan_oleh
  ) values (
    p_user, p->>'nama_pengunjung', p->>'no_telp_pengunjung', p->>'desa_kelurahan', p->>'kecamatan', p->>'keperluan',
    (p->>'layanan_id')::bigint, p_jenis, v_nomor, v_kode, 'menunggu', v_tgl, p_oleh
  )
  returning * into v_baru;

  return v_baru;
end;
$$;
