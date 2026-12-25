
 // ========================================
 // FILE: InformasiPelayanan.jsx
 // ========================================

 // Mengimpor hook useState dari React untuk mengelola state atau data yang dapat berubah.
import { useState, useEffect } from 'react'
import api from '../lib/api'
// Navigasi ke Dashboard saat tombol "Ambil Nomor Antrean" diklik
import { useNavigate } from 'react-router-dom'
// Data login: kartu ajakan ambil antrean hanya untuk pengunjung
import { useAuth } from '../context/AuthContext'
// Banner biru ringkas yang sama dengan halaman Profil (25 Des 2026)
import BannerHalaman from '../components/BannerHalaman'
// Nama instansi, alamat, hari & jam pelayanan (satu sumber)
import { INSTANSI, ALAMAT_KANTOR, HARI_LAYANAN, JAM_LAYANAN } from '../lib/merek'

// Mengimpor kumpulan ikon dari library lucide-react.
// Setiap ikon digunakan sebagai elemen visual untuk memperjelas informasi pada halaman.
import {
  FileText,      // Ikon dokumen persyaratan
  ChevronDown,   // Ikon panah pada pilihan layanan
  CheckCircle2,  // Ikon centang di setiap persyaratan
  Info,          // Ikon petunjuk pelayanan
  Calendar,      // Ikon hari pelayanan
  Clock,         // Ikon jam operasional
  MapPin,        // Ikon lokasi kantor
  Ticket,        // Ikon tiket antrean
  ArrowRight     // Ikon panah pada tombol
} from 'lucide-react'

// Mengimpor file CSS yang berisi pengaturan tampilan dan desain halaman Informasi Pelayanan.
import './InformasiPelayanan.css'

// 4. Definisi komponen utama Halaman Informasi Pelayanan
// Komponen ini bertanggung jawab untuk menampilkan seluruh informasi layanan Dinas Sosial.
function InformasiPelayanan() {

  // 5. State untuk menyimpan layanan yang sedang dipilih user di dropdown
  // Nilai awal = layanan pertama (Pengusulan PBI Jamkesda). Setelah data dari database
  // dimuat, pilihan otomatis disesuaikan dengan layanan pertama yang tersedia.
  // useState digunakan agar tampilan persyaratan dapat berubah sesuai pilihan pengguna.
  const [selectedLayanan, setSelectedLayanan] = useState('Pengusulan PBI Jamkesda')

  // Navigasi & peran pengguna (petugas tidak melihat ajakan ambil antrean)
  const navigate = useNavigate()
  const { user } = useAuth()
  const bolehAmbilAntrean = (user?.profile?.role || 'pengunjung') === 'pengunjung'

  // 7. Data statis untuk persyaratan berdasarkan jenis layanan yang dipilih
  // Object ini menggunakan nama layanan sebagai key dan daftar persyaratan sebagai value.
  // Setiap layanan memiliki persyaratan dokumen yang berbeda.
  // Isinya sama dengan persyaratan resmi dari petugas (dipakai hanya jika database gagal dimuat).
  const persyaratanData = {
    'Pengusulan PBI Jamkesda': [
      'Kartu Keluarga (KK)',
      'Kartu Tanda Penduduk (KTP)',
      'Surat Keterangan Tidak Mampu (SKTM)',
      'Surat Rujukan / Surat Kontrol / Surat Keterangan Kehamilan',
      'Buku KIA (bagi ibu hamil)'
    ],
    'Re Aktivasi PBI APBN': [
      'Kartu Keluarga (KK)',
      'Kartu Tanda Penduduk (KTP)',
      'Surat Keterangan Tidak Mampu (SKTM)',
      'Surat Rujukan / Surat Kontrol / Surat Keterangan Kehamilan',
      'Buku KIA (bagi ibu hamil)'
    ],
    'Pengecekan Desil': [
      'Kartu Keluarga (KK)',
      'Kartu Tanda Penduduk (KTP)',
      'Surat Keterangan Tidak Mampu (SKTM)'
    ],
    'Penerbitan Suket DTSEN': [
      'Kartu Keluarga (KK)',
      'Kartu Tanda Penduduk (KTP)',
      'Surat Keterangan Tidak Mampu (SKTM)'
    ],
    'Konsultasi Bansos': [
      'Kartu Keluarga (KK) atau Kartu Tanda Penduduk (KTP)'
    ],
    'Pengaduan': [
      'Kartu Tanda Penduduk (KTP) atau Kartu Keluarga (KK)'
    ],
    'Penerbitan Surat Rekomendasi JPKM': [
      'Kartu Keluarga (KK)',
      'Kartu Tanda Penduduk (KTP)',
      'Surat Keterangan Tidak Mampu (SKTM)',
      'Surat Rujukan dari Faskes 1'
    ]
  }

  // 7b. Persyaratan TERBARU dari database (GET /layanans). Jika gagal dimuat, pakai data statis di atas.
  const [persyaratanServer, setPersyaratanServer] = useState({})
  useEffect(() => {
    api.get('/layanans')
      .then((res) => {
        const hasil = {}
        ;(res.data || []).forEach((l) => {
          // Kolom persyaratan disimpan per baris (dipisah "Enter")
          const daftar = (l.persyaratan || '').split('\n').map((x) => x.trim()).filter(Boolean)
          if (daftar.length) hasil[l.nama_layanan] = daftar
        })
        setPersyaratanServer(hasil)
        // Jika layanan yang sedang dipilih tidak ada di database, pilih layanan pertama
        const nama = Object.keys(hasil)
        if (nama.length) setSelectedLayanan((lama) => (hasil[lama] ? lama : nama[0]))
      })
      .catch(() => {})
  }, [])
  const dataPersyaratan = Object.keys(persyaratanServer).length ? persyaratanServer : persyaratanData

  // 8. Data statis untuk alur/petunjuk pelayanan kepada masyarakat
  // Array ini berisi urutan langkah yang harus dilakukan masyarakat ketika mengakses pelayanan.
  // Setiap objek memiliki nomor urut, judul langkah, dan deskripsi.
  const petunjukPelayanan = [
    { nomor: 1, title: 'Pilih Layanan', deskripsi: 'Tentukan jenis layanan yang Anda butuhkan.' },
    { nomor: 2, title: 'Siapkan Persyaratan', deskripsi: 'Lengkapi dokumen sesuai ketentuan layanan.' },
    { nomor: 3, title: 'Ambil Nomor Antrean', deskripsi: 'Lakukan pengambilan nomor antrean secara online.' },
    { nomor: 4, title: 'Scan Barcode & Tunggu', deskripsi: 'Datang ke kantor pada hari yang sama, tunjukkan QR Code ke meja pendaftaran, lalu tunggu nomor Anda dipanggil.' },
    { nomor: 5, title: 'Proses Pelayanan', deskripsi: 'Petugas akan memverifikasi dokumen dan memberikan layanan.' }
  ]

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8">

      {/* --- BAGIAN 1: BANNER JUDUL (biru ringkas, 25 Des 2026) --- */}
      {/* Tombol "Ambil Nomor Antrean" dipindah ke banner (hanya pengunjung), menggantikan kartu ajakan besar di bawah */}
      <div className="mb-6">
        <BannerHalaman
          ikon={FileText}
          label={INSTANSI}
          judul="Informasi Pelayanan"
          keterangan="Persyaratan dokumen, alur pelayanan, dan jam operasional."
          aksi={bolehAmbilAntrean && (
            <button
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#0d5bc4] shadow-sm transition hover:bg-blue-50"
            >
              <Ticket size={18} />
              Ambil Nomor Antrean
              <ArrowRight size={16} />
            </button>
          )}
        />
      </div>

      {/* --- BAGIAN 2: PERSYARATAN & PETUNJUK (2 KOLOM) --- */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">

        {/* Kolom Kiri: Persyaratan Pelayanan */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
          <div className="flex items-center gap-2.5 pb-3 mb-4 border-b border-slate-100">
            <FileText size={22} strokeWidth={2} className="text-[#1565c0]" />
            <h3 className="text-lg font-bold text-[#0f1e33]">Persyaratan Pelayanan</h3>
          </div>

          {/* Pilihan layanan: saat diganti, daftar persyaratan ikut berubah */}
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">Pilih Layanan</label>
          <div className="relative mb-3">
            <select
              value={selectedLayanan}
              onChange={(e) => setSelectedLayanan(e.target.value)}
              className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-4 py-2.5 pr-11 font-medium text-slate-800 shadow-sm focus:outline-none focus:border-[#1976d2] focus:ring-4 focus:ring-blue-100"
            >
              {/* Object.keys() mengambil seluruh nama layanan sebagai pilihan dropdown */}
              {Object.keys(dataPersyaratan).map((layanan) => (
                <option key={layanan} value={layanan}>{layanan}</option>
              ))}
            </select>
            <ChevronDown size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[#1565c0]" />
          </div>

          {/* Daftar dokumen yang harus disiapkan (kotak judul "Persyaratan ..." dihapus karena sama dengan pilihan di atas) */}
          <ul className="divide-y divide-slate-100">
            {(dataPersyaratan[selectedLayanan] || []).map((item, index) => (
              <li key={index} className="flex items-start gap-2.5 py-2.5 text-sm text-slate-800">
                <CheckCircle2 size={18} strokeWidth={2} className="text-green-600 flex-shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Kolom Kanan: Petunjuk Pelayanan (langkah bernomor dengan garis penghubung) */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
          <div className="flex items-center gap-2.5 pb-3 mb-4 border-b border-slate-100">
            <Info size={22} strokeWidth={2} className="text-[#1565c0]" />
            <h3 className="text-lg font-bold text-[#0f1e33]">Petunjuk Pelayanan</h3>
          </div>
          <ol className="relative">
            {petunjukPelayanan.map((item, i) => (
              <li key={item.nomor} className="relative flex gap-3 pb-4 last:pb-0">
                {/* Garis tegak penghubung antar nomor (tidak ada di langkah terakhir) */}
                {i < petunjukPelayanan.length - 1 && (
                  <span className="absolute left-[15px] top-8 bottom-0 w-0.5 bg-blue-100" aria-hidden="true" />
                )}
                {/* Bulatan nomor langkah */}
                <span className="relative z-10 flex w-8 h-8 flex-shrink-0 items-center justify-center rounded-full bg-[#1976d2] text-sm font-bold text-white ring-4 ring-blue-100">
                  {item.nomor}
                </span>
                <div>
                  <h4 className="text-sm font-bold text-[#0f1e33]">{item.title}</h4>
                  <p className="text-sm text-slate-600">{item.deskripsi}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* --- BAGIAN 3: INFORMASI OPERASIONAL (satu baris, 3 kotak kecil) --- */}
      {/* Kartu ajakan besar "Siap Mendapatkan Pelayanan?" dihapus (25 Des 2026); tombolnya pindah ke banner */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
        <div className="flex items-center gap-2.5 mb-3">
          <Clock size={22} strokeWidth={2} className="text-[#1565c0]" />
          <h3 className="text-lg font-bold text-[#0f1e33]">Informasi Operasional</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            [Calendar, 'Hari Pelayanan', HARI_LAYANAN],
            [Clock, 'Jam Operasional', JAM_LAYANAN],
            [MapPin, 'Lokasi', ALAMAT_KANTOR],
          ].map(([Ikon, label, nilai]) => (
            <div key={label} className="flex items-start gap-3 rounded-xl bg-slate-50 px-4 py-3">
              <Ikon size={20} strokeWidth={2} className="text-[#1565c0] flex-shrink-0 mt-0.5" />
              <div>
                <span className="block text-xs text-slate-500">{label}</span>
                <span className="block text-sm font-bold text-[#0f1e33]">{nilai}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}


export default InformasiPelayanan
