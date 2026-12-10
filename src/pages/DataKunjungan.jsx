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
// Dilengkapi grafik beranimasi per jenis layanan dan per petugas pelayanan.
// Data diambil dari fungsi Supabase "data_kunjungan" (supabase/23_pengaduan_data_kunjungan.sql).
// ========================================

// useState = simpan data; useEffect = jalankan kode saat tampil; useCallback/useMemo = simpan fungsi/hasil hitung
import { useState, useEffect, useCallback, useMemo } from 'react'
// Ikon-ikon dari lucide-react
import { ClipboardList, Loader2, FileSpreadsheet, FileDown, Search, Users, RefreshCw, BadgeCheck, XCircle, UserX, Globe } from 'lucide-react'
// Klien API (penerjemah ke Supabase, lihat lib/api.js)
import api from '../lib/api'
// Fungsi bantu pesan error
import { pesanError } from '../lib/antrean'
// Kotak pesan gagal yang dipakai bersama halaman petugas
import { PesanGagal } from './petugas/komponen'
// Banner judul halaman (sama seperti halaman lain)
import KepalaHalaman from '../components/KepalaHalaman'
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
import { KartuGrafik, AngkaNaik } from '../components/Grafik'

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
const SARINGAN = ['Semua', 'Diterima', 'Ditolak', 'Tidak hadir', 'Masih diproses']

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

// Kelas tampilan kotak isian tanggal
const KELAS_INPUT = 'mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-[#1976d2] focus:outline-none'

export default function DataKunjungan() {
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

  // Data setelah dicari & disaring
  const tampil = useMemo(() => {
    const k = cari.trim().toLowerCase()
    return hasil.data.filter((d) => {
      const s = teksStatus(d)
      const cocokStatus = saring === 'Semua'
        || (saring === 'Masih diproses' ? !['Diterima', 'Ditolak', 'Tidak hadir', 'Dibatalkan'].includes(s) : s === saring)
      const cocokCari = !k || [d.nama_pengunjung, d.no_telp, d.kecamatan, d.desa_kelurahan, d.nama_layanan, d.nomor_antrean, d.petugas]
        .some((v) => String(v || '').toLowerCase().includes(k))
      return cocokStatus && cocokCari
    })
  }, [hasil.data, cari, saring])

  // Atur cepat: hari ini / bulan ini
  const setHariIni = () => { setDari(hariIni); setSampai(hariIni) }
  const setBulanIni = () => { setDari(`${hariIni.slice(0, 8)}01`); setSampai(hariIni) }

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
      else await unduhPdfKunjungan(isi, user?.profile?.nama || user?.name)
      toast.success(`File ${jenis === 'excel' ? 'Excel' : 'PDF'}${label ? ` (${label})` : ''} berhasil diunduh.`)
    } catch {
      toast.error('Gagal membuat file. Coba lagi.')
    } finally {
      setMengunduh('')
    }
  }

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10 space-y-5">
      {/* Banner judul */}
      <KepalaHalaman
        ikon={ClipboardList}
        judul="Data Kunjungan"
        deskripsi={`Catatan setiap pengunjung beserta hasil pelayanannya · ${teksPeriode(dari, sampai)}`}
      />

      {/* Pilihan periode + tombol unduh */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
        <div className="flex gap-2">
          <button onClick={setHariIni} className={`rounded-lg px-4 py-2 text-sm font-semibold ${dari === hariIni && sampai === hariIni ? 'bg-[#1976d2] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>Hari Ini</button>
          <button onClick={setBulanIni} className={`rounded-lg px-4 py-2 text-sm font-semibold ${dari === `${hariIni.slice(0, 8)}01` && sampai === hariIni && dari !== hariIni ? 'bg-[#1976d2] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>Bulan Ini</button>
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
          <button onClick={() => unduh('excel')} disabled={!!mengunduh || memuat}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
            {mengunduh === 'excel' ? <Loader2 size={17} className="animate-spin" /> : <FileSpreadsheet size={17} />} Unduh Semua (Excel)
          </button>
          <button onClick={() => unduh('pdf')} disabled={!!mengunduh || memuat}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1976d2] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1565c0] disabled:opacity-50">
            {mengunduh === 'pdf' ? <Loader2 size={17} className="animate-spin" /> : <FileDown size={17} />} Unduh Semua (PDF)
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
                <div className="relative text-3xl font-extrabold drop-shadow-sm">
                  {nilai === null ? <><AngkaNaik nilai={ringkas.online} /> / <AngkaNaik nilai={ringkas.langsung} /></> : <AngkaNaik nilai={nilai} />}
                </div>
              </div>
            ))}
          </div>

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
                ) : tampil.map((d, i) => {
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
          </div>
          <p className="text-xs text-slate-500">
            Data ini hanya dapat dilihat petugas. Nomor HP dan alamat pengunjung termasuk data pribadi, jadi file yang diunduh
            hanya dibagikan kepada pihak Dinas Sosial yang berwenang.
          </p>
        </>
      )}
    </div>
  )
}
