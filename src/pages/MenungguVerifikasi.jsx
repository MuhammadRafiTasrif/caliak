import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Clock, RefreshCw, UserX } from 'lucide-react'
import { halamanAwal, useAuth } from '../context/AuthContext'
import AuthShell from '../components/AuthShell'
import Loading from '../components/Loading'

export default function MenungguVerifikasi() {
  const { user, profile, role, isVerified, loading, errorProfil, logout, muatUlangProfil } = useAuth()
  const [memeriksa, setMemeriksa] = useState(false)

  if (loading && !memeriksa) return <Loading layarPenuh />
  if (!user) return <Navigate to="/login" replace />
  if (isVerified) return <Navigate to={halamanAwal(role)} replace />

  async function periksaLagi() {
    setMemeriksa(true)
    await muatUlangProfil()
    setMemeriksa(false)
  }

  const ditolak = Boolean(profile?.ditolak_pada)

  return (
    <AuthShell judul={ditolak ? 'Pendaftaran ditolak' : 'Akun menunggu verifikasi'}>
      {errorProfil ? (
        <p className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2.5 text-sm text-red-700 dark:text-red-400">{errorProfil}</p>
      ) : (
        <div className="kartu p-5">
          {ditolak ? (
            <div className="flex gap-3">
              <UserX className="h-6 w-6 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
              <div className="text-sm text-slate-600">
                <p>Admin menolak pendaftaran akun ini, jadi akun belum bisa dipakai.</p>
                <p className="mt-3 font-medium text-slate-800">Alasan</p>
                <p className="mt-0.5 whitespace-pre-line text-slate-700">{profile.alasan_ditolak}</p>
                <p className="mt-3">Bila datanya keliru, hubungi admin BMN. Admin bisa memulihkan pendaftaran Anda.</p>
              </div>
            </div>
          ) : (
            <div className="flex gap-3">
              <Clock className="h-6 w-6 shrink-0 text-amber-500" aria-hidden="true" />
              <p className="text-sm text-slate-600">
                Pendaftaran Anda sudah diterima. Admin perlu memverifikasi akun ini sebelum Anda bisa melihat katalog dan
                mengajukan permintaan barang.
              </p>
            </div>
          )}
          <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-slate-100 pt-4 text-sm">
            <dt className="text-slate-600">Nama</dt>
            <dd className="font-medium text-slate-800">{profile?.nama}</dd>
            <dt className="text-slate-600">NIP</dt>
            <dd className="font-medium text-slate-800">{profile?.nip || '-'}</dd>
            <dt className="text-slate-600">Unit kerja</dt>
            <dd className="font-medium text-slate-800">{profile?.unit_kerja || '-'}</dd>
          </dl>
        </div>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <button type="button" onClick={periksaLagi} className="btn-primer" disabled={memeriksa}>
          <RefreshCw className={`h-4 w-4 ${memeriksa ? 'animate-spin' : ''}`} aria-hidden="true" />
          Periksa status
        </button>
        <button type="button" onClick={logout} className="btn-sekunder">Keluar</button>
      </div>
    </AuthShell>
  )
}
