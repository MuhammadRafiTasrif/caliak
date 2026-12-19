import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { AlertTriangle, LayoutGrid, Loader2, Minus, PackagePlus, PackageSearch, Plus, Send, ShoppingBasket, Trash2 } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import EmptyState from '../../components/EmptyState'
import Loading from '../../components/Loading'
import { FotoBarang, KodeBarang } from '../../components/barang/TampilanBarang'
import FormUsulan from '../../components/usulan/FormUsulan'
import { usePermintaan } from '../../context/PermintaanContext'
import { pesanError } from '../../lib/supabaseClient'
import { ambilBarangDenganId } from '../../services/itemService'
import { buatPermintaan } from '../../services/requestService'
import { formatAngka, hariIni } from '../../utils/format'

export default function BuatPermintaan() {
  const navigate = useNavigate()
  const { keranjang, setKeranjang, ubahJumlah, hapusDariKeranjang, kosongkanKeranjang } = usePermintaan()
  const [menyegarkan, setMenyegarkan] = useState(true)
  const [errorSegar, setErrorSegar] = useState('')
  const [keperluan, setKeperluan] = useState('')
  const [tanggal, setTanggal] = useState(hariIni())
  const [errors, setErrors] = useState({})
  const [mengirim, setMengirim] = useState(false)
  // Jenis usulan yang sedang dibuka: 'katalog' (tambah stok) atau 'baru'.
  const [usul, setUsul] = useState(null)
  const formUsulan = usul && <FormUsulan jenisAwal={usul} onTutup={() => setUsul(null)} />

  // Perbarui nama dan stok isi keranjang dari database, sekali saat halaman dibuka.
  useEffect(() => {
    let batal = false
    const ids = keranjang.map((b) => b.id)
    ambilBarangDenganId(ids)
      .then((terbaru) => {
        if (batal) return
        const peta = new Map(terbaru.map((b) => [b.id, b]))
        const hilang = keranjang.filter((b) => !peta.get(b.id)?.is_active)
        if (hilang.length > 0) {
          toast(`${hilang.map((b) => b.nama).join(', ')} sudah tidak tersedia dan dikeluarkan dari daftar.`, { duration: 6000 })
        }
        setKeranjang((isi) =>
          isi
            .filter((b) => peta.get(b.id)?.is_active)
            .map((b) => {
              const t = peta.get(b.id)
              const bisa = t.stok_bisa_diminta ?? t.stok
              return { ...b, nama: t.nama, satuan: t.satuan, stok: t.stok, bisa, foto_url: t.foto_url, jumlah: Math.min(b.jumlah, bisa) }
            }),
        )
      })
      .catch((err) => !batal && setErrorSegar(pesanError(err)))
      .finally(() => !batal && setMenyegarkan(false))
    return () => {
      batal = true
    }
    // Sengaja hanya saat halaman dibuka, bukan setiap isi keranjang berubah.
  }, [])

  function validasi() {
    const e = {}
    keranjang.forEach((b) => {
      const bisa = b.bisa ?? b.stok
      if (b.stok === 0) e[b.id] = 'Stok habis. Hapus barang ini dari daftar.'
      else if (bisa === 0) e[b.id] = 'Seluruh stok sudah diajukan dan menunggu persetujuan admin. Hapus barang ini dari daftar.'
      else if (!Number.isInteger(b.jumlah) || b.jumlah < 1) e[b.id] = 'Isi jumlah, minimal 1.'
      else if (b.jumlah > bisa) e[b.id] = `Maksimal ${formatAngka(bisa)} ${b.satuan}.`
    })
    if (!keperluan.trim()) e.keperluan = 'Tulis untuk apa barang ini dibutuhkan.'
    if (!tanggal) e.tanggal = 'Tanggal dibutuhkan wajib diisi.'
    else if (tanggal < hariIni()) e.tanggal = 'Tanggal tidak boleh sebelum hari ini.'
    return e
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const hasil = validasi()
    setErrors(hasil)
    if (Object.keys(hasil).length > 0) return

    setMengirim(true)
    try {
      await buatPermintaan({
        keperluan: keperluan.trim(),
        tanggalDibutuhkan: tanggal,
        items: keranjang.map((b) => ({ item_id: b.id, jumlah: b.jumlah })),
      })
      kosongkanKeranjang()
      toast.success('Permintaan diajukan. Admin akan memeriksanya.')
      navigate('/permintaan-saya')
    } catch (err) {
      toast.error(pesanError(err), { duration: 7000 })
    } finally {
      setMengirim(false)
    }
  }

  if (menyegarkan && keranjang.length > 0) {
    return (
      <>
        <PageHeader judul="Buat Permintaan" />
        <div className="kartu"><Loading teks="Memeriksa stok terbaru barang yang dipilih..." /></div>
      </>
    )
  }

  if (keranjang.length === 0) {
    return (
      <>
        <PageHeader judul="Buat Permintaan" />
        <div className="kartu">
          <EmptyState ikon={ShoppingBasket} judul="Belum ada barang yang dipilih"
            pesan="Pilih barang dan jumlahnya di Katalog, lalu kembali ke halaman ini untuk mengajukan."
            aksi={
              <Link to="/katalog" className="btn-primer">
                <LayoutGrid className="h-4 w-4" aria-hidden="true" />
                Buka Katalog
              </Link>
            } />
        </div>
        <div className="kartu mt-4"><PilihanUsulan onPilih={setUsul} /></div>
        {formUsulan}
      </>
    )
  }

  return (
    <>
      <PageHeader
        judul="Buat Permintaan"
        keterangan="Admin memeriksa permintaan Anda. Setelah disetujui, barang bisa diambil dan stok berkurang. Tandai diterima di Permintaan Saya setelah barangnya Anda ambil."
      />

      {errorSegar && (
        <p className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 px-3 py-2.5 text-sm text-amber-900 dark:text-amber-200" role="alert">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Stok terbaru gagal diperiksa ({errorSegar}). Permintaan tetap bisa diajukan, stok dicek ulang saat dikirim.
        </p>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <section className="kartu" aria-labelledby="judul-daftar">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <h2 id="judul-daftar" className="font-semibold text-slate-900">Barang diminta ({keranjang.length})</h2>
            <Link to="/katalog" className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-primer-700 hover:underline">
              + Tambah barang
            </Link>
          </div>
          <ul className="divide-y divide-slate-100">
            {keranjang.map((b) => (
              <li key={b.id} className="px-5 py-4">
                <div className="flex gap-3">
                  <FotoBarang url={b.foto_url} nama={b.nama} className="h-14 w-14" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">{b.nama}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                      <KodeBarang kode={b.kode_unik} />
                      <span>
                        Bisa diminta {formatAngka(b.bisa ?? b.stok)} {b.satuan}
                        {(b.bisa ?? b.stok) < b.stok && `, ${formatAngka(b.stok - (b.bisa ?? b.stok))} sudah diajukan`}
                      </span>
                    </div>
                  </div>
                </div>
                <label htmlFor={`jumlah-${b.id}`} className="label mt-3 sm:pl-[4.25rem]">Jumlah ({b.satuan})</label>
                <div className="flex items-center justify-between gap-2 sm:justify-start sm:pl-[4.25rem]">
                  {/* Tombol kurang dan tambah untuk jempol; angkanya tetap bisa diketik untuk jumlah besar. */}
                  <div className="flex items-center gap-1" role="group" aria-label={`Jumlah ${b.nama}`}>
                    <button type="button" className="btn-sekunder h-11 w-11 px-0" aria-label="Kurangi satu"
                      disabled={!Number.isFinite(b.jumlah) || b.jumlah <= 1}
                      onClick={() => ubahJumlah(b.id, b.jumlah - 1)}>
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <input id={`jumlah-${b.id}`} type="number" min="1" max={b.bisa ?? b.stok} step="1" inputMode="numeric"
                      value={Number.isFinite(b.jumlah) ? b.jumlah : ''}
                      onChange={(e) => ubahJumlah(b.id, e.target.value === '' ? NaN : Number(e.target.value))}
                      className={`input w-20 text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${errors[b.id] ? 'input-error' : ''}`} />
                    <button type="button" className="btn-sekunder h-11 w-11 px-0" aria-label="Tambah satu"
                      disabled={Number.isFinite(b.jumlah) && b.jumlah >= (b.bisa ?? b.stok)}
                      onClick={() => ubahJumlah(b.id, Number.isFinite(b.jumlah) ? b.jumlah + 1 : 1)}>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <button type="button" className="btn-sekunder h-11 w-11 px-0 text-red-700 dark:text-red-400 sm:ml-4"
                    onClick={() => hapusDariKeranjang(b.id)} aria-label={`Hapus ${b.nama} dari permintaan`} title="Hapus dari permintaan">
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                {errors[b.id] && <p className="teks-error sm:pl-[4.25rem]">{errors[b.id]}</p>}
              </li>
            ))}
          </ul>
          <div className="border-t border-slate-100"><PilihanUsulan onPilih={setUsul} /></div>
        </section>

        <section className="kartu space-y-4 p-5" aria-labelledby="judul-detail">
          <h2 id="judul-detail" className="font-semibold text-slate-900">Detail permintaan</h2>
          <div>
            <label htmlFor="keperluan" className="label">Keperluan</label>
            <textarea id="keperluan" rows={4} value={keperluan} onChange={(e) => setKeperluan(e.target.value)}
              className={`input ${errors.keperluan ? 'input-error' : ''}`}
              placeholder="Contoh: kebutuhan ATK pelatihan petugas Susenas" />
            {errors.keperluan && <p className="teks-error">{errors.keperluan}</p>}
          </div>
          <div>
            <label htmlFor="tanggal" className="label">Tanggal dibutuhkan</label>
            <input id="tanggal" type="date" min={hariIni()} value={tanggal} onChange={(e) => setTanggal(e.target.value)}
              className={`input ${errors.tanggal ? 'input-error' : ''}`} />
            {errors.tanggal && <p className="teks-error">{errors.tanggal}</p>}
          </div>
          <button type="submit" className="btn-primer w-full" disabled={mengirim}>
            {mengirim ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
            {mengirim ? 'Mengajukan...' : 'Ajukan permintaan'}
          </button>
        </section>
      </form>
      {formUsulan}
    </>
  )
}

// Dua jalan usulan pengadaan: tambah stok barang yang sudah ada di katalog,
// atau barang yang belum ada. Stok tidak berubah sampai barangnya dibeli PBJ.
function PilihanUsulan({ onPilih }) {
  return (
    <div className="px-5 py-4">
      <h2 className="font-semibold text-slate-900">Usulkan pengadaan</h2>
      <p className="mt-0.5 text-sm text-slate-600">Untuk barang yang stoknya perlu ditambah, atau yang belum ada di katalog.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button type="button" className="btn-sekunder justify-start text-left" onClick={() => onPilih('katalog')}>
          <PackageSearch className="h-4 w-4 shrink-0" aria-hidden="true" />
          Sudah ada di katalog
        </button>
        <button type="button" className="btn-sekunder justify-start text-left" onClick={() => onPilih('baru')}>
          <PackagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
          Belum ada di katalog
        </button>
      </div>
    </div>
  )
}
