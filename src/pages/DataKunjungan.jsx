// ========================================
// FILE: DataKunjungan.jsx
// DESKRIPSI: Halaman "Data Kunjungan" untuk petugas (pendaftaran & pelayanan).
// Berbeda dengan Rekap Layanan (yang hanya berisi JUMLAH per jenis layanan),
// halaman ini mencatat SETIAP pengunjung secara rinci, seperti buku tamu digital:
//   nama, nomor HP, kecamatan, desa/kelurahan, jenis layanan, cara daftar,
//   status (diterima / ditolak / tidak hadir), keterangan, loket, dan petugas yang melayani.
// Juga menampilkan JUMLAH pengunjung yang dilayani SETIAP petugas pelayanan,
// serta JUMLAH BERSIH per petugas (hanya usulan yang diterima).
// Data bisa diunduh sebagai Excel (.xlsx) dan PDF untuk dikirim ke Dinas Sosial / bahan laporan,
// baik seluruhnya maupun sesuai saringan (misal hanya yang Diterima).
// Dilengkapi grafik beranimasi per jenis layanan dan per petugas pelayanan, grafik tren
// (per jam / hari / bulan), ringkasan cepat, serta pilihan periode harian/mingguan/bulanan/tahunan.
// Halaman yang sama dipakai akun PEMANTAU (pimpinan / pembuat sistem) di alamat /pemantauan (hanya melihat).
// Data diambil dari fungsi Supabase "data_kunjungan" (supabase/23_pengaduan_data_kunjungan.sql).
// ========================================

// useState = simpan data; useEffect = jalankan kode saat tampil; useCallback/useMemo = simpan fungsi/hasil hitung
import { useState, useEffect, useCallback, useMemo } from 'react'
// Ikon-ikon dari lucide-react
import { ClipboardList, Loader2, FileSpreadsheet, FileDown, Search, Users, RefreshCw, BadgeCheck, XCircle, UserX, Globe, Activity, TrendingUp, CalendarRange, Timer, Percent, Flame } from 'lucide-react'
// Klien API (penerjemah ke Supabase, lihat lib/api.js)
import api from '../lib/api'
// Fungsi bantu pesan error
import { pesanError } from '../lib/antrean'
// Kotak pesan gagal yang dipakai bersama halaman petugas
import { PesanGagal } from './petugas/komponen'
// Banner judul halaman (sama seperti halaman lain)
import KepalaHalaman from '../components/KepalaHalaman'
// Banner biru bersapaan + jam (sama dengan Dashboard Petugas), dipakai di mode Pemantauan
import { BannerSapaan } from './petugas/komponen'
// Data akun yang sedang login (nama pengunduh di PDF)
import { useAuth } from '../context/AuthContext'
// Pemberitahuan kecil di pojok layar
import { useToast } from '../components/ToastProvider'
// Fungsi bantu teks status, ringkasan, dan unduh Excel/PDF
import {
  teksStatus, teksKeterangan, hitungRingkasan, teksPeriode, formatTanggal, formatJamWib, daftarBersih,
  unduhExcelKunjungan, unduhPdfKunjungan,
} from '../lib/laporanKunjungan'
// Grafik beranimasi (per jenis layanan & per petugas), permintaan Ibu Sekdis
import { KartuGrafik, AngkaNaik, GrafikTren, Keterangan } from '../components/Grafik'

// Tanggal hari ini menurut jam WIB, format "YYYY-MM-DD"
function hariIniWIB() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
}

// Warna lencana status
const WARNA_STATUS = {
  Diterima: 'bg-emerald-50 text-emerald-700',
  Ditolak: 'bg-red-50 text-red-700',
  'Tidak hadir': 'bg-amber-50 text-amber-700',
  Dibatalkan: 'bg-slate-100 text-slate-600',
}

// Pilihan saringan status
// "Tidak hadir / batal" mencakup pengunjung yang tidak hadir saat dipanggil DAN antrean yang dibatalkan
// (misalnya dibatalkan pengunjung atau ditutup otomatis di akhir hari), sama seperti kartu ringkasan di atas.
const BATAL = 'Tidak hadir / batal'
const SARINGAN = ['Semua', 'Diterima', 'Ditolak', BATAL, 'Masih diproses']

// Kelompok hasil satu pengunjung untuk grafik:
// diterima / ditolak / tidak_hadir (termasuk dibatalkan) / diproses (dipanggil, dilayani) / menunggu
function kelompokGrafik(d) {
  if (d.status === 'selesai') return d.hasil === 'ditolak' ? 'ditolak' : 'diterima'
  if (d.status === 'dibatalkan') return 'tidak_hadir'
  if (d.status === 'dipanggil' || d.status === 'dilayani') return 'diproses'
  return 'menunggu'
}

// Menghitung isi grafik: data dikelompokkan menurut "kunciBaris" (misal nama layanan / petugas)
function susunGrafik(data, kunciBaris, subBaris) {
  const peta = new Map()
  data.forEach((d) => {
    const label = kunciBaris(d)
    if (!label) return
    if (!peta.has(label)) peta.set(label, { label, sub: subBaris ? subBaris(d) : '', nilai: {} })
    const b = peta.get(label)
    const k = kelompokGrafik(d)
    b.nilai[k] = (b.nilai[k] || 0) + 1
  })
  return [...peta.values()]
}

// ---------- Bantuan tanggal (format "YYYY-MM-DD", dihitung tanpa zona waktu) ----------
// Geser tanggal sebanyak n hari (boleh negatif)
function geserHari(ymd, n) {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
// Hari dalam minggu: 0 = Minggu ... 6 = Sabtu
const hariKe = (ymd) => new Date(`${ymd}T00:00:00Z`).getUTCDay()
// Selisih hari (sampai - dari)
const selisihHari = (dari, sampai) => Math.round((new Date(`${sampai}T00:00:00Z`) - new Date(`${dari}T00:00:00Z`)) / 86400000)
const NAMA_HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const NAMA_BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

// Pilihan periode cepat: harian, mingguan, bulanan, tahunan
function daftarPeriode(h) {
  const awalBulan = `${h.slice(0, 8)}01`
  const akhirBulanLalu = geserHari(awalBulan, -1)
  return [
    { label: 'Hari Ini', dari: h, sampai: h },
    { label: 'Kemarin', dari: geserHari(h, -1), sampai: geserHari(h, -1) },
    // Minggu ini dimulai hari Senin
    { label: 'Minggu Ini', dari: geserHari(h, -((hariKe(h) + 6) % 7)), sampai: h },
    { label: '7 Hari Terakhir', dari: geserHari(h, -6), sampai: h },
    { label: 'Bulan Ini', dari: awalBulan, sampai: h },
    { label: 'Bulan Lalu', dari: `${akhirBulanLalu.slice(0, 8)}01`, sampai: akhirBulanLalu },
    { label: 'Tahun Ini', dari: `${h.slice(0, 4)}-01-01`, sampai: h },
  ]
}

// Jam (0-23) waktu WIB dari teks waktu server
function jamWib(waktu) {
  if (!waktu) return null
  const j = new Date(waktu).toLocaleString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false })
  return Number(j) % 24
}

// Menyusun kolom grafik tren:
// - satu hari  -> per JAM (pukul 07.00 s.d. 15.00, diperluas bila ada yang di luar jam itu)
// - s.d. 62 hari -> per TANGGAL (Sabtu/Minggu yang kosong dilewati)
// - lebih lama -> per BULAN
function susunTren(data, dari, sampai) {
  const tambah = (peta, kunci, d) => {
    const b = peta.get(kunci)
    if (!b) return
    const k = kelompokGrafik(d)
    b.nilai[k] = (b.nilai[k] || 0) + 1
  }
  const peta = new Map()
  if (dari === sampai) {
    const jam = data.map((d) => jamWib(d.waktu_daftar)).filter((j) => j !== null)
    const awal = Math.min(7, ...jam)
    const akhir = Math.max(15, ...jam)
    for (let j = awal; j <= akhir; j++) peta.set(j, { label: `${String(j).padStart(2, '0')}.00`, nilai: {} })
    data.forEach((d) => tambah(peta, jamWib(d.waktu_daftar), d))
    return { satuan: 'jam', kolom: [...peta.values()] }
  }
  if (selisihHari(dari, sampai) <= 62) {
    for (let t = dari; t <= sampai; t = geserHari(t, 1)) {
      peta.set(t, { label: String(Number(t.slice(8, 10))), sub: NAMA_HARI[hariKe(t)], nilai: {}, akhirPekan: [0, 6].includes(hariKe(t)) })
    }
    data.forEach((d) => tambah(peta, d.tanggal, d))
    const kolom = [...peta.values()].filter((k) => !k.akhirPekan || Object.keys(k.nilai).length > 0)
    return { satuan: 'hari', kolom }
  }
  for (let t = `${dari.slice(0, 8)}01`; t <= sampai; t = geserHari(`${t.slice(0, 8)}28`, 7).slice(0, 8) + '01') {
    peta.set(t.slice(0, 7), { label: NAMA_BULAN[Number(t.slice(5, 7)) - 1], sub: t.slice(0, 4), nilai: {} })
  }
  data.forEach((d) => tambah(peta, String(d.tanggal).slice(0, 7), d))
  return { satuan: 'bulan', kolom: [...peta.values()] }
}

// Ringkasan cepat untuk pimpinan: rata-rata per hari, waktu tersibuk, lama pelayanan, persentase diterima
function hitungWawasan(data, tren) {
  const hariAda = new Set(data.map((d) => d.tanggal)).size
  // Kolom (jam/hari/bulan) dengan pengunjung terbanyak
  const total = (k) => Object.values(k.nilai).reduce((a, b) => a + b, 0)
  const sibuk = tren.kolom.reduce((m, k) => (total(k) > (m ? total(m) : 0) ? k : m), null)
  // Lama pelayanan: dari dipanggil sampai selesai (menit), hanya yang selesai
  const lama = data
    .filter((d) => d.status === 'selesai' && d.waktu_dipanggil && d.waktu_selesai)
    .map((d) => (new Date(d.waktu_selesai) - new Date(d.waktu_dipanggil)) / 60000)
    .filter((m) => m >= 0 && m < 600)
  const selesai = data.filter((d) => d.status === 'selesai')
  const diterima = selesai.filter((d) => d.hasil !== 'ditolak').length
  return {
    rataHari: hariAda ? Math.round((data.length / hariAda) * 10) / 10 : 0,
    hariAda,
    // Contoh: "Pukul 08.00 (25)", "Jum, 11 (40)", "Des 2026 (512)"
    sibuk: !sibuk || total(sibuk) === 0 ? '-'
      : tren.satuan === 'jam' ? `Pukul ${sibuk.label} (${total(sibuk)})`
        : tren.satuan === 'hari' ? `${sibuk.sub}, ${sibuk.label} (${total(sibuk)})`
          : `${sibuk.label} ${sibuk.sub} (${total(sibuk)})`,
    lamaLayanan: lama.length ? Math.round(lama.reduce((a, b) => a + b, 0) / lama.length) : null,
    persenDiterima: selesai.length ? Math.round((diterima / selesai.length) * 100) : null,
  }
}

// Kelas tampilan kotak isian tanggal
const KELAS_INPUT = 'mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#1976d2] focus:outline-none'

// mode = 'petugas' (bawaan, menu Data Kunjungan) atau 'pemantauan' (akun pemantau/pimpinan, HANYA MELIHAT)
export default function DataKunjungan({ mode = 'petugas' }) {
  // Halaman Pemantauan memakai isi yang sama, dengan judul & keterangan khusus pemantau
  const pemantauan = mode === 'pemantauan'
  const { user } = useAuth()
  const toast = useToast()
  const hariIni = hariIniWIB()

  // Rentang tanggal yang dipilih (bawaan: hari ini)
  const [dari, setDari] = useState(hariIni)
  const [sampai, setSampai] = useState(hariIni)
  // Data dari server, status muat, pesan error
  const [hasil, setHasil] = useState({ data: [], petugas: [] })
  const [memuat, setMemuat] = useState(true)
  const [galat, setGalat] = useState('')
  const [diperbarui, setDiperbarui] = useState(null)
  // Pencarian & saringan status pada tabel
  const [cari, setCari] = useState('')
  const [saring, setSaring] = useState('Semua')
  // Tombol unduh sedang bekerja
  const [mengunduh, setMengunduh] = useState('')

  // Ambil data kunjungan dari server
  const muat = useCallback(async (diam = false) => {
    if (!dari || !sampai || dari > sampai) return
    if (!diam) setMemuat(true)
    try {
      const res = await api.get(`/data-kunjungan/${dari}/${sampai}`)
      setHasil({ data: res.data?.data || [], petugas: res.data?.petugas || [] })
      setGalat('')
      setDiperbarui(new Date())
    } catch (err) {
      setGalat(pesanError(err, 'Gagal memuat data kunjungan.'))
    } finally {
      setMemuat(false)
    }
  }, [dari, sampai])

  // Muat saat dibuka / tanggal berubah
  useEffect(() => { muat() }, [muat])

  // Jika menampilkan hari ini, perbarui otomatis setiap 30 detik (data bertambah selama pelayanan)
  useEffect(() => {
    if (sampai !== hariIni) return undefined
    const t = setInterval(() => muat(true), 30000)
    return () => clearInterval(t)
  }, [muat, sampai, hariIni])

  // Jumlah bersih (hanya diterima) per petugas, dari yang terbanyak
  const bersih = useMemo(() => daftarBersih(hasil.petugas), [hasil.petugas])

  // Ringkasan angka
  const ringkas = useMemo(() => hitungRingkasan(hasil.data), [hasil.data])
  // Isi grafik per jenis layanan & per petugas pelayanan
  const grafikLayanan = useMemo(() => susunGrafik(hasil.data, (d) => d.nama_layanan || 'Tanpa jenis layanan'), [hasil.data])
  const grafikPetugas = useMemo(() => susunGrafik(hasil.data, (d) => d.petugas, (d) => (d.loket ? `Loket ${d.loket}` : '')), [hasil.data])
  // Grafik tren (per jam / per hari / per bulan) & ringkasan cepat
  const tren = useMemo(() => susunTren(hasil.data, dari, sampai), [hasil.data, dari, sampai])
  const wawasan = useMemo(() => hitungWawasan(hasil.data, tren), [hasil.data, tren])
  // Pilihan periode cepat
  const periode = useMemo(() => daftarPeriode(hariIni), [hariIni])
  // Tabel: tampilkan 100 baris dulu supaya ringan saat periode panjang
  const [batasBaris, setBatasBaris] = useState(100)
  useEffect(() => { setBatasBaris(100) }, [dari, sampai, cari, saring])

  // Data setelah dicari & disaring
  const tampil = useMemo(() => {
    const k = cari.trim().toLowerCase()
    return hasil.data.filter((d) => {
      const s = teksStatus(d)
      const cocokStatus = saring === 'Semua'
        || (saring === 'Masih diproses' ? !['Diterima', 'Ditolak', 'Tidak hadir', 'Dibatalkan'].includes(s)
          // Saringan "Tidak hadir / batal" menampilkan status "Tidak hadir" maupun "Dibatalkan"
          : saring === BATAL ? (s === 'Tidak hadir' || s === 'Dibatalkan')
          : s === saring)
      const cocokCari = !k || [d.nama_pengunjung, d.no_telp, d.kecamatan, d.desa_kelurahan, d.nama_layanan, d.nomor_antrean, d.petugas]
        .some((v) => String(v || '').toLowerCase().includes(k))
      return cocokStatus && cocokCari
    })
  }, [hasil.data, cari, saring])


  // Unduh Excel / PDF.
  // pakaiSaring = false -> seluruh data periode (tombol di atas)
  // pakaiSaring = true  -> hanya data sesuai saringan yang aktif (Semua / Diterima / Ditolak / dst.)
  const unduh = async (jenis, pakaiSaring = false) => {
    const data = pakaiSaring ? tampil : hasil.data
    const label = pakaiSaring && saring !== 'Semua' ? saring : ''
    if (!data.length) { toast.info('Tidak ada data untuk diunduh.'); return }
    setMengunduh(jenis + (pakaiSaring ? '-saring' : ''))
    try {
      const isi = { dari, sampai, data, petugas: hasil.petugas, label }
      if (jenis === 'excel') unduhExcelKunjungan(isi)
      // Kirim nama, NIP, dan peran akun untuk kolom "Dibuat oleh" di PDF
      else await unduhPdfKunjungan(isi, { nama: user?.profile?.nama || user?.name, nip: user?.profile?.nip, role: user?.profile?.role })
      toast.success(`File ${jenis === 'excel' ? 'Excel' : 'PDF'}${label ? ` (${label})` : ''} berhasil diunduh.`)
    } catch (err) {
      // Catat penyebabnya di Console (F12) agar mudah dicari bila terjadi lagi
      console.error('Gagal membuat file:', err)
      toast.error('Gagal membuat file. Tekan Ctrl+F5 (muat ulang) lalu coba lagi.')
    } finally {
      setMengunduh('')
    }
  }

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10 space-y-5">
      {/* Banner judul: akun PEMANTAU memakai banner biru bersapaan + jam (senada dengan petugas pelayanan) */}
      {pemantauan ? (
        <BannerSapaan
          ringkas
          judul="Pemantauan Layanan"
          nama={user?.profile?.nama || 'Bapak/Ibu'}
          subjudul={`Hanya melihat · ${teksPeriode(dari, sampai)}`}
        />
      ) : (
      <KepalaHalaman
        ikon={pemantauan ? Activity : ClipboardList}
        judul={pemantauan ? 'Pemantauan Layanan' : 'Data Kunjungan'}
        deskripsi={pemantauan
          ? `Pantau pelayanan Dinas Sosial dari mana saja (hanya melihat) · ${teksPeriode(dari, sampai)}`
          : `Catatan setiap pengunjung beserta hasil pelayanannya · ${teksPeriode(dari, sampai)}`}
      />
      )}

      {/* Pilihan periode + tombol unduh */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        {/* Pilihan periode cepat: harian, mingguan, bulanan, tahunan (atau isi tanggal sendiri di sampingnya) */}
        <div className="flex w-full flex-wrap gap-1.5 xl:w-auto">
          {periode.map((p) => {
            const aktif = dari === p.dari && sampai === p.sampai
            return (
              <button key={p.label} onClick={() => { setDari(p.dari); setSampai(p.sampai) }}
                className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${aktif ? 'bg-[#1976d2] text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
                {p.label}
              </button>
            )
          })}
        </div>
        <label className="flex flex-col text-xs font-semibold text-gray-500">
          Dari tanggal
          <input type="date" value={dari} max={sampai || hariIni} onChange={(e) => setDari(e.target.value)} className={KELAS_INPUT} />
        </label>
        <label className="flex flex-col text-xs font-semibold text-gray-500">
          Sampai tanggal
          <input type="date" value={sampai} min={dari} max={hariIni} onChange={(e) => setSampai(e.target.value)} className={KELAS_INPUT} />
        </label>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {diperbarui && (
            <button onClick={() => muat()} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#1976d2]" title="Muat ulang">
              <RefreshCw size={13} /> Diperbarui {formatJamWib(diperbarui)}
            </button>
          )}
          {/* Tombol unduh ringkas: ikon + jenis file (keterangan lengkap muncul saat kursor diarahkan) */}
          <button onClick={() => unduh('excel')} disabled={!!mengunduh || memuat} title="Unduh semua data (Excel)"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
            {mengunduh === 'excel' ? <Loader2 size={17} className="animate-spin" /> : <FileSpreadsheet size={17} />} Excel
          </button>
          <button onClick={() => unduh('pdf')} disabled={!!mengunduh || memuat} title="Unduh semua data (PDF)"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1976d2] px-3.5 py-2.5 text-sm font-bold text-white hover:bg-[#1565c0] disabled:opacity-50">
            {mengunduh === 'pdf' ? <Loader2 size={17} className="animate-spin" /> : <FileDown size={17} />} PDF
          </button>
        </div>
      </div>

      <PesanGagal pesan={galat} onCobaLagi={() => muat()} />

      {memuat ? (
        <div className="flex items-center justify-center gap-2 py-16 text-[#1565c0]">
          <Loader2 className="animate-spin" size={20} /> Memuat data kunjungan...
        </div>
      ) : (
        <>
          {/* Kartu ringkasan: warna cerah & ceria (Ditolak = merah cabai segar), angka menghitung naik */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Total pengunjung', ringkas.total, 'from-[#4F8BFF] to-[#2F5BFF]', Users],
              ['Diterima', ringkas.diterima, 'from-[#2EE59D] to-[#00B86B]', BadgeCheck],
              ['Ditolak', ringkas.ditolak, 'from-[#FF4040] to-[#E10600]', XCircle],
              ['Tidak hadir / batal', ringkas.batal, 'from-[#FFC233] to-[#FF8A00]', UserX],
              ['Masih diproses', ringkas.proses, 'from-[#5CC8FF] to-[#1E90FF]', RefreshCw],
              ['Online / Langsung', null, 'from-[#FF8AD0] to-[#C44DFF]', Globe],
            ].map(([label, nilai, warna, Ikon]) => (
              <div key={label} className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${warna} p-4 text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg`}>
                {/* Hiasan lingkaran samar */}
                <span className="pointer-events-none absolute -right-5 -top-5 h-20 w-20 rounded-full bg-white/20" aria-hidden="true" />
                <Ikon size={20} className="absolute right-3 top-3 opacity-80" />
                <div className="relative pr-6 text-xs font-semibold leading-tight text-white/90">{label}</div>
                <div className={`relative font-extrabold drop-shadow-sm ${nilai === null ? 'text-2xl' : 'text-3xl'}`}>
                  {nilai === null ? <><AngkaNaik nilai={ringkas.online} /> / <AngkaNaik nilai={ringkas.langsung} /></> : <AngkaNaik nilai={nilai} />}
                </div>
              </div>
            ))}
          </div>

          {/* Ringkasan cepat untuk pimpinan */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              [CalendarRange, 'Rata-rata per hari', `${wawasan.rataHari.toLocaleString('id-ID')} pengunjung`, `dari ${wawasan.hariAda} hari pelayanan`, 'text-[#2F5BFF] bg-blue-50'],
              [Flame, tren.satuan === 'jam' ? 'Jam tersibuk' : tren.satuan === 'hari' ? 'Hari tersibuk' : 'Bulan tersibuk', wawasan.sibuk, 'jumlah pengunjung terbanyak', 'text-[#FF8A00] bg-orange-50'],
              [Timer, 'Rata-rata lama dilayani', wawasan.lamaLayanan === null ? '-' : `${wawasan.lamaLayanan} menit`, 'dari dipanggil sampai selesai', 'text-[#1E90FF] bg-sky-50'],
              [Percent, 'Tingkat diterima', wawasan.persenDiterima === null ? '-' : `${wawasan.persenDiterima}%`, 'dari usulan yang selesai diperiksa', 'text-[#00B86B] bg-emerald-50'],
            ].map(([Ikon, label, nilai, ket, warna]) => (
              <div key={label} className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${warna}`}><Ikon size={21} /></span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-500">{label}</div>
                  <div className="truncate text-lg font-extrabold text-[#0f1e33]">{nilai}</div>
                  <div className="truncate text-[11px] text-slate-400">{ket}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Grafik tren pengunjung: per jam (1 hari), per hari (s.d. 2 bulan), per bulan (lebih lama) */}
          <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
            <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-blue-50/80 via-white to-white px-5 py-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#1976d2] to-[#0d47a1] text-white shadow-md shadow-blue-200">
                <TrendingUp size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-extrabold text-[#0f1e33]">Tren Pengunjung {tren.satuan === 'jam' ? 'per Jam' : tren.satuan === 'hari' ? 'per Hari' : 'per Bulan'}</h3>
                <p className="text-xs text-slate-500">{teksPeriode(dari, sampai)} · arahkan kursor ke kolom untuk melihat jumlahnya</p>
              </div>
              <Keterangan seri={['diterima', 'ditolak', 'tidak_hadir', 'diproses', 'menunggu']} />
            </div>
            <div className="p-5">
              <GrafikTren kolom={tren.kolom} />
            </div>
          </section>

          {/* Grafik per jenis layanan (semua / diterima / ditolak / tidak hadir) */}
          <KartuGrafik
            judul="Grafik Pengunjung per Jenis Layanan"
            keterangan="Klik tombol di kanan untuk melihat yang diterima, ditolak, atau tidak hadir saja."
            baris={grafikLayanan}
          />

          {/* Grafik per petugas pelayanan */}
          <KartuGrafik
            judul="Grafik Pengunjung per Petugas Pelayanan"
            keterangan="Jumlah pengunjung yang ditangani setiap petugas, dirinci menurut hasilnya."
            baris={grafikPetugas}
            seriSemua={['diterima', 'ditolak', 'tidak_hadir', 'diproses']}
            donat={false}
            kosong="Belum ada pengunjung yang ditangani petugas pelayanan pada periode ini."
          />

          {/* Jumlah yang dilayani setiap petugas pelayanan */}
          <div className="rounded-2xl border border-slate-100 bg-white shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3 font-bold text-slate-800">
              <Users size={18} className="text-[#1976d2]" /> Jumlah Pengunjung yang Dilayani Setiap Petugas
            </div>
            {hasil.petugas.length === 0 ? (
              <p className="px-5 py-4 text-sm text-slate-500">Belum ada antrean yang diambil petugas pelayanan pada periode ini.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-semibold">Petugas Pelayanan</th>
                      <th className="px-4 py-2.5 text-center font-semibold">Loket</th>
                      <th className="px-4 py-2.5 text-center font-semibold">Ditangani</th>
                      <th className="px-4 py-2.5 text-center font-semibold">Diterima</th>
                      <th className="px-4 py-2.5 text-center font-semibold">Ditolak</th>
                      <th className="px-4 py-2.5 text-center font-semibold">Tidak Hadir</th>
                      <th className="px-4 py-2.5 text-center font-semibold">Masih Berjalan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {hasil.petugas.map((p) => (
                      <tr key={p.nama}>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">{p.nama}</td>
                        <td className="px-4 py-2.5 text-center">{p.loket ? `Loket ${p.loket}` : '-'}</td>
                        <td className="px-4 py-2.5 text-center text-lg font-extrabold text-[#1976d2]">{p.ditangani}</td>
                        <td className="px-4 py-2.5 text-center text-emerald-700">{p.diterima}</td>
                        <td className="px-4 py-2.5 text-center text-red-600">{p.ditolak}</td>
                        <td className="px-4 py-2.5 text-center text-amber-700">{p.tidak_hadir}</td>
                        <td className="px-4 py-2.5 text-center text-slate-600">{p.berjalan}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Jumlah BERSIH per petugas: hanya usulan yang diterima (berkas lengkap) */}
          <div className="rounded-2xl border border-emerald-100 bg-white shadow-sm">
            <div className="flex flex-wrap items-center gap-2 border-b border-emerald-100 px-5 py-3">
              <BadgeCheck size={18} className="text-emerald-600" />
              <span className="font-bold text-slate-800">Jumlah Bersih per Petugas (Hanya Diterima)</span>
              <span className="text-xs text-slate-500">Ditolak, tidak hadir, dan yang belum selesai tidak dihitung</span>
            </div>
            {bersih.length === 0 ? (
              <p className="px-5 py-4 text-sm text-slate-500">Belum ada usulan yang diterima pada periode ini.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-emerald-50/60 text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold w-14">No</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Petugas Pelayanan</th>
                    <th className="px-4 py-2.5 text-center font-semibold">Loket</th>
                    <th className="px-4 py-2.5 text-center font-semibold">Jumlah Diterima</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bersih.map((p, i) => (
                    <tr key={p.nama}>
                      <td className="px-4 py-2.5 text-slate-500">{i + 1}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-800">{p.nama}</td>
                      <td className="px-4 py-2.5 text-center">{p.loket ? `Loket ${p.loket}` : '-'}</td>
                      <td className="px-4 py-2.5 text-center text-lg font-extrabold text-emerald-600">{p.diterima}</td>
                    </tr>
                  ))}
                  {/* Baris jumlah keseluruhan */}
                  <tr className="bg-emerald-50/60">
                    <td colSpan={3} className="px-4 py-2.5 text-right font-bold text-slate-700">Jumlah</td>
                    <td className="px-4 py-2.5 text-center text-lg font-extrabold text-emerald-700">{bersih.reduce((n, p) => n + p.diterima, 0)}</td>
                  </tr>
                </tbody>
              </table>
            )}
          </div>

          {/* Pencarian + saringan status */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama, nomor HP, desa, layanan, atau petugas..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-[#1976d2] focus:outline-none" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SARINGAN.map((s) => (
                <button key={s} onClick={() => setSaring(s)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${saring === s ? 'bg-[#1976d2] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{s}</button>
              ))}
            </div>
            {/* Unduh sesuai saringan yang sedang aktif, misal hanya yang "Diterima" */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500">Unduh {saring === 'Semua' ? 'semua' : `"${saring}"`} ({tampil.length}):</span>
              <button onClick={() => unduh('excel', true)} disabled={!!mengunduh || !tampil.length} title={`Unduh Excel: ${saring}`}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-40">
                {mengunduh === 'excel-saring' ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />} Excel
              </button>
              <button onClick={() => unduh('pdf', true)} disabled={!!mengunduh || !tampil.length} title={`Unduh PDF: ${saring}`}
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-[#1565c0] hover:bg-blue-100 disabled:opacity-40">
                {mengunduh === 'pdf-saring' ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />} PDF
              </button>
            </div>
          </div>

          {/* Tabel seluruh pengunjung */}
          <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-3 py-3 font-semibold">No</th>
                  {dari !== sampai && <th className="px-3 py-3 font-semibold">Tanggal</th>}
                  <th className="px-3 py-3 font-semibold">Antrean</th>
                  <th className="px-3 py-3 font-semibold">Pengunjung</th>
                  <th className="px-3 py-3 font-semibold">Alamat</th>
                  <th className="px-3 py-3 font-semibold">Jenis Layanan</th>
                  <th className="px-3 py-3 font-semibold">Status</th>
                  <th className="px-3 py-3 font-semibold">Keterangan</th>
                  <th className="px-3 py-3 font-semibold">Dilayani</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tampil.length === 0 ? (
                  <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-500">Belum ada pengunjung pada periode ini.</td></tr>
                ) : tampil.slice(0, batasBaris).map((d, i) => {
                  const s = teksStatus(d)
                  return (
                    <tr key={d.id} className="align-top">
                      <td className="px-3 py-2.5 text-slate-500">{i + 1}</td>
                      {dari !== sampai && <td className="px-3 py-2.5 whitespace-nowrap">{formatTanggal(d.tanggal, false)}</td>}
                      <td className="px-3 py-2.5">
                        <div className="font-extrabold text-[#1565c0]">{d.nomor_antrean}</div>
                        <div className="text-xs text-slate-500">{formatJamWib(d.waktu_daftar)} · {d.jenis_pendaftaran === 'langsung' ? 'Langsung' : 'Online'}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-800">{d.nama_pengunjung || '-'}</div>
                        <div className="text-xs text-slate-500">{d.no_telp || 'Tanpa nomor HP'}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{d.desa_kelurahan || '-'}</div>
                        <div className="text-xs text-slate-500">Kec. {d.kecamatan || '-'}</div>
                      </td>
                      <td className="px-3 py-2.5">{d.nama_layanan}</td>
                      <td className="px-3 py-2.5">
                        <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${WARNA_STATUS[s] || 'bg-blue-50 text-[#1565c0]'}`}>{s}</span>
                      </td>
                      <td className="max-w-[260px] px-3 py-2.5 text-xs text-slate-600">{teksKeterangan(d) || '-'}</td>
                      <td className="px-3 py-2.5">
                        <div>{d.petugas || '-'}</div>
                        {d.loket && <div className="text-xs text-slate-500">Loket {d.loket}</div>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {/* Tombol tampilkan baris berikutnya (periode panjang bisa ribuan pengunjung) */}
            {tampil.length > batasBaris && (
              <div className="flex flex-wrap items-center justify-center gap-3 border-t border-slate-100 px-4 py-3 text-sm">
                <span className="text-slate-500">Menampilkan {batasBaris.toLocaleString('id-ID')} dari {tampil.length.toLocaleString('id-ID')} pengunjung</span>
                <button onClick={() => setBatasBaris((b) => b + 100)} className="rounded-lg bg-blue-50 px-3 py-1.5 font-semibold text-[#1565c0] hover:bg-blue-100">Tampilkan 100 lagi</button>
                <button onClick={() => setBatasBaris(tampil.length)} className="rounded-lg px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-100">Tampilkan semua</button>
              </div>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Data ini hanya dapat dilihat petugas dan pemantau yang berwenang. Nomor HP dan alamat pengunjung termasuk data pribadi, jadi file yang diunduh
            hanya dibagikan kepada pihak Dinas Sosial yang berwenang.
          </p>
        </>
      )}
    </div>
  )
}
