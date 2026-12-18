import { useState } from 'react'
import toast from 'react-hot-toast'
import { KeyRound, Loader2, Save } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../context/AuthContext'
import { pesanError } from '../lib/supabaseClient'
import { gantiKataSandi, ubahProfilSaya } from '../services/userService'

export default function ProfilSaya() {
  return (
    <>
      <PageHeader judul="Profil Saya" keterangan="Ubah nama, unit kerja, dan kata sandi akun Anda." />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <DataDiri />
        <KataSandi />
      </div>
    </>
  )
}

function DataDiri() {
  const { user, profile, isAdmin, segarkanProfil } = useAuth()
  const [nama, setNama] = useState(profile?.nama ?? '')
  const [unitKerja, setUnitKerja] = useState(profile?.unit_kerja ?? '')
  const [galat, setGalat] = useState({})
  const [menyimpan, setMenyimpan] = useState(false)

  const berubah = nama.trim() !== (profile?.nama ?? '') || unitKerja.trim() !== (profile?.unit_kerja ?? '')

  async function simpan(e) {
    e.preventDefault()
    const g = {}
    if (nama.trim().length < 3) g.nama = 'Nama lengkap minimal 3 huruf.'
    if (!unitKerja.trim()) g.unitKerja = 'Unit kerja wajib diisi.'
    setGalat(g)
    if (Object.keys(g).length > 0) return

    setMenyimpan(true)
    try {
      await ubahProfilSaya({ nama: nama.trim(), unitKerja: unitKerja.trim() })
      toast.success('Profil tersimpan.')
      // Tersimpan walau tampilan nama di menu gagal diperbarui.
      segarkanProfil().catch(() => {})
    } catch (err) {
      toast.error(pesanError(err), { duration: 8000 })
    } finally {
      setMenyimpan(false)
    }
  }

  return (
    <form onSubmit={simpan} className="kartu space-y-4 p-5" noValidate>
      <h2 className="text-base font-semibold text-slate-900">Data diri</h2>

      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate-600">NIP</dt>
          <dd className="mt-0.5 font-mono text-slate-900">{profile?.nip || '-'}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-slate-600">Email</dt>
          <dd className="mt-0.5 break-all text-slate-900">{user?.email}</dd>
        </div>
      </dl>
      <p className="text-sm text-slate-600">
        {isAdmin ? 'NIP diubah lewat Kelola Pengguna.' : 'NIP dan email hanya bisa diubah Admin.'}
      </p>

      <div>
        <label htmlFor="nama" className="label">Nama lengkap</label>
        <input id="nama" autoComplete="name" value={nama} onChange={(e) => setNama(e.target.value)} maxLength={120}
          className={`input ${galat.nama ? 'input-error' : ''}`} />
        {galat.nama && <p className="teks-error">{galat.nama}</p>}
      </div>

      <div>
        <label htmlFor="unitKerja" className="label">Unit kerja</label>
        <input id="unitKerja" value={unitKerja} onChange={(e) => setUnitKerja(e.target.value)} maxLength={120}
          className={`input ${galat.unitKerja ? 'input-error' : ''}`} placeholder="Contoh: Subbagian Umum" />
        {galat.unitKerja && <p className="teks-error">{galat.unitKerja}</p>}
      </div>

      <button type="submit" className="btn-primer w-full sm:w-auto" disabled={menyimpan || !berubah}>
        {menyimpan ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
        Simpan perubahan
      </button>
    </form>
  )
}

const SANDI_KOSONG = { lama: '', baru: '', ulangi: '' }

function KataSandi() {
  const { user } = useAuth()
  const [isi, setIsi] = useState(SANDI_KOSONG)
  const [galat, setGalat] = useState({})
  const [menyimpan, setMenyimpan] = useState(false)

  const ubah = (kunci) => (e) => setIsi({ ...isi, [kunci]: e.target.value })

  async function simpan(e) {
    e.preventDefault()
    const g = {}
    if (!isi.lama) g.lama = 'Isi kata sandi yang sekarang.'
    if (isi.baru.length < 8) g.baru = 'Kata sandi baru minimal 8 karakter.'
    else if (isi.baru === isi.lama) g.baru = 'Kata sandi baru harus berbeda dari yang lama.'
    if (isi.ulangi !== isi.baru) g.ulangi = 'Kata sandi tidak sama.'
    setGalat(g)
    if (Object.keys(g).length > 0) return

    setMenyimpan(true)
    try {
      await gantiKataSandi({ email: user.email, sandiLama: isi.lama, sandiBaru: isi.baru })
      setIsi(SANDI_KOSONG)
      toast.success('Kata sandi diganti. Pakai kata sandi baru saat masuk berikutnya.')
    } catch (err) {
      if (err.message === 'Kata sandi lama salah.') setGalat({ lama: err.message })
      else toast.error(pesanError(err), { duration: 8000 })
    } finally {
      setMenyimpan(false)
    }
  }

  return (
    <form onSubmit={simpan} className="kartu space-y-4 p-5" noValidate>
      <h2 className="text-base font-semibold text-slate-900">Ganti kata sandi</h2>

      <div>
        <label htmlFor="sandiLama" className="label">Kata sandi sekarang</label>
        <input id="sandiLama" type="password" autoComplete="current-password" value={isi.lama} onChange={ubah('lama')}
          className={`input ${galat.lama ? 'input-error' : ''}`} />
        {galat.lama && <p className="teks-error">{galat.lama}</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="sandiBaru" className="label">Kata sandi baru</label>
          <input id="sandiBaru" type="password" autoComplete="new-password" value={isi.baru} onChange={ubah('baru')}
            className={`input ${galat.baru ? 'input-error' : ''}`} />
          {galat.baru && <p className="teks-error">{galat.baru}</p>}
        </div>
        <div>
          <label htmlFor="sandiUlangi" className="label">Ulangi kata sandi baru</label>
          <input id="sandiUlangi" type="password" autoComplete="new-password" value={isi.ulangi} onChange={ubah('ulangi')}
            className={`input ${galat.ulangi ? 'input-error' : ''}`} />
          {galat.ulangi && <p className="teks-error">{galat.ulangi}</p>}
        </div>
      </div>

      <button type="submit" className="btn-primer w-full sm:w-auto" disabled={menyimpan}>
        {menyimpan ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <KeyRound className="h-4 w-4" aria-hidden="true" />}
        Ganti kata sandi
      </button>
    </form>
  )
}
