import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { TANDA_SESI_BERAKHIR, halamanAwal, useAuth } from '../context/AuthContext'
import { pesanError } from '../lib/supabaseClient'
import AuthShell from '../components/AuthShell'
import { TANDA_TAWARAN } from '../components/TawaranNotifikasi'
import Loading from '../components/Loading'

export default function Login() {
  const { user, role, isVerified, loading, login } = useAuth()
  const lokasi = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mengirim, setMengirim] = useState(false)
  const [error, setError] = useState('')
  const [sesiBerakhir] = useState(() => sessionStorage.getItem(TANDA_SESI_BERAKHIR) === '1')

  // Sudah login: arahkan ke halaman yang sesuai.
  if (loading) return <Loading layarPenuh />
  if (user) {
    if (!isVerified) return <Navigate to="/menunggu-verifikasi" replace />
    return <Navigate to={lokasi.state?.dari || halamanAwal(role)} replace />
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMengirim(true)
    sessionStorage.removeItem(TANDA_SESI_BERAKHIR)
    // Setelah masuk, Layout menawarkan untuk mengizinkan notifikasi.
    sessionStorage.setItem(TANDA_TAWARAN, '1')
    try {
      await login(email.trim(), password)
      // Pengalihan terjadi otomatis lewat pengecekan `user` di atas.
    } catch (err) {
      setError(pesanError(err))
    } finally {
      setMengirim(false)
    }
  }

  return (
    <AuthShell judul="Masuk" keterangan="Gunakan email dan kata sandi yang Anda daftarkan.">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {sesiBerakhir && !error && (
          <p className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-3 py-2.5 text-sm text-amber-900 dark:text-amber-200" role="status">
            Sesi Anda sudah berakhir. Silakan masuk lagi untuk melanjutkan.
          </p>
        )}
        {error && (
          <p className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2.5 text-sm text-red-700 dark:text-red-400" role="alert">
            {error}
          </p>
        )}

        <div>
          <label htmlFor="email" className="label">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@instansi.go.id"
            required
          />
        </div>

        <div>
          <label htmlFor="password" className="label">Kata sandi</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button type="submit" className="btn-primer w-full" disabled={mengirim || !email || !password}>
          {mengirim && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {mengirim ? 'Memproses...' : 'Masuk'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Belum punya akun?{' '}
        <Link to="/daftar" className="font-semibold text-primer-700 hover:underline">
          Daftar di sini
        </Link>
      </p>
    </AuthShell>
  )
}
