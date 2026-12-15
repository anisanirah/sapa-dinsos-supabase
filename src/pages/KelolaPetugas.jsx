// ========================================
// FILE: KelolaPetugas.jsx
// DESKRIPSI: Halaman "Kelola Petugas" untuk pemantau pengelola (misalnya Ibu Sekretaris Dinas),
// disetujui 16 Desember 2026, supaya Dinas Sosial mandiri bila ada pergantian pegawai.
// Urutan halaman: daftar akun petugas -> formulir tambah petugas.
// Di sini pengelola bisa:
//   - menambah akun petugas pendaftaran / pelayanan (beserta nomor loket)
//   - mengubah data (nama, email, NIP, tugas, loket) termasuk "ganti orang" di akun yang sama
//   - menonaktifkan petugas yang keluar (akun TIDAK dihapus agar riwayat pelayanan tetap utuh)
//   - mengatur ulang kata sandi petugas yang lupa
// Data diproses fungsi Supabase di supabase/36_kelola_petugas.sql.
// ========================================
// useState = simpan data; useEffect = jalankan saat tampil; useCallback = simpan fungsi
import { useState, useEffect, useCallback } from 'react'
// Ikon dari lucide-react
import { UserPlus, Loader2, KeyRound, Power, Eye, EyeOff, Pencil, Save, X, Users } from 'lucide-react'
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

// Nama tugas yang tampil di layar
const NAMA_PERAN = { petugas_pendaftaran: 'Petugas Pendaftaran', petugas_pelayanan: 'Petugas Pelayanan' }
// Pilihan nomor loket (1-9)
const PILIHAN_LOKET = [1, 2, 3, 4, 5, 6, 7, 8, 9]
// Isi awal formulir tambah petugas
const FORM_KOSONG = { nama: '', email: '', nip: '', kata_sandi: '', peran: 'petugas_pelayanan', loket: '' }

// Format tanggal & jam singkat: "15 Des 2026, 10.20"
function formatWaktu(iso) {
  if (!iso) return 'belum pernah'
  return new Date(iso).toLocaleString('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta',
  })
}

// Kelas Tailwind kotak isian (merah bila ada error)
const kelasIsian = (salah) =>
  `w-full rounded-xl border px-4 py-2.5 outline-none focus:ring-2 ${salah ? 'border-red-400 focus:ring-red-200' : 'border-slate-300 focus:border-[#1976d2] focus:ring-blue-100'}`

export default function KelolaPetugas() {
  const { user } = useAuth()
  const toast = useToast()
  const tanya = useDialog()

  // Daftar akun petugas, status muat, dan pesan error
  const [daftar, setDaftar] = useState([])
  const [memuat, setMemuat] = useState(true)
  const [galat, setGalat] = useState('')

  // Formulir tambah petugas
  const [form, setForm] = useState(FORM_KOSONG)
  const [lihatSandi, setLihatSandi] = useState(false)
  const [menyimpan, setMenyimpan] = useState(false)
  const [galatKolom, setGalatKolom] = useState({})

  // Akun yang sedang diubah datanya (null = tidak ada)
  const [ubahData, setUbahData] = useState(null)
  const [menyimpanData, setMenyimpanData] = useState(false)

  // Hanya pemantau pengelola yang boleh membuka halaman ini
  const bolehKelola = user?.profile?.role === 'pemantau' && user?.profile?.kelola_pemantau

  // Ambil daftar akun petugas dari server
  const muat = useCallback(async () => {
    setMemuat(true)
    try {
      const res = await api.get('/petugas-akun')
      setDaftar(res.data || [])
      setGalat('')
    } catch (err) {
      setGalat(pesanError(err, 'Gagal memuat daftar akun petugas.'))
    } finally {
      setMemuat(false)
    }
  }, [])

  // Muat saat halaman dibuka
  useEffect(() => { if (bolehKelola) muat() }, [bolehKelola, muat])

  // Ubah satu isian formulir tambah
  const ubah = (kolom) => (e) => {
    setForm((f) => ({ ...f, [kolom]: e.target.value }))
    setGalatKolom((g) => ({ ...g, [kolom]: undefined }))
  }

  // Ubah error dari server menjadi pesan per kolom
  const galatDariServer = (err) => Object.fromEntries(Object.entries(err.response?.data?.errors || {}).map(([k, v]) => [k, v[0]]))

  // Simpan akun petugas baru
  const simpan = async (e) => {
    e.preventDefault()
    if (!passwordMemenuhiSyarat(form.kata_sandi)) {
      setGalatKolom({ kata_sandi: 'Kata sandi belum memenuhi syarat.' })
      return
    }
    setMenyimpan(true)
    try {
      const res = await api.post('/petugas-akun', form)
      // Ringkasan untuk disampaikan langsung kepada petugas baru
      await tanya({
        varian: 'sukses',
        hanyaOk: true,
        judul: 'Akun petugas dibuat',
        pesan: `${res.data.message} Sampaikan email (${form.email.trim().toLowerCase()})` +
          `${form.nip ? ' atau NIP' : ''} dan kata sandi sementara secara langsung. ` +
          'Minta petugas mengganti kata sandi di menu Pengaturan Akun.',
      })
      setForm(FORM_KOSONG)
      muat()
    } catch (err) {
      setGalatKolom(galatDariServer(err))
      toast.error(pesanError(err, 'Gagal membuat akun petugas.'))
    } finally {
      setMenyimpan(false)
    }
  }

  // Simpan perubahan data petugas
  const simpanData = async () => {
    setMenyimpanData(true)
    try {
      const res = await api.put(`/petugas-akun/${ubahData.id}`, ubahData)
      toast.success(res.data.message)
      setUbahData(null)
      muat()
    } catch (err) {
      toast.error(pesanError(err, 'Gagal menyimpan data petugas.'))
    } finally {
      setMenyimpanData(false)
    }
  }

  // Nonaktifkan / aktifkan kembali akun petugas
  const aturAktif = async (a) => {
    const aktifkan = !a.is_active
    const ok = await tanya({
      varian: aktifkan ? 'info' : 'peringatan',
      judul: aktifkan ? 'Aktifkan kembali akun ini?' : 'Nonaktifkan akun ini?',
      pesan: aktifkan
        ? 'Petugas bisa login dan bekerja lagi.'
        : 'Petugas tidak bisa login lagi. Riwayat pengunjung yang pernah dilayani TETAP tersimpan.',
      antrean: { nomor: a.loket ? `L${a.loket}` : <Users size={22} />, nama: a.nama, keterangan: a.email },
      teksYa: aktifkan ? 'Ya, Aktifkan' : 'Ya, Nonaktifkan',
    })
    if (!ok) return
    try {
      const res = await api.put(`/petugas-akun/${a.id}/aktif`, { aktif: aktifkan })
      toast.success(res.data.message)
      muat()
    } catch (err) {
      toast.error(pesanError(err, 'Gagal mengubah status akun.'))
    }
  }

  // Atur ulang kata sandi petugas yang lupa
  const aturSandi = async (a) => {
    const hasil = await tanya({
      varian: 'info',
      ikon: 'simpan',
      judul: 'Atur ulang kata sandi',
      pesan: 'Kata sandi baru minimal 8 karakter, ada huruf besar, huruf kecil, dan angka. Sampaikan secara langsung kepada petugas.',
      antrean: { nomor: <KeyRound size={22} />, nama: a.nama, keterangan: a.email },
      input: { label: 'Kata sandi baru', placeholder: 'Contoh: Layanan2026Dinsos' },
      teksYa: 'Simpan',
    })
    if (!hasil) return
    if (!passwordMemenuhiSyarat(hasil.alasan || '')) {
      toast.error('Kata sandi belum memenuhi syarat (min. 8 karakter, huruf besar, huruf kecil, angka).')
      return
    }
    try {
      const res = await api.put(`/petugas-akun/${a.id}/sandi`, { kata_sandi: hasil.alasan })
      toast.success(res.data.message)
    } catch (err) {
      toast.error(pesanError(err, 'Gagal mengatur ulang kata sandi.'))
    }
  }

  // Akun yang bukan pengelola
  if (!bolehKelola) {
    return (
      <div className="max-w-3xl mx-auto p-6">
        <PesanGagal pesan="Halaman ini hanya untuk pengelola (misalnya Ibu Sekretaris Dinas)." />
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto">
      {/* ===== DAFTAR AKUN PETUGAS ===== */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm">
        <div className="px-6 py-5 border-b border-slate-100">
          <h3 className="text-lg font-bold text-[#0f1e33]">Daftar Akun Petugas ({daftar.filter((a) => a.is_active).length} aktif)</h3>
          <p className="text-sm text-slate-500">
            Petugas yang keluar cukup dinonaktifkan; riwayat pelayanannya tetap tersimpan. Untuk mengganti orang di loket yang sama, pakai tombol Ubah Data.
          </p>
        </div>
        <PesanGagal pesan={galat} onCobaLagi={muat} />
        {memuat ? (
          <div className="flex items-center justify-center py-12 text-slate-500"><Loader2 className="animate-spin mr-2" size={18} /> Memuat...</div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {daftar.map((a) => (
              <li key={a.id} className={`px-6 py-4 flex flex-wrap items-center gap-3 ${a.is_active ? '' : 'bg-slate-50 opacity-70'}`}>
                {ubahData?.id === a.id ? (
                  // Mode ubah: isian nama, email, NIP, tugas, loket
                  <div className="flex-1 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    <input value={ubahData.nama} onChange={(e) => setUbahData((u) => ({ ...u, nama: e.target.value }))}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Nama lengkap" />
                    <input value={ubahData.email} type="email" autoComplete="off" onChange={(e) => setUbahData((u) => ({ ...u, email: e.target.value }))}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Email login" />
                    <input value={ubahData.nip} inputMode="numeric" onChange={(e) => setUbahData((u) => ({ ...u, nip: e.target.value }))}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="NIP (boleh kosong)" />
                    <select value={ubahData.peran} onChange={(e) => setUbahData((u) => ({ ...u, peran: e.target.value }))}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                      <option value="petugas_pelayanan">Petugas Pelayanan</option>
                      <option value="petugas_pendaftaran">Petugas Pendaftaran</option>
                    </select>
                    {ubahData.peran === 'petugas_pelayanan' ? (
                      <select value={ubahData.loket} onChange={(e) => setUbahData((u) => ({ ...u, loket: e.target.value }))}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                        <option value="">Pilih loket</option>
                        {PILIHAN_LOKET.map((n) => <option key={n} value={n}>Loket {n}</option>)}
                      </select>
                    ) : <span className="self-center text-xs text-slate-400">Tanpa loket</span>}
                    <div className="sm:col-span-2 lg:col-span-5 flex gap-2">
                      <button onClick={simpanData} disabled={menyimpanData} className="px-3 py-1.5 rounded-lg bg-[#1976d2] text-white text-sm font-medium inline-flex items-center gap-1 disabled:opacity-50">
                        {menyimpanData ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Simpan
                      </button>
                      <button onClick={() => setUbahData(null)} className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-sm font-medium inline-flex items-center gap-1">
                        <X size={14} /> Batal
                      </button>
                    </div>
                  </div>
                ) : (<>
                  {/* Kotak nomor loket (atau "P" untuk petugas pendaftaran) */}
                  <div className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl font-extrabold ${a.peran === 'petugas_pelayanan' ? 'bg-blue-50 text-[#1565c0]' : 'bg-amber-50 text-amber-700'}`}>
                    {a.peran === 'petugas_pelayanan'
                      ? <><span className="text-[9px] font-bold uppercase leading-none">Loket</span><span className="text-lg leading-none">{a.loket || '-'}</span></>
                      : <span className="text-[10px] font-bold uppercase">Daftar</span>}
                  </div>
                  <div className="flex-1 min-w-[220px]">
                    <div className="font-semibold text-slate-800 flex flex-wrap items-center gap-2">
                      {a.nama}
                      <span className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-600">{NAMA_PERAN[a.peran]}</span>
                      {!a.is_active && <span className="px-2 py-0.5 rounded text-xs font-semibold bg-red-50 text-red-600 border border-red-200">Nonaktif</span>}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{a.email}{a.nip ? ` • NIP ${a.nip}` : ''}</div>
                    <div className="text-xs text-slate-400">
                      Terakhir login: {formatWaktu(a.terakhir_login)}
                      {a.peran === 'petugas_pelayanan' && ` • Sudah melayani ${a.jumlah_dilayani} pengunjung`}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => setUbahData({ id: a.id, nama: a.nama || '', email: a.email || '', nip: a.nip || '', peran: a.peran, loket: a.loket ? String(a.loket) : '' })}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium inline-flex items-center gap-1">
                      <Pencil size={14} /> Ubah Data
                    </button>
                    <button onClick={() => aturSandi(a)} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium inline-flex items-center gap-1">
                      <KeyRound size={14} /> Atur Ulang Sandi
                    </button>
                    <button onClick={() => aturAktif(a)}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium inline-flex items-center gap-1 ${a.is_active ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-green-50 text-green-700 hover:bg-green-100'}`}>
                      <Power size={14} /> {a.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </div>
                </>)}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* ===== FORMULIR TAMBAH PETUGAS ===== */}
      <form onSubmit={simpan} autoComplete="off" className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 space-y-4">
        <div className="flex items-center gap-3">
          <UserPlus size={24} className="text-[#1565c0]" />
          <h3 className="text-lg font-bold text-[#0f1e33]">Tambah Akun Petugas</h3>
        </div>

        {/* Isian dibuat 2 kolom di layar lebar */}
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Nama lengkap *</label>
            <input value={form.nama} onChange={ubah('nama')} className={kelasIsian(galatKolom.nama)} placeholder="Nama petugas" />
            {galatKolom.nama && <p className="text-xs text-red-600 mt-1">{galatKolom.nama}</p>}
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Email untuk login *</label>
            <input type="email" autoComplete="off" name="email_petugas_baru" value={form.email} onChange={ubah('email')} className={kelasIsian(galatKolom.email)} placeholder="nama@email.com" />
            {galatKolom.email && <p className="text-xs text-red-600 mt-1">{galatKolom.email}</p>}
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Tugas *</label>
            <select value={form.peran} onChange={ubah('peran')} className={kelasIsian(galatKolom.peran)}>
              <option value="petugas_pelayanan">Petugas Pelayanan (di loket)</option>
              <option value="petugas_pendaftaran">Petugas Pendaftaran (meja depan)</option>
            </select>
          </div>
          {form.peran === 'petugas_pelayanan' ? (
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Nomor loket *</label>
              <select value={form.loket} onChange={ubah('loket')} className={kelasIsian(galatKolom.loket)}>
                <option value="">Pilih loket</option>
                {PILIHAN_LOKET.map((n) => <option key={n} value={n}>Loket {n}</option>)}
              </select>
              {galatKolom.loket && <p className="text-xs text-red-600 mt-1">{galatKolom.loket}</p>}
            </div>
          ) : <div className="hidden md:block" />}
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">NIP <span className="font-normal text-slate-400">(opsional, 18 angka)</span></label>
            <input inputMode="numeric" value={form.nip} onChange={ubah('nip')} className={kelasIsian(galatKolom.nip)} placeholder="Jika diisi, bisa login dengan NIP" />
            {galatKolom.nip && <p className="text-xs text-red-600 mt-1">{galatKolom.nip}</p>}
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-sm font-semibold text-slate-700 whitespace-nowrap">Kata sandi sementara *</label>
              <TombolSandiKuat onPakai={(s) => { setForm((f) => ({ ...f, kata_sandi: s })); setLihatSandi(true) }} />
            </div>
            <div className="relative">
              <input type={lihatSandi ? 'text' : 'password'} autoComplete="new-password" name="sandi_petugas_baru"
                value={form.kata_sandi} onChange={ubah('kata_sandi')} className={kelasIsian(galatKolom.kata_sandi) + ' pr-11'} placeholder="Min. 8 karakter" />
              <button type="button" onClick={() => setLihatSandi((l) => !l)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-label="Lihat kata sandi">
                {lihatSandi ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <SyaratPassword password={form.kata_sandi} />
            {galatKolom.kata_sandi && <p className="text-xs text-red-600 mt-1">{galatKolom.kata_sandi}</p>}
          </div>
        </div>

        <button type="submit" disabled={menyimpan} className="w-full md:w-auto md:px-8 py-3 rounded-xl bg-[#1976d2] hover:bg-[#1565c0] text-white font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50">
          {menyimpan ? <Loader2 size={18} className="animate-spin" /> : <UserPlus size={18} />} Buat Akun Petugas
        </button>
      </form>
    </div>
  )
}
