import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Bell, BellOff, KeyRound, Loader2, Save, Send } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../context/AuthContext'
import { pesanError } from '../lib/supabaseClient'
import { aktifkanNotifikasi, keadaanNotifikasi, kirimNotifikasiUji, matikanNotifikasi } from '../services/notifikasiService'
import { gantiKataSandi, ubahProfilSaya } from '../services/userService'

export default function ProfilSaya() {
  return (
    <>
      <PageHeader judul="Profil Saya" keterangan="Ubah nama, unit kerja, kata sandi, dan notifikasi akun Anda." />
      <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
        <DataDiri />
        <KataSandi />
        <Notifikasi />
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

// Notifikasi web berlaku per perangkat: setiap HP atau komputer diaktifkan sendiri.
function Notifikasi() {
  const { isAdmin } = useAuth()
  const [keadaan, setKeadaan] = useState('memuat')
  const [proses, setProses] = useState(false)

  useEffect(() => {
    let batal = false
    keadaanNotifikasi()
      .then((k) => !batal && setKeadaan(k))
      .catch((err) => {
        console.warn('Keadaan notifikasi tidak terbaca:', err.message)
        if (!batal) setKeadaan('mati')
      })
    return () => {
      batal = true
    }
  }, [])

  async function aktifkan() {
    setProses(true)
    try {
      await aktifkanNotifikasi()
      setKeadaan('aktif')
      toast.success('Notifikasi aktif di perangkat ini.')
    } catch (err) {
      if (err.message === 'diblokir' || err.message === 'perlu-izin') setKeadaan(err.message)
      else toast.error(pesanError(err), { duration: 8000 })
    } finally {
      setProses(false)
    }
  }

  async function kirimUji() {
    setProses(true)
    try {
      const jumlah = await kirimNotifikasiUji()
      if (jumlah > 0) toast.success(`Notifikasi uji dikirim ke ${jumlah} perangkat Anda. Biasanya muncul dalam beberapa detik.`, { duration: 6000 })
      else toast.error('Belum ada perangkat Anda yang terdaftar. Tekan Matikan, lalu Aktifkan lagi.', { duration: 8000 })
    } catch (err) {
      toast.error(pesanError(err), { duration: 8000 })
    } finally {
      setProses(false)
    }
  }

  async function matikan() {
    setProses(true)
    try {
      await matikanNotifikasi()
      setKeadaan('mati')
      toast.success('Notifikasi dimatikan di perangkat ini.')
    } catch (err) {
      toast.error(pesanError(err), { duration: 8000 })
    } finally {
      setProses(false)
    }
  }

  return (
    <section className="kartu space-y-3 p-5" aria-labelledby="judul-notifikasi">
      <h2 id="judul-notifikasi" className="text-base font-semibold text-slate-900">Notifikasi di HP</h2>
      <p className="text-sm text-slate-600">
        {isAdmin
          ? 'CALIAK mengabari perangkat ini saat ada permintaan atau usulan pengadaan baru.'
          : 'CALIAK mengabari perangkat ini saat status permintaan atau usulan Anda berubah, misalnya disetujui atau ditolak.'}{' '}
        Aktifkan di setiap HP atau komputer yang Anda pakai.
      </p>

      {keadaan === 'memuat' && (
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Memeriksa perangkat ini...
        </p>
      )}

      {keadaan === 'aktif' && (
        <>
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <Bell className="h-4 w-4" aria-hidden="true" /> Notifikasi aktif di perangkat ini.
          </p>
          <p className="text-sm text-slate-600">
            Bila Chrome menandai notifikasi CALIAK sebagai spam, tekan <strong>Lihat</strong> supaya notifikasi berikutnya tetap muncul.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" className="btn-sekunder" onClick={kirimUji} disabled={proses}>
              {proses ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              Kirim notifikasi uji
            </button>
            <button type="button" className="btn-sekunder" onClick={matikan} disabled={proses}>
              <BellOff className="h-4 w-4" aria-hidden="true" />
              Matikan notifikasi
            </button>
          </div>
        </>
      )}

      {keadaan === 'perlu-izin' && (
        <div className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">
          <p>Chrome belum mendapat jawaban Izinkan. Coba langkah ini:</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Tekan Aktifkan notifikasi lagi. Bila muncul pertanyaan izin, pilih Izinkan. Di sebagian HP pertanyaannya muncul kecil di bawah layar atau berupa ikon lonceng di samping alamat web.</li>
            <li>Bila tidak muncul apa pun, ketuk ikon di sebelah kiri alamat web, buka Izin atau Setelan situs, lalu ubah Notifikasi menjadi Izinkan.</li>
            <li>Masih belum bisa? Di Setelan HP, buka Aplikasi, Chrome, Notifikasi, lalu nyalakan.</li>
          </ol>
        </div>
      )}

      {(keadaan === 'mati' || keadaan === 'perlu-izin') && (
        <button type="button" className="btn-primer w-full sm:w-auto" onClick={aktifkan} disabled={proses}>
          {proses ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Bell className="h-4 w-4" aria-hidden="true" />}
          Aktifkan notifikasi
        </button>
      )}

      {keadaan === 'diblokir' && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          Browser ini memblokir notifikasi dari CALIAK. Buka pengaturan situs (ikon di sebelah kiri alamat web), izinkan
          Notifikasi, lalu muat ulang halaman ini.
        </p>
      )}

      {keadaan === 'iphone-perlu-pasang' && (
        <div className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">
          <p>Di iPhone dan iPad, notifikasi hanya bisa diaktifkan dari CALIAK yang dipasang di Layar Utama (iOS 16.4 atau lebih baru):</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Buka CALIAK di Safari.</li>
            <li>Ketuk tombol Bagikan, lalu pilih Tambahkan ke Layar Utama.</li>
            <li>Buka CALIAK dari ikon di Layar Utama, masuk, lalu kembali ke halaman Profil ini.</li>
          </ol>
        </div>
      )}

      {keadaan === 'tidak-didukung' && (
        <p className="text-sm text-slate-700">Browser ini tidak bisa menerima notifikasi web. Di Android, buka CALIAK dengan Chrome.</p>
      )}

      {keadaan === 'belum-diatur' && (
        <p className="text-sm text-slate-700">
          {isAdmin
            ? 'Notifikasi belum bisa dipakai: isi VITE_VAPID_PUBLIC_KEY di Environment Variables Vercel, lalu deploy ulang.'
            : 'Notifikasi belum bisa dipakai karena pengaturannya belum lengkap. Hubungi admin CALIAK.'}
        </p>
      )}
    </section>
  )
}
