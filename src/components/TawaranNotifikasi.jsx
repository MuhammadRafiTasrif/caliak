import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Bell, Loader2 } from 'lucide-react'
import Modal from './Modal'
import { useAuth } from '../context/AuthContext'
import { pesanError } from '../lib/supabaseClient'
import { aktifkanNotifikasi, keadaanNotifikasi } from '../services/notifikasiService'

// Login.jsx memasang tanda ini saat pengguna menekan Masuk. Jendela ini muncul
// sekali setelah login bila notifikasi di perangkat ini belum aktif.
export const TANDA_TAWARAN = 'caliak-tawar-notifikasi'

// Izin diminta lewat tombol, bukan otomatis saat halaman dibuka: Chrome
// menyembunyikan permintaan izin yang muncul tanpa diminta pengguna.
export default function TawaranNotifikasi() {
  const { isAdmin } = useAuth()
  const [keadaan, setKeadaan] = useState(null)
  const [proses, setProses] = useState(false)

  useEffect(() => {
    if (sessionStorage.getItem(TANDA_TAWARAN) !== '1') return
    sessionStorage.removeItem(TANDA_TAWARAN)
    keadaanNotifikasi()
      .then((k) => ['mati', 'perlu-izin', 'iphone-perlu-pasang'].includes(k) && setKeadaan(k))
      .catch(() => {})
  }, [])

  const tutup = () => setKeadaan(null)

  async function izinkan() {
    setProses(true)
    try {
      await aktifkanNotifikasi()
      toast.success('Notifikasi aktif di perangkat ini.')
      tutup()
    } catch (err) {
      if (err.message === 'diblokir' || err.message === 'perlu-izin') setKeadaan('gagal-izin')
      else toast.error(pesanError(err), { duration: 8000 })
    } finally {
      setProses(false)
    }
  }

  return (
    <Modal
      terbuka={keadaan !== null}
      onTutup={tutup}
      terkunci={proses}
      judul="Izinkan notifikasi CALIAK"
      keterangan={
        isAdmin
          ? 'Supaya Anda langsung tahu saat ada permintaan atau usulan pengadaan baru.'
          : 'Supaya Anda langsung tahu saat permintaan atau usulan Anda disetujui atau ditolak.'
      }
    >
      <div className="space-y-4 text-sm text-slate-700">
        {keadaan === 'iphone-perlu-pasang' ? (
          <p>
            Di iPhone, pasang CALIAK di Layar Utama dulu: buka di Safari, ketuk tombol Bagikan, pilih Tambahkan ke Layar Utama,
            lalu buka CALIAK dari ikon itu dan masuk lagi.
          </p>
        ) : keadaan === 'gagal-izin' ? (
          <div>
            <p>Chrome belum mengizinkan notifikasi. Petunjuk mengizinkannya ada di Profil, bagian Notifikasi di HP.</p>
            <Link to="/profil" onClick={tutup} className="mt-1 inline-flex min-h-11 items-center font-semibold text-primer-700 underline">
              Buka petunjuk di Profil
            </Link>
          </div>
        ) : (
          <p>Tekan Izinkan notifikasi, lalu pilih Izinkan saat Chrome bertanya.</p>
        )}

        <p className="rounded-lg bg-amber-50 p-3 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          Bila Chrome menandai notifikasi CALIAK sebagai spam, tekan <strong>Lihat</strong> supaya notifikasi berikutnya tetap muncul.
        </p>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-sekunder" onClick={tutup} disabled={proses}>
            {keadaan === 'mati' || keadaan === 'perlu-izin' ? 'Nanti saja' : 'Tutup'}
          </button>
          {(keadaan === 'mati' || keadaan === 'perlu-izin') && (
            <button type="button" className="btn-primer" onClick={izinkan} disabled={proses}>
              {proses ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Bell className="h-4 w-4" aria-hidden="true" />}
              Izinkan notifikasi
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}
