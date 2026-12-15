// ========================================
// FILE: KelolaPemantau.jsx
// DESKRIPSI: Halaman "Kelola Akun Pemantau" (tanpa banner judul; urutan: daftar akun -> tambah akun -> penandatangan PDF) (disetujui Ibu Sekretaris Dinas, 15 Desember 2026).
// Hanya untuk akun PEMANTAU yang diberi hak mengelola (kolom kelola_pemantau = true),
// misalnya Ibu Sekdis. Di sini pengelola bisa:
//   - menambah akun pemantau baru (misal Bapak Kadis, Bapak Kabid, Bapak Kasubag)
//   - menonaktifkan / mengaktifkan kembali akun pemantau
//   - mengatur ulang kata sandi pemantau yang lupa
//   - memperbaiki nama/gelar & NIP akun pemantau (tombol Ubah Data)
//   - mengatur pejabat penandatangan PDF (kolom "Mengetahui": jabatan, nama, NIP)
// Akun pemantau HANYA BISA MELIHAT halaman Pemantauan (grafik & data kunjungan).
// Pemilik akun bisa mengganti email & kata sandinya sendiri di menu Pengaturan Akun.
// ========================================
// useState = simpan data; useEffect = jalankan saat tampil; useCallback = simpan fungsi
import { useState, useEffect, useCallback } from 'react'
// Ikon dari lucide-react
import { UserCog, UserPlus, Loader2, KeyRound, Power, ShieldCheck, Eye, EyeOff, Pencil, Save, X, PenLine } from 'lucide-react'
// Klien API (penerjemah ke Supabase, lihat lib/api.js)
import api from '../lib/api'
// Fungsi bantu pesan error
import { pesanError } from '../lib/antrean'
// Data akun yang login
import { useAuth } from '../context/AuthContext'
// Notifikasi kecil & jendela konfirmasi
import { useToast } from '../components/ToastProvider'
import { useDialog } from '../components/DialogProvider'
// Daftar syarat kata sandi + tombol "Buatkan kata sandi kuat"
import SyaratPassword, { passwordMemenuhiSyarat, TombolSandiKuat } from '../components/SyaratPassword'
// Kotak pesan error kuning
import { PesanGagal } from './petugas/komponen'

// Isi awal formulir tambah akun
const FORM_KOSONG = { nama: '', email: '', nip: '', kata_sandi: '', kelola: false }

// Format tanggal & jam singkat: "15 Des 2026, 10.20"
function formatWaktu(iso) {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta',
  })
}

export default function KelolaPemantau() {
  const { user } = useAuth()
  const toast = useToast()
  const tanya = useDialog()

  // Daftar akun pemantau, status muat, dan pesan error
  const [daftar, setDaftar] = useState([])
  const [memuat, setMemuat] = useState(true)
  const [galat, setGalat] = useState('')

  // Formulir tambah akun
  const [form, setForm] = useState(FORM_KOSONG)
  const [lihatSandi, setLihatSandi] = useState(false)
  const [menyimpan, setMenyimpan] = useState(false)
  const [galatKolom, setGalatKolom] = useState({})

  // Akun yang sedang diubah datanya: { id, nama, nip } (null = tidak ada)
  const [ubahData, setUbahData] = useState(null)
  const [menyimpanData, setMenyimpanData] = useState(false)

  // Pejabat penandatangan PDF (kolom "Mengetahui")
  const [ttd, setTtd] = useState({ jabatan: '', nama: '', nip: '' })
  const [menyimpanTtd, setMenyimpanTtd] = useState(false)
  const [galatTtd, setGalatTtd] = useState({})

  // Hanya pemantau pengelola yang boleh membuka halaman ini
  const bolehKelola = user?.profile?.role === 'pemantau' && user?.profile?.kelola_pemantau

  // Ambil daftar akun pemantau dari server
  const muat = useCallback(async () => {
    setMemuat(true)
    try {
      const res = await api.get('/pemantau')
      setDaftar(res.data || [])
      setGalat('')
    } catch (err) {
      setGalat(pesanError(err, 'Gagal memuat daftar akun pemantau.'))
    } finally {
      setMemuat(false)
    }
  }, [])

  // Ambil data penandatangan PDF dari server
  const muatTtd = useCallback(async () => {
    try {
      const res = await api.get('/penandatangan')
      if (res.data) setTtd({ jabatan: res.data.jabatan || '', nama: res.data.nama || '', nip: res.data.nip || '' })
    } catch {
      // Abaikan: formulir tetap bisa diisi manual
    }
  }, [])

  // Muat saat halaman dibuka
  useEffect(() => { if (bolehKelola) { muat(); muatTtd() } }, [bolehKelola, muat, muatTtd])

  // Simpan perubahan nama/gelar & NIP akun pemantau
  const simpanData = async () => {
    setMenyimpanData(true)
    try {
      const res = await api.put(`/pemantau/${ubahData.id}`, { nama: ubahData.nama, nip: ubahData.nip })
      toast.success(res.data.message)
      setUbahData(null)
      muat()
    } catch (err) {
      toast.error(pesanError(err, 'Gagal menyimpan data akun.'))
    } finally {
      setMenyimpanData(false)
    }
  }

  // Simpan data penandatangan PDF
  const simpanTtd = async (e) => {
    e.preventDefault()
    setMenyimpanTtd(true)
    try {
      const res = await api.put('/penandatangan', ttd)
      toast.success(res.data.message)
      setGalatTtd({})
    } catch (err) {
      const errBackend = err.response?.data?.errors || {}
      setGalatTtd(Object.fromEntries(Object.entries(errBackend).map(([k, v]) => [k, v[0]])))
      toast.error(pesanError(err, 'Gagal menyimpan penandatangan.'))
    } finally {
      setMenyimpanTtd(false)
    }
  }

  // Ubah satu isian formulir
  const ubah = (kolom) => (e) => {
    const nilai = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setForm((f) => ({ ...f, [kolom]: nilai }))
    setGalatKolom((g) => ({ ...g, [kolom]: undefined }))
  }

  // Simpan akun pemantau baru
  const simpan = async (e) => {
    e.preventDefault()
    if (!passwordMemenuhiSyarat(form.kata_sandi)) {
      setGalatKolom({ kata_sandi: 'Kata sandi belum memenuhi syarat.' })
      return
    }
    setMenyimpan(true)
    try {
      const res = await api.post('/pemantau', form)
      // Tampilkan ringkasan akun agar pengelola bisa menyampaikannya langsung ke pemilik akun
      await tanya({
        varian: 'sukses',
        hanyaOk: true,
        judul: 'Akun pemantau dibuat',
        pesan: `${res.data.message} Sampaikan email (${form.email.trim().toLowerCase()})` +
          `${form.nip ? ' atau NIP' : ''} dan kata sandi sementara secara langsung. ` +
          'Minta pemilik akun mengganti kata sandi di menu Pengaturan Akun.',
      })
      setForm(FORM_KOSONG)
      muat()
    } catch (err) {
      // Error per kolom (email dipakai, NIP salah, dsb.)
      const errBackend = err.response?.data?.errors || {}
      setGalatKolom(Object.fromEntries(Object.entries(errBackend).map(([k, v]) => [k, v[0]])))
      toast.error(pesanError(err, 'Gagal membuat akun pemantau.'))
    } finally {
      setMenyimpan(false)
    }
  }

  // Nonaktifkan / aktifkan kembali akun pemantau
  const aturAktif = async (a) => {
    const aktifkan = !a.is_active
    const ok = await tanya({
      varian: aktifkan ? 'info' : 'peringatan',
      judul: aktifkan ? 'Aktifkan kembali akun ini?' : 'Nonaktifkan akun ini?',
      pesan: aktifkan
        ? 'Pemilik akun bisa login dan memantau lagi.'
        : 'Pemilik akun tidak bisa login sampai diaktifkan kembali. Data tidak ada yang terhapus.',
      antrean: { nomor: <UserCog size={22} />, nama: a.nama, keterangan: a.email },
      teksYa: aktifkan ? 'Ya, Aktifkan' : 'Ya, Nonaktifkan',
    })
    if (!ok) return
    try {
      const res = await api.put(`/pemantau/${a.id}/aktif`, { aktif: aktifkan })
      toast.success(res.data.message)
      muat()
    } catch (err) {
      toast.error(pesanError(err, 'Gagal mengubah status akun.'))
    }
  }

  // Atur ulang kata sandi pemantau yang lupa
  const aturSandi = async (a) => {
    const hasil = await tanya({
      varian: 'info',
      ikon: 'simpan',
      judul: 'Atur ulang kata sandi',
      pesan: 'Kata sandi baru minimal 8 karakter, ada huruf besar, huruf kecil, dan angka. Sampaikan secara langsung kepada pemilik akun.',
      antrean: { nomor: <KeyRound size={22} />, nama: a.nama, keterangan: a.email },
      input: { label: 'Kata sandi baru', placeholder: 'Contoh: Pantau2026Dinsos' },
      teksYa: 'Simpan',
    })
    if (!hasil) return
    if (!passwordMemenuhiSyarat(hasil.alasan || '')) {
      toast.error('Kata sandi belum memenuhi syarat (min. 8 karakter, huruf besar, huruf kecil, angka).')
      return
    }
    try {
      const res = await api.put(`/pemantau/${a.id}/sandi`, { kata_sandi: hasil.alasan })
      toast.success(res.data.message)
    } catch (err) {
      toast.error(pesanError(err, 'Gagal mengatur ulang kata sandi.'))
    }
  }

  // Akun pemantau biasa (bukan pengelola) yang membuka alamat ini
  if (!bolehKelola) {
    return (
      <div className="max-w-3xl mx-auto p-6">
        <PesanGagal pesan="Halaman ini hanya untuk pengelola akun pemantau." />
      </div>
    )
  }

  // Kelas Tailwind untuk kotak isian (merah jika ada error)
  const kelasInput = (kolom) =>
    `w-full rounded-xl border px-4 py-2.5 outline-none focus:ring-2 ${galatKolom[kolom] ? 'border-red-400 focus:ring-red-200' : 'border-slate-300 focus:border-[#1976d2] focus:ring-blue-100'}`

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
        {/* ===== DAFTAR AKUN PEMANTAU ===== */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm">
          <div className="px-6 py-5 border-b border-slate-100">
            <h3 className="text-lg font-bold text-[#0f1e33]">Daftar Akun Pemantau ({daftar.length})</h3>
            <p className="text-sm text-slate-500">Akun nonaktif tidak bisa login. Data tidak ada yang terhapus.</p>
          </div>
          <PesanGagal pesan={galat} onCobaLagi={muat} />
          {memuat ? (
            <div className="flex items-center justify-center py-12 text-slate-500"><Loader2 className="animate-spin mr-2" size={18} /> Memuat...</div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {daftar.map((a) => (
                <li key={a.id} className={`px-6 py-4 flex flex-wrap items-center gap-3 ${a.is_active ? '' : 'bg-slate-50 opacity-70'}`}>
                  {ubahData?.id === a.id ? (
                    // Mode ubah: kotak isian nama & NIP
                    <div className="flex-1 grid sm:grid-cols-2 gap-2">
                      <input value={ubahData.nama} onChange={(e) => setUbahData((u) => ({ ...u, nama: e.target.value }))}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Nama lengkap & gelar" />
                      <input value={ubahData.nip} inputMode="numeric" onChange={(e) => setUbahData((u) => ({ ...u, nip: e.target.value }))}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="NIP 18 angka (boleh kosong)" />
                      <div className="sm:col-span-2 flex gap-2">
                        <button onClick={simpanData} disabled={menyimpanData} className="px-3 py-1.5 rounded-lg bg-[#1976d2] text-white text-sm font-medium inline-flex items-center gap-1 disabled:opacity-50">
                          {menyimpanData ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Simpan
                        </button>
                        <button onClick={() => setUbahData(null)} className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-sm font-medium inline-flex items-center gap-1">
                          <X size={14} /> Batal
                        </button>
                      </div>
                    </div>
                  ) : (<>
                  <div className="flex-1 min-w-[220px]">
                    <div className="font-semibold text-slate-800 flex flex-wrap items-center gap-2">
                      {a.nama}
                      {a.saya && <span className="text-xs font-semibold text-[#1565c0]">(Anda)</span>}
                      {a.kelola_pemantau && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold bg-blue-50 text-[#1565c0] border border-blue-200">
                          <ShieldCheck size={12} /> Pengelola
                        </span>
                      )}
                      {!a.is_active && <span className="px-2 py-0.5 rounded text-xs font-semibold bg-red-50 text-red-600 border border-red-200">Nonaktif</span>}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{a.email}{a.nip ? ` • NIP ${a.nip}` : ''}</div>
                    <div className="text-xs text-slate-400">Terakhir login: {formatWaktu(a.terakhir_login)}</div>
                  </div>
                  {/* Tombol aksi (akun sendiri tidak bisa dinonaktifkan) */}
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => setUbahData({ id: a.id, nama: a.nama || '', nip: a.nip || '' })} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium inline-flex items-center gap-1">
                      <Pencil size={14} /> Ubah Data
                    </button>
                    <button onClick={() => aturSandi(a)} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium inline-flex items-center gap-1">
                      <KeyRound size={14} /> Atur Ulang Sandi
                    </button>
                    {!a.saya && (
                      <button
                        onClick={() => aturAktif(a)}
                        className={`px-3 py-1.5 rounded-lg text-sm font-medium inline-flex items-center gap-1 ${a.is_active ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-green-50 text-green-700 hover:bg-green-100'}`}
                      >
                        <Power size={14} /> {a.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                    )}
                  </div>
                  </>)}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* ===== FORMULIR TAMBAH AKUN ===== */}
        <form onSubmit={simpan} autoComplete="off" className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-3">
            <UserPlus size={24} className="text-[#1565c0]" />
            <h3 className="text-lg font-bold text-[#0f1e33]">Tambah Akun Pemantau</h3>
          </div>

          {/* Isian dibuat 2 kolom di layar lebar agar formulir tidak terlalu panjang */}
          <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Nama lengkap & gelar *</label>
            <input value={form.nama} onChange={ubah('nama')} className={kelasInput('nama')} placeholder="Contoh: Dr. Drs. H. Nama, M.M." />
            {galatKolom.nama && <p className="text-xs text-red-600 mt-1">{galatKolom.nama}</p>}
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Email untuk login *</label>
            <input type="email" autoComplete="off" name="email_pemantau_baru" value={form.email} onChange={ubah('email')} className={kelasInput('email')} placeholder="nama@email.com" />
            <p className="text-xs text-slate-500 mt-1">Boleh email sementara; pemilik akun bisa menggantinya ke email asli di Pengaturan Akun.</p>
            {galatKolom.email && <p className="text-xs text-red-600 mt-1">{galatKolom.email}</p>}
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">NIP <span className="font-normal text-slate-400">(opsional, 18 angka)</span></label>
            <input inputMode="numeric" value={form.nip} onChange={ubah('nip')} className={kelasInput('nip')} placeholder="Jika diisi, bisa login dengan NIP" />
            {galatKolom.nip && <p className="text-xs text-red-600 mt-1">{galatKolom.nip}</p>}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-sm font-semibold text-slate-700 whitespace-nowrap">Kata sandi sementara *</label>
              {/* Tombol membuat kata sandi acak yang kuat */}
              <TombolSandiKuat onPakai={(s) => { setForm((f) => ({ ...f, kata_sandi: s })); setLihatSandi(true) }} />
            </div>
            <div className="relative">
              <input
                type={lihatSandi ? 'text' : 'password'}
                // "new-password" = browser tidak mengisi kata sandi akun yang sedang login
                autoComplete="new-password"
                name="sandi_pemantau_baru"
                value={form.kata_sandi}
                onChange={ubah('kata_sandi')}
                className={kelasInput('kata_sandi') + ' pr-11'}
                placeholder="Min. 8 karakter"
              />
              <button type="button" onClick={() => setLihatSandi((l) => !l)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-label="Lihat kata sandi">
                {lihatSandi ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <SyaratPassword password={form.kata_sandi} />
            {galatKolom.kata_sandi && <p className="text-xs text-red-600 mt-1">{galatKolom.kata_sandi}</p>}
          </div>

          </div>

          {/* Hak tambahan: boleh menambah akun pemantau lain */}
          <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 cursor-pointer">
            <input type="checkbox" checked={form.kelola} onChange={ubah('kelola')} className="mt-1 h-4 w-4" />
            <span className="text-sm text-slate-700">
              <span className="font-semibold">Boleh mengelola akun pemantau</span>
              <span className="block text-slate-500">Akun ini juga bisa menambah, menonaktifkan, dan mengatur ulang kata sandi akun pemantau lain.</span>
            </span>
          </label>

          <button type="submit" disabled={menyimpan} className="w-full md:w-auto md:px-8 py-3 rounded-xl bg-[#1976d2] hover:bg-[#1565c0] text-white font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50">
            {menyimpan ? <Loader2 size={18} className="animate-spin" /> : <UserPlus size={18} />} Buat Akun
          </button>
        </form>


      {/* ===== PENANDATANGAN LAPORAN PDF ===== */}
      <form onSubmit={simpanTtd} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
        <div className="flex items-center gap-3 mb-1">
          <PenLine size={22} className="text-[#1565c0]" />
          <h3 className="text-lg font-bold text-[#0f1e33]">Penandatangan Laporan PDF</h3>
        </div>
        <p className="text-sm text-slate-500 mb-4">Nama, jabatan, dan NIP ini tercetak pada kolom "Mengetahui" di PDF Rekap Layanan dan Data Kunjungan.</p>
        <div className="grid md:grid-cols-3 gap-4">
          {[['jabatan', 'Jabatan', 'Kepala Dinas Sosial'], ['nama', 'Nama & gelar', 'Dr. Drs. H. Nama, M.M.'], ['nip', 'NIP (18 angka)', '19xxxxxxxxxxxxxxxx']].map(([k, label, contoh]) => (
            <div key={k}>
              <label className="block text-sm font-semibold text-slate-700 mb-1">{label}</label>
              <input value={ttd[k]} onChange={(e) => { setTtd((t) => ({ ...t, [k]: e.target.value })); setGalatTtd((g) => ({ ...g, [k]: undefined })) }}
                className={kelasInput('_') + (galatTtd[k] ? ' border-red-400' : '')} placeholder={contoh} inputMode={k === 'nip' ? 'numeric' : undefined} />
              {galatTtd[k] && <p className="text-xs text-red-600 mt-1">{galatTtd[k]}</p>}
            </div>
          ))}
        </div>
        <button type="submit" disabled={menyimpanTtd} className="mt-4 px-5 py-2.5 rounded-xl bg-[#1976d2] hover:bg-[#1565c0] text-white font-bold inline-flex items-center gap-2 disabled:opacity-50">
          {menyimpanTtd ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />} Simpan Penandatangan
        </button>
      </form>
    </div>
  )
}
