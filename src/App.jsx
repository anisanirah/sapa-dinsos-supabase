// ========================================
// FILE: App.jsx
// DESKRIPSI: Komponen utama aplikasi yang mengatur routing.
// Setiap route dilindungi berdasarkan role user.
// ========================================

// 1. Import komponen routing dari react-router-dom
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
// useState = menyimpan status menu samping (terbuka/tertutup) di HP
import { useState } from 'react'

// 2. Import AuthProvider dan useAuth dari AuthContext
import { AuthProvider, useAuth } from './context/AuthContext'

// 3. Import komponen ProtectedRoute untuk proteksi halaman
import ProtectedRoute from './components/ProtectedRoute'

// 4. Import komponen layout (Sidebar dan TopBar)
import Sidebar from './components/Sidebar'
// Label kecil penanda website demo
import TandaDemo from './components/TandaDemo'
import TopBar from './components/TopBar'

// 5. Halaman publik (tidak perlu login)
import Login from './pages/Login'
import Register from './pages/Register'
import LupaPassword from './pages/LupaPassword'
import ResetPassword from './pages/ResetPassword'
import VerifikasiEmail from './pages/VerifikasiEmail'

// 6. Halaman yang perlu login
import DashboardPengunjung from './pages/DashboardPengunjung'
import DashboardPetugas from './pages/DashboardPetugas'
import HalamanAntrean from './pages/HalamanAntrean'
import RiwayatAntrean from './pages/RiwayatAntrean'
import InformasiPelayanan from './pages/InformasiPelayanan'
import ProfilSaya from './pages/ProfilSaya'
import PengaturanAkun from './pages/PengaturanAkun'
import UbahKataSandi from './pages/UbahKataSandi'
import KeamananPrivasi from './pages/KeamananPrivasi'
import Notifikasi from './pages/Notifikasi'
import Panduan from './pages/Panduan'
import ScanQR from './pages/ScanQR'
// Rekap jumlah permohonan per jenis layanan (permintaan Dinsos)
// Halaman layar antrean (TV ruang tunggu)
import LayarAntrean from './pages/LayarAntrean'
import RekapLayanan from './pages/RekapLayanan'
// Halaman daftar usulan ditolak (dibuka dari kartu Ditolak di Rekap Layanan)
import UsulanDitolak from './pages/UsulanDitolak'
// Halaman Data Kunjungan (daftar semua pengunjung + jumlah yang dilayani tiap petugas)
import DataKunjungan from './pages/DataKunjungan'
// Halaman riwayat perubahan data (audit log) untuk petugas
import RiwayatPerubahan from './pages/RiwayatPerubahan'
// Halaman Kelola Akun Pemantau (hanya pemantau pengelola, misalnya Ibu Sekdis)
import KelolaPemantau from './pages/KelolaPemantau'
// Halaman Kelola Petugas (hanya pemantau pengelola, misalnya Ibu Sekdis)
import KelolaPetugas from './pages/KelolaPetugas'
// Tulisan kecil hak cipta & nama pengembang (tampil di bawah semua halaman)
import KreditPengembang from './components/KreditPengembang'

// Daftar role petugas
const ROLE_PETUGAS = ['petugas_pendaftaran', 'petugas_pelayanan']
// Akun pemantau (pimpinan / pembuat sistem): hanya melihat halaman Pemantauan

// 7. Layout utama: TopBar + Sidebar + konten
function AppLayout({ children }) {
  // Di HP/tablet, menu samping disembunyikan dan dibuka lewat tombol garis tiga (☰)
  const [menuTerbuka, setMenuTerbuka] = useState(false)

  return (
    <div className="app-layout">
      {/* TopBar: tombol ☰ membuka/menutup menu samping */}
      <TopBar onToggleMenu={() => setMenuTerbuka((t) => !t)} />
      <div className="app-body">
        {/* Sidebar: di HP muncul menimpa layar saat menuTerbuka = true */}
        <Sidebar terbuka={menuTerbuka} onTutup={() => setMenuTerbuka(false)} />
        {/* Lapisan gelap di belakang menu (khusus HP); diklik = menu tertutup */}
        {menuTerbuka && <div className="sidebar-latar" onClick={() => setMenuTerbuka(false)} />}
        <main className="app-content">
          {children}
          {/* Hak cipta instansi + nama pengembang di bawah setiap halaman setelah login */}
          <KreditPengembang className="mt-6" />
        </main>
      </div>
    </div>
  )
}

// 8. Tampilan saat data login sedang dimuat
function LoadingScreen() {
  return (
    <div className="loading-screen">
      <div className="loading-spinner"></div>
      <p className="loading-text">Memuat...</p>
    </div>
  )
}

// 9. Pembungkus singkat: halaman terproteksi + layout
function Halaman({ roles, children }) {
  return (
    <ProtectedRoute allowedRoles={roles}>
      <AppLayout>{children}</AppLayout>
    </ProtectedRoute>
  )
}

// 10. Semua route aplikasi
function AppRoutes() {
  const { user, loading } = useAuth()

  if (loading) return <LoadingScreen />

  // Halaman awal sesuai role
  const getDefaultPage = () => {
    if (!user) return '/login'
    const role = user.profile?.role || localStorage.getItem('userRole')
    if (ROLE_PETUGAS.includes(role)) return '/petugas'
    if (role === 'pemantau') return '/pemantauan'
    return '/'
  }

  return (
    <Routes>
      {/* --- PUBLIK --- */}
      <Route path="/login" element={!user ? <Login /> : <Navigate to={getDefaultPage()} replace />} />
      <Route path="/register" element={!user ? <Register /> : <Navigate to={getDefaultPage()} replace />} />
      <Route path="/lupa-password" element={!user ? <LupaPassword /> : <Navigate to={getDefaultPage()} replace />} />
      {/* Reset & verifikasi boleh dibuka dalam keadaan login maupun tidak (dibuka dari email) */}
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verifikasi-email" element={<VerifikasiEmail />} />
      {/* Layar antrean untuk TV ruang tunggu: tanpa login, tanpa menu samping */}
      <Route path="/layar" element={<LayarAntrean />} />

      {/* --- PENGUNJUNG --- */}
      <Route path="/" element={<Halaman roles={['pengunjung']}><DashboardPengunjung /></Halaman>} />
      <Route path="/antrean" element={<Halaman roles={['pengunjung']}><HalamanAntrean /></Halaman>} />
      <Route path="/riwayat" element={<Halaman roles={['pengunjung']}><RiwayatAntrean /></Halaman>} />

      {/* --- PETUGAS --- */}
      {/* Satu alamat, isi dashboard menyesuaikan role (pendaftaran / pelayanan) */}
      <Route path="/petugas" element={<Halaman roles={ROLE_PETUGAS}><DashboardPetugas /></Halaman>} />
      {/* Scan barcode HANYA untuk petugas pendaftaran (sesuai alur) */}
      <Route path="/scan-qr" element={<Halaman roles={['petugas_pendaftaran']}><ScanQR /></Halaman>} />
      {/* Rekap layanan untuk kedua jenis petugas */}
      <Route path="/rekap-layanan" element={<Halaman roles={ROLE_PETUGAS}><RekapLayanan /></Halaman>} />
      <Route path="/data-kunjungan" element={<Halaman roles={ROLE_PETUGAS}><DataKunjungan /></Halaman>} />
      <Route path="/usulan-ditolak" element={<Halaman roles={ROLE_PETUGAS}><UsulanDitolak /></Halaman>} />
      <Route path="/riwayat-perubahan" element={<Halaman roles={ROLE_PETUGAS}><RiwayatPerubahan /></Halaman>} />

      {/* --- PEMANTAU --- */}
      {/* Pemantauan dari jauh: isi sama dengan Data Kunjungan (grafik, tren, tabel, unduh), HANYA MELIHAT */}
      <Route path="/pemantauan" element={<Halaman roles={['pemantau']}><DataKunjungan mode="pemantauan" /></Halaman>} />
      {/* Tambah / nonaktifkan / atur ulang sandi akun pemantau (halaman memeriksa hak kelola) */}
      <Route path="/kelola-pemantau" element={<Halaman roles={['pemantau']}><KelolaPemantau /></Halaman>} />
      {/* Tambah / ubah / nonaktifkan akun petugas pendaftaran & pelayanan (halaman memeriksa hak kelola) */}
      <Route path="/kelola-petugas" element={<Halaman roles={['pemantau']}><KelolaPetugas /></Halaman>} />

      {/* --- SEMUA ROLE YANG SUDAH LOGIN --- */}
      {/* Informasi Pelayanan: hanya pengunjung & petugas pendaftaran (petugas pelayanan tidak memerlukannya) */}
      <Route path="/informasi" element={<Halaman roles={['pengunjung', 'petugas_pendaftaran']}><InformasiPelayanan /></Halaman>} />
      <Route path="/profil" element={<Halaman><ProfilSaya /></Halaman>} />
      <Route path="/pengaturan" element={<Halaman><PengaturanAkun /></Halaman>} />
      <Route path="/ubah-kata-sandi" element={<Halaman><UbahKataSandi /></Halaman>} />
      <Route path="/keamanan" element={<Halaman><KeamananPrivasi /></Halaman>} />
      <Route path="/notifikasi" element={<Halaman><Notifikasi /></Halaman>} />
      <Route path="/panduan" element={<Halaman><Panduan /></Halaman>} />

      {/* --- FALLBACK --- */}
      <Route path="*" element={<Navigate to={getDefaultPage()} replace />} />
    </Routes>
  )
}

// 11. Komponen App utama
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
      {/* Label "VERSI DEMO" (hanya muncul di website demo untuk seminar / sidang) */}
      <TandaDemo />
    </BrowserRouter>
  )
}
