// ========================================
// FILE: petugas/DashboardPendaftaran.jsx
// DESKRIPSI: Dashboard PETUGAS PENDAFTARAN (meja pendaftaran).
// Sesuai alur:
//  1. Pengunjung online  -> petugas SCAN BARCODE -> status TERVERIFIKASI
//  2. Pengunjung langsung -> petugas input data -> nomor dibuat & LANGSUNG terverifikasi
//     -> petugas memberikan KARTU NOMOR (kartu cetak 001-100) yang sama dengan nomor di sistem.
//     (Fitur cetak tiket dihapus atas masukan Kabid saat uji coba 7 Desember 2026.)
//  3. Antrean yang salah input / pengunjung pulang -> dibatalkan
//  4. Pengunjung DITOLAK yang kembali hari itu juga dengan persyaratan lengkap -> tombol
//     "Persyaratan Lengkap": nomor tetap sama, masuk antrean paling depan (masukan Dinsos 15 Des 2026)
// Data diperbarui otomatis setiap 10 detik.
// ========================================
// useState = simpan data; useCallback = simpan fungsi agar tidak dibuat ulang
import { useState, useCallback } from 'react'
// useNavigate = pindah halaman lewat kode
import { useNavigate } from 'react-router-dom'
import {
  // Ikon-ikon dari lucide-react
  UsersRound, Clock3, CheckCircle2, ShieldCheck, QrCode, ArrowRight,
  UserPlus, X, XCircle, Loader2, Search, IdCard, FileCheck2,
} from 'lucide-react'
// Klien API (penerjemah ke Supabase, lihat lib/api.js)
import api from '../../lib/api'
// Fungsi bantu format jam, pesan error, dan alamat singkat
import { formatJam, pesanError, alamatSingkat } from '../../lib/antrean'
// Kolom buku tamu (nama, HP, desa, kecamatan, keperluan)
import FormDataTamu, { DATA_TAMU_KOSONG } from '../../components/FormDataTamu'
// Data petugas yang login
import { useAuth } from '../../context/AuthContext'
// Notifikasi kecil di pojok layar
import { useToast } from '../../components/ToastProvider'
// Jendela konfirmasi buatan sendiri (dengan kolom alasan)
import { useDialog } from '../../components/DialogProvider'
import {
  // Komponen kecil bersama untuk dashboard petugas
  BannerSapaan, StatRingkas, BadgeStatus, BadgeJenis, PesanGagal, usePolling,
  // Tanda & tombol untuk pengunjung ditolak yang kembali dengan persyaratan lengkap
  BadgeKembali, lanjutkanPersyaratanLengkap,
} from './komponen'
// Kotak pilihan layanan yang dikelompokkan per jenis
import PilihLayanan from '../../components/PilihLayanan'
// Gaya tampilan dashboard petugas
import '../DashboardPetugas.css'

// Data diperbarui otomatis setiap 10 detik
const REFRESH_INTERVAL = 10000
// Isi awal form daftar langsung
const FORM_KOSONG = { ...DATA_TAMU_KOSONG, layanan_id: '' }

// Komponen Dashboard Petugas Pendaftaran
export default function DashboardPendaftaran() {
  const navigate = useNavigate()
  const toast = useToast()
  // Fungsi untuk menampilkan jendela konfirmasi
  const tanya = useDialog()
  const { user } = useAuth()

  // --- Data dari backend ---
  const [stats, setStats] = useState(null)
  const [antreans, setAntreans] = useState([])
  const [layanans, setLayanans] = useState([])
  const [loadingAwal, setLoadingAwal] = useState(true)
  const [errorMessage, setErrorMessage] = useState(null)

  // --- Form daftar langsung ---
  const [form, setForm] = useState(FORM_KOSONG)
  const [menyimpan, setMenyimpan] = useState(false)
  const [errorForm, setErrorForm] = useState('')
  const [errorKolom, setErrorKolom] = useState({})

  // Antrean yang baru dibuat / dipilih (jendela "Berikan kartu nomor")
  const [tiket, setTiket] = useState(null)
  const [memverifikasi, setMemverifikasi] = useState(false)

  // Filter tabel
  const [filter, setFilter] = useState('menunggu')
  const [cari, setCari] = useState('')

  // Ambil statistik + daftar antrean hari ini
  // Ambil statistik (GET /dashboard/stats) dan antrean hari ini (GET /antreans/today) sekaligus
  const fetchData = useCallback(async () => {
    try {
      const [statsRes, antreanRes] = await Promise.all([
        api.get('/dashboard/stats'),
        api.get('/antreans/today'),
      ])
      setStats(statsRes.data.stats)
      setAntreans(antreanRes.data || [])
      setErrorMessage(null)
    } catch (err) {
      setErrorMessage(pesanError(err, 'Gagal memperbarui data.') + ' Data terakhir tetap ditampilkan.')
    } finally {
      setLoadingAwal(false)
    }
  }, [])

  // Jalankan fetchData sekarang dan setiap 10 detik
  usePolling(fetchData, REFRESH_INTERVAL)

  // Daftar layanan cukup diambil sekali
  usePolling(async () => {
    if (layanans.length) return
    try {
      const res = await api.get('/layanans')
      // Layanan "khusus petugas pelayanan" (misal Disposisi Bidang) tidak dipilih di meja pendaftaran
      setLayanans((res.data || []).filter((l) => !l.khusus_petugas))
    } catch { /* dicoba lagi pada putaran berikutnya */ }
  }, 60000)

  // Simpan pendaftaran langsung
  // Simpan pendaftaran LANGSUNG (POST /api/antreans/langsung)
  const handleDaftarLangsung = async (e) => {
    e.preventDefault()
    setErrorForm('')
    setErrorKolom({})

    // Cegah nama ganda: jika nama ini tadi DITOLAK hari ini, tawarkan memakai nomor lama
    const namaBaru = (form.nama_pengunjung || '').trim().toLowerCase()
    const pernahDitolak = antreans.find((a) =>
      a.status === 'selesai' && a.hasil === 'ditolak' && (a.nama_tampil || '').trim().toLowerCase() === namaBaru)
    if (namaBaru && pernahDitolak) {
      const pakaiLama = await tanya({
        varian: 'info',
        judul: 'Pengunjung ini tadi ditolak',
        pesan: 'Jika ia kembali dengan persyaratan lengkap, pakai nomor lama agar tidak ada nama ganda hari ini. ' +
          'Pilih "Buat nomor baru" hanya jika orangnya berbeda.',
        antrean: { nomor: pernahDitolak.nomor_antrean, nama: pernahDitolak.nama_tampil, keterangan: pernahDitolak.layanan?.nama_layanan },
        teksYa: 'Pakai nomor lama',
        teksTidak: 'Buat nomor baru',
      })
      if (pakaiLama) {
        const berhasil = await lanjutkanPersyaratanLengkap({ antrean: dataTombolLengkap(pernahDitolak), tanya, toast })
        if (berhasil) { setForm(FORM_KOSONG); fetchData() }
        return
      }
    }

    setMenyimpan(true)
    try {
      const res = await api.post('/antreans/langsung', form)
      let antrean = res.data.antrean
      setForm(FORM_KOSONG)
      // Pengunjung sudah di depan petugas -> langsung diverifikasi (masuk antrean pelayanan)
      try {
        const ver = await api.post('/antreans/verify-qr', { qr_data: antrean.kode_barcode })
        antrean = { ...antrean, ...ver.data.antrean, layanan: ver.data.antrean.layanan || antrean.layanan }
        toast.success(`Nomor ${antrean.nomor_antrean} masuk ke antrean pelayanan.`)
      } catch {
        // Jika verifikasi otomatis gagal, petugas bisa menekan tombol "Verifikasi" di jendela nomor
        toast.success(`Nomor ${antrean.nomor_antrean} berhasil dibuat. Silakan verifikasi.`)
      }
      // Tampilkan jendela nomor (petugas memberikan kartu nomor yang sama)
      setTiket(antrean)
      fetchData()
    } catch (err) {
      setErrorForm(pesanError(err, 'Gagal menyimpan pendaftaran.'))
      const errBackend = err.response?.data?.errors || {}
      setErrorKolom(Object.fromEntries(Object.entries(errBackend).map(([k, v]) => [k, v[0]])))
    } finally {
      setMenyimpan(false)
    }
  }

  // Pengunjung langsung yang masih "menunggu" -> verifikasi (POST /api/antreans/verify-qr)
  const verifikasiSekarang = async () => {
    if (!tiket?.kode_barcode) return
    setMemverifikasi(true)
    try {
      const res = await api.post('/antreans/verify-qr', { qr_data: tiket.kode_barcode })
      toast.success(`${res.data.antrean.nomor_antrean} terverifikasi dan masuk ke daftar petugas pelayanan.`)
      setTiket(null)
      fetchData()
    } catch (err) {
      toast.error(pesanError(err, 'Gagal memverifikasi.'))
    } finally {
      setMemverifikasi(false)
    }
  }

  // Batalkan antrean dengan alasan (PUT /api/antreans/{id}/batal)
  const batalkan = async (antrean) => {
    // Tampilkan jendela konfirmasi + kolom alasan, lalu tunggu jawaban petugas
    const hasil = await tanya({
      varian: 'bahaya',
      ikon: 'batal',
      judul: 'Batalkan antrean?',
      pesan: 'Antrean yang dibatalkan tidak bisa dipulihkan.',
      antrean: { nomor: antrean.nomor_antrean, nama: antrean.nama_tampil, keterangan: antrean.layanan?.nama_layanan },
      input: {
        label: 'Alasan pembatalan',
        placeholder: 'Tulis alasan (boleh dikosongkan)',
        pilihanCepat: ['Salah input data', 'Pengunjung pulang', 'Pendaftaran ganda', 'Persyaratan belum lengkap'],
      },
      teksYa: 'Ya, Batalkan',
    })
    if (!hasil) return // petugas menekan "Batal"
    const alasan = hasil.alasan
    try {
      const res = await api.put(`/antreans/${antrean.id}/batal`, { alasan })
      toast.success(res.data.message)
      fetchData()
    } catch (err) {
      toast.error(pesanError(err, 'Gagal membatalkan antrean.'))
    }
  }

  // Data yang ditampilkan di jendela konfirmasi "Persyaratan Lengkap"
  const dataTombolLengkap = (a) => ({
    id: a.id, nomor_antrean: a.nomor_antrean, nama: a.nama_tampil,
    layanan: a.layanan?.nama_layanan, syarat_kurang: a.syarat_kurang,
  })

  // Tombol "Persyaratan Lengkap" ditekan pada baris antrean yang ditolak
  const persyaratanLengkap = async (a) => {
    const berhasil = await lanjutkanPersyaratanLengkap({ antrean: dataTombolLengkap(a), tanya, toast })
    if (berhasil) fetchData()
  }

  // Apakah antrean ini selesai dengan hasil DITOLAK
  const ditolak = (a) => a.status === 'selesai' && a.hasil === 'ditolak'

  // Data tabel sesuai filter & pencarian
  // Saring tabel berdasarkan tab status dan kata pencarian
  const kataCari = cari.trim().toLowerCase()
  const dataTabel = antreans
    .filter((a) => filter === 'semua' || (filter === 'ditolak' ? ditolak(a) : a.status === filter))
    .filter((a) => !kataCari ||
      a.nomor_antrean.toLowerCase().includes(kataCari) ||
      (a.nama_tampil || '').toLowerCase().includes(kataCari) ||
      alamatSingkat(a).toLowerCase().includes(kataCari))

  // Hitung jumlah antrean untuk status tertentu (angka di tombol tab)
  const jumlah = (status) => antreans.filter((a) => (status === 'ditolak' ? ditolak(a) : a.status === status)).length

  // Tampilan saat data pertama kali dimuat
  if (loadingAwal) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="loading-spinner"></div>
        <span className="ml-3 text-gray-600">Memuat data...</span>
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 space-y-5 max-w-7xl mx-auto">
      {/* Judul polos "Dashboard Pendaftaran" dihapus (14 Des 2026) karena sudah ada banner sapaan di bawahnya,
          supaya tampilan lebih rapi. Hanya tampilan yang berubah, data antrean tidak tersentuh. */}

      {/* Pesan kuning jika gagal memperbarui data */}
      <PesanGagal pesan={errorMessage} onCobaLagi={fetchData} />

      {/* Banner biru RINGKAS (25 Des 2026), sama dengan Dashboard Pelayanan & Dashboard Pengunjung */}
      <BannerSapaan ringkas judul="Dashboard Pendaftaran" nama={user?.profile?.nama || 'Petugas'} subjudul="Verifikasi kehadiran pengunjung sebelum masuk antrean pelayanan." />

      {/* --- STATISTIK (25 Des 2026) --- */}
      {/* Empat kartu besar diganti satu baris tipis agar form Daftar Langsung lebih cepat terlihat.
          Keterangan lengkap tiap angka muncul saat kursor diarahkan ke kotaknya. */}
      <StatRingkas daftar={[
        { ikon: <UsersRound size={18} />, warna: 'blue', label: 'Total Antrean Hari Ini', nilai: stats?.total ?? 0,
          kecil: `Online ${stats?.online ?? 0} • Langsung ${stats?.langsung ?? 0}`, ket: 'Seluruh antrean hari ini' },
        { ikon: <Clock3 size={18} />, warna: 'orange', label: 'Menunggu Verifikasi', nilai: stats?.menunggu ?? 0, ket: 'Belum scan barcode' },
        { ikon: <ShieldCheck size={18} />, warna: 'green', label: 'Terverifikasi', nilai: stats?.terverifikasi ?? 0, ket: 'Menunggu diambil petugas pelayanan' },
        { ikon: <CheckCircle2 size={18} />, warna: 'red', label: 'Selesai Dilayani', nilai: stats?.selesai ?? 0,
          kecil: `Dibatalkan ${stats?.dibatalkan ?? 0}`, ket: 'Selesai dilayani hari ini' },
      ]} />

      {/* --- AKSI: DAFTAR LANGSUNG (+ tombol kecil scan barcode) --- */}
      {/* Scan barcode dibuat KECIL (tombol di pojok kartu) karena hampir semua pengunjung datang langsung;
          kartu besar "Scan Barcode Pengunjung" diganti supaya form daftar langsung lebih lega (masukan 10 Des 2026).
          Halaman scan tetap bisa dibuka dari tombol ini atau menu "Scan Barcode" di samping. */}
      <div>
        {/* Form daftar langsung (lebar penuh) */}
        <form onSubmit={handleDaftarLangsung} className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <UserPlus className="text-[#1976d2]" />
            <h3 className="flex-1 text-lg font-bold text-gray-800">Daftar Langsung (Datang ke Kantor)</h3>
            {/* Tombol kecil untuk pengunjung yang daftar ONLINE (membawa barcode) */}
            <button
              type="button"
              onClick={() => navigate('/scan-qr')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-sm font-semibold text-[#1565c0] hover:bg-blue-100"
              title="Untuk pengunjung yang daftar online (kamera atau alat scanner USB)"
            >
              <QrCode size={16} /> Scan Barcode Online <ArrowRight size={15} />
            </button>
          </div>
          {errorForm && <div className="bg-red-50 border border-red-200 text-red-600 px-3 py-2 rounded-lg text-sm">{errorForm}</div>}
          {/* Kolom buku tamu (nomor HP boleh kosong untuk warga yang tidak punya HP) */}
          <FormDataTamu
            data={form}
            onUbah={(kolom, nilai) => setForm((f) => ({ ...f, [kolom]: nilai }))}
            hpWajib={false}
            errors={errorKolom}
          />
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-gray-700">Jenis Layanan *</label>
            {/* Pilihan layanan dikelompokkan per jenis, bisa dicari (komponen PilihLayanan) */}
            <PilihLayanan
              layanans={layanans}
              value={form.layanan_id}
              onChange={(id) => setForm((f) => ({ ...f, layanan_id: id }))}
              placeholder="Pilih jenis layanan"
              required
            />
          </div>
          <button type="submit" disabled={menyimpan} className="w-full py-3 rounded-xl bg-[#1976d2] hover:bg-[#1565c0] text-white font-semibold flex items-center justify-center gap-2 shadow-md shadow-blue-200 transition hover:-translate-y-0.5 disabled:opacity-50">
            {menyimpan ? <><Loader2 size={18} className="animate-spin" /> Menyimpan...</> : <><UserPlus size={18} /> Buat Nomor Antrean</>}
          </button>
        </form>
      </div>

      {/* --- TABEL ANTREAN HARI INI --- */}
      {/* Tabel antrean hari ini (dengan tab & pencarian) */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm">
        <div className="p-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center gap-3 justify-between">
          <div>
            <h3 className="text-lg font-bold text-gray-800">Antrean Hari Ini</h3>
            <p className="text-sm text-gray-500">Diperbarui otomatis setiap 10 detik.</p>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            {[
              ['menunggu', 'Menunggu'],
              ['terverifikasi', 'Terverifikasi'],
              // Usulan ditolak hari ini (untuk pengunjung yang kembali dengan persyaratan lengkap)
              ['ditolak', 'Ditolak'],
              ['semua', 'Semua'],
            ].map(([kunci, label]) => (
              <button
                key={kunci}
                onClick={() => setFilter(kunci)}
                className={`px-3 py-1.5 rounded-full text-sm font-medium border ${filter === kunci ? 'bg-[#1976d2] text-white border-[#1976d2]' : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'}`}
              >
                {label} ({kunci === 'semua' ? antreans.length : jumlah(kunci)})
              </button>
            ))}
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={cari}
                onChange={(e) => setCari(e.target.value)}
                placeholder="Cari nomor / nama / desa"
                className="pl-9 pr-3 py-1.5 border border-gray-300 rounded-full text-sm outline-none focus:border-[#1976d2]"
              />
            </div>
          </div>
        </div>

        {dataTabel.length === 0 ? (
          <div className="text-center py-10 text-gray-500">
            <Clock3 size={44} className="mx-auto mb-2 opacity-30" />
            <p>Tidak ada antrean pada daftar ini.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600 text-left">
                <tr>
                  <th className="px-4 py-3">No.</th>
                  <th className="px-4 py-3">Nama</th>
                  <th className="px-4 py-3">Layanan</th>
                  <th className="px-4 py-3">Jenis</th>
                  <th className="px-4 py-3">Daftar</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {/* Satu baris tabel untuk setiap antrean */}
                {dataTabel.map((a) => (
                  <tr key={a.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-bold text-[#1976d2]">{a.nomor_antrean}</td>
                    <td className="px-4 py-3">
                      <div>{a.nama_tampil}</div>
                      <div className="text-xs text-gray-500">{alamatSingkat(a)}</div>
                    </td>
                    <td className="px-4 py-3">{a.layanan?.nama_layanan || '-'}</td>
                    <td className="px-4 py-3"><BadgeJenis jenis={a.jenis_pendaftaran} /></td>
                    <td className="px-4 py-3">{formatJam(a.created_at)}</td>
                    <td className="px-4 py-3">
                      <BadgeStatus status={a.status} hasil={a.hasil} />
                      {a.status === 'dibatalkan' && a.alasan_batal && (
                        <div className="text-xs text-gray-500 mt-1">{a.alasan_batal}</div>
                      )}
                      {/* Syarat yang kurang (agar petugas tahu apa yang harus dibawa) */}
                      {ditolak(a) && a.syarat_kurang?.length > 0 && (
                        <div className="text-xs text-red-600 mt-1">Kurang: {a.syarat_kurang.join(', ')}</div>
                      )}
                      {/* Pernah ditolak lalu kembali dengan persyaratan lengkap */}
                      {a.kembali_lengkap && <div className="mt-1"><BadgeKembali /></div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        {/* Pendaftar langsung yang belum terverifikasi bisa diverifikasi dari sini */}
                        {a.jenis_pendaftaran === 'langsung' && a.kode_barcode && a.status === 'menunggu' && (
                          <button onClick={() => setTiket(a)} className="px-3 py-1.5 rounded-lg bg-green-50 text-green-700 hover:bg-green-100 font-medium inline-flex items-center gap-1">
                            <ShieldCheck size={14} /> Verifikasi
                          </button>
                        )}
                        {/* Pengunjung ditolak kembali dengan persyaratan lengkap -> antrean paling depan */}
                        {ditolak(a) && (
                          <button onClick={() => persyaratanLengkap(a)} className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-medium inline-flex items-center gap-1 whitespace-nowrap">
                            <FileCheck2 size={14} /> Persyaratan Lengkap
                          </button>
                        )}
                        {['menunggu', 'terverifikasi'].includes(a.status) && (
                          <button onClick={() => batalkan(a)} className="px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 font-medium inline-flex items-center gap-1">
                            <XCircle size={14} /> Batal
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* --- JENDELA NOMOR (setelah daftar langsung / klik "Verifikasi") --- */}
      {/* Tanpa cetak: petugas memberikan kartu nomor yang SAMA dengan nomor di sistem */}
      {tiket && (
        <div className="fixed inset-0 bg-black/50 z-[1100] flex items-center justify-center p-4" onClick={() => setTiket(null)}>
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 relative" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setTiket(null)} className="absolute right-4 top-4 text-gray-400 hover:text-gray-600" aria-label="Tutup"><X size={20} /></button>
            <div className="text-center">
              <p className="text-sm text-gray-500">Nomor Antrean</p>
              <p className="text-6xl font-extrabold text-[#1976d2] tabular-nums">{tiket.nomor_antrean}</p>
              <p className="font-semibold text-gray-800 mt-2">{tiket.nama_pengunjung || tiket.nama_tampil}</p>
              <p className="text-sm text-gray-500">{alamatSingkat(tiket)}</p>
              <p className="text-sm text-gray-500">{tiket.layanan?.nama_layanan}</p>
            </div>

            {/* Pengingat: berikan kartu nomor yang sama */}
            <div className="mt-5 flex items-center gap-3 rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
              <IdCard size={22} className="shrink-0 text-amber-600" />
              <span>Berikan <strong>kartu nomor {tiket.nomor_antrean}</strong> kepada pengunjung.</span>
            </div>

            {tiket.status === 'menunggu' ? (
              // Belum terverifikasi: verifikasi agar masuk ke daftar petugas pelayanan
              <button
                onClick={verifikasiSekarang}
                disabled={memverifikasi}
                className="mt-3 w-full py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white font-bold inline-flex items-center justify-center gap-2 shadow-md shadow-green-200 disabled:opacity-50"
              >
                {memverifikasi ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={18} />} Verifikasi
              </button>
            ) : (
              // Sudah terverifikasi: tinggal tutup
              <>
                <p className="mt-3 text-center text-sm font-semibold text-green-700 inline-flex w-full items-center justify-center gap-1.5">
                  <ShieldCheck size={16} /> Sudah masuk antrean pelayanan
                </p>
                <button onClick={() => setTiket(null)} className="mt-3 w-full py-3 rounded-xl bg-[#1976d2] hover:bg-[#1565c0] text-white font-bold">
                  Selesai
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
