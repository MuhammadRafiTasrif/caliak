import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import IlustrasiAntar from './IlustrasiAntar'
import './sapaan.css'

// Bahasa daerah di Sumatera Barat dan sekitarnya didahulukan, lalu bahasa asing.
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
  const [urutan, setUrutan] = useState(0)

  useEffect(() => {
    if (inginTanpaGerak()) return
    const id = setInterval(() => setUrutan((u) => (u + 1) % SAPAAN.length), JEDA)
    return () => clearInterval(id)
  }, [])

  const nama = namaPanggilan(profile?.nama)
  const s = SAPAAN[urutan]

  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="sr-only">Halo, {nama}</p>
        <p className="break-words text-2xl font-bold text-primer-900 sm:text-3xl" aria-hidden="true">
          <span key={urutan} className="sapaan-kata inline-block">{s.kata}</span>, {nama}
        </p>
        <p className="mt-1 text-sm text-slate-600">Selamat datang di CALIAK.</p>
      </div>
      <IlustrasiAntar className="w-full max-w-[17rem] self-center sm:w-72 sm:max-w-none sm:shrink-0" />
    </div>
  )
}
