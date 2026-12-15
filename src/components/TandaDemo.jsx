// ========================================
// FILE: components/TandaDemo.jsx
// DESKRIPSI: Label kecil "VERSI DEMO" di pojok kiri bawah layar.
// Hanya muncul di website DEMO (seminar / sidang KP), yaitu bila pengaturan Vercel
// VITE_MODE_DEMO bernilai "true". Website asli Dinas Sosial tidak memakai pengaturan ini,
// jadi label TIDAK pernah muncul di sana.
// Tujuannya supaya website demo (data contoh) tidak tertukar dengan website asli.
// ========================================

// Ikon label
import { FlaskConical } from 'lucide-react'

// true bila website ini adalah versi demo
export const MODE_DEMO = import.meta.env.VITE_MODE_DEMO === 'true'

export default function TandaDemo() {
  // Website asli: tidak menampilkan apa pun
  if (!MODE_DEMO) return null
  return (
    <div
      className="pointer-events-none fixed bottom-3 left-3 z-[9999] inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1.5 text-xs font-extrabold text-amber-950 shadow-lg ring-2 ring-white"
      title="Website demo berisi data contoh, bukan data asli Dinas Sosial"
    >
      <FlaskConical size={14} /> VERSI DEMO · data contoh
    </div>
  )
}
