// ========================================
// FILE: components/BannerHalaman.jsx
// DESKRIPSI: Banner judul halaman berwarna BIRU bergradasi, senada dengan banner di Dashboard
// Petugas Pelayanan (permintaan 15 Desember 2026: tampilan lebih profesional & enak dilihat).
// Dipakai di halaman Profil Saya (semua peran: pengunjung, petugas pendaftaran, petugas pelayanan, pemantau).
// Isi banner:
//   kiri  : kotak ikon putih transparan + label kecil (huruf kapital) + judul besar + keterangan
//   kanan : tombol aksi (opsional), misalnya "Edit Profil"
// ========================================

// Props:
// - ikon      : komponen ikon lucide-react
// - label     : tulisan kecil berhuruf kapital di atas judul (misal "PROFIL SAYA")
// - judul     : teks judul besar (misal nama pengguna)
// - keterangan: kalimat penjelasan singkat (boleh kosong)
// - lencana   : elemen kecil di samping judul (misal nama peran), boleh kosong
// - aksi      : elemen di sisi kanan (misal tombol), boleh kosong
export default function BannerHalaman({ ikon: Ikon, label, judul, keterangan, lencana, aksi }) {
  return (
    <div className="grain relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0d5bc4] to-[#3d8fe6] text-white shadow-md">
      {/* Hiasan gelombang samar di bagian bawah (sama seperti banner petugas) */}
      <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-14 w-full" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 45 C 150 10, 300 60, 450 30 C 520 15, 570 25, 600 20 L 600 60 L 0 60 Z" fill="#ffffff" opacity="0.10" />
      </svg>
      {/* Lingkaran samar di kanan atas sebagai hiasan */}
      <span className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10" aria-hidden="true" />

      <div className="relative flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:px-8 sm:py-6">
        {/* Kotak ikon (disembunyikan di HP agar banner tidak terlalu tinggi) */}
        {Ikon && (
          <div className="hidden h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/30 sm:flex">
            <Ikon className="h-7 w-7" strokeWidth={2} />
          </div>
        )}
        {/* Label, judul, keterangan */}
        <div className="min-w-0 flex-1">
          {label && <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-blue-100">{label}</div>}
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <h1 className="truncate text-xl font-extrabold leading-tight sm:text-2xl">{judul}</h1>
            {lencana}
          </div>
          {keterangan && <p className="mt-1 text-sm text-blue-50">{keterangan}</p>}
        </div>
        {/* Tombol di kanan */}
        {aksi && <div className="flex shrink-0 flex-wrap items-center gap-2">{aksi}</div>}
      </div>
    </div>
  )
}
