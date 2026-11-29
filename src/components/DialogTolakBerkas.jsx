// ========================================
// FILE: DialogTolakBerkas.jsx
// DESKRIPSI: Jendela untuk petugas pelayanan saat MENOLAK usulan karena
// syarat belum lengkap (masukan Bu Yosi, Dinsos).
// Petugas mencentang syarat yang kurang (diambil dari daftar persyaratan
// layanan) dan/atau menulis catatan untuk pengunjung. Minimal salah satu wajib diisi.
//
// Cara pakai:
//   <DialogTolakBerkas antrean={a} sedangKirim={false}
//      onBatal={() => ...} onKirim={({ syarat_kurang, catatan }) => ...} />
// ========================================

// useState = simpan data; useEffect = jalankan kode saat tampil
import { useEffect, useState } from 'react'
// Ikon-ikon dari lucide-react
import { FileX2, Loader2, CheckSquare, Square } from 'lucide-react'

// Mengubah teks persyaratan (satu syarat per baris) menjadi daftar
// Contoh: "Fotokopi KTP\nFotokopi KK" -> ["Fotokopi KTP", "Fotokopi KK"]
function pecahSyarat(teks) {
  return String(teks || '')
    .split(/\r?\n/)
    // Buang tanda daftar di depan baris, misal "- ", "1. ", "• "
    .map((s) => s.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
}

// Pilihan catatan cepat (sekali klik langsung terisi)
const CATATAN_CEPAT = [
  'Silakan lengkapi syarat lalu datang kembali.',
  'Berkas belum dilegalisir.',
  'Data di KTP dan KK tidak sesuai.',
]

export default function DialogTolakBerkas({ antrean, sedangKirim, onBatal, onKirim }) {
  // Daftar syarat layanan yang dipilih pengunjung
  const daftarSyarat = pecahSyarat(antrean?.layanan?.persyaratan)
  // Syarat yang dicentang petugas (belum lengkap)
  const [kurang, setKurang] = useState([])
  // Catatan untuk pengunjung
  const [catatan, setCatatan] = useState('')
  // Pesan jika petugas belum memilih apa pun
  const [galat, setGalat] = useState('')

  // Tombol Esc = batal
  useEffect(() => {
    const tekan = (e) => e.key === 'Escape' && !sedangKirim && onBatal()
    window.addEventListener('keydown', tekan)
    return () => window.removeEventListener('keydown', tekan)
  }, [onBatal, sedangKirim])

  // Centang / hapus centang satu syarat
  const ubahCentang = (s) => {
    setGalat('')
    setKurang((lama) => (lama.includes(s) ? lama.filter((x) => x !== s) : [...lama, s]))
  }

  // Tombol "Tolak Usulan": minimal satu syarat dicentang atau catatan diisi
  const kirim = () => {
    if (kurang.length === 0 && !catatan.trim()) {
      setGalat('Centang syarat yang belum lengkap atau tulis catatan untuk pengunjung.')
      return
    }
    onKirim({ syarat_kurang: kurang, catatan: catatan.trim() })
  }

  return (
    // Latar gelap; klik di luar kartu = batal
    <div
      className="dialog-latar fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
      onClick={() => !sedangKirim && onBatal()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="dialog-kartu w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Ikon & judul */}
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-red-600 ring-8 ring-red-50">
            <FileX2 size={30} strokeWidth={2.2} />
          </div>
          <h3 className="mt-5 text-xl font-bold text-slate-800">Tolak usulan?</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            Usulan tidak diproses karena syarat belum lengkap. Pengunjung dapat melihat alasannya di akunnya.
          </p>
        </div>

        {/* Kartu kecil antrean */}
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <span className="rounded-xl bg-[#1565c0] px-3 py-2 text-lg font-black text-white">{antrean.nomor_antrean}</span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-800">{antrean.nama_tampil}</p>
            <p className="truncate text-xs text-slate-500">{antrean.layanan?.nama_layanan}</p>
          </div>
        </div>

        {/* Daftar syarat untuk dicentang */}
        <p className="mt-5 mb-2 text-sm font-semibold text-slate-700">Syarat yang belum lengkap:</p>
        {daftarSyarat.length > 0 ? (
          <div className="flex flex-col gap-2">
            {daftarSyarat.map((s) => {
              const dipilih = kurang.includes(s)
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => ubahCentang(s)}
                  className={`flex items-start gap-2.5 rounded-xl border-2 px-3 py-2.5 text-left text-sm transition ${
                    dipilih ? 'border-red-400 bg-red-50 text-red-700' : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {dipilih ? <CheckSquare size={18} className="mt-0.5 flex-shrink-0" /> : <Square size={18} className="mt-0.5 flex-shrink-0 text-slate-400" />}
                  <span>{s}</span>
                </button>
              )
            })}
          </div>
        ) : (
          <p className="text-sm text-slate-500 italic">Persyaratan layanan ini belum diisi. Tulis kekurangannya di catatan.</p>
        )}

        {/* Catatan untuk pengunjung */}
        <label className="mt-4 mb-1 block text-sm font-semibold text-slate-700">Catatan untuk pengunjung (opsional)</label>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {CATATAN_CEPAT.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => { setCatatan(c); setGalat('') }}
              className={`rounded-full border px-2.5 py-1 text-xs transition ${
                catatan === c ? 'border-[#1976d2] bg-blue-50 text-[#1565c0]' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <textarea
          value={catatan}
          onChange={(e) => { setCatatan(e.target.value); setGalat('') }}
          rows={2}
          maxLength={300}
          placeholder="Contoh: Bawa SKTM asli dari desa."
          className="w-full resize-none rounded-xl border-2 border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#1976d2]"
        />

        {/* Pesan jika belum memilih apa pun */}
        {galat && <p className="mt-2 text-sm text-red-600">{galat}</p>}

        {/* Tombol Batal & Tolak */}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            onClick={onBatal}
            disabled={sedangKirim}
            className="rounded-xl border-2 border-slate-200 py-3 font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            onClick={kirim}
            disabled={sedangKirim}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 py-3 font-semibold text-white shadow-lg shadow-red-600/30 hover:bg-red-700 disabled:opacity-50"
          >
            {sedangKirim && <Loader2 size={18} className="animate-spin" />} Tolak Usulan
          </button>
        </div>
      </div>
    </div>
  )
}
