// ========================================
// FILE: components/Grafik.jsx
// DESKRIPSI: Komponen GRAFIK beranimasi (permintaan Ibu Sekdis, 10 Desember 2026):
//   setiap jenis layanan ditampilkan dalam grafik: semua, diterima, ditolak, tidak hadir.
// Dibuat sendiri dengan HTML + SVG + CSS (tanpa pustaka tambahan) supaya ringan:
//   - GrafikDonat     : lingkaran porsi (diterima / ditolak / tidak hadir / proses) yang "menggambar diri"
//   - GrafikBatang    : batang mendatar per jenis layanan / per petugas yang tumbuh dari kiri
//   - KartuGrafik     : kartu berisi tombol pilihan (Semua, Diterima, ...) + donat + batang
//   - AngkaNaik       : angka yang menghitung naik dari 0 (efek animasi)
// Animasi otomatis dimatikan bila komputer diatur "kurangi animasi" (prefers-reduced-motion).
// Dipakai di halaman Rekap Layanan dan Data Kunjungan.
// ========================================

// Hook React
import { useEffect, useMemo, useRef, useState } from 'react'
// Ikon grafik
import { BarChart3 } from 'lucide-react'

// Warna setiap kelompok hasil (seragam dengan badge status di halaman lain)
export const SERI = {
  // Palet CERAH & ceria (permintaan 10 Des 2026); Ditolak = merah cabai segar
  diterima: { label: 'Diterima', warna: '#2EE59D', gelap: '#00B86B', latar: '#e9fdf4' },
  ditolak: { label: 'Ditolak', warna: '#FF4040', gelap: '#E10600', latar: '#fff0ef' },
  tidak_hadir: { label: 'Tidak hadir', warna: '#FFC233', gelap: '#FF8A00', latar: '#fff7e6' },
  diproses: { label: 'Sedang dilayani', warna: '#5CC8FF', gelap: '#1E90FF', latar: '#eaf7ff' },
  menunggu: { label: 'Menunggu', warna: '#FF8AD0', gelap: '#F0359E', latar: '#fff0f8' },
}

// Apakah pengguna meminta animasi dikurangi (pengaturan aksesibilitas komputer)?
function kurangiAnimasi() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
}

// Bernilai true sesaat setelah komponen tampil, dipakai untuk memicu animasi CSS (0 -> nilai akhir).
// "kunci" berubah (misal ganti tab) = animasi diulang dari awal.
export function useMulaiAnimasi(kunci) {
  const [mulai, setMulai] = useState(false)
  useEffect(() => {
    setMulai(false)
    // Dua kali requestAnimationFrame: pastikan keadaan awal (0) sempat digambar dulu
    let id2
    const id1 = requestAnimationFrame(() => { id2 = requestAnimationFrame(() => setMulai(true)) })
    return () => { cancelAnimationFrame(id1); cancelAnimationFrame(id2) }
  }, [kunci])
  return mulai
}

// Angka yang menghitung naik dari angka sebelumnya ke "nilai" (sekitar 0,9 detik)
export function AngkaNaik({ nilai, durasi = 900 }) {
  const [tampil, setTampil] = useState(0)
  // Angka terakhir yang tampil (titik awal animasi berikutnya)
  const dari = useRef(0)
  useEffect(() => {
    const awal = dari.current
    const akhir = Number(nilai) || 0
    if (kurangiAnimasi() || awal === akhir) { setTampil(akhir); dari.current = akhir; return undefined }
    let id
    const t0 = performance.now()
    const langkah = (t) => {
      const p = Math.min(1, (t - t0) / durasi)
      // Gerak melambat di akhir (ease-out)
      const halus = 1 - Math.pow(1 - p, 3)
      const n = Math.round(awal + (akhir - awal) * halus)
      setTampil(n)
      dari.current = n
      if (p < 1) id = requestAnimationFrame(langkah)
    }
    id = requestAnimationFrame(langkah)
    return () => cancelAnimationFrame(id)
  }, [nilai, durasi])
  return <>{tampil.toLocaleString('id-ID')}</>
}

// ---------- DONAT ----------
// bagian: [{ kunci, nilai }] (kunci = salah satu dari SERI). tengah: teks kecil di bawah angka total.
export function GrafikDonat({ bagian, tengah = 'Total', ukuran = 170 }) {
  const total = bagian.reduce((a, b) => a + (b.nilai || 0), 0)
  const mulai = useMulaiAnimasi(bagian.map((b) => b.nilai).join('-'))
  // Ukuran lingkaran (satuan SVG)
  const r = 42
  const keliling = 2 * Math.PI * r
  // Posisi awal setiap potongan donat (dihitung berurutan)
  let geser = 0
  return (
    <div className="relative shrink-0" style={{ width: ukuran, height: ukuran }}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        {/* Lingkaran dasar abu-abu */}
        <circle cx="50" cy="50" r={r} fill="none" stroke="#eef2f7" strokeWidth="12" />
        {total > 0 && bagian.filter((b) => b.nilai > 0).map((b, i) => {
          const panjang = (b.nilai / total) * keliling
          const awal = geser
          geser += panjang
          return (
            <circle
              key={b.kunci}
              cx="50" cy="50" r={r} fill="none"
              stroke={SERI[b.kunci].warna} strokeWidth="12" strokeLinecap="butt"
              // Potongan "menggambar diri" dari 0 sampai panjangnya
              strokeDasharray={`${mulai ? panjang : 0} ${keliling}`}
              strokeDashoffset={-awal}
              style={{ transition: `stroke-dasharray 1s cubic-bezier(.2,.8,.2,1) ${i * 0.12}s` }}
            />
          )
        })}
      </svg>
      {/* Angka total di tengah */}
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-3xl font-extrabold leading-none text-[#0f1e33]"><AngkaNaik nilai={total} /></span>
        <span className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tengah}</span>
      </div>
    </div>
  )
}

// ---------- BATANG ----------
// baris: [{ label, sub?, nilai: { diterima, ditolak, ... } }]
// seri : daftar kunci yang ditampilkan. Lebih dari satu = batang bertumpuk.
export function GrafikBatang({ baris, seri, kosong = 'Belum ada data pada periode ini.' }) {
  // Jumlah nilai satu baris untuk seri yang dipilih
  const jumlah = (b) => seri.reduce((a, k) => a + (b.nilai[k] || 0), 0)
  // Urutkan dari yang terbanyak; nilai terbesar = batang terpanjang (100%)
  const urut = useMemo(() => [...baris].sort((a, b) => jumlah(b) - jumlah(a)), [baris, seri]) // eslint-disable-line react-hooks/exhaustive-deps
  const maks = Math.max(1, ...urut.map(jumlah))
  const totalSemua = urut.reduce((a, b) => a + jumlah(b), 0)
  const mulai = useMulaiAnimasi(seri.join('-') + '|' + urut.map(jumlah).join('-'))

  if (!totalSemua) {
    return <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">{kosong}</p>
  }

  return (
    <ul className="space-y-2.5">
      {urut.map((b, i) => {
        const n = jumlah(b)
        const persen = totalSemua ? Math.round((n / totalSemua) * 100) : 0
        return (
          <li key={b.label} className="group">
            {/* Nama baris + angka */}
            <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
              <span className={`min-w-0 truncate font-semibold ${n ? 'text-slate-700' : 'text-slate-400'}`}>
                {b.label}{b.sub && <span className="ml-1.5 text-xs font-medium text-slate-400">{b.sub}</span>}
              </span>
              <span className="shrink-0 tabular-nums">
                <span className={`font-extrabold ${n ? 'text-[#0f1e33]' : 'text-slate-300'}`}><AngkaNaik nilai={n} /></span>
                {n > 0 && <span className="ml-1.5 text-xs font-semibold text-slate-400">{persen}%</span>}
              </span>
            </div>
            {/* Batang: tumbuh dari kiri, berurutan (stagger) supaya terlihat hidup */}
            <div className="h-3.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className="flex h-full overflow-hidden rounded-full"
                style={{
                  width: mulai ? `${(n / maks) * 100}%` : '0%',
                  transition: `width .9s cubic-bezier(.2,.8,.2,1) ${Math.min(i, 10) * 0.07}s`,
                }}
              >
                {seri.map((k) => (b.nilai[k] || 0) > 0 && (
                  <div
                    key={k}
                    title={`${SERI[k].label}: ${b.nilai[k]}`}
                    className="h-full transition-[filter] group-hover:brightness-95"
                    style={{
                      width: `${(b.nilai[k] / n) * 100}%`,
                      // Gradasi halus agar batang tidak terlihat datar
                      background: `linear-gradient(90deg, ${SERI[k].warna}, ${SERI[k].gelap})`,
                    }}
                  />
                ))}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// Keterangan warna kecil (titik + label)
export function Keterangan({ seri }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-semibold text-slate-500">
      {seri.map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: SERI[k].warna }} /> {SERI[k].label}
        </span>
      ))}
    </div>
  )
}

// Pilihan tampilan grafik (tombol di kepala kartu)
const PILIHAN = [
  { kunci: 'semua', label: 'Semua' },
  { kunci: 'diterima', label: 'Diterima' },
  { kunci: 'ditolak', label: 'Ditolak' },
  { kunci: 'tidak_hadir', label: 'Tidak hadir' },
]

// ---------- KARTU GRAFIK LENGKAP ----------
// judul   : judul kartu, misal "Grafik per Jenis Layanan"
// baris   : data per baris (lihat GrafikBatang)
// seriSemua: seri yang ditumpuk pada pilihan "Semua"
// donat   : tampilkan lingkaran ringkasan di kiri?
export function KartuGrafik({ judul, keterangan, baris, seriSemua = ['diterima', 'ditolak', 'tidak_hadir', 'diproses', 'menunggu'], donat = true, kosong }) {
  const [pilih, setPilih] = useState('semua')
  // Seri yang digambar sesuai tombol pilihan
  const seri = pilih === 'semua' ? seriSemua : [pilih]
  // Jumlah total setiap seri untuk donat & angka di tombol
  const total = useMemo(() => {
    const t = {}
    Object.keys(SERI).forEach((k) => { t[k] = baris.reduce((a, b) => a + (b.nilai[k] || 0), 0) })
    return t
  }, [baris])
  const totalSemua = seriSemua.reduce((a, k) => a + total[k], 0)

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
      {/* Kepala kartu: judul + tombol pilihan */}
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-blue-50/80 via-white to-white px-5 py-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#1976d2] to-[#0d47a1] text-white shadow-md shadow-blue-200">
          <BarChart3 size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-extrabold text-[#0f1e33]">{judul}</h3>
          {keterangan && <p className="text-xs text-slate-500">{keterangan}</p>}
        </div>
        {/* Tombol pilihan (Semua / Diterima / Ditolak / Tidak hadir) */}
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
          {PILIHAN.filter((p) => p.kunci === 'semua' || seriSemua.includes(p.kunci)).map((p) => {
            const aktif = pilih === p.kunci
            const n = p.kunci === 'semua' ? totalSemua : total[p.kunci]
            return (
              <button
                key={p.kunci}
                type="button"
                onClick={() => setPilih(p.kunci)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${aktif ? 'bg-white text-[#0f1e33] shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
              >
                {p.label} <span className="ml-0.5 tabular-nums" style={{ color: aktif && p.kunci !== 'semua' ? SERI[p.kunci].gelap : undefined }}>{n}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className={`grid gap-6 p-5 ${donat ? 'md:grid-cols-[auto_1fr] md:items-center' : ''}`}>
        {/* Donat ringkasan + keterangan angka */}
        {donat && (
          <div className="flex flex-row items-center gap-5 md:flex-col md:px-2">
            <GrafikDonat bagian={seriSemua.map((k) => ({ kunci: k, nilai: total[k] }))} tengah="Pengunjung" />
            <ul className="space-y-1.5 text-sm">
              {seriSemua.map((k) => (
                <li key={k} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SERI[k].warna }} />
                  <span className="text-slate-600">{SERI[k].label}</span>
                  <span className="ml-auto pl-3 font-extrabold tabular-nums text-[#0f1e33]">{total[k]}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* Batang per baris */}
        <div className="min-w-0 space-y-3">
          {pilih === 'semua' && <Keterangan seri={seriSemua} />}
          <GrafikBatang baris={baris} seri={seri} kosong={kosong} />
        </div>
      </div>
    </section>
  )
}
