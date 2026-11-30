-- ======================================================================
-- FILE: supabase/10_tampilan_pantau.sql
-- DESKRIPSI: Tampilan (VIEW) khusus untuk MEMANTAU data antrean di
--   dashboard Supabase (Table Editor) dengan bahasa yang mudah dibaca:
--   - kolom *_oleh berisi NAMA petugas (bukan kode uuid panjang)
--   - jenis layanan berisi nama layanan (bukan angka id)
--   - semua waktu sudah dalam jam WIB (bukan +00 / UTC)
-- Kenapa tabel aslinya tetap menyimpan uuid?
--   uuid = "nomor KTP" akun yang tidak pernah berubah. Kalau petugas mengganti
--   namanya di Profil Saya, riwayat lama otomatis ikut memakai nama baru,
--   dan dua petugas bernama sama tetap bisa dibedakan.
-- Keamanan:
--   View disimpan di skema "pantau" (BUKAN "public"), sehingga TIDAK bisa
--   dibuka dari aplikasi/internet. Hanya bisa dilihat dari dashboard Supabase.
-- Catatan: di file SQL, komentar ditulis dengan "--" (setara "//" di JavaScript).
-- Cara pakai: jalankan KESEPULUH, setelah 09_hasil_layanan.sql.
--   Lalu di Table Editor pilih "schema pantau" -> "antrean_lengkap".
-- Aman dijalankan berulang kali. Hanya MEMBACA, tidak mengubah data apa pun.
-- ======================================================================

-- Skema terpisah khusus pemantauan (tidak dibuka ke API aplikasi)
create schema if not exists pantau;

-- Pastikan pengguna aplikasi (anon = belum login, authenticated = sudah login)
-- tidak punya akses sama sekali ke skema ini
revoke all on schema pantau from public, anon, authenticated;

-- ----------------------------------------------------------------------
-- VIEW pantau.antrean_lengkap
-- Satu baris = satu antrean, urut dari yang terbaru
-- ----------------------------------------------------------------------
create or replace view pantau.antrean_lengkap as
select
  a.id,
  a.tanggal,
  a.nomor_antrean,
  -- Status & hasil pemeriksaan berkas
  a.status,
  a.hasil,
  -- Data tamu
  a.nama_pengunjung,
  a.no_telp_pengunjung,
  a.desa_kelurahan,
  a.kecamatan,
  a.keperluan,
  -- Layanan & cara daftar
  l.kode                 as kode_layanan,
  l.nama_layanan,
  a.jenis_pendaftaran,
  a.loket,
  -- Nama petugas pada setiap tahap (diambil dari tabel profiles)
  p_daftar.nama          as didaftarkan_oleh,
  p_verif.nama           as diverifikasi_oleh,
  p_layan.nama           as dilayani_oleh,
  p_batal.nama           as dibatalkan_oleh,
  -- Nama akun pengunjung (kosong jika daftar langsung tanpa akun)
  p_akun.nama            as akun_pengunjung,
  -- Alasan / catatan
  a.alasan_batal,
  a.syarat_kurang,
  a.catatan_hasil,
  -- Semua waktu diubah ke jam WIB (Asia/Jakarta)
  (a.created_at           at time zone 'Asia/Jakarta') as waktu_daftar_wib,
  (a.waktu_verifikasi     at time zone 'Asia/Jakarta') as waktu_verifikasi_wib,
  (a.waktu_dipanggil      at time zone 'Asia/Jakarta') as waktu_dipanggil_wib,
  (a.waktu_mulai_dilayani at time zone 'Asia/Jakarta') as waktu_mulai_dilayani_wib,
  (a.waktu_selesai        at time zone 'Asia/Jakarta') as waktu_selesai_wib,
  (a.waktu_dibatalkan     at time zone 'Asia/Jakarta') as waktu_dibatalkan_wib
from public.antreans a
join public.layanans l          on l.id = a.layanan_id
left join public.profiles p_daftar on p_daftar.id = a.didaftarkan_oleh
left join public.profiles p_verif  on p_verif.id  = a.diverifikasi_oleh
left join public.profiles p_layan  on p_layan.id  = a.dilayani_oleh
left join public.profiles p_batal  on p_batal.id  = a.dibatalkan_oleh
left join public.profiles p_akun   on p_akun.id   = a.user_id
order by a.tanggal desc, a.id desc;

-- Kunci view: hanya admin database (dashboard Supabase) yang bisa membaca
revoke all on pantau.antrean_lengkap from public, anon, authenticated;
