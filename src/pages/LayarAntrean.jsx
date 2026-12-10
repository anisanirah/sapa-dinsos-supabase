// ========================================
// FILE: LayarAntrean.jsx
// DESKRIPSI: Halaman LAYAR ANTREAN untuk TV di ruang tunggu (alamat: /layar).
// - Bisa dibuka TANPA LOGIN (cukup ketik alamatnya di browser TV/komputer)
// - Menampilkan nomor yang sedang dipanggil + loket tujuan (huruf sangat besar)
// - Menampilkan isi semua loket, panggilan sebelumnya, dan jumlah antrean menunggu
// - Isi diberi jarak aman dari tepi TV (overscan); atur dengan tombol keyboard [ dan ]
// - Mengumumkan panggilan lewat speaker TV (ding-dong + suara)
// - Data diperbarui otomatis setiap 3 detik dari fungsi layar_antrean()
// - Panel kanan atas bergantian: "Panggilan Sebelumnya" <-> "Grafik Layanan Hari Ini"
//   (grafik DONAT beranimasi porsi tiap jenis layanan + jumlah diterima/ditolak/tidak hadir,
//   permintaan Ibu Sekdis 10 Des 2026, model dipilih Teh Yosi).
//   Data grafik dari fungsi grafik_layar() (hanya angka), diperbarui setiap 20 detik.
// Demi privasi, nama pengunjung TIDAK ditampilkan, hanya nomor & loket.
// ========================================

// Hook React
import { useCallback, useEffect, useRef, useState } from 'react'
// Ikon
import { Volume2, VolumeX, Maximize, Minimize, Users, CheckCircle2, WifiOff, MonitorPlay, Info } from 'lucide-react'
// Penghubung ke Supabase
import api from '../lib/api'
// Suara panggilan (ding-dong + kalimat bahasa Indonesia)
import { umumkanPanggilan } from '../lib/suara'
// Nama aplikasi, instansi, hari & jam pelayanan
import { NAMA_APLIKASI, INSTANSI, HARI_LAYANAN, JAM_LAYANAN } from '../lib/merek'

// Data diperbarui setiap 3 detik
const JEDA_MUAT = 3000
// Lama nomor baru disorot (berkedip) di layar
const LAMA_SOROT = 8000

// Teks berjalan di bagian bawah layar
const TEKS_BERJALAN = [
  `Selamat datang di ${INSTANSI}`,
  `Jam pelayanan: ${HARI_LAYANAN}, pukul ${JAM_LAYANAN}`,
  'Siapkan dokumen persyaratan sebelum nomor Anda dipanggil',
  'Mohon menunggu dengan tertib, nomor Anda akan dipanggil melalui layar ini',
  'Ambil antrean online di sapa-dinsos.vercel.app',
]

// Warna khas tiap loket, supaya pengunjung (terutama lansia) mudah mengenali
// "Loket 2 yang hijau". Loket ke-5 dst. memakai warna yang berulang dari awal.
const WARNA_LOKET = [
  { tua: '#1565c0', muda: '#e3f0ff', garis: '#90c2f5' }, // Loket 1: biru
  { tua: '#059669', muda: '#e3f8ef', garis: '#86dcb8' }, // Loket 2: hijau
  { tua: '#ea580c', muda: '#fff0e5', garis: '#fdba8c' }, // Loket 3: oranye
  { tua: '#7c3aed', muda: '#f1eaff', garis: '#c4b0f9' }, // Loket 4: ungu
  { tua: '#db2777', muda: '#fde7f1', garis: '#f5a3c7' }, // Loket 5: merah muda
  { tua: '#0891b2', muda: '#e0f6fb', garis: '#8ad7e8' }, // Loket 6: biru toska
]
// Ambil warna sesuai nomor loket (bila loket kosong pakai biru)
const warnaLoket = (n) => WARNA_LOKET[((Number(n) || 1) - 1) % WARNA_LOKET.length]
// Lama tampilan besar (pop-up) saat ada panggilan baru
const LAMA_POPUP = 6000
// Grafik layar TV: diperbarui setiap 20 detik; panel kanan bergantian
// (panggilan sebelumnya 15 detik, grafik 12 detik)
const JEDA_GRAFIK = 20000
const LAMA_PANEL = { panggilan: 15000, grafik: 12000 }
// Paling banyak 5 jenis layanan di donat; sisanya digabung menjadi "Lainnya"
const MAKS_BARIS_GRAFIK = 5
// Warna potongan donat (urutan: layanan terbanyak dulu)
const WARNA_DONAT = ['#1976d2', '#7c3aed', '#f59e0b', '#10b981', '#ec4899', '#94a3b8']
// Nama singkat jenis layanan supaya muat di layar TV
const NAMA_SINGKAT = {
  'Pengusulan PBI Jamkesda': 'PBI Jamkesda',
  'Re Aktivasi PBI APBN': 'PBI APBN',
  'Konsultasi Bansos': 'Konsul Bansos',
  'Pengecekan Desil': 'Cek Desil',
  'Penerbitan Suket DTSEN': 'Suket DTSEN',
  'Penerbitan Surat Rekomendasi JPKM': 'Rekom JPKM',
  'Disposisi Bidang': 'Disposisi',
}

// Panel grafik layanan hari ini untuk TV (model DONAT, pilihan Teh Yosi 10 Des 2026):
// lingkaran porsi setiap jenis layanan + total pengunjung di tengah, daftar jumlah & persen di kanan,
// lalu ringkasan Diterima / Ditolak / Tidak hadir di bawahnya. Potongan donat "menggambar diri" saat tampil.
function GrafikTv({ grafik }) {
  // Hanya layanan yang sudah ada pengunjungnya, urut terbanyak (sudah diurutkan oleh server)
  const ada = (grafik?.layanan || []).filter((l) => l.total > 0)
  // Lebih dari 5 layanan: sisanya digabung menjadi "Lainnya"
  const baris = ada.length > MAKS_BARIS_GRAFIK
    ? [...ada.slice(0, MAKS_BARIS_GRAFIK - 1), { nama: 'Lainnya', total: ada.slice(MAKS_BARIS_GRAFIK - 1).reduce((x, l) => x + l.total, 0) }]
    : ada
  const total = ada.reduce((x, l) => x + l.total, 0)
  // Jumlah hasil pelayanan hari ini (semua layanan)
  const jumlah = (k) => ada.reduce((x, l) => x + (l[k] || 0), 0)
  // Memicu animasi: potongan donat mulai dari panjang 0
  const [tumbuh, setTumbuh] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setTumbuh(true), 60)
    return () => clearTimeout(t)
  }, [])
  if (total === 0) {
    return <p className="text-slate-500 text-[clamp(12px,1.2vw,22px)]">Belum ada pengunjung hari ini.</p>
  }
  // Ukuran lingkaran (satuan SVG)
  const r = 40
  const keliling = 2 * Math.PI * r
  let geser = 0
  return (
    <div className="flex-1 flex flex-col justify-center gap-[1.2vh] min-h-0">
      <div className="flex items-center gap-[1.2vw] min-h-0">
        {/* Donat + total di tengah */}
        <div className="relative h-[19vh] w-[19vh] min-h-[90px] min-w-[90px] shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle cx="50" cy="50" r={r} fill="none" stroke="#eef2f7" strokeWidth="16" />
            {baris.map((l, i) => {
              const panjang = (l.total / total) * keliling
              const awal = geser
              geser += panjang
              return (
                <circle
                  key={l.nama} cx="50" cy="50" r={r} fill="none"
                  stroke={WARNA_DONAT[i]} strokeWidth="16"
                  strokeDasharray={`${tumbuh ? panjang : 0} ${keliling}`}
                  strokeDashoffset={-awal}
                  style={{ transition: `stroke-dasharray 1s cubic-bezier(.2,.8,.2,1) ${i * 0.15}s` }}
                />
              )
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <b className="font-black leading-none tabular-nums text-[clamp(18px,min(2.2vw,4vh),44px)]">{total}</b>
            <span className="font-semibold text-slate-500 text-[clamp(8px,min(0.75vw,1.4vh),14px)]">PENGUNJUNG</span>
          </div>
        </div>
        {/* Daftar jenis layanan: jumlah + persen */}
        <ul className="flex-1 min-w-0 space-y-[0.6vh]">
          {baris.map((l, i) => (
            <li key={l.nama} className="flex items-center gap-[0.5vw] text-[clamp(10px,min(0.95vw,1.75vh),19px)]">
              <span className="h-[1.3vh] w-[1.3vh] min-h-[8px] min-w-[8px] rounded-full shrink-0" style={{ background: WARNA_DONAT[i] }} />
              <span className="truncate font-semibold text-slate-700">{NAMA_SINGKAT[l.nama] || l.nama}</span>
              <b className="ml-auto tabular-nums">{l.total}</b>
              <span className="w-[2.6vw] text-right font-semibold text-slate-400 tabular-nums">{Math.round((l.total / total) * 100)}%</span>
            </li>
          ))}
        </ul>
      </div>
      {/* Ringkasan hasil pelayanan hari ini */}
      <div className="grid grid-cols-3 gap-[0.6vw] text-center font-bold text-[clamp(9px,min(0.9vw,1.6vh),18px)]">
        <span className="rounded-full bg-emerald-50 text-emerald-700 py-[0.3vh]">Diterima {jumlah('diterima')}</span>
        <span className="rounded-full bg-red-50 text-red-600 py-[0.3vh]">Ditolak {jumlah('ditolak')}</span>
        <span className="rounded-full bg-rose-50 text-rose-600 py-[0.3vh]">Tidak hadir {jumlah('tidak_hadir')}</span>
      </div>
    </div>
  )
}

// Label status loket
const LABEL_STATUS = {
  dipanggil: 'Memanggil',
  dilayani: 'Sedang Melayani',
}

// Ubah jam & tanggal sekarang menjadi teks bahasa Indonesia
const formatJam = (d) => d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
const formatTanggal = (d) =>
  d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

// Kunci unik satu pengumuman (id antrean + waktu umumkan).
// "Panggil Ulang" mengubah waktu -> dianggap pengumuman baru.
const kunciPanggilan = (p) => `${p.id}|${p.waktu}`

export default function LayarAntrean() {
  // Data dari database
  const [data, setData] = useState(null)
  // true = gagal terhubung (data terakhir tetap ditampilkan)
  const [putus, setPutus] = useState(false)
  // Jam yang berjalan
  const [sekarang, setSekarang] = useState(new Date())
  // Suara aktif? (browser mewajibkan satu kali klik sebelum boleh bersuara)
  const [suaraAktif, setSuaraAktif] = useState(false)
  // Layar pembuka "Klik untuk memulai" masih tampil?
  const [perluKlik, setPerluKlik] = useState(true)
  // Sedang mode layar penuh?
  const [layarPenuh, setLayarPenuh] = useState(false)
  // Kunci panggilan yang sedang disorot (berkedip)
  const [sorot, setSorot] = useState(null)
  // Panggilan yang sedang tampil besar di tengah layar (pop-up), null = tidak ada
  const [popup, setPopup] = useState(null)
  // Jarak aman dari tepi layar (persen). Banyak TV memotong sedikit gambar di pinggir ("overscan"),
  // jadi isi halaman diberi jarak. Bisa diatur dengan tombol keyboard [ dan ] lalu tersimpan di browser.
  const [tepi, setTepi] = useState(() => {
    try { const t = Number(localStorage.getItem('sapa_layar_tepi')); return Number.isFinite(t) && localStorage.getItem('sapa_layar_tepi') !== null ? t : 3 } catch { return 3 }
  })

  // Data grafik layanan hari ini (null = belum ada / fungsi belum dipasang)
  const [grafik, setGrafik] = useState(null)
  // Panel kanan atas yang sedang tampil: 'panggilan' atau 'grafik'
  const [panel, setPanel] = useState('panggilan')

  // Catatan panggilan yang sudah pernah dilihat (agar tidak diumumkan dua kali)
  const sudahDilihat = useRef(null)
  // Antrean pengumuman yang menunggu giliran dibacakan
  const antreSuara = useRef([])
  const sedangBicara = useRef(false)
  // Nilai suaraAktif terbaru (dibaca di dalam fungsi muat)
  const suaraRef = useRef(false)
  suaraRef.current = suaraAktif

  // Bacakan pengumuman satu per satu sampai antrean kosong
  const putarAntreSuara = useCallback(async () => {
    if (sedangBicara.current) return
    sedangBicara.current = true
    while (antreSuara.current.length > 0) {
      const p = antreSuara.current.shift()
      setSorot(kunciPanggilan(p))
      // Ada panggilan baru: panel kanan kembali ke "Panggilan Sebelumnya"
      setPanel('panggilan')
      // Tampilkan pop-up besar berisi nomor & loket
      setPopup(p)
      if (suaraRef.current) {
        try {
          await umumkanPanggilan({ nomor: p.nomor, loket: p.loket })
        } catch {
          // Suara gagal: abaikan, tampilan tetap jalan
        }
      }
      // Beri jeda sebentar antar pengumuman
      await new Promise((r) => setTimeout(r, 800))
    }
    sedangBicara.current = false
  }, [])

  // Ambil data layar dari database
  const muat = useCallback(async () => {
    try {
      const res = await api.get('/layar')
      const baru = res.data
      setData(baru)
      setPutus(false)

      // Cari panggilan yang belum pernah dilihat
      const daftar = baru?.panggilan || []
      if (sudahDilihat.current === null) {
        // Pemuatan pertama: catat saja, jangan umumkan panggilan lama
        sudahDilihat.current = new Set(daftar.map(kunciPanggilan))
        return
      }
      // Urutkan dari yang paling lama agar diumumkan sesuai urutan panggilan
      const belum = daftar.filter((p) => !sudahDilihat.current.has(kunciPanggilan(p))).reverse()
      if (belum.length > 0) {
        belum.forEach((p) => sudahDilihat.current.add(kunciPanggilan(p)))
        antreSuara.current.push(...belum)
        putarAntreSuara()
      }
    } catch {
      setPutus(true)
    }
  }, [putarAntreSuara])

  // Muat data sekarang & setiap 3 detik
  useEffect(() => {
    muat()
    const t = setInterval(muat, JEDA_MUAT)
    return () => clearInterval(t)
  }, [muat])

  // Ambil data grafik sekarang & setiap 20 detik (gagal = grafik tidak ditampilkan)
  useEffect(() => {
    const muatGrafik = async () => {
      try {
        const res = await api.get('/layar/grafik')
        setGrafik(res.data)
      } catch {
        // Fungsi grafik belum dipasang / koneksi putus: biarkan data terakhir
      }
    }
    muatGrafik()
    const t = setInterval(muatGrafik, JEDA_GRAFIK)
    return () => clearInterval(t)
  }, [])

  // Panel kanan atas bergantian otomatis (hanya jika data grafik tersedia)
  useEffect(() => {
    if (!grafik) return undefined
    const t = setTimeout(() => setPanel((p) => (p === 'panggilan' ? 'grafik' : 'panggilan')), LAMA_PANEL[panel])
    return () => clearTimeout(t)
  }, [panel, grafik])

  // Jam berjalan setiap detik
  useEffect(() => {
    const t = setInterval(() => setSekarang(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  // Sorotan berhenti berkedip setelah beberapa detik
  useEffect(() => {
    if (!sorot) return
    const t = setTimeout(() => setSorot(null), LAMA_SOROT)
    return () => clearTimeout(t)
  }, [sorot])

  // Pop-up besar hilang sendiri setelah beberapa detik
  useEffect(() => {
    if (!popup) return
    const t = setTimeout(() => setPopup(null), LAMA_POPUP)
    return () => clearTimeout(t)
  }, [popup])

  // Tombol [ = jarak tepi dikurangi, ] = ditambah (0–8%), disimpan di browser ini
  useEffect(() => {
    const tekan = (e) => {
      if (e.key !== '[' && e.key !== ']') return
      setTepi((t) => {
        const baru = Math.min(8, Math.max(0, t + (e.key === ']' ? 0.5 : -0.5)))
        try { localStorage.setItem('sapa_layar_tepi', String(baru)) } catch { /* abaikan */ }
        return baru
      })
    }
    window.addEventListener('keydown', tekan)
    return () => window.removeEventListener('keydown', tekan)
  }, [])

  // Pantau perubahan mode layar penuh (misal ditutup dengan tombol Esc)
  useEffect(() => {
    const ubah = () => setLayarPenuh(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', ubah)
    return () => document.removeEventListener('fullscreenchange', ubah)
  }, [])

  // Masuk / keluar layar penuh
  const aturLayarPenuh = async (masuk) => {
    try {
      if (masuk && !document.fullscreenElement) await document.documentElement.requestFullscreen()
      if (!masuk && document.fullscreenElement) await document.exitFullscreen()
    } catch {
      // Sebagian browser TV tidak mendukung layar penuh: abaikan
    }
  }

  // Cegah layar TV mati/redup sendiri (jika browser mendukung)
  const jagaLayarMenyala = async () => {
    try {
      await navigator.wakeLock?.request('screen')
    } catch {
      // Tidak didukung: abaikan
    }
  }

  // Klik pertama: aktifkan suara + layar penuh (aturan browser)
  const mulai = (denganSuara) => {
    setPerluKlik(false)
    setSuaraAktif(denganSuara)
    if (denganSuara && window.speechSynthesis) {
      // Ucapan kosong untuk "membuka kunci" suara di browser
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(''))
    }
    aturLayarPenuh(true)
    jagaLayarMenyala()
  }

  // Panggilan paling baru (ditampilkan besar)
  const utama = data?.panggilan?.[0] || null
  // 3 panggilan sebelumnya (muat di layar TV tanpa terpotong)
  const sebelumnya = (data?.panggilan || []).slice(1, 4)
  const sedangSorot = utama && sorot === kunciPanggilan(utama)
  // Warna loket untuk panggilan utama & pop-up
  const wUtama = warnaLoket(utama?.loket)
  const wPopup = warnaLoket(popup?.loket)
  // Daftar loket dari server (jumlahnya mengikuti akun petugas); cadangan: 4 loket kosong
  const daftarLoket = data?.loket || [1, 2, 3, 4].map((n) => ({ loket: n }))

  return (
    // Pembungkus luar: memberi jarak aman dari tepi TV (lihat "tepi" di atas)
    <div className="min-h-screen lg:h-screen w-full bg-[#dfe9f7] overflow-hidden" style={{ padding: `${tepi}vh ${tepi}vw` }}>
    <div className="grain-halus layar-antrean h-full w-full flex flex-col bg-[#eef4fc] text-[#0f1e33] overflow-hidden select-none rounded-[1.2vw] shadow-xl">
      {/* Animasi kedip & teks berjalan (khusus halaman ini) */}
      <style>{`
        @keyframes layarKedip { 0%,100% { transform: scale(1); } 50% { transform: scale(1.04); } }
        @keyframes layarCahaya { 0%,100% { box-shadow: 0 0 0 0 rgba(255,193,7,.0); } 50% { box-shadow: 0 0 0 14px rgba(255,193,7,.45); } }
        @keyframes layarJalan { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        .layar-kedip { animation: layarKedip 1s ease-in-out infinite, layarCahaya 1s ease-in-out infinite; }
        .layar-jalan { animation: layarJalan 45s linear infinite; }
        /* Pop-up panggilan: latar muncul pelan, kartu "melompat" membesar, nomor berdenyut */
        @keyframes popLatar { from { opacity: 0; } to { opacity: 1; } }
        @keyframes popMasuk { 0% { transform: scale(.4); opacity: 0; } 60% { transform: scale(1.06); opacity: 1; } 100% { transform: scale(1); } }
        @keyframes popDenyut { 0%,100% { transform: scale(1); } 50% { transform: scale(1.06); } }
        @keyframes popGaris { from { width: 100%; } to { width: 0%; } }
        .pop-latar { animation: popLatar .3s ease-out both; }
        .pop-masuk { animation: popMasuk .55s cubic-bezier(.2,.9,.3,1.2) both; }
        .pop-denyut { animation: popDenyut 1.1s ease-in-out .6s infinite; }
        .pop-garis { animation: popGaris ${LAMA_POPUP}ms linear both; }
        /* Pergantian panel kanan (panggilan <-> grafik): muncul pelan dari bawah */
        @keyframes panelMasuk { from { opacity: 0; transform: translateY(1.5vh); } to { opacity: 1; transform: none; } }
        .panel-masuk { animation: panelMasuk .6s ease-out both; }
      `}</style>

      {/* ===== BAGIAN ATAS: logo, nama instansi, jam ===== */}
      <header className="grain flex items-center gap-4 px-[3vw] py-[1.6vh] bg-gradient-to-r from-[#0b55b8] to-[#1976d2] text-white shadow-lg">
        <img src="/images/logo-dinsos.png" alt="Logo Dinas Sosial" className="h-[7vh] min-h-[40px] w-auto" />
        <div className="flex-1 min-w-0">
          <h1 className="font-extrabold leading-tight text-[clamp(18px,2.6vw,44px)]">{NAMA_APLIKASI}</h1>
          <p className="opacity-90 text-[clamp(11px,1.2vw,22px)] uppercase tracking-wide truncate">{INSTANSI}</p>
        </div>
        {/* Tombol kecil: suara & layar penuh (samar, jelas saat disentuh) */}
        <div className="flex gap-2 opacity-40 hover:opacity-100 transition">
          <button
            onClick={() => setSuaraAktif((v) => !v)}
            title={suaraAktif ? 'Matikan suara' : 'Nyalakan suara'}
            className="rounded-full bg-white/20 hover:bg-white/30 p-2"
          >
            {suaraAktif ? <Volume2 size={20} /> : <VolumeX size={20} />}
          </button>
          <button
            onClick={() => aturLayarPenuh(!layarPenuh)}
            title={layarPenuh ? 'Keluar layar penuh' : 'Layar penuh'}
            className="hidden sm:block rounded-full bg-white/20 hover:bg-white/30 p-2"
          >
            {layarPenuh ? <Minimize size={20} /> : <Maximize size={20} />}
          </button>
        </div>
        <div className="text-right">
          <p className="font-extrabold tabular-nums leading-none text-[clamp(22px,3.2vw,56px)]">{formatJam(sekarang)}</p>
          <p className="opacity-90 text-[clamp(11px,1.1vw,20px)]">{formatTanggal(sekarang)}</p>
        </div>
      </header>

      {/* ===== BAGIAN TENGAH ===== */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[1.7fr_1fr] gap-[1.5vw] px-[2vw] py-[1.2vw] min-h-0">
        {/* --- Kartu besar: nomor yang sedang dipanggil --- */}
        <section
          className={`grain relative rounded-[2vw] bg-gradient-to-br from-[#0d5bc4] to-[#2f86e6] text-white flex flex-col items-center justify-center text-center p-[2vh_2vw] shadow-xl overflow-hidden ${sedangSorot ? 'layar-kedip' : ''}`}
        >
          {/* Hiasan lingkaran samar */}
          <span className="absolute -right-[8vw] -bottom-[10vw] w-[30vw] h-[30vw] rounded-full bg-white/10" aria-hidden="true" />
          <span className="absolute -left-[6vw] -top-[8vw] w-[20vw] h-[20vw] rounded-full bg-white/10" aria-hidden="true" />

          <p className="relative font-bold tracking-[0.2em] text-[clamp(14px,min(1.8vw,3vh),34px)] opacity-90">NOMOR ANTREAN</p>
          {utama ? (
            <>
              <p className="relative font-black leading-none my-[0.5vh] text-[clamp(56px,min(11vw,17vh),240px)] tabular-nums">{utama.nomor}</p>
              <p className="relative text-[clamp(14px,min(1.8vw,3vh),34px)] font-semibold opacity-90">SILAKAN MENUJU</p>
              <p className="relative mt-[1vh] rounded-full bg-white font-black px-[3vw] py-[0.4vh] text-[clamp(24px,min(4vw,6vh),76px)]" style={{ color: wUtama.tua, boxShadow: `inset 0 0 0 0.5vh ${wUtama.garis}` }}>
                LOKET {utama.loket ?? '-'}
              </p>
              <p className="relative mt-[1vh] text-[clamp(13px,min(1.5vw,2.6vh),28px)] opacity-90">{utama.layanan}</p>
            </>
          ) : (
            <>
              <p className="relative font-black leading-none my-[2vh] text-[clamp(64px,11vw,220px)] opacity-60">- - -</p>
              <p className="relative text-[clamp(14px,1.8vw,32px)] opacity-90">Belum ada panggilan hari ini</p>
            </>
          )}
        </section>

        {/* --- Kolom kanan: panggilan sebelumnya + ringkasan --- */}
        <section className="flex flex-col gap-[1.5vw] min-h-0">
          <div className="flex-1 rounded-[1.5vw] bg-white shadow-md p-[1.5vw] flex flex-col min-h-0 overflow-hidden">
            {/* Judul panel + titik penanda panel yang sedang tampil */}
            <div className="flex items-center justify-between gap-[1vw] mb-[1vh]">
              <h2 className="font-extrabold text-[clamp(14px,1.6vw,30px)] text-[#0d5bc4]">
                {panel === 'grafik' && grafik ? 'Layanan Hari Ini' : 'Panggilan Sebelumnya'}
              </h2>
              {grafik && (
                <div className="flex gap-[0.4vw]">
                  {['panggilan', 'grafik'].map((p) => (
                    <span key={p} className="h-[0.9vh] min-h-[6px] rounded-full transition-all duration-500" style={{ width: panel === p ? '2vw' : '0.9vh', background: panel === p ? '#0d5bc4' : '#c7d7ee' }} />
                  ))}
                </div>
              )}
            </div>
            {panel === 'grafik' && grafik ? (
              // Panel GRAFIK: key baru setiap kali tampil agar animasi batang diulang
              <div key="grafik" className="panel-masuk flex-1 flex flex-col min-h-0">
                <GrafikTv grafik={grafik} />

              </div>
            ) : sebelumnya.length === 0 ? (
              <p className="text-slate-500 text-[clamp(12px,1.2vw,22px)]">Belum ada.</p>
            ) : (
              <ul key="panggilan" className="panel-masuk flex-1 flex flex-col justify-start gap-[0.8vh] min-h-0 overflow-hidden">
                {sebelumnya.map((p) => {
                  // Warna mengikuti loket tujuan
                  const w = warnaLoket(p.loket)
                  return (
                    <li key={kunciPanggilan(p)} className="flex items-center justify-between rounded-[1vw] bg-[#eef4fc] px-[1.2vw] py-[0.5vh]">
                      <span className="font-black tabular-nums text-[clamp(18px,min(2.4vw,4.2vh),46px)]">{p.nomor}</span>
                      <span className="rounded-full px-[1vw] font-bold text-white text-[clamp(13px,min(1.5vw,2.6vh),28px)]" style={{ background: w.tua }}>Loket {p.loket ?? '-'}</span>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>

          {/* Ringkasan jumlah antrean */}
          <div className="grid grid-cols-2 gap-[1vw]">
            <div className="rounded-[1.5vw] bg-amber-50 border-2 border-amber-200 p-[1vh] text-center">
              <Users className="mx-auto text-amber-600 w-[2.4vw] h-[2.4vw] min-w-[20px] min-h-[20px]" />
              <p className="font-black text-amber-700 text-[clamp(24px,min(3.4vw,5.5vh),64px)] leading-none">{data?.menunggu ?? 0}</p>
              <p className="font-semibold text-amber-800 text-[clamp(11px,1.1vw,20px)]">Menunggu</p>
            </div>
            <div className="rounded-[1.5vw] bg-emerald-50 border-2 border-emerald-200 p-[1vh] text-center">
              <CheckCircle2 className="mx-auto text-emerald-600 w-[2.4vw] h-[2.4vw] min-w-[20px] min-h-[20px]" />
              <p className="font-black text-emerald-700 text-[clamp(24px,min(3.4vw,5.5vh),64px)] leading-none">{data?.selesai ?? 0}</p>
              <p className="font-semibold text-emerald-800 text-[clamp(11px,1.1vw,20px)]">Selesai Hari Ini</p>
            </div>
          </div>
        </section>
      </main>

      {/* ===== DERETAN LOKET (jumlah kolom mengikuti jumlah loket) ===== */}
      <section className="grid gap-[1.2vw] px-[2vw] pb-[1.5vw]" style={{ gridTemplateColumns: `repeat(${daftarLoket.length}, minmax(0, 1fr))` }}>
        {daftarLoket.map((l) => {
          const aktif = Boolean(l.nomor)
          // Warna khas loket ini
          const w = warnaLoket(l.loket)
          return (
            <div
              key={l.loket}
              className="overflow-hidden rounded-[1.5vw] text-center shadow-md border-2"
              style={{ background: aktif ? '#fff' : 'rgba(255,255,255,.6)', borderColor: aktif ? w.garis : 'transparent' }}
            >
              {/* Pita warna loket di bagian atas kartu */}
              <div className="text-white py-[0.4vh] leading-tight" style={{ background: w.tua, opacity: aktif ? 1 : 0.75 }}>
                <p className="font-extrabold text-[clamp(14px,min(1.6vw,2.8vh),30px)]">LOKET {l.loket}</p>
                {/* Nama petugas sengaja TIDAK ditampilkan (keputusan Dinsos, 8 Des 2026). Untuk menampilkan lagi:
                    {l.petugas && <p className="...">{l.petugas}</p>} */}
              </div>
              <p className={`pt-[0.3vh] font-black tabular-nums leading-tight text-[clamp(24px,min(3.4vw,5.5vh),68px)] ${aktif ? 'text-[#0f1e33]' : 'text-slate-300'}`}>
                {l.nomor || '—'}
              </p>
              <p className={`pb-[0.6vh] font-semibold text-[clamp(11px,min(1.1vw,2vh),20px)] ${aktif ? 'text-emerald-600' : 'text-slate-400'}`}>
                {aktif ? LABEL_STATUS[l.status] || '' : 'Tersedia'}
              </p>
            </div>
          )
        })}
      </section>

      {/* ===== TEKS BERJALAN ===== */}
      <footer className="relative flex items-center bg-[#0b55b8] text-white overflow-hidden whitespace-nowrap">
        {/* Label "INFO" kuning di kiri, tetap diam saat teks berjalan */}
        <span className="relative z-10 flex-shrink-0 self-stretch flex items-center bg-amber-400 text-[#0f1e33] font-black tracking-wider px-[1.5vw] text-[clamp(13px,1.4vw,26px)]" style={{ clipPath: 'polygon(0 0, 100% 0, calc(100% - 1vw) 100%, 0 100%)', paddingRight: '2.2vw' }}>
          INFO
        </span>
        {/* Teks ditulis dua kali agar perputarannya tidak terputus */}
        <div className="layar-jalan inline-block py-[1.2vh] text-[clamp(13px,1.4vw,26px)] font-medium">
          {[0, 1].map((ulang) => (
            <span key={ulang}>
              {TEKS_BERJALAN.map((t) => (
                <span key={t} className="mx-[3vw]">• {t}</span>
              ))}
            </span>
          ))}
        </div>
      </footer>

      {/* ===== POP-UP PANGGILAN: muncul besar di tengah beberapa detik saat ada nomor baru dipanggil ===== */}
      {popup && !perluKlik && (
        <div className="pop-latar fixed inset-0 z-40 flex items-center justify-center bg-[#0b2f66]/80 backdrop-blur-sm p-[4vw]" onClick={() => setPopup(null)}>
          <div key={kunciPanggilan(popup)} className="pop-masuk relative w-full max-w-[70vw] overflow-hidden rounded-[3vw] bg-white text-center shadow-2xl">
            {/* Bagian atas berwarna sesuai loket */}
            <div className="px-[3vw] py-[2vh] text-white" style={{ background: wPopup.tua }}>
              <p className="font-bold tracking-[0.25em] text-[clamp(16px,min(2.2vw,3.6vh),40px)]">NOMOR ANTREAN</p>
            </div>
            <p className="pop-denyut font-black tabular-nums leading-none py-[3vh] text-[clamp(90px,min(20vw,32vh),380px)] text-[#0f1e33]">{popup.nomor}</p>
            <p className="font-semibold text-slate-500 text-[clamp(16px,min(2vw,3.4vh),38px)]">SILAKAN MENUJU</p>
            <p className="mx-auto mt-[1vh] mb-[3.5vh] inline-block rounded-full px-[4vw] py-[0.8vh] font-black text-white text-[clamp(32px,min(6vw,10vh),120px)]" style={{ background: wPopup.tua }}>
              LOKET {popup.loket ?? '-'}
            </p>
            {/* Nama petugas tidak ditampilkan di pop-up (keputusan Dinsos, 8 Des 2026) */}
            {/* Garis waktu: memendek sampai pop-up hilang */}
            <div className="absolute inset-x-0 bottom-0 h-[0.8vh]" style={{ background: wPopup.muda }}>
              <div className="pop-garis h-full" style={{ background: wPopup.tua }} />
            </div>
          </div>
        </div>
      )}

      {/* Peringatan koneksi terputus (data terakhir tetap tampil) */}
      {putus && (
        <div className="fixed bottom-[8vh] left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full bg-red-600 text-white px-5 py-2 shadow-lg">
          <WifiOff size={18} />
          Koneksi internet terputus, mencoba lagi...
        </div>
      )}

      {/* ===== LAYAR PEMBUKA: wajib satu klik agar suara boleh berbunyi ===== */}
      {perluKlik && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b2f66]/90 backdrop-blur-sm p-6">
          <div className="relative max-w-lg w-full overflow-hidden rounded-[2rem] bg-white px-8 pt-8 pb-12 text-center shadow-2xl">
            {/* Hiasan gelombang biru muda di bagian bawah kotak */}
            <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-14 w-full" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 40 C 150 10, 300 55, 450 25 C 520 12, 570 18, 600 10 L 600 60 L 0 60 Z" fill="#dbeafe" />
              <path d="M0 50 C 200 30, 350 60, 600 35 L 600 60 L 0 60 Z" fill="#bfdbfe" opacity="0.6" />
            </svg>

            {/* Kotak ikon layar */}
            <div className="mx-auto flex w-20 h-20 items-center justify-center rounded-2xl bg-blue-100 text-[#0d5bc4]">
              <MonitorPlay size={44} strokeWidth={1.8} />
            </div>
            <h2 className="mt-5 text-3xl font-extrabold leading-tight text-[#0f1e33]">
              Layar Antrean<br />{NAMA_APLIKASI}
            </h2>
            {/* Garis hiasan: tipis abu-abu dengan bagian tengah biru */}
            <div className="mx-auto mt-4 flex w-40 items-center" aria-hidden="true">
              <span className="h-1 flex-1 rounded-l-full bg-slate-200" />
              <span className="h-1 w-12 rounded-full bg-[#0d5bc4]" />
              <span className="h-1 flex-1 rounded-r-full bg-slate-200" />
            </div>
            <p className="mt-4 text-slate-600">
              Pilih salah satu mode untuk memulai penayangan antrean di layar layanan.
            </p>

            <div className="mt-6 flex flex-col gap-3">
              <button
                onClick={() => mulai(true)}
                autoFocus
                className="inline-flex items-center justify-center gap-3 rounded-xl bg-[#0d5bc4] hover:bg-[#0b4fa9] px-6 py-4 text-lg font-bold text-white shadow-md shadow-blue-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
              >
                <Volume2 size={24} />
                Mulai dengan Suara
              </button>
              <button
                onClick={() => mulai(false)}
                className="inline-flex items-center justify-center gap-3 rounded-xl border-2 border-[#1976d2] bg-white px-6 py-3.5 text-lg font-semibold text-slate-700 hover:bg-blue-50"
              >
                <VolumeX size={22} />
                Mulai tanpa Suara
              </button>
            </div>

            {/* Kotak info alasan harus klik dulu */}
            <div className="relative mt-5 flex items-center gap-3 rounded-xl bg-blue-50 px-4 py-3 text-left text-sm text-slate-600">
              <Info size={22} className="flex-shrink-0 text-[#0d5bc4]" />
              <span className="w-px self-stretch bg-[#0d5bc4]/40" aria-hidden="true" />
              <span>Browser memerlukan satu kali klik sebelum suara dapat diputar.</span>
            </div>
          </div>
        </div>
      )}
    </div>
    </div>
  )
}
