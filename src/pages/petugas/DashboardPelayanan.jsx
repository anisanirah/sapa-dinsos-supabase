// ========================================
// FILE: petugas/DashboardPelayanan.jsx
// DESKRIPSI: Dashboard PETUGAS PELAYANAN (satu akun per loket).
// Sesuai alur:
//  - Daftar antrean TERVERIFIKASI tampil dengan format "001 - Siti Nurhaliza"
//  - Klik "Ambil"        : TERVERIFIKASI -> DIPANGGIL (nomor tampil & diumumkan oleh LAYAR TV, tanpa nama)
//  - Klik "Panggil Ulang": menampilkan & mengumumkan ulang di layar TV (status tidak berubah)
// Komputer loket TIDAK ikut membacakan panggilan, agar suara tidak dobel dengan layar TV
// dan nama pengunjung tidak diumumkan (privasi). Komputer loket hanya berbunyi saat ada antrean baru.
//  - Klik "Mulai Layani" : DIPANGGIL     -> DILAYANI
//  - Klik "Diterima"     : DILAYANI      -> SELESAI (berkas lengkap, usulan diproses)
//  - Klik "Tolak"        : DILAYANI      -> SELESAI (syarat belum lengkap, usulan ditolak)
//  - Klik "Tidak Hadir"  : DIPANGGIL     -> DIBATALKAN (pengunjung tidak datang)
//  - Klik "Persyaratan Lengkap" (daftar Ditolak Hari Ini): pengunjung yang ditolak kembali dengan
//    syarat lengkap -> nomor sama, masuk antrean PALING DEPAN (masukan Dinsos 15 Des 2026)
// Satu petugas hanya memegang SATU antrean. Data diperbarui otomatis setiap 5 detik.
// ========================================
// useState = simpan data; useCallback = simpan fungsi; useRef = simpan nilai tanpa render ulang
import { useState, useCallback, useRef, useEffect } from 'react'
import {
  // Ikon-ikon dari lucide-react
  Megaphone, Play, CheckCircle2, UserX, ListOrdered, Loader2, Volume2, VolumeX, Users, Repeat, AlertTriangle,
  ChevronDown, Phone, ClipboardList, FileX2, Pencil, MapPin, FileText, Clock3, MessageSquareText, FileCheck2,
} from 'lucide-react'
// Kotak pilihan layanan yang dikelompokkan per jenis (dipakai saat mengubah jenis layanan)
import PilihLayanan from '../../components/PilihLayanan'
// Jendela centang syarat yang kurang saat usulan ditolak
import DialogTolakBerkas from '../../components/DialogTolakBerkas'
// Klien API (penerjemah ke Supabase, lihat lib/api.js)
import api from '../../lib/api'
// Pengingat antrean yang belum diselesaikan (batas menit & lama dipegang)
import { BATAS_MENIT_PENGINGAT, menitDipegang } from '../../lib/pengingatAntrean'
// Fungsi bantu format jam, pesan error, dan alamat singkat
import { formatJam, pesanError, alamatSingkat } from '../../lib/antrean'
// Data petugas yang login (nama dipakai sebagai nama loket)
import { useAuth } from '../../context/AuthContext'
// Notifikasi kecil di pojok layar
import { useToast } from '../../components/ToastProvider'
// Jendela konfirmasi buatan sendiri
import { useDialog } from '../../components/DialogProvider'
// Komponen kecil bersama untuk dashboard petugas
import {
  BannerSapaan, StatCard, BadgeStatus, BadgeJenis, PesanGagal, usePolling, bunyiTing,
  // Untuk pengunjung ditolak yang kembali dengan persyaratan lengkap
  BadgeKembali, lanjutkanPersyaratanLengkap, hariIniWib,
} from './komponen'
// Gaya tampilan dashboard petugas
import '../DashboardPetugas.css'
// Suara pemanggilan antrean (ding-dong + dibacakan dalam bahasa Indonesia)
import { ambilNomorLoket, simpanNomorLoket } from '../../lib/suara'

// Data diperbarui otomatis setiap 5 detik
const REFRESH_INTERVAL = 5000

// Komponen Dashboard Petugas Pelayanan
// Jumlah loket pelayanan di Dinsos (sesuai data dari Teh Yosi: Loket 1–5)
const JUMLAH_LOKET = 5

export default function DashboardPelayanan() {
  const toast = useToast()
  // Fungsi untuk menampilkan jendela konfirmasi
  const tanya = useDialog()
  const { user } = useAuth()

  // Antrean yang sedang saya tangani (dipanggil / dilayani), null jika tidak ada
  const [milikSaya, setMilikSaya] = useState(null)
  // Daftar jenis layanan (untuk fitur "Ubah jenis layanan")
  const [layanans, setLayanans] = useState([])
  // Mode ubah jenis layanan: null = tidak sedang mengubah, selain itu = id layanan pilihan baru
  const [layananBaru, setLayananBaru] = useState(null)
  // true = sedang menyimpan perubahan jenis layanan
  const [simpanLayanan, setSimpanLayanan] = useState(false)
  // Daftar antrean terverifikasi (siap diambil)
  const [daftar, setDaftar] = useState([])
  // Statistik & antrean yang sedang ditangani petugas lain
  const [stats, setStats] = useState(null)
  const [diproses, setDiproses] = useState([])
  // Usulan yang DITOLAK hari ini (bisa dilanjutkan jika pengunjung kembali dengan persyaratan lengkap)
  const [ditolakHariIni, setDitolakHariIni] = useState([])

  const [loadingAwal, setLoadingAwal] = useState(true)
  const [errorMessage, setErrorMessage] = useState(null)
  // id antrean yang tombolnya sedang diproses (mencegah klik dobel)
  const [sedangKlik, setSedangKlik] = useState(null)
  // Bunyi saat ada antrean baru (bisa dimatikan)
  const [suaraAktif, setSuaraAktif] = useState(() => localStorage.getItem('suaraPelayanan') !== 'mati')
  const jumlahSebelumnya = useRef(null)
  // Nomor loket komputer ini (dipakai di layar TV & kalimat panggilan). Petugas BEBAS memilih loket
  // (masukan uji coba 10 Des 2026: Pak Deri perlu pindah dari loket 5 ke loket 4).
  // Urutan: pilihan petugas yang tersimpan di browser (per akun) -> loket bawaan akun (profiles.loket)
  //         -> angka di akhir nama akun
  const loketAkun = user?.profile?.loket ? String(user.profile.loket) : ''
  // Kunci penyimpanan pilihan loket, dibedakan per akun supaya komputer bersama tidak tertukar
  const kunciLoket = user?.id ? `nomorLoket:${user.id}` : ''
  const loketTersimpan = () => {
    try { return kunciLoket ? localStorage.getItem(kunciLoket) || '' : '' } catch { return '' }
  }
  const [loket, setLoket] = useState(() => loketTersimpan() || loketAkun || ambilNomorLoket(user?.profile?.nama))
  // Antrean yang sedang dibuka di jendela "Tolak usulan" (null = jendela tertutup)
  const [antreanDitolak, setAntreanDitolak] = useState(null)

  // Saat data akun baru termuat (dan loket belum terisi): pakai pilihan tersimpan / loket bawaan akun.
  // Pilihan petugas TIDAK lagi ditimpa oleh loket bawaan akun.
  useEffect(() => {
    if (!loket) setLoket(loketTersimpan() || loketAkun || ambilNomorLoket(user?.profile?.nama))
  }, [user, loket, loketAkun]) // eslint-disable-line react-hooks/exhaustive-deps


  // Ambil 3 data sekaligus: antrean milik saya, daftar terverifikasi, dan statistik
  const fetchData = useCallback(async () => {
    try {
      const hari = hariIniWib()
      const [sayaRes, daftarRes, statsRes, ditolakRes] = await Promise.all([
        api.get('/pelayanan/saya'),
        api.get('/pelayanan/daftar'),
        api.get('/dashboard/stats'),
        // Daftar ditolak hari ini; jika gagal, tidak mengganggu data lain
        api.get(`/usulan-ditolak/${hari}/${hari}`).catch(() => null),
      ])
      const daftarBaru = daftarRes.data || []
      setMilikSaya(sayaRes.data.antrean)
      setDaftar(daftarBaru)
      setStats(statsRes.data.stats)
      setDiproses(statsRes.data.sedang_diproses || [])
      if (ditolakRes) setDitolakHariIni(ditolakRes.data?.data || [])
      setErrorMessage(null)

      // Bunyi "ting" jika jumlah antrean siap-ambil bertambah
      if (jumlahSebelumnya.current !== null && daftarBaru.length > jumlahSebelumnya.current && suaraAktif) {
        bunyiTing()
      }
      jumlahSebelumnya.current = daftarBaru.length
    } catch (err) {
      setErrorMessage(pesanError(err, 'Gagal memperbarui data.') + ' Data terakhir tetap ditampilkan.')
    } finally {
      setLoadingAwal(false)
    }
  }, [suaraAktif])

  // Tutup mode "ubah jenis layanan" jika antrean yang dipegang berganti
  useEffect(() => { setLayananBaru(null) }, [milikSaya?.id])

  // ===== PENGINGAT ANTREAN YANG BELUM DISELESAIKAN (masukan 15 Des 2026) =====
  // 1) Saat menutup tab / browser padahal masih memegang antrean: browser menampilkan peringatan
  //    "Tinggalkan situs?" (teks peringatan ditentukan browser, tidak bisa diubah).
  useEffect(() => {
    if (!milikSaya) return undefined
    const tahan = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', tahan)
    return () => window.removeEventListener('beforeunload', tahan)
  }, [milikSaya])

  // 2) Antrean dipegang lebih dari 15 menit: muncul popup pengingat (sekali untuk tiap antrean)
  const sudahDiingatkan = useRef(new Set())
  useEffect(() => {
    if (!milikSaya) return undefined
    const periksa = async () => {
      if (sudahDiingatkan.current.has(milikSaya.id)) return
      const menit = menitDipegang(milikSaya)
      if (menit < BATAS_MENIT_PENGINGAT) return
      sudahDiingatkan.current.add(milikSaya.id)
      await tanya({
        varian: 'peringatan',
        hanyaOk: true,
        judul: 'Antrean ini belum diselesaikan',
        pesan: `Sudah ${menit} menit sejak antrean ini dipanggil. Jika pelayanannya sudah selesai, ` +
          'jangan lupa klik Diterima / Ditolak (atau Tidak Hadir bila pengunjung tidak datang).',
        antrean: {
          nomor: milikSaya.nomor_antrean,
          nama: milikSaya.nama_tampil || milikSaya.nama_pengunjung || '-',
          keterangan: milikSaya.layanan?.nama_layanan || '',
        },
      })
    }
    periksa()
    // Diperiksa ulang setiap 1 menit
    const t = setInterval(periksa, 60000)
    return () => clearInterval(t)
  }, [milikSaya, tanya])

  // Ambil daftar jenis layanan sekali saat halaman dibuka
  useEffect(() => {
    api.get('/layanans').then((res) => setLayanans(res.data || [])).catch(() => {})
  }, [])

  // Simpan jenis layanan baru untuk antrean yang sedang dipegang
  // (misal setelah konsultasi ternyata kebutuhan pengunjung berbeda dari yang didaftarkan)
  const simpanJenisLayanan = async () => {
    if (!milikSaya || !layananBaru) return
    // Tidak ada perubahan: cukup tutup mode ubah
    if (String(layananBaru) === String(milikSaya.layanan_id)) { setLayananBaru(null); return }
    setSimpanLayanan(true)
    try {
      const res = await api.put(`/antreans/${milikSaya.id}/layanan`, { layanan_id: layananBaru })
      toast.success(res.data?.message || 'Jenis layanan diubah.')
      setLayananBaru(null)
      fetchData()
    } catch (err) {
      toast.error(pesanError(err, 'Gagal mengubah jenis layanan.'))
    } finally {
      setSimpanLayanan(false)
    }
  }

  // Jalankan fetchData sekarang dan setiap 5 detik
  usePolling(fetchData, REFRESH_INTERVAL)

  // Menjalankan aksi tombol (Ambil / Mulai / Selesai / Tidak Hadir)
  // Fungsi umum untuk semua tombol: kirim PUT /api/antreans/{id}/{jalur}
  // Mengembalikan true jika berhasil
  // badan: data tambahan yang dikirim (misal hasil pemeriksaan berkas)
  const aksi = async (antrean, jalur, pesanGagal, badan) => {
    setSedangKlik(antrean.id)
    try {
      const res = await api.put(`/antreans/${antrean.id}/${jalur}`, badan)
      toast.success(res.data.message)
      return true
    } catch (err) {
      // 409 = sudah diambil petugas lain / status berubah -> cukup muat ulang daftar
      toast.error(pesanError(err, pesanGagal))
      return false
    } finally {
      setSedangKlik(null)
      fetchData()
    }
  }

  // Kirim panggilan ke LAYAR TV ruang tunggu (halaman /layar).
  // Jika gagal (misal internet putus), petugas cukup diberi tahu; pelayanan tetap jalan.
  const tampilkanDiLayar = async (a) => {
    // Nomor loket wajib dipilih agar layar tahu pengunjung harus ke loket mana
    if (!loket) {
      toast.error('Pilih nomor "Loket" di kanan atas agar panggilan tampil di layar TV.')
      return false
    }
    try {
      await api.put(`/antreans/${a.id}/umumkan`, { loket: Number(loket) })
      return true
    } catch (err) {
      toast.error(pesanError(err, 'Panggilan belum tampil di layar TV.'))
      return false
    }
  }

  // "Ambil": TERVERIFIKASI -> DIPANGGIL, lalu tampil di layar TV & diumumkan
  const ambil = async (a) => {
    const berhasil = await aksi(a, 'call', 'Gagal mengambil antrean.')
    if (berhasil) {
      // Layar TV yang menampilkan & membacakan nomor (komputer loket tidak ikut bersuara)
      tampilkanDiLayar(a)
    }
  }

  // "Panggil Ulang": tampil lagi di layar TV & diumumkan ulang (status tidak berubah)
  const panggilUlang = async (a) => {
    const tampil = await tampilkanDiLayar(a)
    if (tampil) toast.success(`Nomor ${a.nomor_antrean} dipanggil ulang.`)
  }

  // Simpan pilihan nomor loket di browser komputer ini (per akun petugas)
  const ubahLoket = (nilai) => {
    setLoket(nilai)
    try {
      if (kunciLoket) {
        if (nilai) localStorage.setItem(kunciLoket, nilai)
        else localStorage.removeItem(kunciLoket)
      } else {
        simpanNomorLoket(nilai)
      }
    } catch { /* penyimpanan browser tidak tersedia: pilihan tetap berlaku sampai halaman ditutup */ }
    if (nilai) toast.success(`Sekarang Anda melayani di Loket ${nilai}.`)
  }
  // "Mulai Layani": DIPANGGIL -> DILAYANI
  const mulai = (a) => aksi(a, 'mulai', 'Gagal memulai pelayanan.')
  // "Diterima": berkas lengkap -> SELESAI, usulan diproses (minta konfirmasi dulu)
  const terima = async (a) => {
    const yakin = await tanya({
      varian: 'info',
      judul: 'Berkas lengkap?',
      pesan: 'Usulan akan DITERIMA dan diproses, lalu masuk ke rekap & laporan PDF.',
      antrean: { nomor: a.nomor_antrean, nama: a.nama_tampil, keterangan: a.layanan?.nama_layanan },
      teksYa: 'Ya, Terima',
    })
    if (!yakin) return
    aksi(a, 'selesai', 'Gagal menyelesaikan pelayanan.', { hasil: 'diterima' })
  }
  // "Tolak": buka jendela centang syarat yang kurang
  const tolak = (a) => setAntreanDitolak(a)
  // Kirim penolakan dari jendela: syarat kurang + catatan
  const kirimTolak = async ({ syarat_kurang, catatan }) => {
    const berhasil = await aksi(antreanDitolak, 'selesai', 'Gagal menolak usulan.', { hasil: 'ditolak', syarat_kurang, catatan })
    if (berhasil) setAntreanDitolak(null)
  }
  // "Tidak Hadir": DIPANGGIL -> DIBATALKAN (minta konfirmasi dulu)
  const tidakHadir = async (a) => {
    const yakin = await tanya({
      varian: 'peringatan',
      ikon: 'tidakHadir',
      judul: 'Pengunjung tidak hadir?',
      pesan: 'Pastikan nomor sudah dipanggil beberapa kali. Antrean ini akan dibatalkan dan Anda bisa mengambil antrean berikutnya.',
      antrean: { nomor: a.nomor_antrean, nama: a.nama_tampil, keterangan: a.layanan?.nama_layanan },
      teksYa: 'Tandai Tidak Hadir',
    })
    if (!yakin) return
    aksi(a, 'tidak-hadir', 'Gagal menandai tidak hadir.')
  }

  // Nyalakan / matikan suara: bunyi "ting" antrean baru + pengumuman panggilan (pilihan disimpan di browser)
  const ubahSuara = () => {
    const baru = !suaraAktif
    setSuaraAktif(baru)
    localStorage.setItem('suaraPelayanan', baru ? 'nyala' : 'mati')
    if (baru) bunyiTing()
  }

  // Antrean petugas lain (bukan milik saya)
  const petugasLain = diproses.filter((a) => a.id !== milikSaya?.id)

  // Tampilan saat data pertama kali dimuat
  if (loadingAwal) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="loading-spinner"></div>
        <span className="ml-3 text-gray-600">Memuat data...</span>
      </div>
    )
  }

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto flex flex-col gap-5 lg:block lg:space-y-5">
      {/* ===== JUDUL + SAPAAN + JAM BERJALAN + pilihan loket & suara, semuanya dalam SATU banner ringkas
           (judul halaman digabung ke banner supaya tombol kerja di bawah tetap terlihat tanpa scroll) ===== */}
      <BannerSapaan
        ringkas
        judul="Dashboard Pelayanan"
        nama={user?.profile?.nama || 'Petugas'}
        subjudul="Daftar antrean diperbarui otomatis setiap 5 detik."
        aksi={(
          <>
              {/* Pilihan nomor loket komputer ini (dibacakan & tampil di layar TV) */}
              <div className="relative">
                <select
                  value={loket}
                  onChange={(e) => ubahLoket(e.target.value)}
                  aria-label="Nomor loket"
                  title={loketAkun ? `Loket bawaan akun: ${loketAkun}. Boleh diganti sesuai loket tempat Anda bertugas.` : 'Pilih loket tempat Anda bertugas'}
                  className="appearance-none rounded-xl border-0 bg-white pl-4 pr-10 py-2 font-bold text-[#0d47a1] shadow-sm focus:outline-none focus:ring-4 focus:ring-white/40"
                >
                  <option value="">Pilih Loket</option>
                  {/* Jumlah loket di Dinsos: 5 (ubah JUMLAH_LOKET di atas bila bertambah/berkurang) */}
                  {Array.from({ length: JUMLAH_LOKET }, (_, i) => i + 1).map((n) => <option key={n} value={String(n)}>Loket {n}</option>)}
                </select>
                <ChevronDown size={18} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#0d47a1]" />
              </div>
              {/* Nyalakan/matikan suara (bunyi antrean baru + pengumuman panggilan) */}
              <button
                onClick={ubahSuara}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl border font-semibold transition ${suaraAktif ? 'border-white/50 bg-white/15 text-white hover:bg-white/25' : 'border-white/30 bg-black/10 text-blue-100 hover:bg-white/10'}`}
                title="Bunyi pemberitahuan saat ada antrean baru"
              >
                {suaraAktif ? <Volume2 size={20} /> : <VolumeX size={20} />} Suara {suaraAktif ? 'Nyala' : 'Mati'}
              </button>
          </>
        )}
      />

      {/* Peringatan jika nomor loket belum dipilih: tanpa ini panggilan TIDAK tampil di layar TV */}
      {!loket && (
        <div className="bg-red-50 border-2 border-red-200 rounded-xl p-3 flex items-start gap-3 text-sm font-semibold text-red-700">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <span>Pilih nomor loket dulu di banner biru atas (kotak &quot;Pilih Loket&quot;), supaya nomor yang dipanggil tampil di layar TV.</span>
        </div>
      )}

      <PesanGagal pesan={errorMessage} onCobaLagi={fetchData} />



      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* ===== KIRI: ANTREAN YANG SEDANG SAYA TANGANI ===== */}
        {/* Saat memegang antrean kartu ini dibuat LEBIH LEBAR (3/5 layar) supaya tulisan tidak patah-patah
            dan semua tombol terlihat tanpa scroll (masukan uji coba 10 Des 2026) */}
        <div className={milikSaya ? 'lg:col-span-3' : 'lg:col-span-2'}>
          <div className={`rounded-2xl overflow-clip bg-white ${milikSaya ? 'shadow-lg shadow-blue-100 ring-1 ring-blue-100' : 'shadow-sm border-2 border-dashed border-slate-300'}`}>
            {/* Kepala kartu: biru gradasi saat memegang antrean, biru muda saat kosong */}
            <div className={`flex items-center gap-3 px-5 py-3 ${milikSaya ? 'bg-gradient-to-r from-[#0d5bc4] to-[#1e88e5] text-white' : 'bg-blue-50/70 border-b border-blue-100 text-[#0f1e33]'}`}>
              <Megaphone size={22} className={milikSaya ? 'text-white' : 'text-[#1565c0]'} />
              <h3 className="flex-1 text-lg font-bold">Antrean Saya</h3>
              {milikSaya && (
                <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wide">
                  {milikSaya.status === 'dipanggil' ? 'Dipanggil' : 'Sedang dilayani'}
                </span>
              )}
              {loket && (
                <span className={`rounded-full px-3 py-1 text-sm font-bold ${milikSaya ? 'bg-white text-[#0d5bc4]' : 'bg-blue-100 text-[#1565c0]'}`}>Loket {loket}</span>
              )}
            </div>

            <div className="p-5">
              {milikSaya ? (
                <>
                  {/* Identitas: nomor besar di kiri, data pengunjung rapi berikon di kanan */}
                  <div className="flex items-start gap-5">
                    <div className="shrink-0 rounded-2xl bg-gradient-to-br from-blue-50 to-blue-100 px-5 py-3 text-center ring-1 ring-blue-100">
                      <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#1565c0]/70">Nomor</div>
                      <div className="text-5xl font-black leading-none tracking-tight tabular-nums text-[#0d47a1]">{milikSaya.nomor_antrean}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-2xl font-extrabold leading-tight text-[#0f1e33]" title={milikSaya.nama_tampil}>{milikSaya.nama_tampil}</div>
                      {/* Data singkat dalam dua kolom */}
                      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-slate-600">
                        <span className="flex w-full min-w-0 items-center gap-2"><MapPin size={15} className="shrink-0 text-slate-400" /><span className="truncate" title={alamatSingkat(milikSaya)}>{alamatSingkat(milikSaya)}</span></span>
                        {/* Jenis layanan + tombol "Ubah" (jika setelah konsultasi ternyata layanannya berbeda) */}
                        {layananBaru === null && (
                          <span className="flex w-full min-w-0 items-center gap-2 font-semibold text-slate-700">
                            <FileText size={15} className="shrink-0 text-slate-400" />
                            <span className="truncate">{milikSaya.layanan?.nama_layanan}</span>
                            <button
                              type="button"
                              onClick={() => setLayananBaru(String(milikSaya.layanan_id))}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-bold text-[#1565c0] hover:bg-blue-50"
                              title="Ubah jenis layanan"
                            >
                              <Pencil size={12} /> Ubah
                            </button>
                          </span>
                        )}
                        {milikSaya.no_telp_pengunjung && (
                          <span className="flex items-center gap-2"><Phone size={15} className="shrink-0 text-slate-400" />{milikSaya.no_telp_pengunjung}</span>
                        )}
                        <span className="flex items-center gap-2">
                          <Clock3 size={15} className="shrink-0 text-slate-400" />
                          {milikSaya.status === 'dipanggil'
                            ? `Dipanggil pukul ${formatJam(milikSaya.waktu_dipanggil)}`
                            : `Dilayani sejak ${formatJam(milikSaya.waktu_mulai_dilayani)}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Form ubah jenis layanan (muncul setelah klik "Ubah") */}
                  {layananBaru !== null && (
                    <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50/40 p-3">
                      <div className="max-w-md text-left">
                        <p className="mb-1.5 text-sm font-semibold text-slate-700">Ubah jenis layanan menjadi:</p>
                        <PilihLayanan layanans={layanans} value={layananBaru} onChange={setLayananBaru} placeholder="Pilih jenis layanan" />
                        <div className="mt-2 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setLayananBaru(null)}
                            disabled={simpanLayanan}
                            className="rounded-xl border-2 border-slate-200 py-2 font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Batal
                          </button>
                          <button
                            type="button"
                            onClick={simpanJenisLayanan}
                            disabled={simpanLayanan}
                            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1976d2] py-2 font-semibold text-white hover:bg-[#1565c0] disabled:opacity-50"
                          >
                            {simpanLayanan && <Loader2 size={16} className="animate-spin" />} Simpan
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Keperluan yang ditulis pengunjung, agar petugas langsung tahu kebutuhannya */}
                  {milikSaya.keperluan && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">
                      <MessageSquareText size={16} className="mt-0.5 shrink-0 text-slate-400" />
                      <span><span className="font-semibold">Keperluan:</span> {milikSaya.keperluan}</span>
                    </div>
                  )}

                  {/* Status DIPANGGIL: info pengumuman singkat + 3 tombol dalam satu baris */}
                  {milikSaya.status === 'dipanggil' && (
                    <>
                      <div className="mt-3 flex items-center gap-2 rounded-xl bg-blue-50/70 px-3 py-2 text-sm text-slate-700">
                        <Volume2 size={17} className="shrink-0 text-[#1565c0]" />
                        {/* Kalimat yang dibacakan layar TV (tanpa nama pengunjung) */}
                        <span>Diumumkan di TV: <strong>nomor {milikSaya.nomor_antrean}</strong> menuju <strong>loket {loket || 'pelayanan'}</strong> <span className="text-slate-500">· jika TV mati, panggil lisan</span></span>
                      </div>
                      {/* Tombol menempel di bawah layar bila kartu lebih tinggi dari layar (tidak perlu scroll) */}
                      <div className="sticky bottom-3 z-10 mt-4 grid grid-cols-3 gap-2.5 rounded-2xl bg-white/95 backdrop-blur-sm">
                        {/* Ulangi pengumuman jika pengunjung belum datang ke loket */}
                        <button
                          onClick={() => panggilUlang(milikSaya)}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#1976d2] bg-white py-3 font-bold text-[#1565c0] hover:bg-blue-50"
                        >
                          <Repeat size={19} /> Panggil Ulang
                        </button>
                        <button
                          onClick={() => tidakHadir(milikSaya)}
                          disabled={sedangKlik === milikSaya.id}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-red-200 bg-white py-3 font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          <UserX size={19} /> Tidak Hadir
                        </button>
                        <button
                          onClick={() => mulai(milikSaya)}
                          disabled={sedangKlik === milikSaya.id}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0d5bc4] to-[#1e88e5] py-3 font-bold text-white shadow-md shadow-blue-200 hover:brightness-105 disabled:opacity-50"
                        >
                          {sedangKlik === milikSaya.id ? <Loader2 size={19} className="animate-spin" /> : <Play size={19} />} Mulai Layani
                        </button>
                      </div>
                    </>
                  )}

                  {/* Status DILAYANI: periksa berkas, lalu Tolak (syarat kurang) atau Diterima (lengkap) */}
                  {milikSaya.status === 'dilayani' && (
                    <>
                      <div className="mt-3 flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-sm text-slate-700">
                        <ClipboardList size={17} className="shrink-0 text-violet-600" />
                        <span>Periksa berkas: <strong className="text-red-600">Tolak</strong> jika syarat kurang, <strong className="text-green-700">Diterima</strong> jika lengkap.</span>
                      </div>
                      {/* Tombol menempel di bawah layar bila kartu lebih tinggi dari layar (tidak perlu scroll) */}
                      <div className="sticky bottom-3 z-10 mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-white/95 backdrop-blur-sm">
                        <button
                          onClick={() => tolak(milikSaya)}
                          disabled={sedangKlik === milikSaya.id}
                          className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-red-200 bg-white py-3 font-bold text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          <FileX2 size={19} /> Tolak
                        </button>
                        <button
                          onClick={() => terima(milikSaya)}
                          disabled={sedangKlik === milikSaya.id}
                          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-green-600 to-emerald-500 py-3 font-bold text-white shadow-md shadow-green-200 hover:brightness-105 disabled:opacity-50"
                        >
                          {sedangKlik === milikSaya.id ? <Loader2 size={19} className="animate-spin" /> : <CheckCircle2 size={19} />} Diterima
                        </button>
                      </div>
                    </>
                  )}
                </>
              ) : (
                // Belum memegang antrean
                <div className="text-center py-6">
                  <Megaphone size={52} strokeWidth={1.5} className="mx-auto text-blue-200" />
                  <p className="text-slate-600 mt-3">Anda sedang tidak menangani antrean.</p>
                  {daftar.length > 0 ? (
                    <button
                      onClick={() => ambil(daftar[0])}
                      disabled={sedangKlik !== null}
                      className="mt-4 px-6 py-3 rounded-xl bg-[#0d5bc4] hover:bg-[#0b4fa9] text-white font-bold shadow-md shadow-blue-200 inline-flex items-center gap-2 disabled:opacity-50"
                    >
                      <Megaphone size={20} /> Ambil Berikutnya ({daftar[0].nomor_antrean})
                    </button>
                  ) : (
                    <p className="text-sm text-slate-400 mt-1">Belum ada antrean terverifikasi.</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ===== KANAN: DAFTAR ANTREAN TERVERIFIKASI ===== */}
        <div className={`${milikSaya ? 'lg:col-span-2' : 'lg:col-span-3'} bg-white rounded-2xl border border-slate-100 shadow-sm`}>
          <div className="flex items-start gap-3 px-6 py-5 border-b border-slate-100">
            <ListOrdered size={26} className="text-[#1565c0] mt-0.5" />
            <div>
              <h3 className="text-xl font-bold text-[#0f1e33]">Antrean Siap Dipanggil ({daftar.length})</h3>
              <p className="text-slate-500">Urut dari yang paling dulu diverifikasi. Pengunjung yang kembali dengan persyaratan lengkap tampil paling depan.</p>
            </div>
          </div>
          {daftar.length === 0 ? (
            <div className="text-center py-16 px-6">
              <ClipboardList size={72} strokeWidth={1.3} className="mx-auto text-blue-200" />
              <p className="mt-4 text-lg font-bold text-[#0f1e33]">Belum ada antrean terverifikasi.</p>
              <p className="text-slate-500 mt-1">Antrean muncul otomatis setelah barcode di-scan petugas pendaftaran.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {/* Satu baris untuk setiap antrean terverifikasi (baris pertama diberi warna) */}
              {daftar.map((a, i) => (
                <li key={a.id} className={`px-6 py-4 flex items-center gap-4 ${i === 0 ? 'bg-blue-50/50' : ''}`}>
                  <div className="flex-1 min-w-0">
                    {/* Format sesuai alur: 001 - Siti Nurhaliza */}
                    <div className="font-semibold text-slate-800 truncate">
                      <span className="text-[#1565c0] font-extrabold">{a.nomor_antrean}</span> - {a.nama_tampil}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{a.layanan?.nama_layanan}</span>
                      {a.desa_kelurahan && <span>• {alamatSingkat(a)}</span>}
                      <BadgeJenis jenis={a.jenis_pendaftaran} />
                      <span>Verifikasi {formatJam(a.waktu_verifikasi)}</span>
                      {/* Pernah ditolak lalu kembali dengan persyaratan lengkap */}
                      {a.kembali_lengkap && <BadgeKembali />}
                    </div>
                  </div>
                  <button
                    onClick={() => ambil(a)}
                    disabled={!!milikSaya || sedangKlik !== null}
                    title={milikSaya ? 'Selesaikan dulu antrean Anda' : 'Ambil antrean ini'}
                    className="px-5 py-2 rounded-xl bg-[#0d5bc4] hover:bg-[#0b4fa9] text-white font-bold text-sm disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {sedangKlik === a.id ? <Loader2 size={16} className="animate-spin" /> : 'Ambil'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* ===== EMPAT KARTU STATISTIK ===== */}
      {/* Ditaruh di BAWAH kartu kerja supaya tombol Diterima / Tolak langsung terlihat tanpa scroll
          (masukan Teh Yosi, uji coba 10 Des 2026) */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <StatCard icon={<ListOrdered size={26} />} color="blue" label="Siap Dipanggil" value={stats?.terverifikasi ?? 0} sub="Sudah terverifikasi" />
        <StatCard icon={<Megaphone size={26} />} color="orange" label="Sedang Diproses" value={(stats?.dipanggil ?? 0) + (stats?.dilayani ?? 0)} sub="Dipanggil + dilayani" />
        <StatCard icon={<CheckCircle2 size={26} />} color="green" label="Selesai Hari Ini" value={stats?.selesai ?? 0} sub="Semua loket" />
        <StatCard icon={<Users size={26} />} color="red" label="Belum Verifikasi" value={stats?.menunggu ?? 0} sub="Masih di meja pendaftaran" />
      </div>


      {/* ===== DITOLAK HARI INI: pengunjung bisa kembali dengan persyaratan lengkap ===== */}
      {ditolakHariIni.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <h3 className="text-lg font-bold text-[#0f1e33]">Ditolak Hari Ini ({ditolakHariIni.length})</h3>
          <p className="text-sm text-slate-500 mb-3">
            Jika pengunjung kembali dengan persyaratan lengkap, tekan "Persyaratan Lengkap". Nomornya tetap sama dan masuk antrean paling depan.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {ditolakHariIni.map((d) => (
              <div key={d.id} className="border border-red-100 bg-red-50/30 rounded-xl p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xl font-extrabold text-[#1565c0]">{d.nomor_antrean}</span>
                  <span className="text-xs text-slate-500">Loket {d.loket || '-'} • {d.petugas || '-'}</span>
                </div>
                <div className="text-sm font-semibold text-slate-800 truncate">{d.nama_pengunjung || '-'}</div>
                <div className="text-xs text-slate-500 truncate">{d.nama_layanan}</div>
                {d.syarat_kurang?.length > 0 && (
                  <div className="text-xs text-red-600">Kurang: {d.syarat_kurang.join(', ')}</div>
                )}
                <button
                  onClick={async () => {
                    const berhasil = await lanjutkanPersyaratanLengkap({
                      antrean: { id: d.id, nomor_antrean: d.nomor_antrean, nama: d.nama_pengunjung, layanan: d.nama_layanan, syarat_kurang: d.syarat_kurang },
                      tanya, toast,
                    })
                    if (berhasil) fetchData()
                  }}
                  className="mt-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center justify-center gap-1"
                >
                  <FileCheck2 size={15} /> Persyaratan Lengkap
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== ANTREAN YANG SEDANG DITANGANI PETUGAS LAIN ===== */}
      {petugasLain.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <h3 className="text-lg font-bold text-[#0f1e33] mb-3">Sedang Ditangani Petugas Lain</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {petugasLain.map((a) => (
              <div key={a.id} className="border border-slate-200 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xl font-extrabold text-[#1565c0]">{a.nomor_antrean}</span>
                  <BadgeStatus status={a.status} />
                </div>
                <div className="text-sm text-slate-800 truncate">{a.nama_tampil}</div>
                <div className="text-xs text-slate-500">oleh {a.dilayani_oleh?.profile?.nama || '-'}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== JENDELA TOLAK USULAN (centang syarat yang kurang) ===== */}
      {antreanDitolak && (
        <DialogTolakBerkas
          antrean={antreanDitolak}
          sedangKirim={sedangKlik === antreanDitolak.id}
          onBatal={() => setAntreanDitolak(null)}
          onKirim={kirimTolak}
        />
      )}
    </div>
  )
}
