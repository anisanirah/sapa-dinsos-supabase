// ========================================
// FILE: lib/laporanKunjungan.js
// DESKRIPSI: Fungsi bantu halaman "Data Kunjungan":
//   - teksStatus      : mengubah status + hasil antrean menjadi teks yang mudah dibaca
//   - unduhExcelKunjungan : membuat file Excel (.xlsx) berisi 2 lembar
//        (1) Data Kunjungan = seluruh pengunjung, (2) Rekap Petugas = jumlah per petugas pelayanan,
//        (3) Diterima per Petugas = jumlah BERSIH (hanya usulan diterima) per petugas
//   - unduhPdfKunjungan   : membuat PDF A4 mendatar (landscape) berkop Dinas Sosial
// Data berasal dari fungsi Supabase "data_kunjungan" (supabase/23_pengaduan_data_kunjungan.sql).
// ========================================

// Pembuat file Excel tanpa pustaka tambahan
import { buatXlsx, unduhBlob } from './excel'

// Data instansi untuk kop surat PDF
const INSTANSI = {
  pemda: 'PEMERINTAH KABUPATEN MAJALENGKA',
  dinas: 'DINAS SOSIAL',
  alamat: 'Jl. Raya K.H. Abdul Halim No. 498, Tonjong, Kec. Majalengka, Kabupaten Majalengka, Jawa Barat 45411',
}

// "2026-12-10" -> "10 Desember 2026" (panjang) atau "10/12/2026" (pendek)
export function formatTanggal(iso, panjang = true) {
  if (!iso) return ''
  const [th, bl, tg] = String(iso).slice(0, 10).split('-').map(Number)
  const d = new Date(th, bl - 1, tg)
  return panjang
    ? d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
    : d.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

// Waktu (timestamp) -> "09.15" jam WIB
export function formatJamWib(ts) {
  if (!ts) return ''
  return new Date(ts).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })
}

// Teks periode: satu hari atau rentang tanggal
export function teksPeriode(dari, sampai) {
  return dari === sampai ? formatTanggal(dari) : `${formatTanggal(dari)} s.d. ${formatTanggal(sampai)}`
}

// Status + hasil antrean -> teks yang dipahami semua orang
export function teksStatus(d) {
  if (d.status === 'selesai') return d.hasil === 'ditolak' ? 'Ditolak' : 'Diterima'
  if (d.status === 'dibatalkan') return /tidak hadir/i.test(d.alasan_batal || '') ? 'Tidak hadir' : 'Dibatalkan'
  if (d.status === 'menunggu') return 'Belum verifikasi'
  if (d.status === 'terverifikasi') return 'Menunggu dipanggil'
  if (d.status === 'dipanggil') return 'Dipanggil'
  if (d.status === 'dilayani') return 'Sedang dilayani'
  return d.status || ''
}

// Keterangan tambahan: syarat yang kurang + catatan petugas, atau alasan batal
export function teksKeterangan(d) {
  if (d.status === 'selesai' && d.hasil === 'ditolak') {
    const syarat = (d.syarat_kurang || []).join(', ')
    return [syarat && `Kurang: ${syarat}`, d.catatan_hasil].filter(Boolean).join('. ')
  }
  if (d.status === 'dibatalkan') return d.alasan_batal || ''
  return d.catatan_hasil || ''
}

// Ringkasan angka untuk kartu di halaman dan PDF
export function hitungRingkasan(data) {
  const r = { total: data.length, diterima: 0, ditolak: 0, batal: 0, proses: 0, online: 0, langsung: 0 }
  data.forEach((d) => {
    const s = teksStatus(d)
    if (s === 'Diterima') r.diterima++
    else if (s === 'Ditolak') r.ditolak++
    else if (s === 'Tidak hadir' || s === 'Dibatalkan') r.batal++
    else r.proses++
    if (d.jenis_pendaftaran === 'langsung') r.langsung++
    else r.online++
  })
  return r
}

// Baris tabel (dipakai Excel dan PDF agar isinya sama persis)
function barisData(data, tanggalPerBaris) {
  return data.map((d, i) => [
    i + 1,
    ...(tanggalPerBaris ? [formatTanggal(d.tanggal, false)] : []),
    d.nomor_antrean,
    formatJamWib(d.waktu_daftar),
    d.nama_pengunjung || '',
    d.no_telp || '',
    d.kecamatan || '',
    d.desa_kelurahan || '',
    d.nama_layanan || '',
    d.jenis_pendaftaran === 'langsung' ? 'Langsung' : 'Online',
    teksStatus(d),
    teksKeterangan(d),
    d.loket ? `Loket ${d.loket}` : '',
    d.petugas || '',
  ])
}
const KOLOM_DATA = ['No', 'No. Antrean', 'Jam Daftar', 'Nama Pengunjung', 'No. HP', 'Kecamatan', 'Desa/Kelurahan',
  'Jenis Layanan', 'Daftar', 'Status', 'Keterangan', 'Loket', 'Petugas Pelayanan']

// Baris rekap per petugas pelayanan
const KOLOM_PETUGAS = ['No', 'Petugas Pelayanan', 'Loket', 'Ditangani', 'Diterima', 'Ditolak', 'Tidak Hadir', 'Masih Berjalan']
const barisPetugas = (petugas) => petugas.map((p, i) => [
  i + 1, p.nama, p.loket ? `Loket ${p.loket}` : '', p.ditangani, p.diterima, p.ditolak, p.tidak_hadir, p.berjalan,
])

// Jumlah BERSIH per petugas = hanya usulan yang DITERIMA (berkas lengkap), diurutkan dari terbanyak
export function daftarBersih(petugas) {
  return [...petugas].filter((p) => p.diterima > 0)
    .sort((a, b) => b.diterima - a.diterima || String(a.nama).localeCompare(String(b.nama)))
}
const KOLOM_BERSIH = ['No', 'Petugas Pelayanan', 'Loket', 'Jumlah Diterima (Bersih)']
function barisBersih(petugas) {
  const d = daftarBersih(petugas)
  const total = d.reduce((n, p) => n + p.diterima, 0)
  return [...d.map((p, i) => [i + 1, p.nama, p.loket ? `Loket ${p.loket}` : '', p.diterima]), ['', 'JUMLAH', '', total]]
}

// Akhiran nama file: tanggal atau rentang tanggal
const akhiranFile = (dari, sampai) => (dari === sampai ? dari : `${dari}_sd_${sampai}`)

// ---------- UNDUH EXCEL ----------
// label: nama saringan (misal "Diterima"), ditulis di judul & nama file. Kosong = semua data.
export function unduhExcelKunjungan({ dari, sampai, data, petugas, label = '' }) {
  const banyakHari = dari !== sampai
  const kolom = banyakHari ? [KOLOM_DATA[0], 'Tanggal', ...KOLOM_DATA.slice(1)] : KOLOM_DATA
  const r = hitungRingkasan(data)
  const judulUmum = [
    `Periode: ${teksPeriode(dari, sampai)}`,
    `Jumlah pengunjung: ${r.total} (diterima ${r.diterima}, ditolak ${r.ditolak}, tidak hadir/dibatalkan ${r.batal}, masih diproses ${r.proses})`,
    `Diunduh dari SAPA DINSOS pada ${new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB`,
  ]
  const blob = buatXlsx([
    {
      nama: 'Data Kunjungan',
      judul: [`DATA KUNJUNGAN PENGUNJUNG DINAS SOSIAL KABUPATEN MAJALENGKA${label ? ` (${label.toUpperCase()})` : ''}`, ...judulUmum],
      kolom,
      lebar: banyakHari ? [5, 12, 10, 9, 24, 15, 15, 18, 26, 10, 18, 34, 9, 18] : [5, 10, 9, 24, 15, 15, 18, 26, 10, 18, 34, 9, 18],
      baris: barisData(data, banyakHari),
    },
    {
      nama: 'Rekap Petugas',
      judul: ['JUMLAH PENGUNJUNG YANG DILAYANI SETIAP PETUGAS PELAYANAN', `Periode: ${teksPeriode(dari, sampai)}`],
      kolom: KOLOM_PETUGAS,
      lebar: [5, 28, 10, 11, 10, 10, 12, 14],
      baris: barisPetugas(petugas),
    },
    {
      nama: 'Diterima per Petugas',
      judul: ['JUMLAH BERSIH (HANYA USULAN DITERIMA) SETIAP PETUGAS PELAYANAN', `Periode: ${teksPeriode(dari, sampai)}`,
        'Ditolak, tidak hadir, dan antrean yang belum selesai tidak dihitung.'],
      kolom: KOLOM_BERSIH,
      lebar: [5, 28, 10, 24],
      baris: barisBersih(petugas),
    },
  ])
  unduhBlob(blob, `Data-Kunjungan${label ? `-${label.replace(/\s+/g, '-')}` : ''}_${akhiranFile(dari, sampai)}.xlsx`)
}

// ---------- UNDUH PDF ----------
export async function unduhPdfKunjungan({ dari, sampai, data, petugas, label = '' }, namaPengunduh) {
  // Muat pustaka PDF hanya saat dibutuhkan
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' })
  const L = 297, T = 210, M = 12
  const periode = teksPeriode(dari, sampai)
  const r = hitungRingkasan(data)
  const banyakHari = dari !== sampai

  // Kop surat
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11)
  doc.text(INSTANSI.pemda, L / 2, 13, { align: 'center' })
  doc.setFontSize(15)
  doc.text(INSTANSI.dinas, L / 2, 20, { align: 'center' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8)
  doc.text(INSTANSI.alamat, L / 2, 25, { align: 'center' })
  doc.setLineWidth(0.8); doc.line(M, 28, L - M, 28)
  doc.setLineWidth(0.2); doc.line(M, 29.1, L - M, 29.1)

  // Judul dan ringkasan
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12)
  doc.text(`DATA KUNJUNGAN PENGUNJUNG${label ? ` (${label.toUpperCase()})` : ''}`, L / 2, 37, { align: 'center' })
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
  doc.text(`Periode: ${periode}`, L / 2, 42.5, { align: 'center' })
  doc.text(`Jumlah pengunjung: ${r.total}  •  Diterima: ${r.diterima}  •  Ditolak: ${r.ditolak}  •  Tidak hadir/dibatalkan: ${r.batal}  •  Masih diproses: ${r.proses}  •  Online: ${r.online}  •  Langsung: ${r.langsung}`, L / 2, 47.5, { align: 'center' })

  // Tabel data pengunjung (isi sama dengan file Excel)
  const kolom = banyakHari ? ['No', 'Tanggal', ...KOLOM_DATA.slice(1)] : KOLOM_DATA
  autoTable(doc, {
    startY: 52,
    head: [kolom],
    body: barisData(data, banyakHari),
    theme: 'grid',
    margin: { left: M, right: M, bottom: 16 },
    styles: { font: 'helvetica', fontSize: 7, cellPadding: 1.3, valign: 'top', lineColor: [148, 163, 184], lineWidth: 0.15 },
    headStyles: { fillColor: [25, 118, 210], textColor: 255, fontStyle: 'bold', halign: 'center', valign: 'middle' },
    alternateRowStyles: { fillColor: [245, 248, 252] },
    // Kolom Loket dibuat cukup lebar agar "Loket 1" tidak terpotong ke baris baru
    columnStyles: { 0: { halign: 'center', cellWidth: 8 }, [kolom.indexOf('Loket')]: { cellWidth: 13 } },
  })

  // Tabel rekap per petugas
  let y = doc.lastAutoTable.finalY + 8
  if (y > T - 45) { doc.addPage(); y = 18 }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10)
  doc.text('Jumlah Pengunjung yang Dilayani Setiap Petugas Pelayanan', M, y)
  autoTable(doc, {
    startY: y + 3,
    head: [KOLOM_PETUGAS],
    body: petugas.length ? barisPetugas(petugas) : [['', 'Belum ada antrean yang dilayani', '', '', '', '', '', '']],
    theme: 'grid',
    margin: { left: M, right: M, bottom: 16 },
    tableWidth: 180,
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.5, lineColor: [148, 163, 184], lineWidth: 0.15 },
    headStyles: { fillColor: [25, 118, 210], textColor: 255, fontStyle: 'bold', halign: 'center' },
    columnStyles: { 0: { halign: 'center', cellWidth: 9 }, 3: { halign: 'center' }, 4: { halign: 'center' }, 5: { halign: 'center' }, 6: { halign: 'center' }, 7: { halign: 'center' } },
  })

  // Tabel jumlah bersih (hanya usulan diterima) per petugas
  y = doc.lastAutoTable.finalY + 8
  if (y > T - 40) { doc.addPage(); y = 18 }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10)
  doc.text('Jumlah Bersih (Hanya Usulan Diterima) Setiap Petugas Pelayanan', M, y)
  autoTable(doc, {
    startY: y + 3,
    head: [KOLOM_BERSIH],
    body: barisBersih(petugas),
    theme: 'grid',
    margin: { left: M, right: M, bottom: 16 },
    tableWidth: 130,
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 1.5, lineColor: [148, 163, 184], lineWidth: 0.15 },
    headStyles: { fillColor: [22, 163, 74], textColor: 255, fontStyle: 'bold', halign: 'center' },
    columnStyles: { 0: { halign: 'center', cellWidth: 9 }, 3: { halign: 'center', fontStyle: 'bold' } },
    // Baris terakhir (JUMLAH) dicetak tebal
    didParseCell: (c) => { if (c.section === 'body' && c.row.index === c.table.body.length - 1) c.cell.styles.fontStyle = 'bold' },
  })

  // Kaki halaman: keterangan unduh + nomor halaman
  const waktu = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(100, 116, 139)
    doc.text(`SAPA DINSOS  •  Data Kunjungan ${periode}  •  Diunduh ${waktu} WIB${namaPengunduh ? ` oleh ${namaPengunduh}` : ''}`, M, T - 8)
    doc.text(`Halaman ${i} dari ${n}`, L - M, T - 8, { align: 'right' })
    doc.setTextColor(0, 0, 0)
  }
  doc.save(`Data-Kunjungan${label ? `-${label.replace(/\s+/g, '-')}` : ''}_${akhiranFile(dari, sampai)}.pdf`)
}
