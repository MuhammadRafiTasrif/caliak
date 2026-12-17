import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { ambilStatusPerbaikan, aturModePerbaikan } from '../services/perbaikanService'

const JEDA_PERIKSA = 30_000

const PerbaikanContext = createContext(null)

// Status mode perbaikan diperiksa saat aplikasi dibuka, setiap 30 detik, dan
// saat pengguna kembali ke tab ini. Jadi halaman yang sudah terbuka ikut
// berganti tanpa perlu dimuat ulang.
export function PerbaikanProvider({ children }) {
  const [status, setStatus] = useState(null)
  // Naik setiap kali admin mengubah mode. Jawaban pemeriksaan yang berangkat
  // sebelum perubahan itu sudah basi, jadi diabaikan.
  const versi = useRef(0)

  const periksa = useCallback(async () => {
    const versiAwal = versi.current
    let hasil = null
    try {
      hasil = await ambilStatusPerbaikan()
    } catch (err) {
      console.warn('Status perbaikan gagal diperiksa:', err.message)
    }
    if (versiAwal !== versi.current) return
    // Gagal diperiksa: pakai status terakhir. Bila belum pernah berhasil,
    // aplikasi dibuka seperti biasa, supaya gangguan kecil tidak mengunci semua orang.
    setStatus((lama) => hasil ?? lama ?? { aktif: false, diubah_pada: null })
  }, [])

  useEffect(() => {
    periksa()
    const jadwal = setInterval(periksa, JEDA_PERIKSA)
    const saatKembali = () => document.visibilityState === 'visible' && periksa()
    document.addEventListener('visibilitychange', saatKembali)
    return () => {
      clearInterval(jadwal)
      document.removeEventListener('visibilitychange', saatKembali)
    }
  }, [periksa])

  async function aturPerbaikan(aktif) {
    const hasil = await aturModePerbaikan(aktif)
    versi.current++
    setStatus(hasil)
  }

  const nilai = {
    memuat: status === null,
    aktif: status?.aktif === true,
    sejak: status?.diubah_pada ?? null,
    aturPerbaikan,
  }

  return <PerbaikanContext.Provider value={nilai}>{children}</PerbaikanContext.Provider>
}

export function usePerbaikan() {
  const ctx = useContext(PerbaikanContext)
  if (!ctx) throw new Error('usePerbaikan harus dipakai di dalam <PerbaikanProvider>')
  return ctx
}
