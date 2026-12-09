// ========================================
// FILE: SyaratPassword.jsx
// DESKRIPSI: Daftar "Persyaratan kata sandi" yang dicentang otomatis saat pengguna mengetik.
// Dipakai di: halaman Daftar Akun, Ubah Kata Sandi, dan Atur Ulang Kata Sandi.
// Syarat WAJIB sama dengan pemeriksaan di lib/api.js dan AuthContext.jsx.
// Juga menyediakan tombol "Buatkan kata sandi kuat" (saran kata sandi acak dari sistem).
// ========================================

// Ikon centang & lingkaran dari lucide-react
import { CheckCircle2, Circle, Wand2 } from 'lucide-react'

// Daftar syarat: [teks, fungsi pengecek, wajib?]
const DAFTAR_SYARAT = [
  ['Minimal 8 karakter', (p) => p.length >= 8, true],
  ['Mengandung huruf besar (A-Z)', (p) => /[A-Z]/.test(p), true],
  ['Mengandung huruf kecil (a-z)', (p) => /[a-z]/.test(p), true],
  ['Mengandung angka (0-9)', (p) => /[0-9]/.test(p), true],
  ['Mengandung karakter khusus (!@#$%)', (p) => /[^A-Za-z0-9]/.test(p), false],
]

// Mengecek apakah semua syarat WAJIB sudah terpenuhi (dipakai untuk mengaktifkan tombol)
// eslint-disable-next-line react-refresh/only-export-components
export function passwordMemenuhiSyarat(password = '') {
  return DAFTAR_SYARAT.every(([, cek, wajib]) => !wajib || cek(password))
}

// Membuat kata sandi kuat secara acak: 12 karakter berisi huruf besar, huruf kecil, angka, dan simbol.
// Memakai crypto.getRandomValues (acak yang aman), bukan Math.random.
// Huruf yang mirip (I, l, 1, O, 0) tidak dipakai agar mudah dicatat.
// eslint-disable-next-line react-refresh/only-export-components
export function buatSandiKuat(panjang = 12) {
  const kelompok = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '!@#$%&*?']
  const semua = kelompok.join('')
  const acak = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n }
  // Pastikan setiap kelompok muncul minimal sekali, sisanya diambil acak dari semua karakter
  const huruf = kelompok.map((k) => k[acak(k.length)])
  while (huruf.length < panjang) huruf.push(semua[acak(semua.length)])
  // Acak urutan karakter (Fisher-Yates)
  for (let i = huruf.length - 1; i > 0; i--) { const j = acak(i + 1); [huruf[i], huruf[j]] = [huruf[j], huruf[i]] }
  return huruf.join('')
}

// Tombol "Buatkan kata sandi kuat". onPakai(sandi) dipanggil dengan kata sandi baru,
// lalu halaman mengisi kolom kata sandi + konfirmasi dan menampilkannya agar bisa dicatat.
export function TombolSandiKuat({ onPakai }) {
  return (
    <button
      type="button"
      onClick={() => onPakai(buatSandiKuat())}
      className="inline-flex items-center gap-1.5 rounded-lg border border-[#1976d2]/30 bg-blue-50 px-3 py-1.5 text-sm font-semibold text-[#1565c0] hover:bg-blue-100"
    >
      <Wand2 size={15} /> Buatkan kata sandi kuat
    </button>
  )
}

// Props:
// - password   : kata sandi yang sedang diketik
// - konfirmasi : (opsional) isi kolom "ulangi kata sandi", untuk menampilkan cocok/tidak
export default function SyaratPassword({ password = '', konfirmasi }) {
  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <p className="mb-2 text-sm font-semibold text-slate-700">Persyaratan kata sandi:</p>
      <ul className="space-y-1.5">
        {DAFTAR_SYARAT.map(([teks, cek, wajib]) => {
          // terpenuhi = true jika syarat ini sudah dipenuhi
          const terpenuhi = cek(password)
          return (
            <li key={teks} className={`flex items-center gap-2 text-sm transition-colors ${terpenuhi ? 'text-green-600' : 'text-slate-500'}`}>
              {/* Centang hijau jika terpenuhi, lingkaran abu-abu jika belum */}
              {terpenuhi ? (
                <CheckCircle2 size={18} className="flex-shrink-0 text-green-500" />
              ) : (
                <Circle size={18} className="flex-shrink-0 text-slate-300" />
              )}
              <span>
                {teks}
                {/* Syarat yang tidak wajib diberi keterangan */}
                {!wajib && <span className="ml-1 text-xs text-slate-400">(disarankan)</span>}
              </span>
            </li>
          )
        })}

        {/* Baris tambahan: apakah kolom konfirmasi sama dengan kata sandi */}
        {konfirmasi !== undefined && konfirmasi !== '' && (
          <li className={`flex items-center gap-2 text-sm ${konfirmasi === password ? 'text-green-600' : 'text-red-500'}`}>
            {konfirmasi === password ? (
              <CheckCircle2 size={18} className="flex-shrink-0 text-green-500" />
            ) : (
              <Circle size={18} className="flex-shrink-0 text-red-300" />
            )}
            <span>{konfirmasi === password ? 'Konfirmasi kata sandi cocok' : 'Konfirmasi kata sandi belum sama'}</span>
          </li>
        )}
      </ul>
    </div>
  )
}
