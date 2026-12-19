import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { AlertTriangle, ArrowLeftRight, CheckCheck, ClipboardCheck, PackageCheck, Trash2, Undo2, X } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import EmptyState from '../../components/EmptyState'
import Loading from '../../components/Loading'
import Modal from '../../components/Modal'
import ConfirmModal from '../../components/ConfirmModal'
import Penomoran from '../../components/Penomoran'
import StatusBadge, { LABEL_STATUS } from '../../components/StatusBadge'
import RiwayatStatus from '../../components/permintaan/RiwayatStatus'
import { KepalaPermintaan, RincianBarang, barangPermintaan, ringkasBarang } from '../../components/permintaan/InfoPermintaan'
import CariBarang from '../../components/barang/CariBarang'
import { DeretFoto, FotoBisaDiperbesar, KodeBarang } from '../../components/barang/TampilanBarang'
import { usePermintaan } from '../../context/PermintaanContext'
import { pesanError } from '../../lib/supabaseClient'
import { ambilDaftarPermintaan, ambilPermintaan, cekSuperAdmin, hapusPermintaanDisetujui, hitungPerStatus, setujuiPermintaan, tandaiDiterima, tolakPermintaan } from '../../services/requestService'
import { formatAngka, formatTanggal } from '../../utils/format'
import useHalaman from '../../utils/useHalaman'

const UKURAN = 20
// Status 'selesai' hanya ada pada data lama dan tetap tampil di tab Semua.
const FILTER_STATUS = ['menunggu', 'disetujui', 'diterima', 'ditolak', 'dibatalkan', '']

export default function Persetujuan() {
  const { muatUlangBadge } = usePermintaan()
  // Status awal bisa dikirim lewat alamat, misalnya dari Dashboard: ?status=disetujui
  const [params] = useSearchParams()
  const [status, setStatus] = useState(() =>
    FILTER_STATUS.includes(params.get('status') ?? 'x') ? params.get('status') : 'menunggu',
  )
  const [tanggalDari, setTanggalDari] = useState('')
  const [tanggalSampai, setTanggalSampai] = useState('')
  const { halaman, keHalaman } = useHalaman(`${status}|${tanggalDari}|${tanggalSampai}`)

  const [daftar, setDaftar] = useState([])
  const [total, setTotal] = useState(0)
  const [memuat, setMemuat] = useState(true)
  const [error, setError] = useState('')
  const [dibukaId, setDibukaId] = useState(null)
  const [jumlahStatus, setJumlahStatus] = useState({})
  // Tombol hapus permintaan yang sudah disetujui hanya untuk superadmin.
  const [superAdmin, setSuperAdmin] = useState(false)
  useEffect(() => {
    cekSuperAdmin().then(setSuperAdmin)
  }, [])

  const muat = useCallback(async () => {
    setMemuat(true)
    setError('')
    try {
      const hasil = await ambilDaftarPermintaan({ status, tanggalDari, tanggalSampai, halaman, ukuran: UKURAN })
      // Halaman ini kosong karena isinya sudah pindah status, misalnya semua
      // ditandai diterima. Pindah ke halaman terakhir yang masih berisi.
      if (hasil.data.length === 0 && halaman > 1) {
        keHalaman(Math.max(1, Math.ceil(hasil.total / UKURAN)))
        return
      }
      setDaftar(hasil.data)
      setTotal(hasil.total)
    } catch (err) {
      // Supabase menolak halaman di luar jumlah data (PGRST103). Mundur satu halaman.
      if (err?.code === 'PGRST103' && halaman > 1) {
        keHalaman(halaman - 1)
        return
      }
      setError(pesanError(err))
    } finally {
      setMemuat(false)
    }
  }, [status, tanggalDari, tanggalSampai, halaman, keHalaman])

  // Angka di tab. Bila gagal, tab tetap tampil tanpa angka.
  const muatJumlah = useCallback(() => {
    hitungPerStatus(FILTER_STATUS, { tanggalDari, tanggalSampai })
      .then(setJumlahStatus)
      .catch(() => setJumlahStatus({}))
  }, [tanggalDari, tanggalSampai])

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

  const adaFilterTanggal = Boolean(tanggalDari || tanggalSampai)

  return (
    <>
      <PageHeader
        judul="Persetujuan"
        keterangan="Klik permintaan untuk memeriksanya. Jumlah dan barangnya bisa diubah sebelum disetujui. Setelah disetujui, stok langsung berkurang."
      />

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter status">
        {FILTER_STATUS.map((s) => (
          <button key={s || 'semua'} type="button" role="tab" aria-selected={status === s} onClick={() => setStatus(s)}
            className={`min-h-11 rounded-lg px-3 text-sm font-medium ${
              status === s ? 'pilihan-aktif' : 'pilihan-pasif'
            }`}>
            {s ? LABEL_STATUS[s] : 'Semua'}
            {jumlahStatus[s] !== undefined && ` (${formatAngka(jumlahStatus[s])})`}
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="dari" className="label">Diajukan dari</label>
          <input id="dari" type="date" value={tanggalDari} max={tanggalSampai || undefined}
            onChange={(e) => setTanggalDari(e.target.value)} className="input" />
        </div>
        <div>
          <label htmlFor="sampai" className="label">Sampai</label>
          <input id="sampai" type="date" value={tanggalSampai} min={tanggalDari || undefined}
            onChange={(e) => setTanggalSampai(e.target.value)} className="input" />
        </div>
        {adaFilterTanggal && (
          <button type="button" className="btn-sekunder" onClick={() => { setTanggalDari(''); setTanggalSampai('') }}>
            <X className="h-4 w-4" aria-hidden="true" />
            Hapus filter tanggal
          </button>
        )}
      </div>

      {memuat && daftar.length === 0 ? (
        <div className="kartu"><Loading teks="Memuat daftar permintaan..." /></div>
      ) : error ? (
        <div className="kartu">
          <EmptyState ikon={AlertTriangle} judul="Daftar permintaan gagal dimuat" pesan={error}
            aksi={<button type="button" className="btn-sekunder" onClick={muat}>Coba lagi</button>} />
        </div>
      ) : daftar.length === 0 ? (
        <div className="kartu">
          <EmptyState ikon={ClipboardCheck}
            judul={status === 'menunggu' && !adaFilterTanggal ? 'Tidak ada permintaan yang menunggu' : 'Tidak ada permintaan'}
            pesan={adaFilterTanggal ? 'Tidak ada permintaan pada rentang tanggal ini. Ubah atau hapus filter tanggal.' : 'Permintaan baru dari pegawai akan muncul di sini.'} />
        </div>
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-600" aria-live="polite">{formatAngka(total)} permintaan</p>

          <div className="kartu hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Nomor</th>
                  <th scope="col" className="px-4 py-3 font-medium">Pemohon</th>
                  <th scope="col" className="px-4 py-3 font-medium">Barang</th>
                  <th scope="col" className="px-4 py-3 font-medium">Dibutuhkan</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {daftar.map((p) => (
                  // Klik di mana saja pada baris membuka detail. Pengguna keyboard memakai tombol di ujungnya.
                  <tr key={p.id} onClick={() => setDibukaId(p.id)} className="cursor-pointer transition-colors hover:bg-primer-50/40">
                    <td className="px-4 py-3">
                      <p className="font-mono font-semibold text-slate-900">{p.nomor}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <StatusBadge status={p.status} />
                        <span className="text-xs text-slate-600">{formatTanggal(p.created_at)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{p.pemohon?.nama}</p>
                      <p className="text-xs text-slate-600">{p.pemohon?.unit_kerja}</p>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-slate-700">
                      <DeretFoto daftar={barangPermintaan(p.rincian)} />
                      <p className="mt-1.5">{ringkasBarang(p.rincian)}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{formatTanggal(p.tanggal_dibutuhkan)}</td>
                    <td className="px-4 py-3 text-right">
                      <TombolBuka permintaan={p} onBuka={() => setDibukaId(p.id)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {daftar.map((p) => (
              <li key={p.id} onClick={() => setDibukaId(p.id)}
                className="kartu cursor-pointer p-4 transition-colors hover:border-primer-200 hover:bg-primer-50/40">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-slate-900">{p.nomor}</span>
                  <StatusBadge status={p.status} />
                </div>
                <p className="mt-2 text-sm font-medium text-slate-900">
                  {p.pemohon?.nama} <span className="font-normal text-slate-600">{p.pemohon?.unit_kerja}</span>
                </p>
                <div className="mt-2"><DeretFoto daftar={barangPermintaan(p.rincian)} /></div>
                <p className="mt-1.5 text-sm text-slate-700">{ringkasBarang(p.rincian)}</p>
                <p className="mt-1 text-xs text-slate-600">
                  Diajukan {formatTanggal(p.created_at)}, dibutuhkan {formatTanggal(p.tanggal_dibutuhkan)}
                </p>
                <div className="mt-3">
                  <TombolBuka permintaan={p} onBuka={() => setDibukaId(p.id)} penuh />
                </div>
              </li>
            ))}
          </ul>

          <Penomoran halaman={halaman} total={total} ukuran={UKURAN} onPindah={keHalaman} sibuk={memuat}
            label="Halaman daftar permintaan" />
        </>
      )}

      {dibukaId && <DetailPersetujuan id={dibukaId} superAdmin={superAdmin} onTutup={() => setDibukaId(null)} onSelesai={setelahAksi} />}
    </>
  )
}

function TombolBuka({ permintaan, onBuka, penuh = false }) {
  const menunggu = permintaan.status === 'menunggu'
  return (
    <button type="button" onClick={onBuka} className={`${menunggu ? 'btn-primer' : 'btn-sekunder'} ${penuh ? 'w-full' : ''}`}>
      {menunggu ? 'Periksa' : 'Lihat'}
    </button>
  )
}

// Detail satu permintaan. Setujui dan tolak hanya selama menunggu; tandai
// diterima hanya setelah disetujui.
function DetailPersetujuan({ id, superAdmin, onTutup, onSelesai }) {
  const [p, setP] = useState(null)
  const [error, setError] = useState('')
  // jumlah dan pengganti memakai kunci item_id yang diminta pemohon.
  const [jumlah, setJumlah] = useState({})
  const [pengganti, setPengganti] = useState({})
  const [digantiId, setDigantiId] = useState(null)
  const [catatan, setCatatan] = useState('')
  const [aksi, setAksi] = useState(null) // 'setujui' | 'tolak' | 'terima' | 'hapus'
  const [alasanTolak, setAlasanTolak] = useState('')
  const [alasanHapus, setAlasanHapus] = useState('')
  const [memproses, setMemproses] = useState(false)

  useEffect(() => {
    ambilPermintaan(id)
      .then((data) => {
        setP(data)
        // Usulan awal: sebanyak yang diminta, tetapi tidak melebihi batas setuju.
        setJumlah(Object.fromEntries(data.rincian.map((r) => [r.item_id, Math.min(r.jumlah_diminta, batasSetuju(r).batas)])))
      })
      .catch((err) => setError(pesanError(err)))
  }, [id])

  async function jalankan() {
    setMemproses(true)
    try {
      if (aksi === 'setujui') {
        await setujuiPermintaan(p.id, {
          jumlah: p.rincian.map((r) => ({ item_id: r.item_id, jumlah: pengganti[r.item_id] ? 0 : Number(jumlah[r.item_id]) })),
          pengganti: Object.entries(pengganti).map(([diminta, b]) => ({ menggantikan: diminta, item_id: b.id, jumlah: Number(jumlah[diminta]) })),
          catatan: catatan.trim(),
        })
        toast.success(`${p.nomor} disetujui. Stok barang sudah dikurangi.`)
      } else if (aksi === 'tolak') {
        await tolakPermintaan(p.id, alasanTolak.trim())
        toast.success(`${p.nomor} ditolak.`)
      } else if (aksi === 'terima') {
        await tandaiDiterima(p.id)
        toast.success(`${p.nomor} ditandai sudah diterima.`)
      } else if (aksi === 'hapus') {
        await hapusPermintaanDisetujui(p.id, alasanHapus.trim())
        toast.success(`${p.nomor} dihapus. Stok barangnya sudah dikembalikan.`)
      }
      onSelesai()
    } catch (err) {
      toast.error(pesanError(err), { duration: 8000 })
      setAksi(null)
    } finally {
      setMemproses(false)
    }
  }

  // Ganti barang pada satu baris. `baru` null berarti kembali ke barang yang diminta.
  function gantiBarang(r, baru) {
    setPengganti(({ [r.item_id]: _, ...sisa }) => (baru ? { ...sisa, [r.item_id]: baru } : sisa))
    setJumlah((j) => ({ ...j, [r.item_id]: Math.min(r.jumlah_diminta, batasSetuju(r, baru).batas) }))
    setDigantiId(null)
  }

  const menunggu = p?.status === 'menunggu'
  const diganti = p?.rincian.find((r) => r.item_id === digantiId)
  const barangDipakai = (r) => pengganti[r.item_id] ?? r.barang
  const galatJumlah = {}
  if (menunggu) {
    for (const r of p.rincian) {
      const n = Number(jumlah[r.item_id])
      if (jumlah[r.item_id] === '' || !Number.isInteger(n) || n < 0) galatJumlah[r.item_id] = 'Isi 0 atau lebih.'
      else if (n === 0 && pengganti[r.item_id]) galatJumlah[r.item_id] = 'Isi 1 atau lebih.'
      else if (n > batasSetuju(r, pengganti[r.item_id]).batas) {
        const { batas, lain } = batasSetuju(r, pengganti[r.item_id])
        galatJumlah[r.item_id] = lain > 0 ? `Paling banyak ${batas}: ${lain} sudah diajukan permintaan lain.` : `Stok hanya ${batas}.`
      }
    }
  }
  const totalDisetujui = p ? p.rincian.reduce((s, r) => s + (Number(jumlah[r.item_id]) || 0), 0) : 0
  const bisaSetujui = p && Object.keys(galatJumlah).length === 0 && totalDisetujui > 0
  const akanDiserahkan = p ? p.rincian.filter((r) => Number(jumlah[r.item_id]) > 0) : []
  // Sudah disetujui ('selesai' dari data lama): superadmin masih bisa menghapusnya.
  const bisaDihapus = superAdmin && ['disetujui', 'diterima', 'selesai'].includes(p?.status)
  const akanKembali = bisaDihapus ? p.rincian.filter((r) => r.jumlah_disetujui > 0) : []

  return (
    <>
      <Modal terbuka onTutup={onTutup} judul={p ? `Permintaan ${p.nomor}` : 'Permintaan'} lebar="max-w-3xl" terkunci={memproses}>
        {error ? (
          <p className="text-sm text-red-700 dark:text-red-400">Permintaan gagal dimuat: {error}</p>
        ) : !p ? (
          <Loading teks="Memuat detail permintaan..." />
        ) : (
          <div className="space-y-6">
            <KepalaPermintaan permintaan={p} tampilkanPemohon />

            <section>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">Barang</h3>
              {menunggu ? (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {p.rincian.map((r) => (
                    <BarisPeriksa key={r.id} baris={r} pengganti={pengganti[r.item_id]}
                      jumlah={jumlah[r.item_id]} galat={galatJumlah[r.item_id]}
                      onJumlah={(n) => setJumlah((j) => ({ ...j, [r.item_id]: n }))}
                      onGanti={() => setDigantiId(r.item_id)}
                      onBatalGanti={() => gantiBarang(r, null)} />
                  ))}
                </ul>
              ) : (
                <RincianBarang rincian={p.rincian} />
              )}
            </section>

            <section>
              <h3 className="mb-3 text-sm font-semibold text-slate-900">Riwayat status</h3>
              <RiwayatStatus requestId={p.id} pemohonId={p.requester_id} />
            </section>

            {menunggu && (
              <section className="space-y-3 border-t border-slate-100 pt-4">
                <div>
                  <label htmlFor="catatan" className="label">Catatan untuk pemohon (opsional)</label>
                  <textarea id="catatan" rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} className="input"
                    placeholder="Contoh: ambil di ruang Subbagian Umum" />
                </div>
                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button type="button" className="btn-sekunder text-red-700 dark:text-red-400" onClick={() => setAksi('tolak')}>
                    Tolak permintaan
                  </button>
                  <button type="button" className="btn-primer" onClick={() => setAksi('setujui')} disabled={!bisaSetujui}>
                    <CheckCheck className="h-4 w-4" aria-hidden="true" />
                    Setujui dan serahkan
                  </button>
                </div>
                {!bisaSetujui && Object.keys(galatJumlah).length === 0 && (
                  <p className="text-right text-sm text-slate-600">Semua jumlah 0. Tolak permintaan bila tidak ada yang bisa diberikan.</p>
                )}
              </section>
            )}

            {p.status === 'disetujui' && (
              <section className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-700">Pemohon belum menandai barang diterima.</p>
                <button type="button" className="btn-sekunder shrink-0" onClick={() => setAksi('terima')}>
                  <PackageCheck className="h-4 w-4" aria-hidden="true" />
                  Tandai sudah diterima
                </button>
              </section>
            )}

            {bisaDihapus && (
              <section className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-slate-700">
                  Salah input atau barangnya dikembalikan? Hapus permintaan ini dan stoknya kembali ke gudang.
                </p>
                <button type="button" className="btn-sekunder shrink-0 text-red-700 dark:text-red-400" onClick={() => setAksi('hapus')}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Hapus dan kembalikan stok
                </button>
              </section>
            )}
          </div>
        )}
      </Modal>

      {p && (
        <>
          <Modal terbuka={Boolean(diganti)} onTutup={() => setDigantiId(null)} judul="Ganti barang"
            keterangan={diganti && `Pemohon meminta ${diganti.barang?.nama ?? 'barang nonaktif'}, ${formatAngka(diganti.jumlah_diminta)} ${diganti.barang?.satuan ?? ''}.`}>
            {diganti && (
              <>
                <p className="label" id="label-pengganti">Cari barang pengganti</p>
                <CariBarang labelId="label-pengganti" hanyaTersedia
                  kecuali={[...p.rincian.map((r) => r.item_id), ...Object.values(pengganti).map((b) => b.id)]}
                  onPilih={(b) => gantiBarang(diganti, b)} />
              </>
            )}
          </Modal>

          <ConfirmModal
            terbuka={aksi === 'setujui'}
            judul={`Setujui ${p.nomor}?`}
            labelKonfirmasi="Ya, setujui"
            memproses={memproses}
            onKonfirmasi={jalankan}
            onBatal={() => setAksi(null)}
          >
            <p className="text-sm text-slate-700">
              Barang dianggap langsung diserahkan. Stok berikut berkurang dan tercatat sebagai mutasi keluar:
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {akanDiserahkan.map((r) => {
                const b = barangDipakai(r)
                const n = Number(jumlah[r.item_id])
                return (
                  <li key={r.id} className="flex justify-between gap-3">
                    <span className="text-slate-900">
                      {b?.nama} ({formatAngka(n)} {b?.satuan})
                      {pengganti[r.item_id] && (
                        <span className="block text-slate-600">menggantikan {r.barang?.nama ?? 'barang nonaktif'}</span>
                      )}
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-700">
                      {formatAngka(b?.stok ?? 0)} menjadi {formatAngka((b?.stok ?? 0) - n)}
                    </span>
                  </li>
                )
              })}
            </ul>
          </ConfirmModal>

          <ConfirmModal
            terbuka={aksi === 'terima'}
            judul={`Tandai ${p.nomor} diterima?`}
            pesan="Pakai ini bila barang sudah diambil tetapi pemohon belum menandainya. Stok tidak berubah, dan pemohon mendapat pemberitahuan."
            labelKonfirmasi="Ya, sudah diterima"
            memproses={memproses}
            onKonfirmasi={jalankan}
            onBatal={() => setAksi(null)}
          />

          <ConfirmModal
            terbuka={aksi === 'tolak'}
            judul={`Tolak ${p.nomor}?`}
            pesan="Pemohon akan melihat alasan ini di halaman Permintaan Saya."
            labelKonfirmasi="Ya, tolak"
            varian="bahaya"
            memproses={memproses}
            konfirmasiNonaktif={!alasanTolak.trim()}
            onKonfirmasi={jalankan}
            onBatal={() => setAksi(null)}
          >
            <label htmlFor="alasanTolak" className="label">Alasan penolakan (wajib)</label>
            <textarea id="alasanTolak" rows={3} value={alasanTolak} onChange={(e) => setAlasanTolak(e.target.value)} className="input" />
          </ConfirmModal>

          <ConfirmModal
            terbuka={aksi === 'hapus'}
            judul={`Hapus ${p.nomor}?`}
            labelKonfirmasi="Ya, hapus dan kembalikan stok"
            varian="bahaya"
            memproses={memproses}
            konfirmasiNonaktif={!alasanHapus.trim()}
            onKonfirmasi={jalankan}
            onBatal={() => setAksi(null)}
          >
            <p className="text-sm text-slate-700">
              Stok berikut bertambah lagi dan tercatat sebagai mutasi koreksi. Status permintaan menjadi Dibatalkan, dan pemohon melihat alasannya.
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {akanKembali.map((r) => (
                <li key={r.id} className="flex justify-between gap-3">
                  <span className="text-slate-900">{r.barang?.nama ?? 'Barang sudah dinonaktifkan'} ({formatAngka(r.jumlah_disetujui)} {r.barang?.satuan})</span>
                  {r.barang && (
                    <span className="shrink-0 tabular-nums text-slate-700">
                      {formatAngka(r.barang.stok)} menjadi {formatAngka(r.barang.stok + r.jumlah_disetujui)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <label htmlFor="alasanHapus" className="label mt-4">Alasan menghapus (wajib)</label>
            <textarea id="alasanHapus" rows={3} value={alasanHapus} onChange={(e) => setAlasanHapus(e.target.value)} className="input"
              placeholder="Contoh: salah input jumlah, barang dikembalikan utuh" />
          </ConfirmModal>
        </>
      )}
    </>
  )
}

// Batas jumlah yang boleh disetujui, sama dengan aturan di ubah_status_permintaan:
// stok gudang dikurangi jumlah yang diajukan permintaan lain yang masih menunggu.
// Untuk barang yang diminta, jatah permintaan ini sendiri tidak ikut dikurangkan.
function batasSetuju(baris, pengganti) {
  const barang = pengganti ?? baris.barang
  const stok = barang?.stok ?? 0
  const lain = Math.max((barang?.stok_diajukan ?? 0) - (pengganti ? 0 : baris.jumlah_diminta), 0)
  return { stok, lain, batas: Math.max(stok - lain, 0) }
}

// Satu barang yang diminta, dengan jumlah yang disetujui dan tombol ganti barang.
function BarisPeriksa({ baris, pengganti, jumlah, galat, onJumlah, onGanti, onBatalGanti }) {
  const barang = pengganti ?? baris.barang
  const { stok, lain, batas } = batasSetuju(baris, pengganti)
  return (
    <li className="grid gap-3 px-4 py-3 text-sm sm:grid-cols-[1fr_auto]">
      <div className="flex min-w-0 items-start gap-3">
        <FotoBisaDiperbesar key={barang?.kode_unik} barang={barang} className="h-20 w-20" />
        <div className="min-w-0">
          <p className="font-medium text-slate-900">{barang?.nama ?? 'Barang sudah dinonaktifkan'}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-slate-600">
            {barang && <KodeBarang kode={barang.kode_unik} />}
            {!pengganti && <span>Diminta {formatAngka(baris.jumlah_diminta)}</span>}
            <span className={batas < baris.jumlah_diminta ? 'font-medium text-amber-900 dark:text-amber-200' : ''}>
              Stok {formatAngka(stok)} {barang?.satuan}
              {lain > 0 && `, ${formatAngka(lain)} diajukan permintaan lain`}
            </span>
          </div>
          {pengganti && (
            <div className="mt-2 flex items-center gap-2 text-slate-600">
              <FotoBisaDiperbesar barang={baris.barang} className="h-11 w-11" />
              <p>
                Menggantikan {baris.barang?.nama ?? 'barang nonaktif'}, diminta {formatAngka(baris.jumlah_diminta)} {baris.barang?.satuan}
              </p>
            </div>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="btn-sekunder" onClick={onGanti}>
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
              {pengganti ? 'Pilih barang lain' : 'Ganti barang'}
            </button>
            {pengganti && (
              <button type="button" className="btn-sekunder" onClick={onBatalGanti}>
                <Undo2 className="h-4 w-4" aria-hidden="true" />
                Kembalikan
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="sm:w-40">
        <label htmlFor={`setuju-${baris.id}`} className="label">Disetujui{barang && ` (${barang.satuan})`}</label>
        <input id={`setuju-${baris.id}`} type="number" min="0" max={batas} step="1" inputMode="numeric" value={jumlah ?? ''}
          onChange={(e) => onJumlah(e.target.value === '' ? '' : Number(e.target.value))}
          className={`input ${galat ? 'input-error' : ''}`} />
        {galat && <p className="teks-error">{galat}</p>}
      </div>
    </li>
  )
}
