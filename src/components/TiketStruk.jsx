// ========================================
// FILE: TiketStruk.jsx
// DESKRIPSI: Tiket antrean ukuran STRUK (printer thermal 58 mm), untuk warga
// yang daftar langsung di meja pendaftaran (kebanyakan lansia).
// Isinya singkat & mudah dibaca: nomor antrean besar, layanan, tanggal-jam,
// dan petunjuk menunggu panggilan suara / layar TV. Tanpa QR (sudah diverifikasi di tempat).
// Tidak terlihat di layar. Saat window.print() dijalankan, CSS di index.css
// menyembunyikan aplikasi dan hanya mencetak struk ini di kertas 58 mm.
// Dipakai oleh: DashboardPendaftaran (pilihan cetak "Struk 58 mm").
// ========================================

// createPortal = menaruh struk langsung di <body>, di luar aplikasi (#root)
import { createPortal } from 'react-dom'
// Fungsi bantu format tanggal & jam
import { formatTanggal, formatJam } from '../lib/antrean'

// Props: antrean = data antrean dari backend
export default function TiketStruk({ antrean }) {
  // Tidak ada data -> tidak ada yang dicetak
  if (!antrean) return null

  // Waktu struk dicetak (jam WIB di komputer petugas)
  const sekarang = new Date()

  // Render ke <body> agar tidak ikut tersembunyi bersama #root saat print
  return createPortal(
    <div className="area-struk">
      {/* Kepala struk: nama instansi */}
      <div className="struk-instansi">DINAS SOSIAL</div>
      <div className="struk-kab">KABUPATEN MAJALENGKA</div>
      <div className="struk-garis" />

      {/* Nomor antrean besar */}
      <div className="struk-label">NOMOR ANTREAN</div>
      <div className="struk-nomor">{antrean.nomor_antrean}</div>
      <div className="struk-layanan">{antrean.layanan?.nama_layanan}</div>
      <div className="struk-garis" />

      {/* Nama & waktu */}
      <div className="struk-baris">{antrean.nama_pengunjung || antrean.nama_tampil || '-'}</div>
      <div className="struk-baris">
        {formatTanggal(antrean.tanggal || antrean.created_at)}, {formatJam(sekarang.toISOString())} WIB
      </div>
      <div className="struk-garis" />

      {/* Petunjuk untuk pengunjung */}
      <div className="struk-petunjuk">
        Silakan duduk dan tunggu.
        <br />
        Nomor Anda akan dipanggil dengan suara dan tampil di layar TV beserta nomor loketnya.
      </div>
      <div className="struk-kaki">SAPA DINSOS · Terima kasih</div>
    </div>,
    document.body
  )
}
