// ========================================
// FILE: lib/excel.js
// DESKRIPSI: Membuat file Excel (.xlsx) langsung di browser TANPA pustaka tambahan.
// File .xlsx sebenarnya adalah kumpulan file XML yang dibungkus ZIP.
// Di sini ZIP dibuat dengan cara paling sederhana (tanpa kompresi / "stored"),
// sehingga cukup menghitung CRC32 setiap file. Hasilnya bisa dibuka di
// Microsoft Excel, Google Sheets, maupun LibreOffice.
// Cara pakai:
//   const blob = buatXlsx([{ nama: 'Data', judul: ['Judul', 'Periode'], kolom: ['No', 'Nama'],
//                            lebar: [6, 30], baris: [[1, 'Ani'], [2, 'Budi']] }])
//   unduhBlob(blob, 'data.xlsx')
// ========================================

// ---------- 1. CRC32 (kode pemeriksa isi file yang wajib ada di ZIP) ----------
// Tabel CRC dibuat sekali saja
const TABEL_CRC = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()
// Menghitung CRC32 dari sekumpulan byte
function crc32(bytes) {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = TABEL_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// ---------- 2. Pembuat ZIP sederhana (tanpa kompresi) ----------
// files: [{ nama: 'xl/workbook.xml', isi: 'teks...' }] -> Uint8Array berisi file ZIP
function buatZip(files) {
  const enc = new TextEncoder()
  const bagian = []       // potongan byte isi zip
  const pusat = []        // daftar isi (central directory)
  let offset = 0
  // Menulis angka 2 byte / 4 byte (little-endian) ke array
  const u16 = (v) => [v & 0xff, (v >>> 8) & 0xff]
  const u32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff]
  files.forEach((f) => {
    const namaB = enc.encode(f.nama)
    const isiB = enc.encode(f.isi)
    const crc = crc32(isiB)
    // Kepala file lokal
    const kepala = [
      ...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21),
      ...u32(crc), ...u32(isiB.length), ...u32(isiB.length), ...u16(namaB.length), ...u16(0),
    ]
    bagian.push(new Uint8Array(kepala), namaB, isiB)
    // Catatan untuk daftar isi di akhir zip
    pusat.push(new Uint8Array([
      ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21),
      ...u32(crc), ...u32(isiB.length), ...u32(isiB.length), ...u16(namaB.length), ...u16(0), ...u16(0),
      ...u16(0), ...u16(0), ...u32(0), ...u32(offset),
    ]), namaB)
    offset += kepala.length + namaB.length + isiB.length
  })
  const ukuranPusat = pusat.reduce((n, b) => n + b.length, 0)
  const akhir = new Uint8Array([
    ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length),
    ...u32(ukuranPusat), ...u32(offset), ...u16(0),
  ])
  // Gabungkan semua potongan
  const semua = [...bagian, ...pusat, akhir]
  const hasil = new Uint8Array(semua.reduce((n, b) => n + b.length, 0))
  let pos = 0
  semua.forEach((b) => { hasil.set(b, pos); pos += b.length })
  return hasil
}

// ---------- 3. Isi lembar kerja (XML) ----------
// Mengamankan teks agar tidak merusak XML (&, <, > dan karakter kontrol)
const xml = (s) => String(s ?? '')
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '') // eslint-disable-line no-control-regex
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Nomor kolom -> huruf kolom Excel (0 -> A, 25 -> Z, 26 -> AA)
function hurufKolom(i) {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

// Satu sel: angka disimpan sebagai angka, selain itu sebagai teks.
// gaya: 0 = biasa, 1 = judul tebal, 2 = kepala tabel (tebal + latar biru muda + garis), 3 = isi tabel bergaris
function sel(ref, nilai, gaya) {
  if (typeof nilai === 'number' && Number.isFinite(nilai)) return `<c r="${ref}" s="${gaya}"><v>${nilai}</v></c>`
  if (nilai === null || nilai === undefined || nilai === '') return `<c r="${ref}" s="${gaya}"/>`
  return `<c r="${ref}" s="${gaya}" t="inlineStr"><is><t xml:space="preserve">${xml(nilai)}</t></is></c>`
}

// Membuat XML satu lembar: beberapa baris judul, lalu tabel (kepala + isi)
function lembarXml({ judul = [], kolom = [], lebar = [], baris = [] }) {
  const rows = []
  let r = 1
  judul.forEach((j, i) => { rows.push(`<row r="${r}">${sel(`A${r}`, j, i === 0 ? 1 : 0)}</row>`); r++ })
  if (judul.length) r++ // satu baris kosong
  const barisKepala = r
  rows.push(`<row r="${r}">${kolom.map((k, i) => sel(`${hurufKolom(i)}${r}`, k, 2)).join('')}</row>`); r++
  baris.forEach((b) => { rows.push(`<row r="${r}">${b.map((v, i) => sel(`${hurufKolom(i)}${r}`, v, 3)).join('')}</row>`); r++ })
  const cols = lebar.length
    ? `<cols>${lebar.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    : ''
  // Bekukan baris kepala tabel agar tetap terlihat saat digulir
  const beku = `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${barisKepala}" topLeftCell="A${barisKepala + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${beku}${cols}<sheetData>${rows.join('')}</sheetData></worksheet>`
}

// Gaya sel: font tebal, latar kepala tabel, garis tipis, teks dibungkus
const GAYA = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCEBFA"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FF94A3B8"/></left><right style="thin"><color rgb="FF94A3B8"/></right><top style="thin"><color rgb="FF94A3B8"/></top><bottom style="thin"><color rgb="FF94A3B8"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

// ---------- 4. Fungsi utama ----------
// lembar: [{ nama, judul, kolom, lebar, baris }] -> Blob file .xlsx
export function buatXlsx(lembar) {
  // Nama lembar Excel maksimal 31 huruf dan tanpa karakter tertentu
  const nama = lembar.map((l, i) => String(l.nama || `Lembar${i + 1}`).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))
  const files = [
    { nama: '[Content_Types].xml', isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${lembar.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { nama: '_rels/.rels', isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { nama: 'xl/workbook.xml', isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nama.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { nama: 'xl/_rels/workbook.xml.rels', isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${lembar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${lembar.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { nama: 'xl/styles.xml', isi: GAYA },
    ...lembar.map((l, i) => ({ nama: `xl/worksheets/sheet${i + 1}.xml`, isi: lembarXml(l) })),
  ]
  return new Blob([buatZip(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

// Mengunduh Blob sebagai file dengan nama tertentu
export function unduhBlob(blob, namaFile) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = namaFile
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
