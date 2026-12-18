import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { AlertTriangle, CalendarClock, PackageCheck, ShoppingCart } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import EmptyState from '../../components/EmptyState'
import Loading from '../../components/Loading'
import Modal from '../../components/Modal'
import ConfirmModal from '../../components/ConfirmModal'
import Penomoran from '../../components/Penomoran'
import StatusBadge, { LABEL_USULAN } from '../../components/StatusBadge'
import RiwayatStatus from '../../components/permintaan/RiwayatStatus'
import { BarangUsulan, KepalaUsulan } from '../../components/usulan/InfoUsulan'
import { usePermintaan } from '../../context/PermintaanContext'
import { pesanError } from '../../lib/supabaseClient'
import {
  ambilDaftarUsulan,
  ambilRiwayatUsulan,
  ambilUsulan,
  hitungUsulanPerStatus,
  ubahStatusUsulan,
} from '../../services/usulanService'
import { formatAngka, formatTanggal } from '../../utils/format'
import useHalaman from '../../utils/useHalaman'

const UKURAN = 20
const FILTER_STATUS = ['diajukan', 'akan_dibeli', 'sudah_dibeli', 'ditolak', 'dibatalkan', '']

// Teks tombol konfirmasi dan pesan untuk setiap aksi admin.
const AKSI = {
  akan_dibeli: {
    judul: 'Tandai akan dibeli PBJ?',
    pesan: 'Pemohon akan melihat bahwa barangnya sedang diproses Pengadaan Barang/Jasa.',
    label: 'Ya, akan dibeli',
    selesai: 'ditandai akan dibeli PBJ',
    labelCatatan: 'Catatan untuk pemohon (opsional)',
    contoh: 'Contoh: masuk rencana pembelian bulan Januari',
  },
  sudah_dibeli: {
    judul: 'Tandai sudah dibeli PBJ?',
    pesan: 'Stok tidak bertambah otomatis. Setelah barang datang, catat lewat Barang Masuk.',
    label: 'Ya, sudah dibeli',
    selesai: 'ditandai sudah dibeli PBJ',
    labelCatatan: 'Catatan untuk pemohon (opsional)',
    contoh: 'Contoh: barang bisa diambil mulai Senin',
  },
  ditolak: {
    judul: 'Tolak usulan ini?',
    selesai: 'ditolak',
    pesan: 'Pemohon akan melihat alasan ini di halaman Permintaan Saya.',
    label: 'Ya, tolak',
    labelCatatan: 'Alasan penolakan (wajib)',
    contoh: '',
  },
}

export default function UsulanPengadaan() {
  const { muatUlangBadge } = usePermintaan()
  const [status, setStatus] = useState('diajukan')
  const { halaman, keHalaman } = useHalaman(status)
  const [daftar, setDaftar] = useState([])
  const [total, setTotal] = useState(0)
  const [memuat, setMemuat] = useState(true)
  const [error, setError] = useState('')
  const [dibukaId, setDibukaId] = useState(null)
  const [jumlahStatus, setJumlahStatus] = useState({})

  const muat = useCallback(async () => {
    setMemuat(true)
    setError('')
    try {
      const hasil = await ambilDaftarUsulan({ status, halaman, ukuran: UKURAN })
      // Halaman ini kosong karena isinya sudah pindah status: pindah ke
      // halaman terakhir yang masih berisi.
      if (hasil.data.length === 0 && halaman > 1) {
        keHalaman(Math.max(1, Math.ceil(hasil.total / UKURAN)))
        return
      }
      setDaftar(hasil.data)
      setTotal(hasil.total)
    } catch (err) {
      if (err?.code === 'PGRST103' && halaman > 1) {
        keHalaman(halaman - 1)
        return
      }
      setError(pesanError(err))
    } finally {
      setMemuat(false)
    }
  }, [status, halaman, keHalaman])

  const muatJumlah = useCallback(() => {
    hitungUsulanPerStatus(FILTER_STATUS).then(setJumlahStatus).catch(() => setJumlahStatus({}))
  }, [])

  useEffect(() => {
    muat()
  }, [muat])

  useEffect(() => {
    muatJumlah()
  }, [muatJumlah])

  function setelahAksi() {
    setDibukaId(null)
    muat()
    muatJumlah()
    muatUlangBadge()
  }

  return (
    <>
      <PageHeader
        judul="Usulan Pengadaan"
        keterangan="Barang yang stoknya habis atau belum ada di katalog, diusulkan pegawai untuk dibeli lewat PBJ. Klik usulan untuk memprosesnya."
      />

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter status">
        {FILTER_STATUS.map((s) => (
          <button key={s || 'semua'} type="button" role="tab" aria-selected={status === s} onClick={() => setStatus(s)}
            className={`min-h-11 rounded-lg px-3 text-sm font-medium ${status === s ? 'pilihan-aktif' : 'pilihan-pasif'}`}>
            {s ? LABEL_USULAN[s] : 'Semua'}
            {jumlahStatus[s] !== undefined && ` (${formatAngka(jumlahStatus[s])})`}
          </button>
        ))}
      </div>

      {memuat && daftar.length === 0 ? (
        <div className="kartu"><Loading teks="Memuat usulan..." /></div>
      ) : error ? (
        <div className="kartu">
          <EmptyState ikon={AlertTriangle} judul="Daftar usulan gagal dimuat" pesan={error}
            aksi={<button type="button" className="btn-sekunder" onClick={muat}>Coba lagi</button>} />
        </div>
      ) : daftar.length === 0 ? (
        <div className="kartu">
          <EmptyState ikon={ShoppingCart}
            judul={status === 'diajukan' ? 'Tidak ada usulan baru' : 'Tidak ada usulan'}
            pesan="Usulan dari pegawai untuk barang yang stoknya habis atau belum ada akan muncul di sini." />
        </div>
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-600" aria-live="polite">{formatAngka(total)} usulan</p>

          <div className="kartu hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Nomor</th>
                  <th scope="col" className="px-4 py-3 font-medium">Pemohon</th>
                  <th scope="col" className="px-4 py-3 font-medium">Barang</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {daftar.map((u) => (
                  // Klik di mana saja pada baris membuka detail. Pengguna keyboard memakai tombol di ujungnya.
                  <tr key={u.id} onClick={() => setDibukaId(u.id)} className="cursor-pointer transition-colors hover:bg-primer-50/40">
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold text-slate-900">{u.nomor}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <StatusBadge status={u.status} label={LABEL_USULAN} />
                        <span className="text-xs text-slate-600">{formatTanggal(u.created_at)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{u.pemohon?.nama}</p>
                      <p className="text-xs text-slate-600">{u.pemohon?.unit_kerja}</p>
                    </td>
                    <td className="max-w-sm px-4 py-3"><BarangUsulan usulan={u} /></td>
                    <td className="px-4 py-3 text-right">
                      <TombolBuka usulan={u} onBuka={() => setDibukaId(u.id)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {daftar.map((u) => (
              <li key={u.id} onClick={() => setDibukaId(u.id)}
                className="kartu cursor-pointer p-4 transition-colors hover:border-primer-200 hover:bg-primer-50/40">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-slate-900">{u.nomor}</span>
                  <StatusBadge status={u.status} label={LABEL_USULAN} />
                </div>
                <p className="mt-2 text-sm font-medium text-slate-900">
                  {u.pemohon?.nama} <span className="font-normal text-slate-600">{u.pemohon?.unit_kerja}</span>
                </p>
                <div className="mt-2"><BarangUsulan usulan={u} /></div>
                <p className="mt-2 text-xs text-slate-600">Diajukan {formatTanggal(u.created_at)}</p>
                <div className="mt-3">
                  <TombolBuka usulan={u} onBuka={() => setDibukaId(u.id)} penuh />
                </div>
              </li>
            ))}
          </ul>

          <Penomoran halaman={halaman} total={total} ukuran={UKURAN} onPindah={keHalaman} sibuk={memuat}
            label="Halaman daftar usulan" />
        </>
      )}

      {dibukaId && <DetailUsulan id={dibukaId} onTutup={() => setDibukaId(null)} onSelesai={setelahAksi} />}
    </>
  )
}

function TombolBuka({ usulan, onBuka, penuh = false }) {
  const perluTindakan = usulan.status === 'diajukan' || usulan.status === 'akan_dibeli'
  return (
    <button type="button" onClick={onBuka}
      className={`${usulan.status === 'diajukan' ? 'btn-primer' : 'btn-sekunder'} ${penuh ? 'w-full' : ''}`}>
      {perluTindakan ? 'Proses' : 'Lihat'}
    </button>
  )
}

function DetailUsulan({ id, onTutup, onSelesai }) {
  const [u, setU] = useState(null)
  const [error, setError] = useState('')
  const [aksi, setAksi] = useState(null) // kunci AKSI
  const [catatan, setCatatan] = useState('')
  const [memproses, setMemproses] = useState(false)

  useEffect(() => {
    ambilUsulan(id).then(setU).catch((err) => setError(pesanError(err)))
  }, [id])

  function buka(kunci) {
    setCatatan('')
    setAksi(kunci)
  }

  async function jalankan() {
    setMemproses(true)
    try {
      await ubahStatusUsulan(u.id, aksi, catatan.trim())
      toast.success(`${u.nomor} ${AKSI[aksi].selesai}.`)
      onSelesai()
    } catch (err) {
      toast.error(pesanError(err), { duration: 8000 })
      setAksi(null)
    } finally {
      setMemproses(false)
    }
  }

  const a = aksi && AKSI[aksi]

  return (
    <>
      <Modal terbuka onTutup={onTutup} judul={u ? `Usulan ${u.nomor}` : 'Usulan'} lebar="max-w-2xl" terkunci={memproses}>
        {error ? (
          <p className="text-sm text-red-700 dark:text-red-400">Usulan gagal dimuat: {error}</p>
        ) : !u ? (
          <Loading teks="Memuat detail usulan..." />
        ) : (
          <div className="space-y-6">
            <KepalaUsulan usulan={u} tampilkanPemohon />

            <section>
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Riwayat status</h3>
              <RiwayatStatus requestId={u.id} pemohonId={u.requester_id} muat={ambilRiwayatUsulan} label={LABEL_USULAN} />
            </section>

            {u.status === 'sudah_dibeli' && (
              <section className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                <p>
                  Setelah barang datang, catat stoknya supaya bisa diminta pegawai.
                  {!u.item_id && ' Barang ini belum ada di katalog, jadi tambahkan dulu di Kelola Barang.'}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {!u.item_id && <Link to="/admin/barang" className="btn-sekunder">Kelola Barang</Link>}
                  <Link to="/admin/barang-masuk" className="btn-sekunder">Barang Masuk</Link>
                </div>
              </section>
            )}

            {(u.status === 'diajukan' || u.status === 'akan_dibeli') && (
              <section className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button type="button" className="btn-sekunder text-red-700 dark:text-red-400" onClick={() => buka('ditolak')}>
                  Tolak usulan
                </button>
                {u.status === 'diajukan' && (
                  <button type="button" className="btn-sekunder" onClick={() => buka('akan_dibeli')}>
                    <CalendarClock className="h-4 w-4" aria-hidden="true" />
                    Akan dibeli PBJ
                  </button>
                )}
                <button type="button" className="btn-primer" onClick={() => buka('sudah_dibeli')}>
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                  Sudah dibeli PBJ
                </button>
              </section>
            )}
          </div>
        )}
      </Modal>

      {u && (
        <ConfirmModal
          terbuka={Boolean(a)}
          judul={a?.judul ?? ''}
          pesan={a?.pesan}
          labelKonfirmasi={a?.label}
          varian={aksi === 'ditolak' ? 'bahaya' : 'primer'}
          memproses={memproses}
          konfirmasiNonaktif={aksi === 'ditolak' && !catatan.trim()}
          onKonfirmasi={jalankan}
          onBatal={() => setAksi(null)}
        >
          <label htmlFor="catatanUsulan" className="label">{a?.labelCatatan}</label>
          <textarea id="catatanUsulan" rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} className="input"
            placeholder={a?.contoh} />
        </ConfirmModal>
      )}
    </>
  )
}
