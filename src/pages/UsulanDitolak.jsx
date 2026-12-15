// ========================================
// FILE: UsulanDitolak.jsx
// DESKRIPSI: Halaman "Usulan Ditolak" untuk petugas (pendaftaran & pelayanan).
// Dibuka dengan mengklik kartu "Ditolak" di halaman Rekap Layanan.
// Halaman Rekap Layanan & laporan PDF hanya berisi data bersih (diterima),
// sedangkan usulan yang ditolak karena syarat belum lengkap dicatat di sini
// beserta syarat yang kurang, catatan, dan petugas yang memeriksa.
// Gunanya: bahan evaluasi (syarat apa yang paling sering kurang) dan bukti bila ada keluhan.
// Data diambil dari fungsi Supabase "daftar_ditolak" (lihat supabase/13_daftar_ditolak.sql).
// ========================================

// useState = simpan data; useEffect = jalankan kode saat tampil; useCallback = simpan fungsi
import { useState, useEffect, useCallback, useMemo } from 'react'
// Membaca rentang tanggal dari alamat (?dari=...&sampai=...) dan tombol kembali
import { useNavigate, useSearchParams } from 'react-router-dom'
// Ikon-ikon dari lucide-react
import { FileX2, ArrowLeft, Loader2, Sparkles, ListChecks, FileCheck2 } from 'lucide-react'
// Klien API (penerjemah ke Supabase, lihat lib/api.js)
import api from '../lib/api'
// Fungsi bantu pesan error & format jam
import { pesanError, formatJam } from '../lib/antrean'
// Kotak pesan gagal yang dipakai bersama halaman petugas
import { PesanGagal, lanjutkanPersyaratanLengkap } from './petugas/komponen'
// Notifikasi kecil & jendela konfirmasi (untuk tombol "Persyaratan Lengkap")
import { useToast } from '../components/ToastProvider'
import { useDialog } from '../components/DialogProvider'
// Banner judul halaman (sama seperti halaman lain)
import KepalaHalaman from '../components/KepalaHalaman'

// Tanggal hari ini menurut jam WIB, format "YYYY-MM-DD"
function hariIniWIB() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date())
}

// Mengubah "2026-11-23" menjadi "23 Nov 2026" (pendek) atau "23 November 2026" (panjang)
function formatTgl(iso, panjang = false) {
  if (!iso) return ''
  const [th, bl, tg] = iso.split('-').map(Number)
  return new Date(th, bl - 1, tg).toLocaleDateString('id-ID', { day: 'numeric', month: panjang ? 'long' : 'short', year: 'numeric' })
}

// Pola tanggal YYYY-MM-DD (untuk memeriksa isi alamat)
const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/

export default function UsulanDitolak() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const toast = useToast()
  const tanya = useDialog()
  const hariIni = hariIniWIB()

  // Rentang tanggal: dari alamat (dikirim halaman Rekap Layanan), bawaan = hari ini
  const dari = POLA_TANGGAL.test(params.get('dari') || '') ? params.get('dari') : hariIni
  const sampai = POLA_TANGGAL.test(params.get('sampai') || '') ? params.get('sampai') : dari

  // Data, status muat, dan pesan error
  const [daftar, setDaftar] = useState([])
  const [memuat, setMemuat] = useState(true)
  const [galat, setGalat] = useState('')

  // Ambil daftar usulan ditolak dari server
  const muat = useCallback(async () => {
    setMemuat(true)
    try {
      const res = await api.get(`/usulan-ditolak/${dari}/${sampai}`)
      setDaftar(res.data?.data || [])
      setGalat('')
    } catch (err) {
      setGalat(pesanError(err, 'Gagal memuat daftar usulan ditolak.'))
    } finally {
      setMemuat(false)
    }
  }, [dari, sampai])

  // Muat saat halaman dibuka / rentang berubah
  useEffect(() => { muat() }, [muat])

  // Ringkasan: syarat yang paling sering kurang (bahan evaluasi instansi)
  const syaratTerbanyak = useMemo(() => {
    const hitung = {}
    daftar.forEach((d) => (d.syarat_kurang || []).forEach((s) => { hitung[s] = (hitung[s] || 0) + 1 }))
    return Object.entries(hitung).sort((a, b) => b[1] - a[1]).slice(0, 5)
  }, [daftar])

  // Teks periode yang ditampilkan
  const teksPeriode = dari === sampai ? formatTgl(dari, true) : `${formatTgl(dari, true)} – ${formatTgl(sampai, true)}`

  return (
    <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10 space-y-5">
      {/* Banner judul + tombol kembali ke Rekap Layanan */}
      <KepalaHalaman
        ikon={FileX2}
        judul="Usulan Ditolak"
        deskripsi={`Usulan yang tidak diproses karena syarat belum lengkap · ${teksPeriode}`}
        aksi={
          <button
            onClick={() => navigate('/rekap-layanan')}
            className="inline-flex items-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-5 py-2.5 font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft size={18} /> Kembali ke Rekap
          </button>
        }
      />

      <PesanGagal pesan={galat} onCobaLagi={muat} />

      {memuat ? (
        <div className="flex items-center justify-center gap-2 py-16 text-[#1565c0]">
          <Loader2 className="animate-spin" size={20} /> Memuat daftar...
        </div>
      ) : daftar.length === 0 ? (
        // Tidak ada usulan ditolak pada periode ini
        <div className="flex items-center gap-3 rounded-2xl border border-dashed border-emerald-200 bg-emerald-50/60 px-5 py-6 text-emerald-800">
          <Sparkles size={22} className="shrink-0" />
          Tidak ada usulan yang ditolak pada periode ini. Semua berkas lengkap.
        </div>
      ) : (
        <>
          {/* Ringkasan: jumlah + syarat yang paling sering kurang */}
          <div className="grid gap-4 md:grid-cols-[220px_1fr]">
            <div className="rounded-2xl border border-red-100 bg-white p-5 shadow-sm">
              <div className="text-sm font-medium text-slate-500">Jumlah usulan ditolak</div>
              <div className="text-4xl font-extrabold text-red-600">{daftar.length}</div>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
                <ListChecks size={18} className="text-red-500" /> Syarat yang paling sering kurang
              </div>
              {syaratTerbanyak.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {syaratTerbanyak.map(([s, n]) => (
                    <span key={s} className="rounded-full bg-red-50 px-3 py-1 text-sm text-red-700">
                      {s} <strong>({n})</strong>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-500">Petugas hanya menulis catatan (tidak ada syarat yang dicentang).</p>
              )}
            </div>
          </div>

          {/* Tabel daftar usulan ditolak */}
          <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tanggal</th>
                  <th className="px-4 py-3 font-semibold">No.</th>
                  <th className="px-4 py-3 font-semibold">Pengunjung</th>
                  <th className="px-4 py-3 font-semibold">Layanan</th>
                  <th className="px-4 py-3 font-semibold">Syarat yang Kurang</th>
                  <th className="px-4 py-3 font-semibold">Catatan</th>
                  <th className="px-4 py-3 font-semibold">Petugas</th>
                  <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {daftar.map((d) => (
                  <tr key={d.id} className="align-top">
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatTgl(d.tanggal)}
                      <div className="text-xs text-slate-500">{formatJam(d.waktu_selesai)} WIB</div>
                    </td>
                    <td className="px-4 py-3 font-bold text-[#1565c0]">{d.nomor_antrean}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{d.nama_pengunjung || '-'}</div>
                      <div className="text-xs text-slate-500">
                        {[d.desa_kelurahan, d.kecamatan && `Kec. ${d.kecamatan}`].filter(Boolean).join(', ')}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs font-bold text-[#1565c0]">#{d.kode_layanan}</span>
                      <div>{d.nama_layanan}</div>
                    </td>
                    <td className="px-4 py-3">
                      {d.syarat_kurang?.length ? (
                        <ul className="list-disc pl-4 text-red-700">
                          {d.syarat_kurang.map((s) => <li key={s}>{s}</li>)}
                        </ul>
                      ) : <span className="text-slate-400">-</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{d.catatan_hasil || <span className="text-slate-400">-</span>}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {d.petugas || '-'}
                      {d.loket && <div className="text-xs text-slate-500">Loket {d.loket}</div>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {/* Hanya usulan HARI INI yang bisa dilanjutkan dengan nomor yang sama */}
                      {d.hari_ini ? (
                        <button
                          onClick={async () => {
                            const berhasil = await lanjutkanPersyaratanLengkap({
                              antrean: { id: d.id, nomor_antrean: d.nomor_antrean, nama: d.nama_pengunjung, layanan: d.nama_layanan, syarat_kurang: d.syarat_kurang },
                              tanya, toast,
                            })
                            if (berhasil) muat()
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-medium inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <FileCheck2 size={14} /> Persyaratan Lengkap
                        </button>
                      ) : <span className="text-xs text-slate-400">-</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">
            Usulan ditolak tidak dihitung di Rekap Layanan maupun laporan PDF. Data ini disimpan sebagai bahan evaluasi dan bukti pelayanan.
          </p>
        </>
      )}
    </div>
  )
}
