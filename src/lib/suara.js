// ========================================
// FILE: lib/suara.js
// DESKRIPSI: Suara pemanggilan antrean (permintaan Dinas Sosial).
// Memakai fitur bawaan browser (gratis, tanpa file audio):
//   1. Web Audio API  -> bunyi "ding-dong" sebelum pengumuman
//   2. Web Speech API -> membacakan kalimat dalam bahasa Indonesia, misalnya:
//      "Nomor antrean nol sembilan enam. Silakan menuju loket dua."
//      Nomor dibaca PER ANGKA ("nol nol satu") seperti semula, tetapi TANPA koma di antara angka
//      supaya dibaca menyambung tanpa jeda (masukan Pak Deri & Ani, uji coba 10 Desember 2026).
// Pengumuman dibunyikan oleh halaman LAYAR ANTREAN (/layar) yang tampil di TV ruang tunggu
// (laptop + kabel HDMI), TANPA menyebut nama pengunjung (privasi).
// Komputer loket tidak ikut membacakan panggilan agar suara tidak dobel.
// ========================================

// Ejaan angka 0-9 dalam bahasa Indonesia
const ANGKA = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan']

// Kunci penyimpanan di browser (localStorage) untuk nomor loket komputer ini
const KUNCI_LOKET = 'nomorLoket'

// Mengubah bilangan 0-9999 menjadi kata bahasa Indonesia, misal 96 -> "sembilan puluh enam",
// 101 -> "seratus satu", 115 -> "seratus lima belas"
export function terbilang(n) {
  n = Math.floor(Number(n) || 0)
  if (n < 10) return ANGKA[n]
  if (n === 10) return 'sepuluh'
  if (n === 11) return 'sebelas'
  if (n < 20) return `${ANGKA[n - 10]} belas`
  if (n < 100) {
    const sisa = n % 10
    return `${ANGKA[Math.floor(n / 10)]} puluh${sisa ? ` ${ANGKA[sisa]}` : ''}`
  }
  if (n < 1000) {
    const ratus = Math.floor(n / 100)
    const sisa = n % 100
    return `${ratus === 1 ? 'seratus' : `${ANGKA[ratus]} ratus`}${sisa ? ` ${terbilang(sisa)}` : ''}`
  }
  if (n < 10000) {
    const ribu = Math.floor(n / 1000)
    const sisa = n % 1000
    return `${ribu === 1 ? 'seribu' : `${ANGKA[ribu]} ribu`}${sisa ? ` ${terbilang(sisa)}` : ''}`
  }
  // Di luar jangkauan: dibaca per angka
  return String(n).split('').map((c) => ANGKA[Number(c)]).join(' ')
}

// Cara menyebut nomor antrean saat dipanggil: per angka, disambung spasi (tanpa koma = tanpa jeda)
// "001" -> "nol nol satu", "096" -> "nol sembilan enam", "A12" -> "A satu dua"
// (fungsi terbilang di atas disimpan bila suatu saat ingin dibaca "sembilan puluh enam")
export function sebutNomor(nomor) {
  return String(nomor || '').trim().split('')
    .map((c) => (/\d/.test(c) ? ANGKA[Number(c)] : c.toUpperCase()))
    .join(' ')
}

// Mengubah nomor "001" menjadi "nol, nol, satu" (dibaca per angka; huruf, bila ada, dibaca per huruf).
// Sekarang hanya dipakai untuk nomor yang mengandung huruf.
export function ejaNomor(nomor) {
  return String(nomor || '')
    .split('')
    .map((c) => (/\d/.test(c) ? ANGKA[Number(c)] : c.toUpperCase()))
    .join(', ')
}

// Mengubah angka loket 1-9 menjadi kata ("2" -> "dua"); selain itu dibaca apa adanya
function ejaLoket(loket) {
  const n = String(loket || '').trim()
  return /^\d$/.test(n) ? ANGKA[Number(n)] : n
}

// Nomor loket komputer ini:
//  1. pilihan yang disimpan petugas di browser ini, atau
//  2. angka di akhir nama akun (misal "Petugas Pelayanan 2" -> "2"), atau
//  3. kosong jika tidak diketahui
export function ambilNomorLoket(namaAkun) {
  const tersimpan = localStorage.getItem(KUNCI_LOKET)
  if (tersimpan) return tersimpan
  const cocok = String(namaAkun || '').match(/(\d+)\s*$/)
  return cocok ? cocok[1] : ''
}

// Menyimpan nomor loket pilihan petugas di browser ini
export function simpanNomorLoket(nomor) {
  if (nomor) localStorage.setItem(KUNCI_LOKET, String(nomor))
  else localStorage.removeItem(KUNCI_LOKET)
}

// Menyusun kalimat pengumuman
export function kalimatPanggilan({ nomor, nama, loket }) {
  let teks = `Nomor antrean ${sebutNomor(nomor)}.`
  if (nama) teks += ` Atas nama ${nama}.`
  teks += loket ? ` Silakan menuju loket ${ejaLoket(loket)}.` : ' Silakan menuju loket pelayanan.'
  return teks
}

// Bunyi "ding-dong" dua nada (sekitar 1,3 detik), mengembalikan Promise yang selesai setelah bunyi habis
function bunyiDingDong() {
  return new Promise((selesai) => {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext
      const ctx = new Ctx()
      // Dua nada: tinggi (ding) lalu rendah (dong)
      const nada = [
        { frek: 784, mulai: 0 },     // nada G5
        { frek: 523, mulai: 0.55 },  // nada C5
      ]
      nada.forEach(({ frek, mulai }) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = frek
        const t = ctx.currentTime + mulai
        // Suara muncul cepat lalu memudar perlahan, mirip bel
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.exponentialRampToValueAtTime(0.35, t + 0.03)
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7)
        osc.connect(gain).connect(ctx.destination)
        osc.start(t)
        osc.stop(t + 0.72)
      })
      // Tutup audio & lanjut ke pengumuman setelah bunyi selesai
      setTimeout(() => { ctx.close(); selesai() }, 1300)
    } catch {
      // Browser tidak mendukung Web Audio: langsung lanjut
      selesai()
    }
  })
}

// Daftar suara pembaca di browser kadang baru tersedia setelah beberapa saat
function tungguDaftarSuara() {
  return new Promise((selesai) => {
    const synth = window.speechSynthesis
    const ada = synth.getVoices()
    if (ada.length) return selesai(ada)
    // Tunggu event "voiceschanged", maksimal 1,5 detik
    const batas = setTimeout(() => selesai(synth.getVoices()), 1500)
    synth.onvoiceschanged = () => {
      clearTimeout(batas)
      selesai(synth.getVoices())
    }
  })
}

// Memilih suara berbahasa Indonesia jika tersedia (misal "Google Bahasa Indonesia" / "Microsoft Gadis")
async function pilihSuaraIndonesia() {
  const daftar = await tungguDaftarSuara()
  return daftar.find((v) => /^id(-|_|$)/i.test(v.lang)) || null
}

// Apakah browser ini bisa membacakan teks?
export function suaraDidukung() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

// Apakah ada suara berbahasa Indonesia di komputer ini? (untuk peringatan di layar)
export async function adaSuaraIndonesia() {
  if (!suaraDidukung()) return false
  return Boolean(await pilihSuaraIndonesia())
}

// Mengumumkan panggilan antrean: ding-dong, lalu kalimat dibacakan
// data = { nomor: '001', nama: 'Siti Nurhaliza', loket: '2' }
export async function umumkanPanggilan(data) {
  await bunyiDingDong()
  if (!suaraDidukung()) return
  const synth = window.speechSynthesis
  // Hentikan pengumuman sebelumnya yang belum selesai agar tidak menumpuk
  synth.cancel()
  const ucapan = new SpeechSynthesisUtterance(kalimatPanggilan(data))
  ucapan.lang = 'id-ID'
  ucapan.rate = 0.9   // sedikit lebih lambat agar jelas
  ucapan.pitch = 1
  ucapan.volume = 1
  const suaraId = await pilihSuaraIndonesia()
  if (suaraId) ucapan.voice = suaraId
  // Tunggu sampai kalimat selesai diucapkan (dipakai layar TV agar panggilan
  // berurutan tidak saling memotong). Batas 15 detik agar tidak macet.
  await new Promise((selesai) => {
    const batas = setTimeout(selesai, 15000)
    ucapan.onend = () => { clearTimeout(batas); selesai() }
    ucapan.onerror = () => { clearTimeout(batas); selesai() }
    synth.speak(ucapan)
  })
}
