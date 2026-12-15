// ========================================
// FILE: lib/laporanPdf.js
// DESKRIPSI: Membuat file PDF "Rekap Permohonan Layanan Diterima" (kertas A4) dari data rekap.
// Sesuai permintaan Dinsos, PDF HANYA berisi usulan yang DITERIMA (berkas lengkap) = data bersih.
// Usulan ditolak, dibatalkan/tidak hadir, dan yang belum selesai TIDAK dimasukkan.
// Isi laporan (tersusun runtut agar enak dibaca saat laporan akhir bulan):
//   Kop surat Dinas Sosial (teks, tanpa logo) -> Judul & periode -> Keterangan laporan
//   A. Ringkasan          -> jumlah usulan diterima, daftar online / langsung
//   B. Rincian per jenis layanan (tabel, diurutkan dari yang terbanyak) + baris jumlah
//   C. Grafik (masukan Dinsos 15 Des 2026: rapi, rinci, mudah dijelaskan):
//        C.1 batang mendatar usulan diterima per layanan (angka + persen, garis bantu)
//        C.2 donat cara daftar (online / langsung) + kotak penjelasan siap dibacakan
//   D. Catatan            -> penjelasan cara menghitung
//   Kolom tanda tangan (dibuat oleh petugas, mengetahui pimpinan) + nomor halaman
// Memakai pustaka jsPDF + jspdf-autotable, dimuat hanya saat tombol "Unduh PDF" ditekan.
// ========================================

// Fungsi gambar grafik PDF (batang, donat, kotak penjelasan)
import { WARNA, judulGrafik, batangMendatar, donat, kotakPenjelasan } from './grafikPdf'
// Nama & NIP Kepala Dinas untuk kolom tanda tangan "Mengetahui"
import { ambilPenandatangan, dataPembuat } from './pejabat'

// Warna tema SAPA DINSOS (biru dinsos) dalam format RGB
const BIRU = [25, 118, 210]
const BIRU_MUDA = [227, 242, 253]
const ABU = [100, 116, 139]
const HITAM = [30, 41, 59]

// Ukuran kertas A4 (mm) dan margin kiri/kanan
const LEBAR = 210
const TINGGI = 297
const MARGIN = 20

// Data instansi untuk kop surat
const INSTANSI = {
  pemda: 'PEMERINTAH KABUPATEN MAJALENGKA',
  dinas: 'DINAS SOSIAL',
  alamat: 'Jl. Raya K.H. Abdul Halim No. 498, Tonjong, Kec. Majalengka, Kabupaten Majalengka, Jawa Barat 45411',
  kontak: 'Telepon (0233) 281122  •  Surel: disosmajalengka@gmail.com',
}

// Format angka Indonesia: 1234 -> "1.234"
const angka = (n) => Number(n || 0).toLocaleString('id-ID')
// Persentase dengan 1 angka di belakang koma: "99,2%"
const persen = (bagian, total) => (total ? `${(Math.round((bagian / total) * 1000) / 10).toLocaleString('id-ID')}%` : '0%')

// "2026-11-23" -> objek Date (tanpa geser zona waktu)
function keTanggal(iso) {
  const [th, bl, tg] = iso.split('-').map(Number)
  return new Date(th, bl - 1, tg)
}
// "2026-11-23" -> "23 November 2026"
const tglPanjang = (iso) => keTanggal(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

// Teks periode laporan sesuai jenisnya
export function teksPeriode(rekap, jenis) {
  if (jenis === 'hari') return keTanggal(rekap.dari).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  if (jenis === 'bulan' || jenis === 'pilih-bulan') {
    const namaBulan = keTanggal(rekap.dari).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
    return `${namaBulan} (${tglPanjang(rekap.dari)} s.d. ${tglPanjang(rekap.sampai)})`
  }
  return rekap.dari === rekap.sampai ? tglPanjang(rekap.dari) : `${tglPanjang(rekap.dari)} s.d. ${tglPanjang(rekap.sampai)}`
}

// Nama jenis laporan untuk keterangan
const NAMA_JENIS = { hari: 'Harian', bulan: 'Bulanan', 'pilih-bulan': 'Bulanan', rentang: 'Rentang tanggal' }

// Menulis judul bagian (A, B, C, D) dengan garis aksen biru di kiri
function judulBagian(doc, y, teks) {
  doc.setFillColor(...BIRU)
  doc.rect(MARGIN, y - 4, 1.5, 5.5, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...HITAM)
  doc.text(teks, MARGIN + 4, y)
  return y + 4
}

// Pindah ke halaman baru jika sisa ruang kurang dari "butuh" mm
function pastikanRuang(doc, y, butuh) {
  if (y + butuh > TINGGI - 25) {
    doc.addPage()
    return 25
  }
  return y
}

// Fungsi utama: membuat & mengunduh PDF
// rekap       : hasil fungsi rekap_layanan (dari, sampai, total, layanan[])
// jenisPeriode: 'hari' | 'bulan' | 'pilih-bulan' | 'rentang'
// namaPetugas : data akun yang mencetak ({ nama, nip, role } atau teks nama saja)
export async function unduhLaporanPdf(rekap, jenisPeriode, namaPetugas) {
  // Nama, NIP, dan jabatan pembuat laporan (kolom "Dibuat oleh")
  const pembuat = dataPembuat(namaPetugas)
  // Muat pustaka PDF hanya saat dibutuhkan (agar aplikasi tetap ringan)
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const periode = teksPeriode(rekap, jenisPeriode)
  const sekarang = new Date()
  const waktuCetak = `${sekarang.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}, pukul ${sekarang.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`
  // Angka yang dipakai PDF: hanya usulan DITERIMA per layanan
  const data = rekap.layanan.map((l) => ({
    ...l,
    jumlah: l.diterima ?? l.selesai ?? 0,
    on: l.diterima_online ?? 0,
    lang: l.diterima_langsung ?? 0,
  }))
  const total = data.reduce((a, l) => a + l.jumlah, 0)
  const totalOnline = data.reduce((a, l) => a + l.on, 0)
  const totalLangsung = data.reduce((a, l) => a + l.lang, 0)

  // ===== 1. KOP SURAT (teks saja, tanpa logo; lambang resmi bisa ditambahkan nanti) =====
  doc.setTextColor(...HITAM)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text(INSTANSI.pemda, LEBAR / 2, 17, { align: 'center' })
  doc.setFontSize(17)
  doc.text(INSTANSI.dinas, LEBAR / 2, 25, { align: 'center' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.text(INSTANSI.alamat, LEBAR / 2, 30.5, { align: 'center', maxWidth: 170 })
  doc.text(INSTANSI.kontak, LEBAR / 2, 34.5, { align: 'center' })
  // Garis ganda di bawah kop (tebal lalu tipis)
  doc.setDrawColor(...HITAM)
  doc.setLineWidth(0.9)
  doc.line(MARGIN, 38.5, LEBAR - MARGIN, 38.5)
  doc.setLineWidth(0.25)
  doc.line(MARGIN, 39.8, LEBAR - MARGIN, 39.8)

  // ===== 2. JUDUL & PERIODE =====
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text('REKAP PERMOHONAN LAYANAN DITERIMA', LEBAR / 2, 49, { align: 'center' })
  const lebarJudul = doc.getTextWidth('REKAP PERMOHONAN LAYANAN DITERIMA')
  doc.setLineWidth(0.4)
  doc.line(LEBAR / 2 - lebarJudul / 2, 50.2, LEBAR / 2 + lebarJudul / 2, 50.2)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(...ABU)
  doc.text('SAPA DINSOS (Sistem Antrean Pelayanan Dinas Sosial Kabupaten Majalengka)', LEBAR / 2, 55.5, { align: 'center' })

  // Keterangan laporan (jenis, periode, pembuat, waktu cetak)
  autoTable(doc, {
    startY: 60,
    theme: 'plain',
    margin: { left: MARGIN, right: MARGIN },
    styles: { fontSize: 9.5, cellPadding: { top: 0.8, bottom: 0.8, left: 0, right: 2 }, textColor: HITAM },
    columnStyles: { 0: { cellWidth: 32 }, 1: { cellWidth: 4 }, 2: { fontStyle: 'bold' } },
    body: [
      ['Jenis laporan', ':', NAMA_JENIS[jenisPeriode] || 'Rentang tanggal'],
      ['Periode', ':', periode],
      ['Dicetak oleh', ':', pembuat.nama || '-'],
      ['Waktu cetak', ':', waktuCetak],
    ],
  })
  let y = doc.lastAutoTable.finalY + 8

  // ===== A. RINGKASAN =====
  y = judulBagian(doc, y, 'A. Ringkasan')
  // Tiga kotak angka utama berdampingan
  const kotak = [
    ['Usulan Diterima', angka(total), [5, 150, 105]],
    ['Daftar Online', `${angka(totalOnline)}  (${persen(totalOnline, total)})`, BIRU],
    ['Langsung di Kantor', `${angka(totalLangsung)}  (${persen(totalLangsung, total)})`, [217, 119, 6]],
  ]
  const lebarKotak = (LEBAR - MARGIN * 2 - 2 * 4) / 3
  kotak.forEach(([label, nilai, warna], i) => {
    const x = MARGIN + i * (lebarKotak + 4)
    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(226, 232, 240)
    doc.setLineWidth(0.3)
    doc.roundedRect(x, y, lebarKotak, 19, 2, 2, 'FD')
    doc.setFillColor(...warna)
    doc.rect(x, y + 2, 1.2, 15, 'F')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...ABU)
    doc.text(label, x + 4, y + 6.5)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(i === 0 ? 15 : 12)
    doc.setTextColor(...warna)
    doc.text(nilai, x + 4, y + 14.5)
  })
  y += 25
  // Layanan dengan usulan diterima terbanyak
  const terbanyak = [...data].sort((a, b) => b.jumlah - a.jumlah)[0]
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(...HITAM)
  if (terbanyak && terbanyak.jumlah > 0) {
    doc.text(`Layanan dengan usulan diterima terbanyak: ${terbanyak.nama_layanan} (#${terbanyak.kode}) sebanyak ${angka(terbanyak.jumlah)} usulan.`, MARGIN, y)
  } else {
    doc.text('Belum ada usulan yang diterima pada periode ini.', MARGIN, y)
  }
  y += 9

  // ===== B. RINCIAN PER JENIS LAYANAN =====
  y = pastikanRuang(doc, y, 40)
  y = judulBagian(doc, y, 'B. Rincian per Jenis Layanan')
  // Urutkan dari jumlah terbanyak, lalu menurut abjad
  const urut = [...data].sort((a, b) => b.jumlah - a.jumlah || a.nama_layanan.localeCompare(b.nama_layanan))
  autoTable(doc, {
    startY: y + 1,
    margin: { left: MARGIN, right: MARGIN },
    head: [['No', 'Kode', 'Jenis Layanan', 'Online', 'Langsung', 'Jumlah Diterima']],
    body: urut.map((l, i) => [i + 1, `#${l.kode}`, l.nama_layanan, angka(l.on), angka(l.lang), angka(l.jumlah)]),
    foot: [['', '', 'JUMLAH', angka(totalOnline), angka(totalLangsung), angka(total)]],
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 2, lineColor: [203, 213, 225], lineWidth: 0.2, textColor: HITAM, valign: 'middle' },
    headStyles: { fillColor: BIRU, textColor: 255, fontStyle: 'bold', halign: 'center', fontSize: 8.5 },
    footStyles: { fillColor: BIRU_MUDA, textColor: HITAM, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 32, textColor: BIRU, fontStyle: 'bold', fontSize: 8.5 },
      3: { halign: 'center', cellWidth: 18 },
      4: { halign: 'center', cellWidth: 20 },
      5: { halign: 'center', fontStyle: 'bold', cellWidth: 28 },
    },
    didParseCell: (d) => {
      // Rata tengah untuk angka di baris jumlah
      if (d.section === 'foot' && d.column.index >= 3) d.cell.styles.halign = 'center'
      // Layanan tanpa usulan diterima dibuat abu-abu agar yang ada isinya lebih menonjol
      if (d.section === 'body' && urut[d.row.index]?.jumlah === 0 && d.column.index !== 1) d.cell.styles.textColor = [148, 163, 184]
    },
  })
  y = doc.lastAutoTable.finalY + 10

  // ===== C. GRAFIK =====
  // Grafik selalu dimulai di halaman baru agar utuh dan mudah ditunjukkan saat presentasi
  const adaIsi = urut.filter((l) => l.jumlah > 0)
  doc.addPage()
  y = 25
  y = judulBagian(doc, y, 'C. Grafik')
  y += 3
  if (adaIsi.length === 0) {
    doc.setFont('helvetica', 'italic')
    doc.setFontSize(9.5)
    doc.setTextColor(...ABU)
    doc.text('Belum ada usulan yang diterima pada periode ini.', MARGIN, y + 2)
    y += 10
  } else {
    const lebarIsi = LEBAR - MARGIN * 2
    // C.1 Batang mendatar: usulan diterima per layanan (diurutkan dari terbanyak)
    y = judulGrafik(doc, MARGIN, y, 'C.1  Usulan Diterima per Jenis Layanan',
      'Panjang batang = jumlah usulan diterima; angka dalam kurung = persentase dari seluruh usulan diterima.')
    y = batangMendatar(doc, {
      x: MARGIN, y: y + 1, lebar: lebarIsi, lebarLabel: 62, total, jarak: 7, tinggiBatang: 4.8,
      data: adaIsi.map((l) => ({ label: l.nama_layanan, nilai: [l.on, l.lang] })),
      seri: [{ nama: 'Daftar online', warna: WARNA.biru }, { nama: 'Langsung di kantor', warna: WARNA.oranye }],
    })
    // C.2 Donat: perbandingan cara daftar
    y = pastikanRuang(doc, y, 62)
    y = judulGrafik(doc, MARGIN, y + 2, 'C.2  Perbandingan Cara Daftar',
      'Berapa banyak pengunjung yang mendaftar online dari rumah dibanding datang langsung ke kantor.')
    y = donat(doc, {
      x: MARGIN + 8, y: y + 1, r: 18, tebal: 7.5, teksTengah: angka(total), subTengah: 'usulan diterima', lebarKeterangan: 72,
      data: [
        { label: 'Daftar online', nilai: totalOnline, warna: WARNA.biru },
        { label: 'Langsung di kantor', nilai: totalLangsung, warna: WARNA.oranye },
      ],
    })
    // Kalimat penjelasan otomatis (siap dibacakan saat presentasi)
    const kedua = adaIsi[1]
    const tigaTeratas = adaIsi.slice(0, 3).reduce((a, l) => a + l.jumlah, 0)
    y = pastikanRuang(doc, y, 34)
    y = kotakPenjelasan(doc, {
      x: MARGIN, y, lebar: lebarIsi, judul: 'Penjelasan Grafik',
      baris: [
        `Pada periode ini terdapat ${angka(total)} usulan yang diterima (berkas lengkap) dari ${adaIsi.length} jenis layanan.`,
        `Layanan terbanyak adalah ${adaIsi[0].nama_layanan} dengan ${angka(adaIsi[0].jumlah)} usulan (${persen(adaIsi[0].jumlah, total)})` +
          (kedua ? `, disusul ${kedua.nama_layanan} dengan ${angka(kedua.jumlah)} usulan (${persen(kedua.jumlah, total)}).` : '.'),
        adaIsi.length > 3 ? `Tiga layanan teratas mencakup ${persen(tigaTeratas, total)} dari seluruh usulan diterima.` : null,
        `Sebanyak ${angka(totalLangsung)} usulan (${persen(totalLangsung, total)}) berasal dari pengunjung yang datang langsung ke kantor, ` +
          `dan ${angka(totalOnline)} usulan (${persen(totalOnline, total)}) dari pendaftaran online.`,
      ],
    })
    y += 4
  }

  // ===== D. CATATAN =====
  y = pastikanRuang(doc, y, 30)
  y = judulBagian(doc, y, 'D. Catatan')
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.8)
  doc.setTextColor(...HITAM)
  const catatan = [
    'Laporan ini hanya memuat usulan yang DITERIMA, yaitu berkas persyaratannya sudah diperiksa lengkap oleh petugas pelayanan dan usulan diproses.',
    'Usulan yang ditolak karena syarat belum lengkap, antrean yang dibatalkan atau tidak hadir, serta antrean yang belum selesai dilayani tidak dihitung.',
    'Satu usulan = satu nomor antrean di SAPA DINSOS (daftar online maupun langsung di kantor). Jenis layanan dicatat sesuai pilihan saat pendaftaran.',
  ]
  catatan.forEach((c, i) => {
    const baris = doc.splitTextToSize(`${i + 1}.  ${c}`, LEBAR - MARGIN * 2 - 4)
    doc.text(baris, MARGIN + 2, y + 1)
    y += baris.length * 4.4 + 0.8
  })
  y += 4

  // ===== TANDA TANGAN =====
  // Data pejabat "Mengetahui" diambil dari database (bisa diubah di halaman Kelola Pemantau)
  const pejabat = await ambilPenandatangan()
  // Tanda tangan butuh sekitar 32 mm; jika tidak muat (di atas kaki halaman), pindah halaman
  if (y + 32 > TINGGI - 16) {
    doc.addPage()
    y = 25
  }
  const kiri = MARGIN + 25
  const kanan = LEBAR - MARGIN - 32
  doc.setFontSize(9.5)
  doc.setTextColor(...HITAM)
  doc.text(`Majalengka, ${sekarang.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`, kanan, y, { align: 'center' })
  y += 5
  doc.text('Dibuat oleh,', kiri, y, { align: 'center' })
  doc.text('Mengetahui,', kanan, y, { align: 'center' })
  y += 4.5
  doc.text(pembuat.jabatan, kiri, y, { align: 'center' })
  doc.text(pejabat.jabatan, kanan, y, { align: 'center' })
  y += 17
  doc.setFont('helvetica', 'bold')
  doc.text(pembuat.nama || '(..............................)', kiri, y, { align: 'center' })
  // Garis bawah nama pembuat + NIP (bila akun punya NIP)
  if (pembuat.nama) {
    const lebarPembuat = doc.getTextWidth(pembuat.nama)
    doc.setLineWidth(0.3)
    doc.setDrawColor(...HITAM)
    doc.line(kiri - lebarPembuat / 2, y + 0.8, kiri + lebarPembuat / 2, y + 0.8)
  }
  if (pembuat.nip) {
    doc.setFont('helvetica', 'normal')
    doc.text(`NIP. ${pembuat.nip}`, kiri, y + 5, { align: 'center' })
    doc.setFont('helvetica', 'bold')
  }
  doc.text(pejabat.nama, kanan, y, { align: 'center' })
  // Garis bawah nama pejabat
  const lebarNama = doc.getTextWidth(pejabat.nama)
  doc.setLineWidth(0.3)
  doc.setDrawColor(...HITAM)
  doc.line(kanan - lebarNama / 2, y + 0.8, kanan + lebarNama / 2, y + 0.8)
  doc.setFont('helvetica', 'normal')
  if (pejabat.nip) doc.text(`NIP. ${pejabat.nip}`, kanan, y + 5, { align: 'center' })

  // ===== KAKI HALAMAN (setiap halaman) =====
  const jumlahHalaman = doc.getNumberOfPages()
  for (let i = 1; i <= jumlahHalaman; i++) {
    doc.setPage(i)
    doc.setDrawColor(226, 232, 240)
    doc.setLineWidth(0.3)
    doc.line(MARGIN, TINGGI - 14, LEBAR - MARGIN, TINGGI - 14)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...ABU)
    doc.text(`SAPA DINSOS  •  Rekap Permohonan Layanan Diterima  •  ${periode}`, MARGIN, TINGGI - 9.5, { maxWidth: 140 })
    doc.text(`Halaman ${i} dari ${jumlahHalaman}`, LEBAR - MARGIN, TINGGI - 9.5, { align: 'right' })
  }

  // ===== SIMPAN FILE =====
  // Nama file: Rekap-Layanan_2026-11.pdf (bulanan), _2026-11-23.pdf (harian), atau rentang tanggal
  let akhiran = rekap.dari === rekap.sampai ? rekap.dari : `${rekap.dari}_sd_${rekap.sampai}`
  if (jenisPeriode === 'bulan' || jenisPeriode === 'pilih-bulan') akhiran = rekap.dari.slice(0, 7)
  doc.save(`Rekap-Layanan-Diterima_${akhiran}.pdf`)
}
