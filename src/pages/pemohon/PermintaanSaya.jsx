import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { AlertTriangle, ClipboardList, Loader2, PackageCheck, PackagePlus, PlusCircle } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import EmptyState from '../../components/EmptyState'
import Loading from '../../components/Loading'
import Modal from '../../components/Modal'
import ConfirmModal from '../../components/ConfirmModal'
import StatusBadge, { LABEL_USULAN } from '../../components/StatusBadge'
import RiwayatStatus from '../../components/permintaan/RiwayatStatus'
import { KepalaPermintaan, RincianBarang, ringkasBarang } from '../../components/permintaan/InfoPermintaan'
import { KepalaUsulan } from '../../components/usulan/InfoUsulan'
import { useAuth } from '../../context/AuthContext'
import { usePermintaan } from '../../context/PermintaanContext'
import { pesanError } from '../../lib/supabaseClient'
import { ambilPermintaanSaya, batalkanPermintaan, tandaiDiterima, tandaiPermintaanDilihat } from '../../services/requestService'
import { ambilRiwayatUsulan, ambilUsulanSaya, batalkanUsulan } from '../../services/usulanService'
import { formatAngka, formatTanggal } from '../../utils/format'

const UKURAN = 20

const TAB = [
  { kunci: 'permintaan', label: 'Permintaan barang' },
  { kunci: 'usulan', label: 'Usulan pengadaan' },
]

// Dua daftar dimuat bersamaan supaya penanda "status baru" di keduanya terbaca
// sebelum badge di menu dihapus. Tab yang tidak dipilih hanya disembunyikan.
export default function PermintaanSaya() {
  const { muatUlangBadge } = usePermintaan()
  // Notifikasi usulan membuka halaman ini dengan ?tab=usulan.
  const [params] = useSearchParams()
  const [tab, setTab] = useState(params.get('tab') === 'usulan' ? 'usulan' : 'permintaan')
  const [baru, setBaru] = useState({})

  const laporBaru = useCallback((kunci, jumlah) => setBaru((b) => ({ ...b, [kunci]: jumlah })), [])

  useEffect(() => {
    if (baru.permintaan === undefined || baru.usulan === undefined) return
    if (baru.permintaan + baru.usulan > 0) tandaiPermintaanDilihat().then(muatUlangBadge).catch(() => {})
    // Pilih tab usulan bila hanya usulan yang berubah.
    if (baru.permintaan === 0 && baru.usulan > 0) setTab('usulan')
    // Sekali saja setelah kedua daftar pertama kali dimuat.
  }, [baru.permintaan !== undefined && baru.usulan !== undefined])

  return (
    <>
      <PageHeader
        judul="Permintaan Saya"
        keterangan="Pantau status permintaan barang dan usulan pengadaan yang Anda ajukan."
        aksi={
          <Link to="/permintaan/baru" className="btn-primer">
            <PlusCircle className="h-4 w-4" aria-hidden="true" />
            Buat permintaan
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Jenis pengajuan">
        {TAB.map((t) => (
          <button key={t.kunci} type="button" role="tab" id={`tab-${t.kunci}`} aria-selected={tab === t.kunci}
            aria-controls={`panel-${t.kunci}`} onClick={() => setTab(t.kunci)}
            className={`flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium ${tab === t.kunci ? 'pilihan-aktif' : 'pilihan-pasif'}`}>
            {t.label}
            {baru[t.kunci] > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-cyan-400 px-1.5 text-[11px] font-bold leading-5 text-cyan-950">
                {baru[t.kunci]}
                <span className="sr-only"> dengan status baru</span>
              </span>
            )}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="panel-permintaan" aria-labelledby="tab-permintaan" hidden={tab !== 'permintaan'}>
        <DaftarPermintaan onDimuat={(n) => laporBaru('permintaan', n)} />
      </div>
      <div role="tabpanel" id="panel-usulan" aria-labelledby="tab-usulan" hidden={tab !== 'usulan'}>
        <DaftarUsulan onDimuat={(n) => laporBaru('usulan', n)} />
      </div>
    </>
  )
}

// Dipanggil sekali, saat daftar pertama kali dimuat.
function useLaporSekali(onDimuat) {
  const sudah = useRef(false)
  return (jumlahBaru) => {
    if (sudah.current) return
    sudah.current = true
    onDimuat(jumlahBaru)
  }
}

function DaftarPermintaan({ onDimuat }) {
  const { user } = useAuth()
  const lapor = useLaporSekali(onDimuat)
  const [daftar, setDaftar] = useState([])
  const [total, setTotal] = useState(0)
  const [halaman, setHalaman] = useState(1)
  const [memuat, setMemuat] = useState(true)
  const [error, setError] = useState('')
  // Permintaan yang statusnya berubah sejak terakhir dibuka, ditandai di daftar.
  const [baruDiperbarui, setBaruDiperbarui] = useState(new Set())
  const [detail, setDetail] = useState(null)
  const [batal, setBatal] = useState(null)
  const [alasanBatal, setAlasanBatal] = useState('')
  const [membatalkan, setMembatalkan] = useState(false)
  const [terima, setTerima] = useState(null)
  const [menerima, setMenerima] = useState(false)

  const muat = useCallback(
    async (nomorHalaman = 1) => {
      setMemuat(true)
      setError('')
      try {
        const hasil = await ambilPermintaanSaya(user.id, { halaman: nomorHalaman, ukuran: UKURAN })
        setDaftar((lama) => (nomorHalaman === 1 ? hasil.data : [...lama, ...hasil.data]))
        setTotal(hasil.total)
        setHalaman(nomorHalaman)
        return hasil.data
      } catch (err) {
        setError(pesanError(err))
        return []
      } finally {
        setMemuat(false)
      }
    },
    [user.id],
  )

  // Saat halaman dibuka: muat daftar dan ingat mana yang baru berubah.
  // Badge di menu dihapus oleh PermintaanSaya setelah kedua daftar dimuat.
  useEffect(() => {
    muat(1).then((data) => {
      const berubah = data.filter((p) => p.ada_pembaruan).map((p) => p.id)
      setBaruDiperbarui(new Set(berubah))
      lapor(berubah.length)
    })
  }, [muat])

  async function simpanBatal() {
    setMembatalkan(true)
    try {
      await batalkanPermintaan(batal.id, alasanBatal.trim())
      toast.success(`Permintaan ${batal.nomor} dibatalkan.`)
      setBatal(null)
      setDetail(null)
      setAlasanBatal('')
      muat(1)
    } catch (err) {
      toast.error(pesanError(err))
    } finally {
      setMembatalkan(false)
    }
  }

  async function simpanTerima() {
    setMenerima(true)
    try {
      await tandaiDiterima(terima.id)
      toast.success(`${terima.nomor} ditandai sudah diterima.`)
      setTerima(null)
      setDetail(null)
      muat(1)
    } catch (err) {
      toast.error(pesanError(err))
    } finally {
      setMenerima(false)
    }
  }

  return (
    <>
      {memuat && daftar.length === 0 ? (
        <div className="kartu"><Loading teks="Memuat permintaan Anda..." /></div>
      ) : error && daftar.length === 0 ? (
        <div className="kartu">
          <EmptyState ikon={AlertTriangle} judul="Daftar permintaan gagal dimuat" pesan={error}
            aksi={<button type="button" className="btn-sekunder" onClick={() => muat(1)}>Coba lagi</button>} />
        </div>
      ) : daftar.length === 0 ? (
        <div className="kartu">
          <EmptyState ikon={ClipboardList} judul="Belum ada permintaan"
            pesan="Permintaan yang Anda ajukan dari Katalog akan muncul di sini beserta statusnya."
            aksi={<Link to="/katalog" className="btn-primer">Buka Katalog</Link>} />
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {daftar.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => setDetail(p)}
                  className="kartu block w-full p-4 text-left transition-colors hover:border-primer-200 hover:bg-primer-50/40">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900">{p.nomor}</span>
                    <StatusBadge status={p.status} />
                    {baruDiperbarui.has(p.id) && (
                      <span className="text-xs font-semibold text-primer-700">Status baru diperbarui</span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-slate-900">{ringkasBarang(p.rincian)}</p>
                  <p className="mt-1 text-xs text-slate-600">
                    Diajukan {formatTanggal(p.created_at)}, dibutuhkan {formatTanggal(p.tanggal_dibutuhkan)}
                  </p>
                  {p.status === 'disetujui' && (
                    <p className="mt-2 text-sm font-medium text-primer-700">Sudah diambil? Buka untuk menandai barang diterima.</p>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {daftar.length < total && (
            <div className="mt-4 text-center">
              <button type="button" className="btn-sekunder" onClick={() => muat(halaman + 1)} disabled={memuat}>
                {memuat && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Tampilkan permintaan lebih lama
              </button>
            </div>
          )}
        </>
      )}

      <Modal terbuka={Boolean(detail)} onTutup={() => setDetail(null)} judul="Detail permintaan" lebar="max-w-2xl">
        {detail && (
          <div className="space-y-6">
            <KepalaPermintaan permintaan={detail} />
            <section>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">Barang</h3>
              <RincianBarang rincian={detail.rincian} />
            </section>
            <section>
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Riwayat status</h3>
              <RiwayatStatus requestId={detail.id} pemohonId={detail.requester_id} />
            </section>
            {detail.status === 'disetujui' && (
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <p className="text-sm text-slate-700">
                  Setelah barangnya Anda ambil, tandai diterima supaya admin tahu barang sudah sampai.
                </p>
                <button type="button" className="btn-primer w-full sm:w-auto" onClick={() => setTerima(detail)}>
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                  Barang sudah saya terima
                </button>
              </div>
            )}
            {detail.status === 'menunggu' && (
              <div className="border-t border-slate-100 pt-4">
                <button type="button" className="btn-sekunder w-full sm:w-auto" onClick={() => setBatal(detail)}>
                  Batalkan permintaan ini
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmModal
        terbuka={Boolean(terima)}
        judul={`Tandai ${terima?.nomor ?? ''} diterima?`}
        pesan="Pastikan semua barang yang disetujui sudah Anda terima. Status ini tidak bisa dikembalikan."
        labelKonfirmasi="Ya, sudah diterima"
        memproses={menerima}
        onKonfirmasi={simpanTerima}
        onBatal={() => setTerima(null)}
      />

      <ConfirmModal
        terbuka={Boolean(batal)}
        judul={`Batalkan ${batal?.nomor ?? ''}?`}
        pesan="Permintaan yang dibatalkan tidak bisa diaktifkan lagi. Ajukan permintaan baru bila masih membutuhkan barangnya."
        labelKonfirmasi="Ya, batalkan"
        varian="bahaya"
        memproses={membatalkan}
        onKonfirmasi={simpanBatal}
        onBatal={() => setBatal(null)}
      >
        <label htmlFor="alasanBatal" className="label">Alasan (opsional)</label>
        <textarea id="alasanBatal" rows={2} value={alasanBatal} onChange={(e) => setAlasanBatal(e.target.value)} className="input" />
      </ConfirmModal>
    </>
  )
}

function DaftarUsulan({ onDimuat }) {
  const { user } = useAuth()
  const lapor = useLaporSekali(onDimuat)
  const [daftar, setDaftar] = useState([])
  const [total, setTotal] = useState(0)
  const [halaman, setHalaman] = useState(1)
  const [memuat, setMemuat] = useState(true)
  const [error, setError] = useState('')
  const [baruDiperbarui, setBaruDiperbarui] = useState(new Set())
  const [detail, setDetail] = useState(null)
  const [batal, setBatal] = useState(null)
  const [alasanBatal, setAlasanBatal] = useState('')
  const [membatalkan, setMembatalkan] = useState(false)

  const muat = useCallback(
    async (nomorHalaman = 1) => {
      setMemuat(true)
      setError('')
      try {
        const hasil = await ambilUsulanSaya(user.id, { halaman: nomorHalaman, ukuran: UKURAN })
        setDaftar((lama) => (nomorHalaman === 1 ? hasil.data : [...lama, ...hasil.data]))
        setTotal(hasil.total)
        setHalaman(nomorHalaman)
        return hasil.data
      } catch (err) {
        setError(pesanError(err))
        return []
      } finally {
        setMemuat(false)
      }
    },
    [user.id],
  )

  useEffect(() => {
    muat(1).then((data) => {
      const berubah = data.filter((u) => u.ada_pembaruan).map((u) => u.id)
      setBaruDiperbarui(new Set(berubah))
      lapor(berubah.length)
    })
  }, [muat])

  async function simpanBatal() {
    setMembatalkan(true)
    try {
      await batalkanUsulan(batal.id, alasanBatal.trim())
      toast.success(`Usulan ${batal.nomor} dibatalkan.`)
      setBatal(null)
      setDetail(null)
      setAlasanBatal('')
      muat(1)
    } catch (err) {
      toast.error(pesanError(err))
    } finally {
      setMembatalkan(false)
    }
  }

  return (
    <>
      {memuat && daftar.length === 0 ? (
        <div className="kartu"><Loading teks="Memuat usulan Anda..." /></div>
      ) : error && daftar.length === 0 ? (
        <div className="kartu">
          <EmptyState ikon={AlertTriangle} judul="Daftar usulan gagal dimuat" pesan={error}
            aksi={<button type="button" className="btn-sekunder" onClick={() => muat(1)}>Coba lagi</button>} />
        </div>
      ) : daftar.length === 0 ? (
        <div className="kartu">
          <EmptyState ikon={PackagePlus} judul="Belum ada usulan pengadaan"
            pesan="Usulkan tambah stok atau barang yang belum ada di katalog lewat menu Ajukan."
            aksi={<Link to="/katalog" className="btn-primer">Buka Katalog</Link>} />
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {daftar.map((u) => (
              <li key={u.id}>
                <button type="button" onClick={() => setDetail(u)}
                  className="kartu block w-full p-4 text-left transition-colors hover:border-primer-200 hover:bg-primer-50/40">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900">{u.nomor}</span>
                    <StatusBadge status={u.status} label={LABEL_USULAN} />
                    {baruDiperbarui.has(u.id) && (
                      <span className="text-xs font-semibold text-primer-700">Status baru diperbarui</span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-slate-900">
                    {u.nama_barang}, {formatAngka(u.jumlah)} {u.satuan}
                    {!u.item_id && <span className="text-slate-600"> (belum ada di katalog)</span>}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">Diajukan {formatTanggal(u.created_at)}</p>
                </button>
              </li>
            ))}
          </ul>
          {daftar.length < total && (
            <div className="mt-4 text-center">
              <button type="button" className="btn-sekunder" onClick={() => muat(halaman + 1)} disabled={memuat}>
                {memuat && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                Tampilkan usulan lebih lama
              </button>
            </div>
          )}
        </>
      )}

      <Modal terbuka={Boolean(detail)} onTutup={() => setDetail(null)} judul="Detail usulan pengadaan" lebar="max-w-2xl">
        {detail && (
          <div className="space-y-6">
            <KepalaUsulan usulan={detail} />
            {detail.status === 'sudah_dibeli' && (
              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                Barang sudah dibeli. Setelah admin mencatat stoknya, barang bisa diminta lewat Katalog.
              </p>
            )}
            <section>
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Riwayat status</h3>
              <RiwayatStatus requestId={detail.id} pemohonId={detail.requester_id} muat={ambilRiwayatUsulan} label={LABEL_USULAN} />
            </section>
            {detail.status === 'diajukan' && (
              <div className="border-t border-slate-100 pt-4">
                <button type="button" className="btn-sekunder w-full sm:w-auto" onClick={() => setBatal(detail)}>
                  Batalkan usulan ini
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmModal
        terbuka={Boolean(batal)}
        judul={`Batalkan ${batal?.nomor ?? ''}?`}
        pesan="Usulan yang dibatalkan tidak bisa diaktifkan lagi."
        labelKonfirmasi="Ya, batalkan"
        varian="bahaya"
        memproses={membatalkan}
        onKonfirmasi={simpanBatal}
        onBatal={() => setBatal(null)}
      >
        <label htmlFor="alasanBatalUsulan" className="label">Alasan (opsional)</label>
        <textarea id="alasanBatalUsulan" rows={2} value={alasanBatal} onChange={(e) => setAlasanBatal(e.target.value)} className="input" />
      </ConfirmModal>
    </>
  )
}
