// ========================================
// FILE: lib/grafikPdf.js
// DESKRIPSI: Kumpulan fungsi untuk MENGGAMBAR GRAFIK di dalam file PDF (pustaka jsPDF).
// Dipakai oleh laporanPdf.js (Rekap Layanan) dan laporanKunjungan.js (Data Kunjungan).
// Masukan Dinsos (15 Desember 2026): PDF harus memuat grafik yang rapi, rinci, dan mudah dijelaskan.
// Isi:
//   - WARNA                : warna tetap untuk setiap arti (diterima = hijau, ditolak = merah, dst.)
//   - judulGrafik          : judul kecil di atas setiap grafik
//   - kotakAngka           : kotak angka ringkasan (KPI)
//   - batangMendatar       : grafik batang mendatar (boleh bertumpuk), dengan garis bantu, angka & persen
//   - batangTegak          : grafik batang tegak (boleh bertumpuk), untuk tren per hari / per jam
//   - donat                : grafik lingkaran berlubang (komposisi / persentase) + keterangan warna
//   - legenda              : keterangan warna dalam satu baris
//   - kotakPenjelasan      : kotak "Cara membaca / penjelasan" di bawah grafik
// Semua ukuran dalam milimeter (mm). Setiap fungsi mengembalikan posisi Y setelah gambar selesai.
// ========================================

// Warna tetap (format RGB) agar arti warna sama di semua grafik
export const WARNA = {
  biru: [25, 118, 210],
  biruMuda: [144, 202, 249],
  hijau: [22, 163, 74],
  merah: [220, 38, 38],
  abu: [148, 163, 184],
  kuning: [234, 179, 8],
  oranye: [234, 88, 12],
  ungu: [124, 58, 237],
  teks: [30, 41, 59],
  teksPudar: [100, 116, 139],
  garis: [226, 232, 240],
  latar: [248, 250, 252],
}

// Palet untuk data yang jumlahnya banyak (misal jenis layanan)
export const PALET = [
  [25, 118, 210], [22, 163, 74], [234, 88, 12], [124, 58, 237],
  [8, 145, 178], [219, 39, 119], [202, 138, 4], [71, 85, 105],
]

// Format angka Indonesia: 1234 -> "1.234"
export const angka = (n) => Number(n || 0).toLocaleString('id-ID')
// Persentase 1 angka di belakang koma: "85,7%"
export const persen = (bagian, total) =>
  (total ? `${(Math.round((bagian / total) * 1000) / 10).toLocaleString('id-ID')}%` : '0%')

// Mengatur huruf sekaligus: ukuran, warna, tebal/biasa
function huruf(doc, ukuran, warna = WARNA.teks, gaya = 'normal') {
  doc.setFont('helvetica', gaya)
  doc.setFontSize(ukuran)
  doc.setTextColor(...warna)
}

// Membuat batas atas sumbu yang "bulat" (1, 2, 5, 10, 20, 50, ...) agar garis bantu mudah dibaca
function skalaRapi(maks, jumlahGaris = 5) {
  if (maks <= 0) return { atas: 1, langkah: 1 }
  const kasar = maks / jumlahGaris
  const pangkat = Math.pow(10, Math.floor(Math.log10(kasar)))
  const pilihan = [1, 2, 5, 10].map((k) => k * pangkat)
  // Langkah minimal 1 karena data berupa jumlah orang (bilangan bulat)
  const langkah = Math.max(1, pilihan.find((p) => p >= kasar) || pangkat * 10)
  return { atas: Math.ceil(maks / langkah) * langkah, langkah }
}

// Judul kecil di atas grafik + subjudul abu-abu (opsional)
export function judulGrafik(doc, x, y, judul, subjudul) {
  huruf(doc, 10, WARNA.teks, 'bold')
  doc.text(judul, x, y)
  if (subjudul) {
    huruf(doc, 7.8, WARNA.teksPudar)
    doc.text(subjudul, x, y + 4.2)
    return y + 8.5
  }
  return y + 5
}

// Kotak angka ringkasan: label kecil di atas, angka besar, keterangan kecil di bawah
export function kotakAngka(doc, x, y, lebar, tinggi, label, nilai, keterangan, warna = WARNA.biru) {
  doc.setFillColor(...WARNA.latar)
  doc.setDrawColor(...WARNA.garis)
  doc.setLineWidth(0.3)
  doc.roundedRect(x, y, lebar, tinggi, 2, 2, 'FD')
  // Garis warna di sisi kiri sebagai penanda arti
  doc.setFillColor(...warna)
  doc.rect(x, y + 2, 1.3, tinggi - 4, 'F')
  huruf(doc, 7.5, WARNA.teksPudar)
  doc.text(label, x + 4, y + 5.5)
  huruf(doc, 15, warna, 'bold')
  doc.text(String(nilai), x + 4, y + 13)
  if (keterangan) {
    huruf(doc, 7, WARNA.teksPudar)
    doc.text(keterangan, x + 4, y + tinggi - 2.8, { maxWidth: lebar - 6 })
  }
}

// Keterangan warna dalam satu baris: ■ Diterima  ■ Ditolak  ...
export function legenda(doc, x, y, seri, ukuran = 7.8) {
  let posX = x
  seri.forEach((s) => {
    doc.setFillColor(...s.warna)
    doc.rect(posX, y - 2.6, 3, 3, 'F')
    huruf(doc, ukuran, WARNA.teks)
    doc.text(s.nama, posX + 4.2, y)
    posX += 4.2 + doc.getTextWidth(s.nama) + 6
  })
  return y + 5
}

// ---------------------------------------------------------------------------
// GRAFIK BATANG MENDATAR
// data : [{ label, nilai: [angka seri 1, angka seri 2, ...] }]  (atau nilai: angka tunggal)
// seri : [{ nama, warna }]  -> jika lebih dari satu, batang dibuat bertumpuk + legenda
// total: pembagi persentase (default = jumlah semua nilai)
// Di ujung batang ditulis "jumlah (persen)" agar langsung terbaca tanpa melihat tabel.
// ---------------------------------------------------------------------------
export function batangMendatar(doc, { x, y, lebar, data, seri = [{ nama: 'Jumlah', warna: WARNA.biru }],
  lebarLabel = 58, tinggiBatang = 5.2, jarak = 8, total, tampilPersen = true, tampilLegenda }) {
  const baris = data.map((d) => ({ ...d, nilai: Array.isArray(d.nilai) ? d.nilai : [d.nilai] }))
  const jumlahBaris = (d) => d.nilai.reduce((a, b) => a + (b || 0), 0)
  const pembagi = total ?? baris.reduce((a, d) => a + jumlahBaris(d), 0)
  const { atas, langkah } = skalaRapi(Math.max(1, ...baris.map(jumlahBaris)))
  const ruangAngka = 26 // ruang di kanan untuk tulisan "123 (45,6%)"
  const x0 = x + lebarLabel
  const lebarArea = lebar - lebarLabel - ruangAngka
  const tinggiArea = baris.length * jarak

  // Legenda (hanya jika bertumpuk / diminta)
  if (tampilLegenda ?? seri.length > 1) y = legenda(doc, x0, y + 2, seri) + 1

  // Garis bantu tegak + angka skala di bawah
  doc.setLineWidth(0.2)
  for (let v = 0; v <= atas; v += langkah) {
    const gx = x0 + (v / atas) * lebarArea
    doc.setDrawColor(...WARNA.garis)
    doc.line(gx, y, gx, y + tinggiArea)
    huruf(doc, 6.5, WARNA.teksPudar)
    doc.text(angka(v), gx, y + tinggiArea + 3.5, { align: 'center' })
  }
  // Sumbu kiri (garis nol) lebih gelap
  doc.setDrawColor(...WARNA.abu)
  doc.setLineWidth(0.35)
  doc.line(x0, y, x0, y + tinggiArea)

  baris.forEach((d, i) => {
    const by = y + i * jarak + (jarak - tinggiBatang) / 2
    // Nama di kiri (dipotong jika terlalu panjang)
    huruf(doc, 7.8, WARNA.teks)
    const label = doc.splitTextToSize(String(d.label), lebarLabel - 3)
    doc.text(label[0] + (label.length > 1 ? '…' : ''), x0 - 2.5, by + tinggiBatang / 2 + 1.2, { align: 'right' })
    // Batang (bertumpuk sesuai seri)
    let bx = x0
    d.nilai.forEach((v, s) => {
      if (!v) return
      const w = (v / atas) * lebarArea
      doc.setFillColor(...(seri[s]?.warna || WARNA.biru))
      doc.rect(bx, by, w, tinggiBatang, 'F')
      // Angka per bagian di dalam batang bila cukup lebar
      if (seri.length > 1 && w > 7) {
        huruf(doc, 6.3, [255, 255, 255], 'bold')
        doc.text(angka(v), bx + w / 2, by + tinggiBatang / 2 + 1.1, { align: 'center' })
      }
      bx += w
    })
    // Jumlah + persen di ujung batang
    const jml = jumlahBaris(d)
    huruf(doc, 7.8, WARNA.teks, 'bold')
    doc.text(angka(jml), bx + 1.8, by + tinggiBatang / 2 + 1.2)
    if (tampilPersen) {
      const lebarAngka = doc.getTextWidth(angka(jml))
      huruf(doc, 7, WARNA.teksPudar)
      doc.text(`(${persen(jml, pembagi)})`, bx + 2.8 + lebarAngka, by + tinggiBatang / 2 + 1.2)
    }
  })
  return y + tinggiArea + 7
}

// ---------------------------------------------------------------------------
// GRAFIK BATANG TEGAK (untuk tren per hari / per jam)
// data : [{ label, nilai: [seri 1, seri 2, ...] }]
// seri : [{ nama, warna }]
// Total tiap batang ditulis di atas batang.
// ---------------------------------------------------------------------------
export function batangTegak(doc, { x, y, lebar, tinggi, data, seri = [{ nama: 'Jumlah', warna: WARNA.biru }],
  tampilLegenda, labelSumbuY = 'Jumlah orang' }) {
  const baris = data.map((d) => ({ ...d, nilai: Array.isArray(d.nilai) ? d.nilai : [d.nilai] }))
  const jumlahBaris = (d) => d.nilai.reduce((a, b) => a + (b || 0), 0)
  const { atas, langkah } = skalaRapi(Math.max(1, ...baris.map(jumlahBaris)))
  if (tampilLegenda ?? seri.length > 1) y = legenda(doc, x + 10, y + 2, seri) + 2
  const x0 = x + 10 // ruang angka sumbu Y
  const y0 = y + 4 // ruang angka di atas batang tertinggi
  const lebarArea = lebar - 10
  const dasar = y0 + tinggi

  // Garis bantu mendatar + angka sumbu Y
  doc.setLineWidth(0.2)
  for (let v = 0; v <= atas; v += langkah) {
    const gy = dasar - (v / atas) * tinggi
    doc.setDrawColor(...WARNA.garis)
    doc.line(x0, gy, x0 + lebarArea, gy)
    huruf(doc, 6.5, WARNA.teksPudar)
    doc.text(angka(v), x0 - 1.8, gy + 1.1, { align: 'right' })
  }
  // Satuan sumbu Y ditulis kecil di atas angka skala
  huruf(doc, 6.3, WARNA.teksPudar)
  doc.text(`(${labelSumbuY})`, x0 - 1.8, y0 - 1.5, { align: 'right' })
  // Garis dasar lebih gelap
  doc.setDrawColor(...WARNA.abu)
  doc.setLineWidth(0.35)
  doc.line(x0, dasar, x0 + lebarArea, dasar)

  const lebarKolom = lebarArea / Math.max(1, baris.length)
  const lebarBatang = Math.min(14, lebarKolom * 0.62)
  // Label sumbu X diputar bila kolom sempit (misal 1 bulan = 20-an hari)
  const putar = lebarKolom < 9
  baris.forEach((d, i) => {
    const cx = x0 + lebarKolom * i + lebarKolom / 2
    let by = dasar
    d.nilai.forEach((v, s) => {
      if (!v) return
      const h = (v / atas) * tinggi
      doc.setFillColor(...(seri[s]?.warna || WARNA.biru))
      doc.rect(cx - lebarBatang / 2, by - h, lebarBatang, h, 'F')
      by -= h
    })
    // Total di atas batang
    const jml = jumlahBaris(d)
    if (jml > 0) {
      huruf(doc, putar ? 5.8 : 7, WARNA.teks, 'bold')
      doc.text(angka(jml), cx, by - 1.2, { align: 'center' })
    }
    // Label di bawah
    huruf(doc, putar ? 5.8 : 7, WARNA.teks)
    if (putar) doc.text(String(d.label), cx + 1, dasar + 2.2, { angle: -45 })
    else doc.text(String(d.label), cx, dasar + 3.8, { align: 'center' })
  })
  return dasar + (putar ? 11 : 7)
}

// ---------------------------------------------------------------------------
// GRAFIK DONAT (komposisi). Keterangan warna + jumlah + persen ditulis di kanan.
// data : [{ label, nilai, warna }]
// ---------------------------------------------------------------------------
export function donat(doc, { x, y, r = 22, tebal = 9, data, teksTengah, subTengah, lebarKeterangan = 70 }) {
  const total = data.reduce((a, d) => a + (d.nilai || 0), 0)
  const cx = x + r
  const cy = y + r
  if (total === 0) {
    // Tidak ada data: lingkaran abu-abu
    doc.setFillColor(...WARNA.garis)
    doc.circle(cx, cy, r, 'F')
  } else {
    // Gambar setiap irisan sebagai segi banyak kecil-kecil (mulai dari arah jam 12, searah jarum jam)
    let sudut = -Math.PI / 2
    data.forEach((d) => {
      if (!d.nilai) return
      const besar = (d.nilai / total) * Math.PI * 2
      const langkah = Math.max(2, Math.ceil(besar / (Math.PI / 90)))
      const titik = [[cx, cy]]
      for (let i = 0; i <= langkah; i++) {
        const a = sudut + (besar * i) / langkah
        titik.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
      }
      // jsPDF.lines memakai selisih antar titik (relatif)
      const relatif = titik.slice(1).map((t, i) => [t[0] - titik[i][0], t[1] - titik[i][1]])
      doc.setFillColor(...d.warna)
      doc.lines(relatif, cx, cy, [1, 1], 'F', true)
      sudut += besar
    })
  }
  // Lubang putih di tengah
  doc.setFillColor(255, 255, 255)
  doc.circle(cx, cy, r - tebal, 'F')
  // Teks di tengah donat (misal jumlah total)
  if (teksTengah) {
    huruf(doc, 13, WARNA.teks, 'bold')
    doc.text(String(teksTengah), cx, cy + (subTengah ? 0.5 : 1.8), { align: 'center' })
  }
  if (subTengah) {
    huruf(doc, 6.5, WARNA.teksPudar)
    doc.text(subTengah, cx, cy + 4.5, { align: 'center' })
  }
  // Keterangan di kanan: ■ Label ........ 12 (34,5%)
  const kx = x + r * 2 + 7
  let ky = cy - (data.length * 6.5) / 2 + 3
  data.forEach((d) => {
    doc.setFillColor(...d.warna)
    doc.rect(kx, ky - 2.7, 3.2, 3.2, 'F')
    huruf(doc, 8, WARNA.teks)
    doc.text(String(d.label), kx + 5, ky)
    huruf(doc, 8, WARNA.teks, 'bold')
    doc.text(`${angka(d.nilai)}  (${persen(d.nilai, total)})`, kx + lebarKeterangan, ky, { align: 'right' })
    ky += 6.5
  })
  return y + r * 2 + 4
}

// ---------------------------------------------------------------------------
// KOTAK PENJELASAN: kalimat-kalimat singkat untuk dibacakan saat presentasi
// baris: [kalimat, kalimat, ...] -> ditulis sebagai poin bernomor/berbutir
// ---------------------------------------------------------------------------
export function kotakPenjelasan(doc, { x, y, lebar, judul = 'Penjelasan', baris, ukuran = 8 }) {
  huruf(doc, ukuran, WARNA.teks)
  const isi = baris.filter(Boolean).map((b) => doc.splitTextToSize(`•  ${b}`, lebar - 8))
  // Tinggi kotak = judul + (jumlah baris x tinggi baris) + jarak antar poin + ruang bawah
  const tinggiBaris = ukuran * 0.47
  const tinggi = 9 + isi.reduce((a, b) => a + b.length * tinggiBaris + 0.9, 0) + 0.5
  doc.setFillColor(239, 246, 255)
  doc.setDrawColor(191, 219, 254)
  doc.setLineWidth(0.3)
  doc.roundedRect(x, y, lebar, tinggi, 1.8, 1.8, 'FD')
  huruf(doc, ukuran, WARNA.biru, 'bold')
  doc.text(judul, x + 4, y + 5.2)
  let ty = y + 10
  huruf(doc, ukuran, WARNA.teks)
  isi.forEach((b) => {
    doc.text(b, x + 4, ty)
    ty += b.length * tinggiBaris + 0.9
  })
  return y + tinggi + 4
}
