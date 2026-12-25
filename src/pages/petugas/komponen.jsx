// ========================================
// FILE: petugas/komponen.jsx
// DESKRIPSI: Komponen kecil yang dipakai bersama oleh Dashboard Pendaftaran & Dashboard Pelayanan.
// ========================================
// useEffect = jalankan kode berkala; useRef = simpan nilai tanpa render ulang; useState = simpan data
import { useEffect, useRef, useState } from 'react'
// createPortal: menampilkan panel pilihan loket di luar banner (banner memotong isi yang keluar batas)
import { createPortal } from 'react-dom'
// Ikon tangan melambai
import { Hand, CalendarDays, Clock, ChevronDown, Check, MonitorSpeaker } from 'lucide-react'
// Warna & label status antrean
import { WARNA_STATUS, labelStatus, pesanError } from '../../lib/antrean'
// Klien API (penerjemah ke Supabase) untuk tombol "Persyaratan Lengkap"
import api from '../../lib/api'

// Banner sapaan + jam berjalan
// ringkas = true -> versi pendek satu baris (dipakai Dashboard Pelayanan supaya tombol kerja tetap terlihat)
// judul (opsional, versi ringkas) -> label kecil nama halaman di atas sapaan
// aksi  (opsional, versi ringkas) -> tombol/pilihan tambahan di kanan jam (misal pilihan loket & suara)
export function BannerSapaan({ nama, subjudul, ringkas = false, judul, aksi }) {
  // Jam berjalan: diperbarui setiap 1 detik
  const [waktu, setWaktu] = useState(new Date())
  useEffect(() => {
    const t = setInterval(() => setWaktu(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  // Pilih sapaan sesuai jam
  const jam = waktu.getHours()
  const sapaan = jam < 11 ? 'Selamat Pagi' : jam < 15 ? 'Selamat Siang' : jam < 18 ? 'Selamat Sore' : 'Selamat Malam'

  // Versi RINGKAS: sapaan + tanggal di kiri, jam berjalan di kanan, tinggi sekitar setengah banner biasa
  if (ringkas) {
    return (
      <div className="grain relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0d5bc4] to-[#3d8fe6] text-white shadow-md">
        {/* Hiasan gelombang samar */}
        <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-10 w-full" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 45 C 150 10, 300 60, 450 30 C 520 15, 570 25, 600 20 L 600 60 L 0 60 Z" fill="#ffffff" opacity="0.10" />
        </svg>
        <div className="relative flex flex-wrap items-center gap-x-6 gap-y-1 px-5 sm:px-6 py-3">
          {/* Kiri: sapaan + tanggal */}
          <div className="min-w-[16rem] flex-1">
            {judul && <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-100">{judul}</div>}
            <h2 className="flex items-center gap-2 text-lg sm:text-2xl font-extrabold leading-tight">
              <span className="truncate">{sapaan}, {nama}</span> <Hand className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
            </h2>
            <div className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-xs sm:text-sm text-blue-50">
              <CalendarDays size={15} className="shrink-0" />
              {waktu.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              {subjudul && <span className="hidden 2xl:inline">· {subjudul}</span>}
            </div>
          </div>
          {/* Kanan: jam berjalan (real time) */}
          <div className="flex shrink-0 items-center gap-2">
            <Clock strokeWidth={2} className="w-5 h-5 sm:w-6 sm:h-6" />
            <span className="text-2xl sm:text-3xl font-extrabold tabular-nums">{waktu.toLocaleTimeString('id-ID', { hour12: false })}</span>
            <span className="self-end pb-1 text-xs sm:text-sm text-blue-50">WIB</span>
          </div>
          {/* Tombol tambahan di paling kanan */}
          {aksi && <div className="flex shrink-0 flex-wrap items-center gap-2">{aksi}</div>}
        </div>
      </div>
    )
  }

  return (
    // Banner biru bergradasi dengan hiasan gelombang di bagian bawah
    <div className="grain relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0d5bc4] to-[#3d8fe6] text-white shadow-md">
      <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 45 C 150 10, 300 60, 450 30 C 520 15, 570 25, 600 20 L 600 60 L 0 60 Z" fill="#ffffff" opacity="0.10" />
      </svg>
      <div className="relative flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 px-5 sm:px-8 py-5 sm:py-6">
        {/* Kiri: tanggal, sapaan, keterangan */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 text-sm text-blue-50">
            <CalendarDays size={18} />
            {waktu.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </div>
          <h2 className="mt-2 text-xl sm:text-3xl font-extrabold flex items-center gap-2 flex-wrap">
            {sapaan}, {nama} <Hand className="w-6 h-6 sm:w-[30px] sm:h-[30px]" />
          </h2>
          <p className="mt-1 text-blue-50">{subjudul}</p>
        </div>
        {/* Garis pemisah tegak */}
        <span className="hidden sm:block w-px self-stretch bg-white/40" aria-hidden="true" />
        {/* Kanan: jam berjalan */}
        <div className="sm:pl-6 text-left sm:text-right">
          <div className="flex items-center sm:justify-end gap-3">
            <Clock strokeWidth={2} className="w-6 h-6 sm:w-[34px] sm:h-[34px]" />
            <span className="text-3xl sm:text-5xl font-extrabold tabular-nums">{waktu.toLocaleTimeString('id-ID', { hour12: false })}</span>
          </div>
          <div className="text-sm text-blue-50 mt-1">WIB</div>
        </div>
      </div>
    </div>
  )
}

// ========================================
// PilihLoket (25 Des 2026): pengganti kotak pilihan bawaan browser yang tampilannya kaku.
// Tombol putih "Loket 3" -> saat diklik muncul panel kecil berisi tombol Loket 1..jumlah.
// Panel tertutup jika memilih loket, menekan Esc, atau mengklik di luar panel.
// ========================================
// Props:
// - nilai    : nomor loket terpilih (teks, misal "3"; kosong = belum memilih)
// - jumlah   : banyaknya loket (Dinsos: 5)
// - onPilih  : fungsi(nomorBaru) saat loket dipilih
// - judul    : teks keterangan saat kursor diarahkan ke tombol (opsional)
export function PilihLoket({ nilai, jumlah, onPilih, judul }) {
  // Terbuka/tertutupnya panel pilihan
  const [buka, setBuka] = useState(false)
  // Penanda tombol & panel, untuk mendeteksi klik di luar dan menghitung letak panel
  const wadah = useRef(null)
  const panel = useRef(null)
  // Letak panel di layar (dihitung dari posisi tombol saat dibuka)
  const [letak, setLetak] = useState({ top: 0, right: 0 })
  const bukaTutup = () => {
    if (!buka && wadah.current) {
      const r = wadah.current.getBoundingClientRect()
      setLetak({ top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) })
    }
    setBuka((b) => !b)
  }

  // Tutup panel saat klik di luar atau menekan tombol Esc
  useEffect(() => {
    if (!buka) return
    const klikLuar = (e) => {
      if (wadah.current?.contains(e.target) || panel.current?.contains(e.target)) return
      setBuka(false)
    }
    const tekanEsc = (e) => { if (e.key === 'Escape') setBuka(false) }
    // Saat halaman di-scroll / ukuran jendela berubah, panel ditutup agar tidak melayang di tempat yang salah
    const tutup = () => setBuka(false)
    document.addEventListener('mousedown', klikLuar)
    document.addEventListener('keydown', tekanEsc)
    window.addEventListener('scroll', tutup, true)
    window.addEventListener('resize', tutup)
    return () => {
      document.removeEventListener('mousedown', klikLuar)
      document.removeEventListener('keydown', tekanEsc)
      window.removeEventListener('scroll', tutup, true)
      window.removeEventListener('resize', tutup)
    }
  }, [buka])

  return (
    <div className="relative" ref={wadah}>
      {/* Tombol utama: menampilkan loket yang sedang dipakai */}
      <button
        type="button"
        onClick={bukaTutup}
        aria-haspopup="listbox"
        aria-expanded={buka}
        title={judul}
        className={`flex items-center gap-2 rounded-xl px-3.5 py-2 font-bold shadow-sm transition focus:outline-none focus:ring-4 focus:ring-white/40 ${nilai ? 'bg-white text-[#0d47a1] hover:bg-blue-50' : 'bg-amber-300 text-amber-950 hover:bg-amber-200'}`}
      >
        <MonitorSpeaker size={18} className="shrink-0" />
        {nilai ? `Loket ${nilai}` : 'Pilih Loket'}
        <ChevronDown size={16} className={`shrink-0 transition-transform ${buka ? 'rotate-180' : ''}`} />
      </button>

      {/* Panel pilihan loket: dipasang langsung di <body> (portal) dan diletakkan tepat di bawah tombol */}
      {buka && createPortal(
        <div ref={panel} style={{ position: 'fixed', top: letak.top, right: letak.right }} className="z-[1000] w-56 rounded-2xl border border-slate-100 bg-white p-3 text-slate-800 shadow-xl" role="listbox" aria-label="Pilih nomor loket">
          <div className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">Saya melayani di</div>
          {/* Tombol nomor loket berjajar (lebih cepat dipilih daripada daftar panjang) */}
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: jumlah }, (_, i) => String(i + 1)).map((n) => {
              const aktif = n === String(nilai)
              return (
                <button
                  key={n}
                  type="button"
                  role="option"
                  aria-selected={aktif}
                  onClick={() => { setBuka(false); if (!aktif) onPilih(n) }}
                  className={`relative flex flex-col items-center rounded-xl border-2 py-2 transition ${aktif ? 'border-[#1565c0] bg-[#1565c0] text-white' : 'border-slate-200 hover:border-[#1976d2] hover:bg-blue-50'}`}
                >
                  <span className="text-[10px] font-semibold uppercase opacity-80">Loket</span>
                  <span className="text-lg font-extrabold leading-none">{n}</span>
                  {/* Tanda centang pada loket yang sedang dipakai */}
                  {aktif && (
                    <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-green-500 text-white ring-2 ring-white">
                      <Check size={12} strokeWidth={3} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

// ========================================
// StatRingkas (25 Des 2026): empat angka statistik dalam SATU baris tipis di atas,
// pengganti empat kartu besar di bawah. Tetap terlihat jelas tanpa mendorong kartu kerja ke bawah.
// ========================================
// Props: daftar = [{ ikon, label, nilai, ket, warna, kecil }] ; warna: blue | orange | green | red
// kecil (opsional) = keterangan pendek yang tampil di samping angka, misal "Online 0 • Langsung 3"
const WARNA_RINGKAS = {
  blue: 'bg-blue-50 text-blue-600',
  orange: 'bg-amber-100 text-amber-600',
  green: 'bg-green-100 text-green-600',
  red: 'bg-rose-100 text-rose-500',
}
export function StatRingkas({ daftar }) {
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm lg:grid-cols-4">
      {daftar.map((d, i) => (
        // Garis pemisah tipis antar angka (kiri pada layar lebar, atas pada baris kedua di HP)
        <div key={d.label} title={d.ket} className={`flex items-center gap-3 px-4 py-2.5 ${i > 0 ? 'lg:border-l' : ''} ${i % 2 === 1 ? 'border-l lg:border-l' : ''} ${i >= 2 ? 'border-t lg:border-t-0' : ''} border-slate-100`}>
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${WARNA_RINGKAS[d.warna] || WARNA_RINGKAS.blue}`}>{d.ikon}</span>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-xs font-medium text-slate-500">{d.label}</div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-extrabold tabular-nums text-[#0f1e33]">{d.nilai}</span>
              {d.kecil && <span className="truncate text-xs text-slate-500">{d.kecil}</span>}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

// Warna kartu statistik: latar kartu, bingkai, dan kotak ikon
const WARNA_KARTU = {
  blue: { kartu: 'bg-white border-blue-100', ikon: 'bg-blue-50 text-blue-600' },
  orange: { kartu: 'bg-amber-50/60 border-amber-100', ikon: 'bg-amber-100 text-amber-600' },
  green: { kartu: 'bg-green-50/60 border-green-100', ikon: 'bg-green-100 text-green-600' },
  red: { kartu: 'bg-rose-50/60 border-rose-100', ikon: 'bg-rose-100 text-rose-500' },
}

export function StatCard({ icon, label, value, sub, color }) {
  const w = WARNA_KARTU[color] || WARNA_KARTU.blue
  return (
    // HP: ikon di atas & tulisan lebih kecil agar 2 kartu muat sebaris tanpa berdesakan.
    // Layar lebar (sm ke atas): ikon di kiri seperti biasa.
    <div className={`grain-halus flex flex-col items-start gap-2 p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-4 rounded-2xl border shadow-sm ${w.kartu}`}>
      {/* Kotak ikon bulat berwarna (lebih kecil di HP) */}
      <div className={`flex w-10 h-10 sm:w-14 sm:h-14 flex-shrink-0 items-center justify-center rounded-full [&>svg]:w-5 [&>svg]:h-5 sm:[&>svg]:w-6 sm:[&>svg]:h-6 ${w.ikon}`}>{icon}</div>
      <div className="min-w-0">
        <div className="text-xs sm:text-sm font-semibold text-slate-700 leading-snug">{label}</div>
        <div className="text-2xl sm:text-3xl font-extrabold text-[#0f1e33] leading-tight">{value}</div>
        {sub && <div className="text-[11px] sm:text-xs text-slate-500 leading-snug">{sub}</div>}
      </div>
    </div>
  )
}

// hasil (opsional): hasil pemeriksaan berkas untuk antrean selesai ('diterima' / 'ditolak')
export function BadgeStatus({ status, hasil }) {
  // Selesai tetapi syarat belum lengkap -> badge merah "Ditolak"
  if (status === 'selesai' && hasil === 'ditolak') {
    return <span className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-700">Ditolak</span>
  }
  // Selesai dengan berkas lengkap -> badge hijau "Diterima"
  if (status === 'selesai' && hasil === 'diterima') {
    return <span className="inline-block px-2.5 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800">Diterima</span>
  }
  return (
    <span className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold ${WARNA_STATUS[status] || 'bg-gray-100 text-gray-700'}`}>
      {labelStatus(status)}
    </span>
  )
}

// Badge jenis pendaftaran
export function BadgeJenis({ jenis }) {
  return jenis === 'langsung' ? (
    <span className="px-2 py-0.5 rounded text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200">Langsung</span>
  ) : (
    <span className="px-2 py-0.5 rounded text-xs font-medium bg-sky-50 text-sky-700 border border-sky-200">Online</span>
  )
}

// Kotak pesan error kuning (koneksi putus dsb.)
export function PesanGagal({ pesan, onCobaLagi }) {
  if (!pesan) return null
  return (
    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 flex items-center gap-3">
      <p className="text-yellow-800 text-sm flex-1">{pesan}</p>
      {onCobaLagi && (
        <button onClick={onCobaLagi} className="text-yellow-700 text-sm font-medium hover:text-yellow-900">Coba Lagi</button>
      )}
    </div>
  )
}

// Menjalankan fungsi berulang setiap "jeda" milidetik (berhenti saat tab tidak terlihat)
export function usePolling(fungsi, jeda) {
  // Simpan fungsi terbaru agar interval selalu memanggil versi terbaru
  const simpan = useRef(fungsi)
  simpan.current = fungsi
  useEffect(() => {
    simpan.current()
    // Ulangi setiap 'jeda' milidetik, hanya saat tab browser sedang dilihat
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') simpan.current()
    }, jeda)
    // Saat tab dibuka lagi, langsung muat data terbaru
    const saatTerlihat = () => document.visibilityState === 'visible' && simpan.current()
    document.addEventListener('visibilitychange', saatTerlihat)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', saatTerlihat)
    }
  }, [jeda])
}

// Bunyi "ting" pendek (tanpa file audio) untuk memberi tahu ada antrean baru
export function bunyiTing() {
  try {
    // Buat bunyi nada 880 Hz selama 0,6 detik memakai Web Audio API
    const Ctx = window.AudioContext || window.webkitAudioContext
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.15, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.6)
  } catch {
    // Browser tidak mendukung suara: abaikan
  }
}

// Tanggal hari ini menurut jam WIB dalam bentuk "2026-12-15" (untuk alamat data hari ini)
export function hariIniWib() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
}

// Badge kecil untuk pengunjung yang KEMBALI dengan persyaratan lengkap (masukan Dinsos 15 Des 2026)
export function BadgeKembali() {
  return (
    <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
      Kembali • persyaratan lengkap
    </span>
  )
}

// Tombol "Persyaratan Lengkap": pengunjung yang DITOLAK hari ini datang lagi dengan syarat lengkap.
// Nomor antrean TETAP sama dan langsung masuk antrean PALING DEPAN, tanpa daftar ulang
// (sehingga dalam satu hari tidak ada nama ganda). Dipakai di meja pendaftaran, loket, dan Usulan Ditolak.
// antrean: { id, nomor_antrean, nama, layanan, syarat_kurang }
// Mengembalikan true jika berhasil.
export async function lanjutkanPersyaratanLengkap({ antrean, tanya, toast }) {
  // Daftar syarat yang tadi kurang, ditampilkan agar petugas mengecek ulang
  const kurang = (antrean.syarat_kurang || []).join(', ')
  const ok = await tanya({
    varian: 'sukses',
    judul: 'Persyaratan sudah lengkap?',
    pesan: (kurang ? `Tadi kurang: ${kurang}. ` : '') +
      'Pastikan persyaratannya sudah dibawa. Nomor antrean tetap sama dan langsung masuk antrean PALING DEPAN.',
    antrean: { nomor: antrean.nomor_antrean, nama: antrean.nama, keterangan: antrean.layanan },
    teksYa: 'Ya, Lanjutkan',
  })
  if (!ok) return false // petugas menekan "Batal"
  try {
    const res = await api.put(`/antreans/${antrean.id}/lengkap`)
    toast.success(res.data.message)
    return true
  } catch (err) {
    toast.error(pesanError(err, 'Gagal memproses persyaratan lengkap.'))
    return false
  }
}

// Tiket cetak sekarang ada di components/TiketCetak.jsx (dipakai bersama pengunjung & petugas).
// Diekspor ulang dari sini agar import lama di dashboard petugas tetap berjalan.
export { default as TiketCetak } from '../../components/TiketCetak'
