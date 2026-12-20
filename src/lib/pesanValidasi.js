// ========================================
// FILE: lib/pesanValidasi.js
// DESKRIPSI: Mengganti pesan peringatan bawaan browser pada formulir
// (misal "Please fill out this field." yang berbahasa Inggris) menjadi
// pesan berbahasa Indonesia, untuk SEMUA formulir di aplikasi sekaligus.
// Dipasang sekali di main.jsx dengan memanggil pasangPesanValidasi().
// Cara kerja: saat browser menolak isian (event "invalid"), pesan diganti
// lewat setCustomValidity(). Saat pengguna mengetik/memilih lagi, pesan dihapus.
// ========================================

// Mengambil nama kolom dari label terdekat, misal "Nama Lengkap *" -> "Nama Lengkap"
function namaKolom(el) {
  // Label yang terhubung langsung (memakai atribut htmlFor/id)
  let teks = el.labels && el.labels[0] ? el.labels[0].textContent : ''
  // Jika tidak ada, cari elemen <label> pada pembungkus terdekat (naik maksimal 4 tingkat)
  let induk = el.parentElement
  for (let i = 0; !teks && induk && i < 4; i++) {
    const label = induk.querySelector('label')
    if (label && !label.contains(el)) teks = label.textContent
    induk = induk.parentElement
  }
  // Buang tanda bintang dan keterangan "(opsional)"
  return teks.replace(/\*/g, '').replace(/\(opsional\)/gi, '').trim()
}

// Menyusun pesan berbahasa Indonesia sesuai jenis kesalahan isian
function pesanIndonesia(el) {
  const v = el.validity
  const nama = namaKolom(el)
  // Kotak centang wajib (misal persetujuan syarat dan ketentuan)
  if (v.valueMissing && el.type === 'checkbox') return 'Centang kotak ini untuk melanjutkan.'
  // Pilihan (dropdown) wajib belum dipilih
  if (v.valueMissing && el.tagName === 'SELECT') return nama ? `${nama} wajib dipilih.` : 'Silakan pilih salah satu.'
  // Kolom wajib masih kosong
  if (v.valueMissing) return nama ? `${nama} wajib diisi.` : 'Kolom ini wajib diisi.'
  // Format email salah
  if (v.typeMismatch && el.type === 'email') return 'Format email belum benar. Contoh: nama@email.com'
  // Format lain (misal alamat web) salah
  if (v.typeMismatch) return nama ? `Format ${nama} belum benar.` : 'Format isian belum benar.'
  // Terlalu pendek / terlalu panjang
  if (v.tooShort) return `${nama || 'Isian'} minimal ${el.minLength} karakter (sekarang ${el.value.length}).`
  if (v.tooLong) return `${nama || 'Isian'} maksimal ${el.maxLength} karakter.`
  // Tidak sesuai pola yang ditentukan (atribut pattern)
  if (v.patternMismatch) return el.title || (nama ? `Format ${nama} belum sesuai.` : 'Format isian belum sesuai.')
  // Angka di luar batas
  if (v.rangeUnderflow) return `Nilai minimal ${el.min}.`
  if (v.rangeOverflow) return `Nilai maksimal ${el.max}.`
  // Kesalahan lain: biarkan pesan bawaan
  return ''
}

// Memasang pengganti pesan untuk seluruh halaman (cukup dipanggil sekali)
export function pasangPesanValidasi() {
  // Saat isian ditolak browser: hapus pesan lama, lalu pasang pesan berbahasa Indonesia
  document.addEventListener(
    'invalid',
    (e) => {
      const el = e.target
      if (!el || typeof el.setCustomValidity !== 'function') return
      el.setCustomValidity('')
      const pesan = pesanIndonesia(el)
      if (pesan) el.setCustomValidity(pesan)
    },
    true // tahap "capture" karena event invalid tidak merambat ke atas
  )

  // Saat pengguna mengetik atau memilih lagi: hapus pesan agar isian diperiksa ulang
  const hapusPesan = (e) => {
    const el = e.target
    if (el && typeof el.setCustomValidity === 'function') el.setCustomValidity('')
  }
  document.addEventListener('input', hapusPesan, true)
  document.addEventListener('change', hapusPesan, true)
}
