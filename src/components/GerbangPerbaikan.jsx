import { useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { usePerbaikan } from '../context/PerbaikanContext'
import SedangPerbaikan from '../pages/SedangPerbaikan'
import Loading from './Loading'

// Selama mode perbaikan aktif, hanya admin yang bisa melihat isi aplikasi.
// Alamat halaman tidak diubah, jadi setelah perbaikan selesai pengguna
// kembali ke halaman yang tadi dibuka.
export default function GerbangPerbaikan({ children }) {
  const { user, isAdmin, isVerified, loading } = useAuth()
  const { memuat, aktif } = usePerbaikan()
  const { pathname, search } = useLocation()

  if (memuat) return <Loading layarPenuh teks="Membuka aplikasi..." />
  if (!aktif || (isAdmin && isVerified)) return children
  if (loading) return <Loading layarPenuh />

  // Jalan masuk admin. Tanpa ini, admin yang sudah keluar tidak bisa masuk
  // lagi untuk mematikan mode perbaikan.
  const masukAdmin = pathname === '/login' && new URLSearchParams(search).has('admin')
  if (!user && masukAdmin) return children

  return <SedangPerbaikan />
}
