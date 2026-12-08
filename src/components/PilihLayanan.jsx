// ========================================
// FILE: PilihLayanan.jsx
// DESKRIPSI: Kotak pilihan JENIS LAYANAN yang lebih rapi daripada dropdown bawaan browser.
// - Layanan dikelompokkan per JENIS (kolom "kategori" di tabel layanans), misalnya:
//     REHABILITASI SOSIAL
//        Layanan A
//        Layanan B
// - Ada kolom cari (ketik sebagian nama/kode) bila layanan cukup banyak.
// - Bisa dipakai dengan papan ketik: panah atas/bawah = pindah, Enter = pilih, Esc = tutup.
// - Jika kolom kategori masih kosong, layanan tampil sebagai satu daftar biasa (tanpa judul jenis).
// Dipakai di: Dashboard Pengunjung (ambil antrean) & Dashboard Petugas Pendaftaran (daftar langsung).
// ========================================
// useState = simpan data; useRef = simpan elemen; useMemo = hitung ulang bila perlu; useEffect = efek samping
import { useState, useRef, useMemo, useEffect, useId, useLayoutEffect } from 'react'
// createPortal = menampilkan daftar di lapisan paling atas halaman (tidak terpotong kartu/jendela)
import { createPortal } from 'react-dom'
// Ikon-ikon dari lucide-react
import { ChevronDown, Check, Search, ClipboardList, X } from 'lucide-react'

// Menyamakan huruf besar/kecil & spasi agar pencarian tidak peka huruf
const normal = (t) => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim()

// Props:
//  layanans    : data dari tabel layanans [{ id, nama_layanan, kode, kategori, urutan }]
//  value       : id layanan terpilih (teks/angka), '' bila belum memilih
//  onChange(id): dipanggil saat layanan dipilih (id dalam bentuk teks)
//  placeholder : teks saat belum memilih
//  required    : wajib dipilih (ikut diperiksa saat formulir dikirim)
//  besar       : true = kotak lebih tinggi (dipakai di dashboard pengunjung)
export default function PilihLayanan({ layanans = [], value, onChange, placeholder = 'Pilih Layanan', required = false, besar = false }) {
  // Daftar sedang terbuka atau tidak
  const [terbuka, setTerbuka] = useState(false)
  // Kata pencarian
  const [kata, setKata] = useState('')
  // Urutan pilihan yang sedang disorot (untuk papan ketik)
  const [sorot, setSorot] = useState(0)
  const wadah = useRef(null)
  const kolomCari = useRef(null)
  const daftar = useRef(null)
  // Panel daftar (ditampilkan lewat portal) dan posisinya di layar
  const panel = useRef(null)
  const [posisi, setPosisi] = useState(null)
  const idDaftar = useId()

  // Layanan yang sedang dipilih
  const terpilih = layanans.find((l) => String(l.id) === String(value))

  // Urutkan (kategori sesuai kemunculan pertama, lalu urutan, lalu id) dan saring sesuai kata pencarian
  const hasil = useMemo(() => {
    const k = normal(kata)
    const urutKategori = []
    layanans.forEach((l) => { const kat = l.kategori || ''; if (!urutKategori.includes(kat)) urutKategori.push(kat) })
    return layanans
      .filter((l) => !k || normal(l.nama_layanan).includes(k) || normal(l.kode).includes(k) || normal(l.kategori).includes(k))
      .sort((a, b) => urutKategori.indexOf(a.kategori || '') - urutKategori.indexOf(b.kategori || '')
        || (a.urutan ?? 0) - (b.urutan ?? 0) || a.id - b.id)
  }, [layanans, kata])

  // Kelompokkan hasil per kategori: [{ kategori, item: [...] }]
  const kelompok = useMemo(() => {
    const g = []
    hasil.forEach((l) => {
      const kat = l.kategori || ''
      let grup = g.find((x) => x.kategori === kat)
      if (!grup) { grup = { kategori: kat, item: [] }; g.push(grup) }
      grup.item.push(l)
    })
    return g
  }, [hasil])
  // Judul jenis hanya ditampilkan jika ada minimal satu layanan yang punya kategori
  const adaKategori = layanans.some((l) => l.kategori)
  // Kolom cari muncul jika layanan lebih dari 6
  const pakaiCari = layanans.length > 6

  // Tutup daftar saat mengeklik di luar komponen
  useEffect(() => {
    if (!terbuka) return
    const klikLuar = (e) => {
      // Klik di dalam kotak atau di dalam panel daftar tidak menutup
      if (wadah.current?.contains(e.target) || panel.current?.contains(e.target)) return
      setTerbuka(false)
    }
    document.addEventListener('mousedown', klikLuar)
    return () => document.removeEventListener('mousedown', klikLuar)
  }, [terbuka])

  // Hitung posisi panel: di bawah kotak, atau di atas kotak jika ruang di bawah tidak cukup.
  // Posisi dihitung ulang saat halaman digulir / ukuran jendela berubah.
  useLayoutEffect(() => {
    if (!terbuka) { setPosisi(null); return }
    const hitung = () => {
      const r = wadah.current?.getBoundingClientRect()
      if (!r) return
      const jarak = 8
      const bawah = window.innerHeight - r.bottom - jarak - 12
      const atas = r.top - jarak - 12
      const keAtas = bawah < 280 && atas > bawah
      // Skala tampilan di layar besar (variabel --skala di index.css). Panel ikut diperbesar,
      // jadi semua ukuran/posisi dibagi skala agar letaknya tetap pas di bawah/atas kotak.
      const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--skala')) || 1
      setPosisi({
        skala: k,
        left: r.left / k,
        width: r.width / k,
        top: keAtas ? undefined : (r.bottom + jarak) / k,
        bottom: keAtas ? (window.innerHeight - r.top + jarak) / k : undefined,
        tinggiMaks: Math.max(160, Math.min(440, (keAtas ? atas : bawah) / k)),
      })
    }
    hitung()
    window.addEventListener('scroll', hitung, true)
    window.addEventListener('resize', hitung)
    return () => {
      window.removeEventListener('scroll', hitung, true)
      window.removeEventListener('resize', hitung)
    }
  }, [terbuka])

  // Saat dibuka: kosongkan pencarian, sorot pilihan yang aktif, dan fokuskan kolom cari
  useEffect(() => {
    if (!terbuka) return
    setKata('')
    const i = hasil.findIndex((l) => String(l.id) === String(value))
    setSorot(i >= 0 ? i : 0)
    setTimeout(() => kolomCari.current?.focus(), 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terbuka])

  // Pastikan baris yang disorot terlihat saat bergulir
  useEffect(() => {
    daftar.current?.querySelector(`[data-urut="${sorot}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [sorot])

  // Memilih satu layanan lalu menutup daftar
  const pilih = (l) => { onChange(String(l.id)); setTerbuka(false) }

  // Papan ketik: panah, Enter, Esc
  const tombol = (e) => {
    if (!terbuka && ['ArrowDown', 'Enter', ' '].includes(e.key)) { e.preventDefault(); setTerbuka(true); return }
    if (!terbuka) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setSorot((s) => Math.min(s + 1, hasil.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSorot((s) => Math.max(s - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (hasil[sorot]) pilih(hasil[sorot]) }
    else if (e.key === 'Escape') { e.preventDefault(); setTerbuka(false) }
  }

  // Nomor urut global tiap baris (dipakai untuk sorotan papan ketik)
  let urut = -1

  return (
    <div ref={wadah} className="relative" onKeyDown={tombol}>
      {/* Kotak utama yang diklik untuk membuka daftar */}
      <button
        type="button"
        onClick={() => setTerbuka(!terbuka)}
        aria-haspopup="listbox"
        aria-expanded={terbuka}
        aria-controls={idDaftar}
        className={`flex w-full items-center gap-3 rounded-xl border-2 bg-white text-left outline-none transition
          ${terbuka ? 'border-[#1976d2] ring-4 ring-blue-100' : 'border-gray-200 hover:border-blue-200'}
          ${besar ? 'px-4 py-3' : 'px-3 py-2.5'}`}
      >
        {/* Ikon kotak kecil di kiri */}
        <span className={`grid flex-shrink-0 place-items-center rounded-lg ${terpilih ? 'bg-blue-50 text-[#1565c0]' : 'bg-slate-100 text-slate-500'} ${besar ? 'h-9 w-9' : 'h-8 w-8'}`}>
          <ClipboardList size={besar ? 19 : 17} />
        </span>
        {/* Nama layanan terpilih (dan jenisnya) atau teks petunjuk */}
        <span className="min-w-0 flex-1">
          {terpilih ? (
            <>
              {terpilih.kategori && normal(terpilih.kategori) !== normal(terpilih.nama_layanan) && <span className="block truncate text-[11px] font-semibold uppercase tracking-wide text-slate-500">{terpilih.kategori}</span>}
              <span className="block truncate font-semibold text-slate-800">{terpilih.nama_layanan}</span>
            </>
          ) : (
            <span className="block truncate font-medium text-slate-500">{placeholder}</span>
          )}
        </span>
        <ChevronDown size={20} className={`flex-shrink-0 text-slate-600 transition-transform ${terbuka ? 'rotate-180' : ''}`} />
      </button>

      {/* Kolom tersembunyi agar pemeriksaan "wajib diisi" bawaan formulir tetap berjalan */}
      {required && (
        <input tabIndex={-1} aria-hidden="true" required value={value || ''} onChange={() => {}}
          className="pointer-events-none absolute bottom-0 left-1/2 h-px w-px opacity-0" />
      )}

      {/* Daftar pilihan: ditampilkan di lapisan paling atas agar tidak terpotong kartu */}
      {terbuka && posisi && createPortal(
        <div
          ref={panel}
          style={{ position: 'fixed', left: posisi.left, width: posisi.width, top: posisi.top, bottom: posisi.bottom, zIndex: 1300, zoom: posisi.skala }}
          className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/15"
        >
          {/* Kolom cari */}
          {pakaiCari && (
            <div className="border-b border-slate-100 p-3">
              <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2">
                <Search size={16} className="text-slate-400" />
                <input
                  ref={kolomCari}
                  value={kata}
                  onChange={(e) => { setKata(e.target.value); setSorot(0) }}
                  placeholder="Cari nama atau kode layanan..."
                  className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
                />
                {kata && (
                  <button type="button" onClick={() => setKata('')} className="text-slate-400 hover:text-slate-600" aria-label="Hapus pencarian">
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>
          )}

          <ul ref={daftar} id={idDaftar} role="listbox" className="overflow-y-auto px-3 py-2" style={{ maxHeight: posisi.tinggiMaks - (pakaiCari ? 62 : 0) }}>
            {hasil.length === 0 && <li className="px-3 py-6 text-center text-sm text-slate-500">Layanan tidak ditemukan.</li>}
            {kelompok.map((g, gi) => {
              // Jenis yang hanya berisi satu layanan bernama sama (misal "Konsultasi Bansos")
              // ditampilkan sebagai satu baris saja, tanpa judul & tanpa menjorok
              const tunggal = g.item.length === 1 && normal(g.item[0].nama_layanan) === normal(g.kategori)
              const pakaiJudul = adaKategori && !tunggal
              return (
              // Garis pemisah tipis antar-jenis agar rapi
              <li key={g.kategori || '-'} role="presentation" className={gi > 0 ? 'mt-1 border-t border-slate-100 pt-1' : ''}>
                {/* Judul jenis layanan */}
                {pakaiJudul && (
                  <div className="flex items-center gap-2 px-3 pb-1 pt-2.5 text-[11px] font-bold uppercase tracking-wider text-[#1565c0]">
                    {g.kategori || 'Lainnya'}
                    {/* Jumlah sub-layanan di jenis ini */}
                    <span className="rounded-full bg-blue-50 px-1.5 text-[10px] font-semibold text-[#1565c0]">{g.item.length}</span>
                  </div>
                )}
                {/* Sub-layanan dibuat menjorok ke dalam + garis tipis di kiri agar kelihatan "anak" dari jenisnya */}
                <ul role="group" className={pakaiJudul ? 'mb-1 ml-4 border-l-2 border-blue-100 pl-2' : ''}>
                  {g.item.map((l) => {
                    urut += 1
                    const i = urut
                    const aktif = String(l.id) === String(value)
                    return (
                      <li
                        key={l.id}
                        role="option"
                        aria-selected={aktif}
                        data-urut={i}
                        onMouseEnter={() => setSorot(i)}
                        onMouseDown={(e) => { e.preventDefault(); pilih(l) }}
                        className={`my-0.5 flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 transition-colors
                          ${aktif ? 'bg-blue-50' : i === sorot ? 'bg-slate-50' : ''}`}
                      >
                        <span className={`min-w-0 flex-1 leading-snug ${aktif ? 'font-semibold text-[#0d5bc4]' : 'text-slate-800'}`}>{l.nama_layanan}</span>
                        {/* Kode layanan sebagai lencana kecil */}
                        {l.kode && <span className="flex-shrink-0 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold tracking-wide text-slate-500">{l.kode}</span>}
                        {/* Tanda centang tetap memakai tempat agar lencana kode sejajar */}
                        <Check size={17} className={`flex-shrink-0 ${aktif ? 'text-[#0d5bc4]' : 'invisible'}`} />
                      </li>
                    )
                  })}
                </ul>
              </li>
              )
            })}
          </ul>
        </div>,
        document.body,
      )}
    </div>
  )
}
