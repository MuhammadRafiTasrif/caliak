import { useState } from 'react'
import toast from 'react-hot-toast'
import { Wrench } from 'lucide-react'
import { usePerbaikan } from '../context/PerbaikanContext'
import { pesanError } from '../lib/supabaseClient'
import { formatWaktu } from '../utils/format'
import ConfirmModal from './ConfirmModal'

export function KonfirmasiPerbaikan({ terbuka, onTutup }) {
  const { aktif, aturPerbaikan } = usePerbaikan()
  const [memproses, setMemproses] = useState(false)

  async function ubah() {
    setMemproses(true)
    try {
      await aturPerbaikan(!aktif)
      toast.success(aktif ? 'Mode perbaikan dimatikan.' : 'Mode perbaikan dinyalakan.')
      onTutup()
    } catch (err) {
      toast.error(pesanError(err))
    } finally {
      setMemproses(false)
    }
  }

  return (
    <ConfirmModal
      terbuka={terbuka}
      judul={aktif ? 'Matikan mode perbaikan?' : 'Nyalakan mode perbaikan?'}
      pesan={
        aktif
          ? 'Semua pengguna bisa memakai aplikasi lagi.'
          : 'Semua orang selain admin hanya akan melihat halaman perbaikan, sekitar 30 detik setelah dinyalakan. Formulir permintaan yang sedang mereka isi akan hilang. Data yang sudah tersimpan tidak berubah.'
      }
      labelKonfirmasi={aktif ? 'Ya, matikan' : 'Ya, nyalakan'}
      memproses={memproses}
      onKonfirmasi={ubah}
      onBatal={onTutup}
    />
  )
}

// Pengingat di setiap halaman admin, supaya mode perbaikan tidak lupa dimatikan.
export function PitaPerbaikan({ onMatikan }) {
  const { aktif, sejak } = usePerbaikan()
  if (!aktif) return null
  return (
    <div className="mb-6 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex gap-3">
        <Wrench className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          <strong className="font-semibold">Mode perbaikan aktif</strong> sejak {formatWaktu(sejak)}. Pengguna lain
          hanya melihat halaman perbaikan.
        </span>
      </p>
      <button type="button" onClick={onMatikan} className="btn-sekunder shrink-0">
        Matikan
      </button>
    </div>
  )
}
