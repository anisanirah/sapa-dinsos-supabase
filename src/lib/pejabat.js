// ========================================
// FILE: lib/pejabat.js
// DESKRIPSI: Data pejabat penandatangan laporan PDF (kolom "Mengetahui").
// Data utamanya disimpan di database (tabel penandatangan_laporan) dan bisa diubah oleh
// pemantau pengelola (misalnya Ibu Sekdis) di halaman Kelola Pemantau, tanpa mengubah kode.
// KEPALA_DINAS di bawah hanya CADANGAN bila database belum bisa dibaca (misal internet putus).
// ========================================

// Klien API (penerjemah ke Supabase, lihat lib/api.js)
import api from './api'

// Cadangan: Kepala Dinas Sosial Kabupaten Majalengka
export const KEPALA_DINAS = {
  jabatan: 'Kepala Dinas Sosial',
  nama: 'Dr. Drs. H. NASRUDIN, M.M., M.Pd.',
  nip: '196802041999031002',
}

// Mengambil data penandatangan terbaru dari database; jika gagal, pakai cadangan di atas
export async function ambilPenandatangan() {
  try {
    const res = await api.get('/penandatangan')
    if (res.data?.nama) return { jabatan: res.data.jabatan, nama: res.data.nama, nip: res.data.nip || '' }
  } catch {
    // Abaikan: PDF tetap dibuat dengan data cadangan
  }
  return KEPALA_DINAS
}
