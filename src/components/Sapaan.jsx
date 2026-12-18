import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import potongKecil from '../assets/pegawai-tanpa-latar-640.webp'
import potongBesar from '../assets/pegawai-tanpa-latar-1040.webp'
import './sapaan.css'

const SAPAAN = [
  { kata: 'Halo', bahasa: 'bahasa Indonesia' },
  { kata: 'Apo kaba', bahasa: 'bahasa Minang' },
  { kata: 'Hello', bahasa: 'bahasa Inggris' },
  { kata: 'Horas', bahasa: 'bahasa Batak' },
  { kata: 'Konnichiwa', bahasa: 'bahasa Jepang' },
  { kata: 'Sampurasun', bahasa: 'bahasa Sunda' },
  { kata: 'Annyeong', bahasa: 'bahasa Korea' },
  { kata: 'Sugeng rawuh', bahasa: 'bahasa Jawa' },
  { kata: 'Bonjour', bahasa: 'bahasa Prancis' },
  { kata: 'Tabik pun', bahasa: 'bahasa Lampung' },
  { kata: 'Hola', bahasa: 'bahasa Spanyol' },
  { kata: 'Ni hao', bahasa: 'bahasa Mandarin' },
  { kata: 'Marhaban', bahasa: 'bahasa Arab' },
  { kata: 'Ciao', bahasa: 'bahasa Italia' },
  { kata: 'Namaste', bahasa: 'bahasa Hindi' },
  { kata: 'Hallo', bahasa: 'bahasa Jerman' },
]

// Ganti bahasa setiap 3 menit, supaya tidak mengganggu yang sedang bekerja.
const JEDA = 3 * 60 * 1000

// Bahasa berikutnya dipilih acak, tetapi tidak sama dengan yang sedang tampil.
function acakSelain(sekarang) {
  const i = Math.floor(Math.random() * (SAPAAN.length - 1))
  return i >= sekarang ? i + 1 : i
}

// "Muhammad Rafi Tasrif" menjadi "Rafi", "Lisa Putri Khairani SST, M.M." menjadi "Lisa".
const AWALAN = ['muhammad', 'muhamad', 'mohammad', 'mohamad', 'muh', 'moh', 'm']
export function namaPanggilan(nama) {
  const kata = (nama ?? '').split(',')[0].trim().split(/\s+/).filter(Boolean)
  if (kata.length > 1 && AWALAN.includes(kata[0].toLowerCase().replace(/\.$/, ''))) return kata[1]
  return kata[0] ?? ''
}

function inginTanpaGerak() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

export default function Sapaan() {
  const { profile } = useAuth()
  const [urutan, setUrutan] = useState(() => (inginTanpaGerak() ? 0 : Math.floor(Math.random() * SAPAAN.length)))

  useEffect(() => {
    if (inginTanpaGerak()) return
    const id = setInterval(() => setUrutan(acakSelain), JEDA)
    return () => clearInterval(id)
  }, [])

  const nama = namaPanggilan(profile?.nama)
  const s = SAPAAN[urutan]

  return (
    <section data-gelap className="relative mb-6 mt-2 overflow-hidden rounded-2xl latar-merek-datar text-white shadow-sm">
      {/* Pegawai BPS Kabupaten Pasaman sebagai latar di sisi kanan. Gambar memudar
          ke kiri supaya teks sapaan tetap berada di atas gradasi polos. */}
      <img src={potongKecil} srcSet={`${potongKecil} 640w, ${potongBesar} 1040w`}
        sizes="(min-width: 640px) 60vw, 50vw" width="1040" height="752" alt=""
        className="latar-pegawai pointer-events-none absolute inset-y-0 right-0 h-full w-1/2 select-none object-cover object-[center_18%] opacity-25 sm:w-3/5 sm:opacity-35" />
      <div className="relative min-w-0 px-5 py-4 sm:py-6 sm:pl-7">
        <p className="sr-only">Halo, {nama}</p>
        <p className="break-words text-xl font-bold sm:text-2xl lg:text-3xl" aria-hidden="true">
          <span key={urutan} className="sapaan-kata inline-block">{s.kata}</span>, {nama}
        </p>
        <p className="mt-1 text-sm text-white/90">Selamat datang di CALIAK.</p>
        <p className="mt-0.5 hidden text-xs text-white/80 sm:block">Badan Pusat Statistik Kabupaten Pasaman</p>
      </div>
    </section>
  )
}
