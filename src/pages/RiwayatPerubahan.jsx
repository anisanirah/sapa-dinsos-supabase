// ========================================
// FILE: RiwayatPerubahan.jsx
// DESKRIPSI: Halaman "Riwayat Perubahan" (audit log) untuk petugas.
// Menampilkan catatan otomatis dari database setiap kali data ditambah/diubah/dihapus:
// kapan, siapa, data apa, dan nilai lama -> nilai baru.
// Data diambil dari fungsi Supabase "daftar_riwayat" (lihat supabase/14_riwayat_perubahan.sql).
// Catatan dibuat oleh TRIGGER database, sehingga tidak bisa dilewati atau diubah dari aplikasi.
// ========================================

// useState = simpan data; useEffect = jalankan kode saat tampil; useCallback = simpan fungsi
import { useState, useEffect, useCallback } from 'react'
// Ikon-ikon dari lucide-react
import { History, Loader2, Ticket, User, ClipboardList, KeyRound, ChevronDown, Sparkles, PlusCircle, Pencil, Trash2 } from 'lucide-react'
// Klien API (penerjemah ke Supabase, lihat lib/api.js)
import api from '../lib/api'
// Fungsi bantu pesan error
import { pesanError } from '../lib/antrean'
// Kotak pesan gagal yang dipakai bersama halaman petugas
import { PesanGagal } from './petugas/komponen'
// Banner judul halaman
import KepalaHalaman from '../components/KepalaHalaman'

// Tanggal hari ini menurut jam WIB, format "YYYY-MM-DD"
function hariIniWIB(geser = 0) {
  const d = new Date(Date.now() + geser * 86400000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(d)
}

// Pilihan periode
const PERIODE = [
  { kunci: 'hari', label: 'Hari Ini' },
  { kunci: '7hari', label: '7 Hari' },
  { kunci: '30hari', label: '30 Hari' },
]

// Pilihan jenis data + ikon & warnanya
const JENIS = {
  antrean: { label: 'Antrean', ikon: Ticket, warna: 'bg-blue-50 text-[#1565c0]' },
  profil: { label: 'Profil', ikon: User, warna: 'bg-violet-50 text-violet-700' },
  layanan: { label: 'Layanan', ikon: ClipboardList, warna: 'bg-teal-50 text-teal-700' },
  akun: { label: 'Akun Login', ikon: KeyRound, warna: 'bg-amber-50 text-amber-700' },
}

// Ikon & warna setiap aksi
const AKSI = {
  tambah: { label: 'Tambah', ikon: PlusCircle, warna: 'text-green-700 bg-green-50' },
  ubah: { label: 'Ubah', ikon: Pencil, warna: 'text-blue-700 bg-blue-50' },
  hapus: { label: 'Hapus', ikon: Trash2, warna: 'text-red-700 bg-red-50' },
}

// Nama kolom database -> label yang mudah dibaca
const LABEL_KOLOM = {
  status: 'Status', hasil: 'Hasil', loket: 'Loket', nama: 'Nama', no_telp: 'Nomor HP', alamat: 'Alamat',
  role: 'Peran', is_active: 'Status aktif', foto_path: 'Foto profil', nip: 'NIP', email: 'Email', kata_sandi: 'Kata sandi',
  nama_pengunjung: 'Nama pengunjung', no_telp_pengunjung: 'Nomor HP pengunjung', desa_kelurahan: 'Desa/Kelurahan',
  kecamatan: 'Kecamatan', keperluan: 'Keperluan', syarat_kurang: 'Syarat kurang', catatan_hasil: 'Catatan',
  alasan_batal: 'Alasan batal', diverifikasi_oleh: 'Diverifikasi oleh', dilayani_oleh: 'Dilayani oleh',
  dibatalkan_oleh: 'Dibatalkan oleh', didaftarkan_oleh: 'Didaftarkan oleh', waktu_verifikasi: 'Waktu verifikasi',
  waktu_dipanggil: 'Waktu dipanggil', waktu_mulai_dilayani: 'Mulai dilayani', waktu_selesai: 'Waktu selesai',
  waktu_dibatalkan: 'Waktu dibatalkan', waktu_umumkan: 'Waktu ditampilkan di layar', nama_layanan: 'Nama layanan',
  persyaratan: 'Persyaratan', deskripsi: 'Deskripsi', kode: 'Kode',
}

// Menampilkan nilai kolom agar mudah dibaca (waktu -> jam WIB, kosong -> "-", daftar -> dipisah koma)
function tampilNilai(nilai) {
  if (nilai === null || nilai === undefined || nilai === '') return '-'
  if (Array.isArray(nilai)) return nilai.join(', ') || '-'
  if (typeof nilai === 'boolean') return nilai ? 'Ya' : 'Tidak'
  if (typeof nilai === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(nilai)) {
    return new Date(nilai).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  }
  return String(nilai)
}

// Jam & tanggal singkat dari waktu catatan
function formatWaktu(iso) {
  const d = new Date(iso)
  return {
    jam: d.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    tgl: d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' }),
  }
}

// Satu baris catatan (bisa dibuka untuk melihat rincian lama -> baru)
function BarisRiwayat({ r }) {
  const [buka, setBuka] = useState(false)
  const j = JENIS[r.jenis_data] || { label: r.jenis_data, ikon: History, warna: 'bg-slate-100 text-slate-700' }
  const a = AKSI[r.aksi] || AKSI.ubah
  const IkonJenis = j.ikon
  const IkonAksi = a.ikon
  const w = formatWaktu(r.waktu)
  const rincian = Object.entries(r.perubahan || {})
  return (
    <div className="border-b border-slate-100 last:border-0">
      <button
        type="button"
        onClick={() => rincian.length && setBuka(!buka)}
        className={`flex w-full items-start gap-3 px-4 py-3 text-left ${rincian.length ? 'hover:bg-slate-50' : 'cursor-default'}`}
      >
        {/* Waktu */}
        <div className="w-24 shrink-0 text-sm">
          <div className="font-semibold text-slate-800">{w.jam}</div>
          <div className="text-xs text-slate-500">{w.tgl}</div>
        </div>
        {/* Jenis data */}
        <span className={`hidden shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold sm:inline-flex ${j.warna}`}>
          <IkonJenis size={13} /> {j.label}
        </span>
        {/* Ringkasan + pelaku */}
        <div className="min-w-0 flex-1">
          <div className="text-sm text-slate-800">{r.ringkasan}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold ${a.warna}`}>
              <IkonAksi size={11} /> {a.label}
            </span>
            oleh <strong className="text-slate-700">{r.pengguna_nama}</strong>
          </div>
        </div>
        {rincian.length > 0 && (
          <ChevronDown size={18} className={`mt-1 shrink-0 text-slate-400 transition ${buka ? 'rotate-180' : ''}`} />
        )}
      </button>
      {/* Rincian per kolom: lama -> baru */}
      {buka && (
        <div className="mx-4 mb-3 overflow-x-auto rounded-xl border border-slate-100 bg-slate-50">
          <table className="w-full text-xs">
            <thead className="text-left text-slate-500">
              <tr>
                <th className="px-3 py-2 font-semibold">Data</th>
                <th className="px-3 py-2 font-semibold">Sebelum</th>
                <th className="px-3 py-2 font-semibold">Sesudah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rincian.map(([k, v]) => (
                <tr key={k}>
                  <td className="px-3 py-2 font-semibold text-slate-700">{LABEL_KOLOM[k] || k}</td>
                  <td className="px-3 py-2 text-red-700">{tampilNilai(v?.lama)}</td>
                  <td className="px-3 py-2 text-green-700">{tampilNilai(v?.baru)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default function RiwayatPerubahan() {
  // Filter periode & jenis data
  const [periode, setPeriode] = useState('hari')
  const [jenis, setJenis] = useState('')
  // Data, status muat, error
  const [daftar, setDaftar] = useState([])
  const [memuat, setMemuat] = useState(true)
  const [galat, setGalat] = useState('')

  // Ambil riwayat dari server sesuai filter
  const muat = useCallback(async () => {
    setMemuat(true)
    const sampai = hariIniWIB()
    const dari = periode === 'hari' ? sampai : hariIniWIB(periode === '7hari' ? -6 : -29)
    try {
      const res = await api.get(`/riwayat-perubahan/${dari}/${sampai}${jenis ? `/${jenis}` : ''}`)
      setDaftar(res.data?.data || [])
      setGalat('')
    } catch (err) {
      setGalat(pesanError(err, 'Gagal memuat riwayat perubahan.'))
    } finally {
      setMemuat(false)
    }
  }, [periode, jenis])

  // Muat saat halaman dibuka / filter berubah
  useEffect(() => { muat() }, [muat])

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10 space-y-5">
      <KepalaHalaman
        ikon={History}
        judul="Riwayat Perubahan"
        deskripsi="Catatan otomatis setiap perubahan data: kapan, siapa, dan apa yang berubah. Klik baris untuk melihat rinciannya."
      />

      {/* Filter periode & jenis data */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
          {PERIODE.map((p) => (
            <button
              key={p.kunci}
              onClick={() => setPeriode(p.kunci)}
              className={`rounded-lg px-4 py-1.5 transition ${periode === p.kunci ? 'bg-white text-[#1565c0] shadow' : 'text-slate-500 hover:text-slate-700'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5 text-sm">
          <button
            onClick={() => setJenis('')}
            className={`rounded-full border px-3 py-1 font-semibold ${jenis === '' ? 'border-[#1976d2] bg-blue-50 text-[#1565c0]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
          >
            Semua
          </button>
          {Object.entries(JENIS).map(([k, j]) => (
            <button
              key={k}
              onClick={() => setJenis(k)}
              className={`rounded-full border px-3 py-1 font-semibold ${jenis === k ? 'border-[#1976d2] bg-blue-50 text-[#1565c0]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
            >
              {j.label}
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-slate-500">{memuat ? 'Memuat...' : `${daftar.length} catatan`}</span>
      </div>

      <PesanGagal pesan={galat} onCobaLagi={muat} />

      {/* Daftar catatan */}
      {memuat && daftar.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-16 text-[#1565c0]">
          <Loader2 className="animate-spin" size={20} /> Memuat riwayat...
        </div>
      ) : daftar.length === 0 ? (
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white px-5 py-6 text-slate-600">
          <Sparkles size={22} className="shrink-0 text-[#1976d2]" />
          Belum ada perubahan data pada periode ini.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
          {daftar.map((r) => <BarisRiwayat key={r.id} r={r} />)}
        </div>
      )}
      <p className="text-xs text-slate-500">
        Riwayat dicatat otomatis oleh database dan tidak dapat diubah atau dihapus. Isi kata sandi tidak pernah dicatat. Menampilkan paling banyak 500 catatan terbaru.
      </p>
    </div>
  )
}
