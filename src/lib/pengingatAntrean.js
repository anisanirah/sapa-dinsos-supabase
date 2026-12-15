// ========================================
// FILE: lib/pengingatAntrean.js
// DESKRIPSI: Pengingat untuk PETUGAS PELAYANAN yang lupa menyelesaikan antrean
// (masukan 15 Desember 2026: ada antrean yang tertinggal berstatus "Dipanggil").
// Dipakai di 3 tempat:
//   1. Tombol Logout (Sidebar & TopBar)  -> popup "Masih ada antrean yang belum selesai"
//   2. Dashboard Pelayanan               -> popup bila antrean dipegang lebih dari 15 menit
//   3. Saat menutup tab / browser         -> peringatan bawaan browser "Tinggalkan situs?"
// ========================================

// Klien API (penerjemah ke Supabase, lihat lib/api.js)
import api from './api'

// Batas waktu (menit) sebelum petugas diingatkan di dashboard
export const BATAS_MENIT_PENGINGAT = 15

// Teks status yang mudah dipahami
export const teksStatusPegang = (status) => (status === 'dilayani' ? 'sedang dilayani' : 'sudah dipanggil')

// Mengambil antrean yang masih dipegang petugas pelayanan yang login (null jika tidak ada / bukan petugas pelayanan)
export async function antreanBelumSelesai(peran) {
  if (peran !== 'petugas_pelayanan') return null
  try {
    const res = await api.get('/pelayanan/saya')
    return res.data?.antrean || null
  } catch {
    // Jika gagal memeriksa (misal internet putus), jangan menghalangi logout
    return null
  }
}

// Lama antrean dipegang (menit) sejak dipanggil
export function menitDipegang(a) {
  const mulai = a?.waktu_dipanggil || a?.waktu_mulai_dilayani
  if (!mulai) return 0
  return Math.floor((Date.now() - new Date(mulai).getTime()) / 60000)
}

// Popup pengingat sebelum logout. Hasil:
//   'selesaikan' -> petugas memilih "Selesaikan Dulu" (logout dibatalkan & pindah ke dashboard)
//   'tetap'      -> petugas memilih "Tetap Keluar" (langsung logout tanpa ditanya lagi)
//   null         -> tidak ada antrean tertinggal (lanjut konfirmasi logout biasa)
export async function ingatkanSebelumKeluar({ peran, tanya, navigate }) {
  const a = await antreanBelumSelesai(peran)
  if (!a) return null
  const selesaikan = await tanya({
    varian: 'peringatan',
    judul: 'Masih ada antrean yang belum selesai',
    pesan: `Antrean ini ${teksStatusPegang(a.status)} oleh Anda tetapi belum ditandai Diterima / Ditolak / Tidak Hadir. ` +
      'Selesaikan dulu agar data pelayanan hari ini tercatat dengan benar.',
    antrean: {
      nomor: a.nomor_antrean,
      nama: a.nama_tampil || a.nama_pengunjung || a.user?.name || '-',
      keterangan: a.layanan?.nama_layanan || '',
    },
    teksYa: 'Selesaikan Dulu',
    teksTidak: 'Tetap Keluar',
  })
  if (selesaikan) {
    navigate('/petugas')
    return 'selesaikan'
  }
  return 'tetap'
}
