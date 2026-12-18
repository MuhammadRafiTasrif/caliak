import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import Modal from './Modal'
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
    // Kartu sapaan: pegawai berdiri di tepi bawah kartu dan kepala baris
    // belakang menyembul keluar dari tepi atas (di layar lebar).
    <section data-gelap className="relative mb-6 mt-2 rounded-2xl latar-merek-datar text-white shadow-sm sm:mt-8">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
        <div className="absolute -left-12 -top-16 h-48 w-48 rounded-full bg-white/10" />
        <div className="absolute -bottom-20 left-1/3 h-40 w-40 rounded-full bg-white/10" />
      </div>
      <div className="relative flex flex-col sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 px-5 pt-4 sm:self-center sm:py-5 sm:pl-7 sm:pr-4">
          <p className="sr-only">Halo, {nama}</p>
          <p className="break-words text-xl font-bold sm:text-2xl lg:text-3xl" aria-hidden="true">
            <span key={urutan} className="sapaan-kata inline-block">{s.kata}</span>, {nama}
          </p>
          <p className="mt-1 text-sm text-white/90">Selamat datang di CALIAK.</p>
          <p className="mt-0.5 hidden text-xs text-white/80 sm:block">Badan Pusat Statistik Kabupaten Pasaman</p>
        </div>
        <FotoPegawai />
      </div>
    </section>
  )
}

// Gambar dibuka lebih besar saat diketuk, karena wajah di kartu sulit dikenali.
function FotoPegawai() {
  const [buka, setBuka] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setBuka(true)} aria-label="Lihat foto pegawai BPS Kabupaten Pasaman"
        className="group -mt-1 w-52 self-center rounded-b-2xl sm:-mt-8 sm:mr-6 sm:w-56 sm:shrink-0 sm:self-end lg:-mt-12 lg:w-72">
        <img src={potongKecil} srcSet={`${potongKecil} 640w, ${potongBesar} 1040w`}
          sizes="(min-width: 1024px) 18rem, (min-width: 640px) 14rem, 13rem" width="1040" height="752" alt=""
          className="block h-auto w-full drop-shadow-[0_-4px_10px_rgba(0,0,0,0.18)] transition-transform duration-300 motion-safe:group-hover:-translate-y-1" />
      </button>
      <Modal terbuka={buka} onTutup={() => setBuka(false)} judul="Pegawai BPS Kabupaten Pasaman" lebar="max-w-4xl">
        <div className="rounded-lg latar-merek-datar px-4 pt-4">
          <img src={potongBesar} width="1040" height="752" alt="Ilustrasi pegawai BPS Kabupaten Pasaman"
            className="mx-auto h-auto w-full max-w-2xl" />
        </div>
      </Modal>
    </>
  )
}
