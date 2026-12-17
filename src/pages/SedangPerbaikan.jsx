import { Link } from 'react-router-dom'
import Brand from '../components/Brand'
import IlustrasiPerbaikan from '../components/IlustrasiPerbaikan'
import TombolTema from '../components/TombolTema'
import { useAuth } from '../context/AuthContext'
import { usePerbaikan } from '../context/PerbaikanContext'
import { formatWaktu } from '../utils/format'

export default function SedangPerbaikan() {
  const { user, logout } = useAuth()
  const { sejak } = usePerbaikan()

  return (
    <div className="flex min-h-dvh flex-col">
      <header data-gelap className="flex items-center justify-between gap-4 latar-merek-datar px-4 py-2 sm:px-6">
        <Brand terang />
        <TombolTema varian="ikon" />
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-8 text-center sm:px-6">
        <IlustrasiPerbaikan className="w-full max-w-[300px] sm:max-w-[400px]" />
        <h1 className="mt-6 text-2xl font-bold text-primer-900 sm:text-3xl">CALIAK sedang diperbaiki</h1>
        <p className="mt-3 max-w-md text-balance text-sm text-slate-600 sm:text-base">
          Aplikasi belum bisa dibuka untuk sementara. Data barang dan permintaan Anda tetap tersimpan. Biarkan
          halaman ini terbuka, aplikasi akan muncul kembali setelah perbaikan selesai.
        </p>
        {sejak && <p className="mt-3 text-sm text-slate-600">Perbaikan dimulai {formatWaktu(sejak)} WIB.</p>}
      </main>

      <footer className="flex justify-center px-4 pb-6">
        {user ? (
          <button type="button" onClick={logout} className="btn text-slate-600 hover:bg-slate-100">
            Keluar dari akun
          </button>
        ) : (
          <Link to="/login?admin" className="btn text-slate-600 hover:bg-slate-100">
            Masuk sebagai admin
          </Link>
        )}
      </footer>
    </div>
  )
}
