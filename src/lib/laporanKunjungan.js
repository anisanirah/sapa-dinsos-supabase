// ========================================
// FILE: lib/laporanKunjungan.js
// DESKRIPSI: Fungsi bantu halaman "Data Kunjungan":
//   - teksStatus      : mengubah status + hasil antrean menjadi teks yang mudah dibaca
//   - unduhExcelKunjungan : membuat file Excel (.xlsx) berisi 2 lembar
//        (1) Data Kunjungan = seluruh pengunjung, (2) Rekap Petugas = jumlah per petugas pelayanan,
//        (3) Diterima per Petugas = jumlah BERSIH (hanya usulan diterima) per petugas
//   - unduhPdfKunjungan   : membuat PDF A4 mendatar (landscape) berkop Dinas Sosial.
//        Halaman awal = RINGKASAN & GRAFIK (masukan Dinsos 15 Des 2026): komposisi hasil layanan,
//        per jenis layanan, tren per hari / per jam, per petugas, dan kecamatan asal, masing-masing
//        dengan kotak penjelasan siap dibacakan. Lalu tabel rinci + kolom tanda tangan.
// Data berasal dari fungsi Supabase "data_kunjungan" (supabase/23_pengaduan_data_kunjungan.sql).
// ========================================

// Pembuat file Excel tanpa pustaka tambahan
import { buatXlsx, unduhBlob } from './excel'
// Fungsi gambar grafik PDF (batang, donat, kotak angka, kotak penjelasan)
import { WARNA, angka, persen, judulGrafik, kotakAngka, batangMendatar, batangTegak, donat, kotakPenjelasan } from './grafikPdf'
// Nama & NIP Kepala Dinas untuk kolom tanda tangan "Mengetahui"
import { ambilPenandatangan, dataPembuat } from './pejabat'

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
  // Pengunjung yang sempat ditolak lalu kembali membawa persyaratan lengkap (nomor antrean tetap sama)
  if (d.kembali_lengkap) {
    const awal = (d.syarat_kurang_awal || []).join(', ')
    return [`Kembali dgn persyaratan lengkap${awal ? ` (tadi kurang: ${awal})` : ''}`, d.catatan_hasil].filter(Boolean).join('. ')
  }
  return d.catatan_hasil || ''
}

// Ringkasan angka untuk kartu di halaman dan PDF
export function hitungRingkasan(data) {
  const r = { total: data.length, diterima: 0, ditolak: 0, batal: 0, proses: 0, online: 0, langsung: 0, kembali: 0 }
  data.forEach((d) => {
    // Jumlah pengunjung yang kembali dengan persyaratan lengkap
    if (d.kembali_lengkap) r.kembali++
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

// ---------- ANALISIS UNTUK GRAFIK PDF ----------
// Mengelompokkan data kunjungan: per jenis layanan, per hari, per jam, per kecamatan
// Hasil tiap kelompok: [diterima, ditolak, tidak hadir/batal, masih diproses]
function kelompokHasil(d) {
  const s = teksStatus(d)
  if (s === 'Diterima') return 0
  if (s === 'Ditolak') return 1
  if (s === 'Tidak hadir' || s === 'Dibatalkan') return 2
  return 3
}
function kelompokkan(data, kunci) {
  const peta = new Map()
  data.forEach((d) => {
    const k = kunci(d)
    if (k === null || k === undefined || k === '') return
    if (!peta.has(k)) peta.set(k, [0, 0, 0, 0])
    peta.get(k)[kelompokHasil(d)]++
  })
  return peta
}
// Jam daftar (WIB) dalam bentuk angka 0-23
const jamWib = (ts) => (ts ? Number(new Date(ts).toLocaleString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false })) % 24 : null)
// Lama pelayanan (menit) dari dipanggil sampai selesai
function rataLamaLayanan(data) {
  const lama = data.filter((d) => d.status === 'selesai' && d.waktu_dipanggil && d.waktu_selesai)
    .map((d) => (new Date(d.waktu_selesai) - new Date(d.waktu_dipanggil)) / 60000)
    .filter((m) => m > 0 && m < 240)
  return lama.length ? Math.round(lama.reduce((a, b) => a + b, 0) / lama.length) : null
}
// Seri warna yang sama untuk semua grafik hasil layanan
const SERI_HASIL = [
  { nama: 'Diterima', warna: WARNA.hijau },
  { nama: 'Ditolak', warna: WARNA.merah },
  { nama: 'Tidak hadir/batal', warna: WARNA.abu },
  { nama: 'Masih diproses', warna: WARNA.kuning },
]
// Buang seri yang seluruhnya nol agar legenda tidak berisi hal yang tidak ada
function seriTerpakai(baris) {
  const ada = SERI_HASIL.map((_, i) => baris.some((b) => b.nilai[i] > 0))
  return {
    seri: SERI_HASIL.filter((_, i) => ada[i]),
    data: baris.map((b) => ({ ...b, nilai: b.nilai.filter((_, i) => ada[i]) })),
  }
}

// Menggambar halaman RINGKASAN & GRAFIK (PDF mendatar 297 x 210 mm). Mengembalikan posisi Y terakhir.
function halamanGrafik(doc, { dari, sampai, data, petugas }, y, tambahHalaman) {
  const L = 297, M = 12, LEBAR_ISI = L - M * 2
  const r = hitungRingkasan(data)
  const banyakHari = dari !== sampai
  const selesai = r.diterima + r.ditolak

  // --- Baris kotak angka ---
  const kotak = [
    ['Jumlah Pengunjung', angka(r.total), `Online ${angka(r.online)} • Langsung ${angka(r.langsung)}`, WARNA.biru],
    ['Diterima', angka(r.diterima), `${persen(r.diterima, r.total)} dari pengunjung`, WARNA.hijau],
    ['Ditolak (syarat kurang)', angka(r.ditolak), `${persen(r.ditolak, r.total)} dari pengunjung`, WARNA.merah],
    ['Tidak Hadir / Batal', angka(r.batal), `${persen(r.batal, r.total)} dari pengunjung`, WARNA.abu],
    ['Kembali Lengkap', angka(r.kembali), 'Ditolak lalu kembali, nomor sama', WARNA.ungu],
  ]
  const lebarKotak = (LEBAR_ISI - 4 * 4) / 5
  kotak.forEach(([label, nilai, ket, warna], i) => kotakAngka(doc, M + i * (lebarKotak + 4), y, lebarKotak, 20, label, nilai, ket, warna))
  y += 26

  if (r.total === 0) {
    doc.setFont('helvetica', 'italic'); doc.setFontSize(10); doc.setTextColor(...WARNA.teksPudar)
    doc.text('Belum ada data kunjungan pada periode ini.', M, y + 4)
    doc.setTextColor(0, 0, 0)
    return y + 12
  }

  // --- Grafik 1 (kiri): donat komposisi hasil layanan ---
  const kolomKiri = 118
  const xKanan = M + kolomKiri + 8
  const lebarKanan = L - M - xKanan
  let yKiri = judulGrafik(doc, M, y, '1.  Hasil Layanan', 'Perbandingan hasil seluruh pengunjung pada periode ini.')
  yKiri = donat(doc, {
    x: M + 2, y: yKiri + 1, r: 21, tebal: 8.5, teksTengah: angka(r.total), subTengah: 'pengunjung', lebarKeterangan: 66,
    data: [
      { label: 'Diterima', nilai: r.diterima, warna: WARNA.hijau },
      { label: 'Ditolak', nilai: r.ditolak, warna: WARNA.merah },
      { label: 'Tidak hadir/batal', nilai: r.batal, warna: WARNA.abu },
      ...(r.proses ? [{ label: 'Masih diproses', nilai: r.proses, warna: WARNA.kuning }] : []),
    ],
  })

  // --- Grafik 2 (kanan): per jenis layanan (bertumpuk hasil) ---
  const perLayanan = [...kelompokkan(data, (d) => d.nama_layanan)]
    .map(([label, nilai]) => ({ label, nilai }))
    .sort((a, b) => b.nilai.reduce((x, z) => x + z, 0) - a.nilai.reduce((x, z) => x + z, 0))
  const lay = seriTerpakai(perLayanan)
  let yKanan = judulGrafik(doc, xKanan, y, '2.  Pengunjung per Jenis Layanan', 'Warna batang menunjukkan hasilnya; angka dalam kurung = persentase dari seluruh pengunjung.')
  yKanan = batangMendatar(doc, { x: xKanan, y: yKanan, lebar: lebarKanan, lebarLabel: 52, jarak: 7.2, tinggiBatang: 4.8, data: lay.data, seri: lay.seri, total: r.total })

  y = Math.max(yKiri, yKanan) + 1
  const teratas = perLayanan[0]
  const jumlahTeratas = teratas ? teratas.nilai.reduce((a, b) => a + b, 0) : 0
  y = kotakPenjelasan(doc, {
    x: M, y, lebar: LEBAR_ISI, judul: 'Penjelasan Grafik 1 & 2',
    baris: [
      `Pada ${teksPeriode(dari, sampai)} tercatat ${angka(r.total)} pengunjung: ${angka(r.diterima)} diterima (${persen(r.diterima, r.total)}), ` +
        `${angka(r.ditolak)} ditolak karena persyaratan belum lengkap (${persen(r.ditolak, r.total)}), dan ${angka(r.batal)} tidak hadir/dibatalkan.`,
      selesai ? `Dari pengunjung yang selesai dilayani, ${persen(r.diterima, selesai)} berkasnya lengkap dan usulannya diterima.` : null,
      teratas ? `Layanan paling banyak dicari adalah ${teratas.label} (${angka(jumlahTeratas)} pengunjung, ${persen(jumlahTeratas, r.total)}).` : null,
      r.kembali ? `${angka(r.kembali)} pengunjung sempat ditolak lalu kembali pada hari yang sama dengan persyaratan lengkap, sehingga tidak perlu mengambil nomor antrean baru.` : null,
    ],
  })

  // ===== Halaman berikutnya: tren waktu, petugas, wilayah =====
  y = tambahHalaman()

  // --- Grafik 3: tren per hari (rentang) atau per jam (satu hari) ---
  let baris3, judul3, sub3, penjelasan3
  if (banyakHari) {
    const perHari = kelompokkan(data, (d) => String(d.tanggal).slice(0, 10))
    baris3 = [...perHari.keys()].sort().map((t) => ({ label: formatTanggal(t, false).slice(0, 5), nilai: perHari.get(t), t }))
    judul3 = '3.  Jumlah Pengunjung per Hari'
    sub3 = 'Tinggi batang = jumlah pengunjung pada hari itu (angka di atas batang). Hari tanpa pelayanan tidak ditampilkan.'
    const jml = (b) => b.nilai.reduce((a, z) => a + z, 0)
    const ramai = [...baris3].sort((a, b) => jml(b) - jml(a))[0]
    const rata = Math.round(r.total / Math.max(1, baris3.length))
    penjelasan3 = [
      `Pelayanan berlangsung selama ${baris3.length} hari dengan rata-rata ${angka(rata)} pengunjung per hari.`,
      ramai ? `Hari paling ramai adalah ${formatTanggal(ramai.t)} dengan ${angka(jml(ramai))} pengunjung.` : null,
    ]
  } else {
    const perJam = kelompokkan(data, (d) => jamWib(d.waktu_daftar))
    const jamAda = [...perJam.keys()]
    const awal = Math.min(7, ...jamAda), akhir = Math.max(15, ...jamAda)
    baris3 = []
    for (let j = awal; j <= akhir; j++) baris3.push({ label: `${String(j).padStart(2, '0')}.00`, nilai: perJam.get(j) || [0, 0, 0, 0], j })
    judul3 = '3.  Jumlah Pengunjung per Jam Kedatangan'
    sub3 = 'Batang menunjukkan berapa pengunjung yang mendaftar pada jam tersebut (misal 08.00 = pukul 08.00-08.59 WIB).'
    const jml = (b) => b.nilai.reduce((a, z) => a + z, 0)
    const ramai = [...baris3].sort((a, b) => jml(b) - jml(a))[0]
    penjelasan3 = [
      ramai && jml(ramai) ? `Jam paling ramai adalah pukul ${ramai.label}-${String(ramai.j).padStart(2, '0')}.59 WIB dengan ${angka(jml(ramai))} pengunjung (${persen(jml(ramai), r.total)}).` : null,
    ]
  }
  const lamaRata = rataLamaLayanan(data)
  if (lamaRata) penjelasan3.push(`Rata-rata lama pelayanan di loket (dari dipanggil sampai selesai) sekitar ${lamaRata} menit per pengunjung.`)
  const t3 = seriTerpakai(baris3)
  y = judulGrafik(doc, M, y, judul3, sub3)
  y = batangTegak(doc, { x: M + 2, y, lebar: LEBAR_ISI - 2, tinggi: 34, data: t3.data, seri: t3.seri })
  y = kotakPenjelasan(doc, { x: M, y: y + 1, lebar: LEBAR_ISI, judul: 'Penjelasan Grafik 3', baris: penjelasan3 })

  // --- Grafik 4 (kiri): per petugas pelayanan; Grafik 5 (kanan): 10 kecamatan terbanyak ---
  const lebarSetengah = (LEBAR_ISI - 10) / 2
  const xKanan2 = M + lebarSetengah + 10
  const daftarPetugas = [...petugas].filter((p) => p.ditangani > 0).sort((a, b) => b.ditangani - a.ditangani)
  let y4 = judulGrafik(doc, M, y, '4.  Pengunjung yang Dilayani per Petugas', 'Angka dalam kurung = persentase dari seluruh pengunjung yang dilayani.')
  if (daftarPetugas.length) {
    const p4 = seriTerpakai(daftarPetugas.map((p) => ({
      label: `${p.nama}${p.loket ? ` (L${p.loket})` : ''}`,
      nilai: [p.diterima, p.ditolak, p.tidak_hadir, p.berjalan],
    })))
    y4 = batangMendatar(doc, { x: M, y: y4, lebar: lebarSetengah, lebarLabel: 38, jarak: 7, tinggiBatang: 4.6, data: p4.data, seri: p4.seri })
  } else {
    doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.text('Belum ada antrean yang dilayani.', M, y4 + 4); y4 += 10
  }
  const perKec = [...kelompokkan(data, (d) => d.kecamatan)]
    .map(([label, nilai]) => ({ label, nilai: nilai.reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.nilai - a.nilai)
  const kecTop = perKec.slice(0, 8)
  let y5 = judulGrafik(doc, xKanan2, y, `5.  Kecamatan Asal Pengunjung${perKec.length > 8 ? ' (8 Terbanyak)' : ''}`,
    `Pengunjung berasal dari ${perKec.length} kecamatan.`)
  y5 = batangMendatar(doc, { x: xKanan2, y: y5, lebar: lebarSetengah, lebarLabel: 34, jarak: 6, tinggiBatang: 4.2, total: r.total,
    data: kecTop.map((k) => ({ label: k.label, nilai: k.nilai })), seri: [{ nama: 'Pengunjung', warna: WARNA.biru }] })
  y = Math.max(y4, y5)
  // Jika kotak penjelasan tidak muat di halaman ini, pindah ke halaman baru
  if (y > 210 - 34) y = tambahHalaman()
  const petugasTop = daftarPetugas[0]
  y = kotakPenjelasan(doc, {
    x: M, y, lebar: LEBAR_ISI, judul: 'Penjelasan Grafik 4 & 5',
    baris: [
      petugasTop ? `Petugas yang paling banyak melayani adalah ${petugasTop.nama} dengan ${angka(petugasTop.ditangani)} pengunjung (${angka(petugasTop.diterima)} diterima).` : null,
      kecTop[0] ? `Pengunjung paling banyak berasal dari Kecamatan ${kecTop[0].label} (${angka(kecTop[0].nilai)} orang, ${persen(kecTop[0].nilai, r.total)})` +
        (kecTop[1] ? `, disusul Kecamatan ${kecTop[1].label} (${angka(kecTop[1].nilai)} orang).` : '.') : null,
    ],
  })
  return y
}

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
  // Spasi dan garis miring (/) pada nama saringan diganti "-" agar nama file sah di Windows
  unduhBlob(blob, `Data-Kunjungan${label ? `-${label.replace(/[\s/\\]+/g, '-')}` : ''}_${akhiranFile(dari, sampai)}.xlsx`)
}

// ---------- UNDUH PDF ----------
// Judul bagian (A, B, ...) dengan garis aksen biru di kiri
function judulBagianKunjungan(doc, x, y, teks) {
  doc.setFillColor(...WARNA.biru)
  doc.rect(x, y - 4, 1.5, 5.5, 'F')
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...WARNA.teks)
  doc.text(teks, x + 4, y)
  doc.setTextColor(0, 0, 0)
}
// namaPengunduh: data akun yang mengunduh ({ nama, nip, role } atau teks nama saja)
export async function unduhPdfKunjungan({ dari, sampai, data, petugas, label = '' }, dataPengunduh) {
  // Nama, NIP, dan jabatan pembuat laporan (kolom "Dibuat oleh")
  const pembuat = dataPembuat(dataPengunduh)
  const namaPengunduh = pembuat.nama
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

  // Bagian A: RINGKASAN & GRAFIK (2 halaman) agar mudah dijelaskan saat rapat
  judulBagianKunjungan(doc, M, 55, 'A. Ringkasan dan Grafik')
  halamanGrafik(doc, { dari, sampai, data, petugas }, 60, () => {
    doc.addPage()
    return 18
  })

  // Bagian B: tabel data pengunjung (isi sama dengan file Excel), dimulai di halaman baru
  doc.addPage()
  judulBagianKunjungan(doc, M, 16, 'B. Rincian Data Pengunjung')
  const kolom = banyakHari ? ['No', 'Tanggal', ...KOLOM_DATA.slice(1)] : KOLOM_DATA
  autoTable(doc, {
    startY: 20,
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
  doc.text('C. Jumlah Pengunjung yang Dilayani Setiap Petugas Pelayanan', M, y)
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
  doc.text('D. Jumlah Bersih (Hanya Usulan Diterima) Setiap Petugas Pelayanan', M, y)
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

  // Kolom tanda tangan: dibuat oleh (pengunduh) & mengetahui pejabat (data dari database)
  const pejabat = await ambilPenandatangan()
  y = doc.lastAutoTable.finalY + 10
  if (y > T - 48) { doc.addPage(); y = 22 }
  const kiri = M + 45
  const kanan = L - M - 55
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(0, 0, 0)
  doc.text(`Majalengka, ${new Date().toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' })}`, kanan, y, { align: 'center' })
  y += 5
  doc.text('Dibuat oleh,', kiri, y, { align: 'center' })
  doc.text('Mengetahui,', kanan, y, { align: 'center' })
  y += 4.5
  doc.text(pembuat.jabatan, kiri, y, { align: 'center' })
  doc.text(pejabat.jabatan, kanan, y, { align: 'center' })
  y += 22
  doc.setFont('helvetica', 'bold')
  doc.text(namaPengunduh || '(..............................)', kiri, y, { align: 'center' })
  // Garis bawah nama pembuat + NIP (bila akun punya NIP)
  if (namaPengunduh) {
    const lebarPembuat = doc.getTextWidth(namaPengunduh)
    doc.setLineWidth(0.3)
    doc.setDrawColor(0, 0, 0)
    doc.line(kiri - lebarPembuat / 2, y + 0.8, kiri + lebarPembuat / 2, y + 0.8)
  }
  if (pembuat.nip) {
    doc.setFont('helvetica', 'normal')
    doc.text(`NIP. ${pembuat.nip}`, kiri, y + 5, { align: 'center' })
    doc.setFont('helvetica', 'bold')
  }
  doc.text(pejabat.nama, kanan, y, { align: 'center' })
  const lebarNama = doc.getTextWidth(pejabat.nama)
  doc.setLineWidth(0.3)
  doc.setDrawColor(0, 0, 0)
  doc.line(kanan - lebarNama / 2, y + 0.8, kanan + lebarNama / 2, y + 0.8)
  doc.setFont('helvetica', 'normal')
  if (pejabat.nip) doc.text(`NIP. ${pejabat.nip}`, kanan, y + 5, { align: 'center' })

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
  // Spasi dan garis miring (/) diganti "-" agar nama file sah
  doc.save(`Data-Kunjungan${label ? `-${label.replace(/[\s/\\]+/g, '-')}` : ''}_${akhiranFile(dari, sampai)}.pdf`)
}
