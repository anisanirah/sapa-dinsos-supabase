// ========================================
// FILE: Sidebar.jsx
// DESKRIPSI: Sidebar navigasi yang muncul di semua halaman dashboard.
// Menu ditampilkan berdasarkan role user yang sedang login.
// Footer (info user + logout) selalu terlihat di bagian bawah.
// Tampilan: panel melayang bersudut membulat, menu utama di atas, kotak menu bantuan
// (Panduan, Pengaturan Akun, Logout) di bawah, dan profil paling bawah.
// Sidebar bisa DICIUTKAN menjadi ikon saja (tombol di pojok atas), pilihan disimpan di browser.
// ========================================

// 1. Import Link untuk navigasi antar halaman tanpa reload
import { Link, useLocation, useNavigate } from 'react-router-dom'

// 2. Import ikon dari lucide-react untuk setiap menu
import {
  LayoutDashboard,  // Ikon untuk Dashboard
  FileText,         // Ikon untuk Informasi Pelayanan
  Ticket,           // Ikon untuk Antrean
  Calendar,         // Ikon untuk Riwayat Antrean
  Users,            // Ikon untuk Dashboard Petugas
  LogOut,           // Ikon untuk Logout
  QrCode,           // Ikon untuk Scan Barcode
  Settings,         // Ikon untuk Pengaturan Akun
  HelpCircle,       // Ikon untuk Panduan
  BarChart3,        // Ikon untuk Rekap Layanan
  ClipboardList,    // Ikon untuk Data Kunjungan
  MonitorPlay,      // Ikon untuk Layar Antrean (TV)
  PanelLeftClose,   // Ikon tombol menciutkan sidebar
  PanelLeftOpen,    // Ikon tombol melebarkan sidebar
  Activity,         // Ikon untuk Pemantauan (akun pemantau)
  UserCog,          // Ikon untuk Kelola Akun Pemantau
  UsersRound        // Ikon untuk Kelola Petugas
} from 'lucide-react'

// 3. Import hook useState dan useEffect dari React
import { useState, useEffect } from 'react'

// 4. Import useAuth untuk mendapatkan data user yang sedang login
import { useAuth } from '../context/AuthContext'
// Popup konfirmasi (Ya/Batal)
import { useDialog } from './DialogProvider'
// Pengingat antrean yang belum diselesaikan petugas pelayanan (sebelum logout)
import { ingatkanSebelumKeluar } from '../lib/pengingatAntrean'

// Lingkaran foto profil
import FotoProfil from './FotoProfil'

// 5. Import file CSS untuk styling sidebar
import './Sidebar.css'

// 6. Definisi komponen Sidebar
function Sidebar({ terbuka = false, onTutup = () => {} }) {
  // 7. Hook useLocation untuk mengetahui halaman aktif saat ini
  const lokasi = useLocation()

  // 8. Hook useNavigate untuk redirect setelah logout
  const navigate = useNavigate()

  // 9. Hook useAuth untuk mendapatkan data user dan fungsi logout
  const { user, logout } = useAuth()
  // Fungsi popup konfirmasi
  const tanya = useDialog()

  // 10. State untuk menyimpan nama user yang tampil di sidebar
  const [userName, setUserName] = useState('')

  // 11. State untuk menyimpan role user (pengunjung/petugas)
  const [userRole, setUserRole] = useState('')

  // State sidebar ciut (hanya ikon). Nilai awal dibaca dari localStorage agar pilihan petugas tetap diingat.
  const [ciut, setCiut] = useState(() => {
    try { return localStorage.getItem('sidebarCiut') === '1' } catch { return false }
  })
  // Setiap kali berubah: simpan pilihan & beri kelas pada <html> agar lebar konten ikut menyesuaikan (lihat index.css)
  useEffect(() => {
    try { localStorage.setItem('sidebarCiut', ciut ? '1' : '0') } catch { /* abaikan jika storage tidak tersedia */ }
    document.documentElement.classList.toggle('sidebar-ciut', ciut)
  }, [ciut])

  // 12. useEffect: Update nama dan role user saat data user berubah
  useEffect(() => {
    if (user) {
      // Jika data user ada dari AuthContext, gunakan data tersebut
      setUserName(user.profile?.nama || user.name || 'User')
      setUserRole(user.profile?.role || 'pengunjung')
    } else {
      // Fallback: baca dari localStorage jika AuthContext belum terisi
      setUserName(localStorage.getItem('userName') || 'User')
      setUserRole(localStorage.getItem('userRole') || 'pengunjung')
    }
  }, [user])

  // 13. Fungsi untuk menangani proses logout
  const handleLogout = async () => {
    // Petugas pelayanan: ingatkan dulu bila masih ada antrean yang belum diselesaikan
    const pengingat = await ingatkanSebelumKeluar({ peran: userRole, tanya, navigate })
    if (pengingat === 'selesaikan') return
    // Konfirmasi dulu agar tidak keluar karena salah klik (dilewati jika sudah memilih "Tetap Keluar")
    if (pengingat !== 'tetap') {
      const yakin = await tanya({
        varian: 'peringatan',
        ikon: 'keluar',
        judul: 'Keluar dari akun?',
        pesan: 'Anda perlu login kembali untuk menggunakan SAPA DINSOS.',
        teksYa: 'Ya, Keluar',
      })
      if (!yakin) return
    }
    try {
      // Panggil fungsi logout dari AuthContext (akan clear token di backend)
      await logout()
    } catch (err) {
      console.error('Logout error:', err)
    }
    // Hapus semua data user dari localStorage
    localStorage.removeItem('isLoggedIn')
    localStorage.removeItem('userRole')
    localStorage.removeItem('userName')
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    // Redirect ke halaman login
    navigate('/login')
  }

  // 14. Fungsi untuk mengecek apakah path sedang aktif
  // Saat halaman berganti (misal menu diklik di HP), tutup menu samping
  useEffect(() => {
    onTutup()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lokasi.pathname])

  // Halaman Usulan Ditolak adalah bagian dari Rekap Layanan, jadi menu Rekap tetap menyala
  const isActive = (path) => lokasi.pathname === path || (path === '/rekap-layanan' && lokasi.pathname === '/usulan-ditolak')

  // 15. Daftar menu sidebar dengan role yang diizinkan
  // Setiap menu memiliki path, label, ikon, dan array roles
  const menuItems = [
    {
      path: '/',
      label: 'Dashboard',
      icon: LayoutDashboard,
      roles: ['pengunjung']  // Hanya untuk pengunjung
    },
    {
      path: '/informasi',
      label: 'Informasi Pelayanan',
      icon: FileText,
      // Pengunjung & petugas pendaftaran (meja depan, sering dijaga siswa PKL yang perlu
      // mengecek persyaratan). Petugas pelayanan tidak perlu menu ini.
      roles: ['pengunjung', 'petugas_pendaftaran']
    },
    {
      path: '/antrean',
      label: 'Antrean',
      icon: Ticket,
      roles: ['pengunjung']  // Hanya untuk pengunjung
    },
    {
      path: '/riwayat',
      label: 'Riwayat Antrean',
      icon: Calendar,
      roles: ['pengunjung']  // Hanya untuk pengunjung
    },
    {
      path: '/petugas',
      label: 'Dashboard Petugas',
      icon: Users,
      roles: ['petugas_pendaftaran', 'petugas_pelayanan']  // Hanya untuk petugas
    },
    {
      path: '/scan-qr',
      label: 'Scan Barcode',
      icon: QrCode,
      roles: ['petugas_pendaftaran']  // Hanya petugas pendaftaran yang boleh scan
    },
    {
      path: '/rekap-layanan',
      label: 'Rekap Layanan',
      icon: BarChart3,
      roles: ['petugas_pendaftaran', 'petugas_pelayanan']  // Rekap permohonan per jenis layanan
    },
    {
      path: '/pemantauan',
      label: 'Pemantauan',
      icon: Activity,
      roles: ['pemantau']  // Akun pemantau (pimpinan / pembuat sistem): grafik & data, hanya melihat
    },
    {
      path: '/kelola-pemantau',
      label: 'Kelola Pemantau',
      icon: UserCog,
      roles: ['pemantau'],
      kelola: true  // Hanya muncul untuk pemantau pengelola (misalnya Ibu Sekdis)
    },
    {
      path: '/kelola-petugas',
      label: 'Kelola Petugas',
      icon: UsersRound,
      roles: ['pemantau'],
      kelola: true  // Tambah / ganti / nonaktifkan akun petugas (hanya pemantau pengelola)
    },
    {
      path: '/data-kunjungan',
      label: 'Data Kunjungan',
      icon: ClipboardList,
      roles: ['petugas_pendaftaran', 'petugas_pelayanan']  // Daftar semua pengunjung + jumlah per petugas (unduh Excel/PDF)
    },
    // Catatan: menu "Riwayat Perubahan" sengaja DISEMBUNYIKAN dari sidebar.
    // Pencatatan tetap berjalan otomatis di database (tabel riwayat_perubahan),
    // dan halamannya masih bisa dibuka lewat alamat /riwayat-perubahan bila diperlukan (mis. saat sidang).
    {
      path: '/layar',
      label: 'Layar Antrean (TV)',
      icon: MonitorPlay,
      roles: ['petugas_pendaftaran', 'petugas_pelayanan', 'pemantau'],
      tabBaru: true  // Dibuka di tab baru agar dashboard petugas tetap terbuka
    },
    {
      path: '/panduan',
      label: 'Panduan',
      icon: HelpCircle,
      roles: ['pengunjung', 'petugas_pendaftaran', 'petugas_pelayanan']
    },
    {
      path: '/pengaturan',
      label: 'Pengaturan Akun',
      icon: Settings,
      roles: ['pengunjung', 'petugas_pendaftaran', 'petugas_pelayanan', 'pemantau']
    }
  ]

  // Menu yang ditaruh di kotak bawah (bantuan & akun), sisanya menjadi menu utama di atas
  const PATH_BAWAH = ['/panduan', '/pengaturan']

  // 16. Filter menu berdasarkan role user yang sedang login
  // Hanya menu yang role-nya sesuai dengan userRole yang akan ditampilkan
  const filteredMenu = menuItems.filter(item => {
    // Jika menu tidak punya properti roles, tampilkan untuk semua
    if (!item.roles) return true
    // Menu khusus pengelola akun pemantau
    if (item.kelola && !user?.profile?.kelola_pemantau) return false
    // Tampilkan menu hanya jika userRole ada di array roles
    return item.roles.includes(userRole)
  })

  // Menu utama (atas) dan menu kotak bawah
  const menuUtama = filteredMenu.filter((m) => !PATH_BAWAH.includes(m.path))
  const menuBawah = filteredMenu.filter((m) => PATH_BAWAH.includes(m.path))

  // Satu tombol menu. title = keterangan yang muncul saat kursor diarahkan (berguna ketika sidebar ciut)
  const ItemMenu = ({ item }) => (
    <Link
      to={item.path}
      title={item.label}
      // Menu bertanda tabBaru (Layar Antrean) dibuka di tab browser baru
      target={item.tabBaru ? '_blank' : undefined}
      rel={item.tabBaru ? 'noopener noreferrer' : undefined}
      // Tambahkan class 'active' jika path sedang aktif
      className={`sidebar-menu-item ${isActive(item.path) ? 'active' : ''}`}
    >
      <item.icon size={19} strokeWidth={2} className="menu-icon" />
      <span className="menu-teks">{item.label}</span>
    </Link>
  )

  // Nama peran yang mudah dibaca
  const namaPeran = userRole === 'petugas_pendaftaran' ? 'Petugas Pendaftaran'
    : userRole === 'petugas_pelayanan' ? 'Petugas Pelayanan'
      : userRole === 'pemantau' ? 'Pemantau' : 'Pengunjung'

  // 17. Return JSX: Struktur tampilan sidebar
  return (
    // Kelas "terbuka" membuat sidebar muncul di layar HP; kelas "ciut" = hanya ikon (lihat Sidebar.css)
    <aside className={`sidebar ${terbuka ? 'terbuka' : ''} ${ciut ? 'ciut' : ''}`}>
      {/* Baris atas: label MENU + tombol ciutkan/lebarkan */}
      <div className="sidebar-kepala">
        <span className="sidebar-menu-label">MENU</span>
        <button
          type="button"
          className="sidebar-ciut-btn"
          onClick={() => setCiut(!ciut)}
          title={ciut ? 'Lebarkan menu' : 'Ciutkan menu'}
          aria-label={ciut ? 'Lebarkan menu' : 'Ciutkan menu'}
        >
          {ciut ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>

      {/* Menu utama */}
      <nav className="sidebar-menu">
        {menuUtama.map((item) => <ItemMenu key={item.path} item={item} />)}
      </nav>

      {/* Garis pemisah */}
      <div className="sidebar-garis" />

      {/* Kotak menu bawah: Panduan, Pengaturan Akun, Logout */}
      <div className="sidebar-kotak">
        {menuBawah.map((item) => <ItemMenu key={item.path} item={item} />)}
        {/* Tombol Logout (meminta konfirmasi dulu) */}
        <button onClick={handleLogout} className="sidebar-menu-item sidebar-logout" title="Logout">
          <LogOut size={19} strokeWidth={2} className="menu-icon" />
          <span className="menu-teks">Logout</span>
        </button>
      </div>

      {/* Profil di paling bawah (margin-top: auto mendorongnya ke bawah) */}
      <div className="sidebar-footer">
        <div className="sidebar-garis" />
        <div className="sidebar-user-info" title={`${userName} • ${namaPeran}`}>
          <FotoProfil path={user?.profile?.foto_path} nama={userName} ukuran={42} />
          <div className="sidebar-user-teks menu-teks">
            <span className="user-name">{userName}</span>
            <span className="user-role">{namaPeran}</span>
          </div>
        </div>
      </div>
    </aside>
  )
}

// 18. Export komponen Sidebar agar bisa digunakan di App.jsx
export default Sidebar