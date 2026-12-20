// Mengimpor React
import React from 'react'
// Mengimpor ReactDOM untuk menampilkan aplikasi ke halaman
import ReactDOM from 'react-dom/client'
// Komponen utama aplikasi
import App from './App.jsx'
// Penyedia notifikasi (toast) untuk seluruh aplikasi
import { ToastProvider } from './components/ToastProvider'
// Penyedia jendela konfirmasi (pengganti confirm() & prompt() bawaan browser)
import { DialogProvider } from './components/DialogProvider'
// Penangkap error: mencegah layar putih jika ada bagian tampilan yang error
import PenangkapError from './components/PenangkapError'
// Layar pembuka "SAPA DINSOS" yang tampil sebentar saat aplikasi dibuka
import LayarPembuka from './components/LayarPembuka'
// CSS global (Tailwind)
import './index.css'
// Pesan peringatan formulir berbahasa Indonesia (pengganti "Please fill out this field.")
import { pasangPesanValidasi } from './lib/pesanValidasi'

// Memasang pesan peringatan formulir berbahasa Indonesia untuk seluruh aplikasi
pasangPesanValidasi()

// Jika website baru saja diperbarui (deploy baru di Vercel), tab yang sudah lama terbuka masih
// memakai daftar file lama sehingga bagian yang dimuat belakangan (misal pembuat PDF) gagal diambil.
// Saat itu terjadi, halaman dimuat ulang otomatis SEKALI agar memakai versi terbaru.
window.addEventListener('vite:preloadError', (e) => {
  try {
    const terakhir = Number(sessionStorage.getItem('sapa_muat_ulang') || 0)
    // Cegah muat ulang berulang-ulang (maksimal sekali per 30 detik)
    if (Date.now() - terakhir < 30000) return
    sessionStorage.setItem('sapa_muat_ulang', String(Date.now()))
  } catch {
    // sessionStorage tidak tersedia: tetap muat ulang
  }
  e.preventDefault()
  window.location.reload()
})

// Menampilkan aplikasi pada elemen dengan id "root".
// ToastProvider & DialogProvider dipasang di luar App agar notifikasi tetap tampil saat berpindah halaman.
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <PenangkapError>
      <ToastProvider>
        <DialogProvider>
          <App />
          {/* Layar pembuka tampil di atas aplikasi, lalu menghilang sendiri */}
          <LayarPembuka />
        </DialogProvider>
      </ToastProvider>
    </PenangkapError>
  </React.StrictMode>
)
