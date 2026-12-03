// ========================================
// FILE: DialogGantiEmail.jsx
// DESKRIPSI: Jendela "Ganti Email" di halaman Profil Saya.
// Alur:
//   1. Pengguna mengisi email baru + kata sandi saat ini (bukti pemilik akun)
//   2. Popup konfirmasi "Ganti email ke ...?"
//   3. Sistem mengirim tautan konfirmasi ke email baru (lewat Supabase)
//   4. Popup berhasil: minta pengguna membuka email baru & klik tautannya
// Email yang sudah dipakai akun lain otomatis ditolak.
// ========================================

// useState = simpan data; useEffect = jalankan kode saat tampil
import { useEffect, useState } from 'react'
// Ikon-ikon dari lucide-react
import { Mail, Lock, Loader2, Eye, EyeOff } from 'lucide-react'
// Klien API (penerjemah ke Supabase, lihat lib/api.js)
import api from '../lib/api'
// Fungsi bantu pesan error
import { pesanError } from '../lib/antrean'
// Popup konfirmasi & pemberitahuan
import { useDialog } from './DialogProvider'

// Props: emailSekarang = email akun saat ini; onTutup = tutup jendela; onTerkirim = setelah tautan terkirim
export default function DialogGantiEmail({ emailSekarang, onTutup, onTerkirim }) {
  const tanya = useDialog()
  // Isian formulir
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // true = kata sandi ditampilkan sebagai teks
  const [lihat, setLihat] = useState(false)
  // Pesan error per kolom & status kirim
  const [galat, setGalat] = useState({})
  const [mengirim, setMengirim] = useState(false)

  // Tombol Esc = tutup jendela
  useEffect(() => {
    const tekan = (e) => e.key === 'Escape' && !mengirim && onTutup()
    window.addEventListener('keydown', tekan)
    return () => window.removeEventListener('keydown', tekan)
  }, [onTutup, mengirim])

  // Tombol "Kirim Tautan Konfirmasi"
  const kirim = async (e) => {
    e.preventDefault()
    setGalat({})
    // Popup konfirmasi sebelum mengirim
    const yakin = await tanya({
      varian: 'info',
      judul: 'Ganti email?',
      pesan: `Email akun akan diganti dari ${emailSekarang || '-'} menjadi ${email.trim() || '-'}. Email baru aktif setelah Anda mengklik tautan konfirmasi di email baru.`,
      teksYa: 'Ya, Ganti Email',
    })
    if (!yakin) return
    setMengirim(true)
    try {
      const res = await api.put('/email', { email, password })
      onTerkirim?.(res.data.email_baru)
      // Popup berhasil
      await tanya({ varian: 'sukses', hanyaOk: true, judul: 'Cek email baru Anda', pesan: res.data.message })
      onTutup()
    } catch (err) {
      // Error per kolom (misal: email sudah dipakai, kata sandi salah)
      const perKolom = err.response?.data?.errors || {}
      const g = Object.fromEntries(Object.entries(perKolom).map(([k, v]) => [k, v[0]]))
      if (!g.email && !g.password) g.umum = pesanError(err, 'Gagal mengganti email.')
      setGalat(g)
    } finally {
      setMengirim(false)
    }
  }

  // Kelas Tailwind untuk kotak input
  const kelasInput = (salah) =>
    `w-full rounded-xl border-2 py-3 pl-10 pr-4 outline-none focus:border-[#1976d2] ${salah ? 'border-red-400' : 'border-slate-200'}`

  return (
    // Latar gelap; klik di luar kartu = tutup
    <div
      className="dialog-latar fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
      onClick={() => !mengirim && onTutup()}
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={kirim}
        onClick={(e) => e.stopPropagation()}
        className="dialog-kartu w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
      >
        {/* Ikon & judul */}
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-100 text-[#1976d2] ring-8 ring-blue-50">
            <Mail size={30} strokeWidth={2.2} />
          </div>
          <h3 className="mt-5 text-xl font-bold text-slate-800">Ganti Email</h3>
          <p className="mt-2 text-sm text-slate-500">
            Email saat ini: <strong className="break-all">{emailSekarang || '-'}</strong>
          </p>
        </div>

        {/* Email baru */}
        <label className="mt-5 mb-1 block text-sm font-semibold text-slate-700">Email baru</label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setGalat({}) }}
            placeholder="nama@gmail.com"
            className={kelasInput(galat.email)}
            autoFocus
          />
        </div>
        {galat.email && <p className="mt-1 text-sm text-red-600">{galat.email}</p>}

        {/* Kata sandi saat ini (bukti pemilik akun) */}
        <label className="mt-4 mb-1 block text-sm font-semibold text-slate-700">Kata sandi saat ini</label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type={lihat ? 'text' : 'password'}
            value={password}
            onChange={(e) => { setPassword(e.target.value); setGalat({}) }}
            placeholder="Masukkan kata sandi Anda"
            className={kelasInput(galat.password)}
          />
          <button type="button" onClick={() => setLihat(!lihat)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" aria-label="Tampilkan kata sandi">
            {lihat ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {galat.password && <p className="mt-1 text-sm text-red-600">{galat.password}</p>}

        {/* Error umum */}
        {galat.umum && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{galat.umum}</p>}

        <p className="mt-4 text-xs leading-relaxed text-slate-500">
          Tautan konfirmasi akan dikirim ke email baru. Selama belum dikonfirmasi, Anda tetap login dengan email lama.
        </p>

        {/* Tombol */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button type="button" onClick={onTutup} disabled={mengirim} className="rounded-xl border-2 border-slate-200 py-3 font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
            Batal
          </button>
          <button type="submit" disabled={mengirim || !email.trim() || !password} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1976d2] py-3 font-semibold text-white hover:bg-[#1565c0] disabled:opacity-50">
            {mengirim && <Loader2 size={18} className="animate-spin" />} Kirim Tautan
          </button>
        </div>
      </form>
    </div>
  )
}
