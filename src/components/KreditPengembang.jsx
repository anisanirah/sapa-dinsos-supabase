// ========================================
// FILE: KreditPengembang.jsx
// DESKRIPSI: Tulisan kecil di bagian paling bawah halaman berisi hak cipta
// instansi dan nama pengembang aplikasi. Dipakai di halaman login, daftar,
// halaman publik (lupa/atur ulang kata sandi), dan semua halaman setelah login.
// ========================================

// Mengambil nama instansi dari file identitas aplikasi
import { INSTANSI } from '../lib/merek'

// Nama pengembang dan asal kampus (cukup diubah di sini bila perlu)
const PENGEMBANG = 'Ani Sanirah'
const KAMPUS = 'Universitas Majalengka'

// Props:
// - className : kelas tambahan untuk mengatur jarak/warna dari halaman pemakai
export default function KreditPengembang({ className = '' }) {
  // Tahun dibuat tetap 2026 (tahun aplikasi dikembangkan saat Kerja Praktik)
  return (
    <footer className={`px-4 py-4 text-center text-xs leading-relaxed text-slate-400 ${className}`}>
      {/* Instansi disebut lebih dulu sebagai pemilik aplikasi, lalu nama pengembang */}
      © 2026 {INSTANSI} · Dikembangkan oleh {PENGEMBANG}, {KAMPUS}
    </footer>
  )
}
