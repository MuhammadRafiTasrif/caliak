import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Minus, PackagePlus, PackageX, Plus, Search, SearchX } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import Sapaan from '../components/Sapaan'
import EmptyState from '../components/EmptyState'
import Loading from '../components/Loading'
import ItemCard from '../components/ItemCard'
import DetailBarang from '../components/barang/DetailBarang'
import FormUsulan from '../components/usulan/FormUsulan'
import Penomoran from '../components/Penomoran'
import { useAuth } from '../context/AuthContext'
import { usePermintaan } from '../context/PermintaanContext'
import { pesanError } from '../lib/supabaseClient'
import { ambilHalamanBarang, ambilKategori } from '../services/itemService'
import { formatAngka } from '../utils/format'
import useTunda from '../utils/useTunda'
import useHalaman from '../utils/useHalaman'

const UKURAN_HALAMAN = 24

export default function Katalog() {
  const { isAdmin } = useAuth()
  const { keranjang } = usePermintaan()
  const [daftar, setDaftar] = useState([])
  const [total, setTotal] = useState(0)
  const [kategori, setKategori] = useState([])
  const [memuat, setMemuat] = useState(true)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState(null)
  // { barang } saat form usulan terbuka; barang null untuk barang yang belum ada di katalog.
  const [usulan, setUsulan] = useState(null)

  const [cari, setCari] = useState('')
  const [kategoriId, setKategoriId] = useState('')
  const [hanyaTersedia, setHanyaTersedia] = useState(true)
  const cariTertunda = useTunda(cari)
  const { halaman, keHalaman, keAwal } = useHalaman(`${cariTertunda}|${kategoriId}|${hanyaTersedia}`)

  const muat = useCallback(async () => {
    setMemuat(true)
    setError('')
    try {
      const hasil = await ambilHalamanBarang({
        cari: cariTertunda,
        kategoriId,
        hanyaTersedia,
        status: 'aktif',
        halaman,
        ukuran: UKURAN_HALAMAN,
      })
      setDaftar(hasil.data)
      setTotal(hasil.total)
    } catch (err) {
      if (err.code === 'PGRST103') keAwal()
      else setError(pesanError(err))
    } finally {
      setMemuat(false)
    }
    // keAwal sengaja tidak ikut: fungsinya dibuat ulang setiap render.
  }, [cariTertunda, kategoriId, hanyaTersedia, halaman])

  useEffect(() => {
    muat()
  }, [muat])

  useEffect(() => {
    ambilKategori().then(setKategori).catch(() => {})
  }, [])

  const jumlahDipilih = keranjang.length

  return (
    <div className={jumlahDipilih > 0 ? 'pb-24' : ''}>
      <Sapaan />
      <PageHeader
        judul="Katalog Barang"
        keterangan="Pilih barang dan jumlahnya, lalu ajukan permintaan. Barang yang stoknya habis atau belum ada di katalog bisa diusulkan untuk dibeli."
        aksi={
          <button type="button" className="btn-sekunder" onClick={() => setUsulan({ barang: null })}>
            <PackagePlus className="h-4 w-4" aria-hidden="true" />
            Usulkan barang baru
          </button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_14rem]">
        <div className="relative">
          <label htmlFor="cari" className="sr-only">Cari nama atau kode barang</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input id="cari" type="search" value={cari} onChange={(e) => setCari(e.target.value)} className="input pl-9"
            placeholder="Cari nama atau kode barang" />
        </div>
        <div>
          <label htmlFor="filterKategori" className="sr-only">Kategori</label>
          <select id="filterKategori" value={kategoriId} onChange={(e) => setKategoriId(e.target.value)} className="input">
            <option value="">Semua kategori</option>
            {kategori.map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}
          </select>
        </div>
      </div>
      <label className="mb-4 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={hanyaTersedia} onChange={(e) => setHanyaTersedia(e.target.checked)}
          className="h-5 w-5 accent-primer-700" />
        Hanya tampilkan barang yang tersedia
      </label>
      {hanyaTersedia && (
        <p className="-mt-3 mb-4 text-sm text-slate-600">Hilangkan centang untuk melihat barang yang stoknya habis dan mengusulkannya.</p>
      )}

      {memuat && daftar.length === 0 ? (
        <div className="kartu"><Loading teks="Memuat katalog barang..." /></div>
      ) : error ? (
        <div className="kartu">
          <EmptyState ikon={AlertTriangle} judul="Katalog gagal dimuat" pesan={error}
            aksi={<button type="button" className="btn-sekunder" onClick={muat}>Coba lagi</button>} />
        </div>
      ) : daftar.length === 0 ? (
        <div className="kartu">
          {cariTertunda || kategoriId ? (
            <EmptyState ikon={SearchX} judul="Tidak ada barang yang cocok"
              pesan={hanyaTersedia
                ? 'Coba kata lain, atau hilangkan centang "Hanya tampilkan barang yang tersedia". Bila barangnya memang belum ada, usulkan untuk dibeli.'
                : 'Coba kata pencarian atau kategori lain. Bila barangnya memang belum ada, usulkan untuk dibeli.'}
              aksi={
                <button type="button" className="btn-sekunder" onClick={() => setUsulan({ barang: null })}>
                  <PackagePlus className="h-4 w-4" aria-hidden="true" />
                  Usulkan barang baru
                </button>
              } />
          ) : (
            <EmptyState ikon={PackageX} judul={hanyaTersedia ? 'Belum ada barang yang tersedia' : 'Katalog masih kosong'}
              pesan={isAdmin ? 'Tambah stok lewat menu Barang Masuk.' : 'Admin belum mencatat stok barang. Hubungi pengelola barang.'} />
          )}
        </div>
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-600" aria-live="polite">{formatAngka(total)} barang</p>
          {/* Kartu mendatar: sebagian besar barang dari SAKTI belum punya foto,
              jadi daftar padat lebih cepat dibaca daripada kotak foto besar. */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {daftar.map((b) => (
              <ItemCard key={b.id} barang={b} horizontal onBuka={() => setDetail(b)}>
                <PilihBarang barang={b} onUsulkan={() => setUsulan({ barang: b })} />
              </ItemCard>
            ))}
          </div>
          <Penomoran halaman={halaman} total={total} ukuran={UKURAN_HALAMAN} onPindah={keHalaman} sibuk={memuat}
            label="Halaman katalog" />
        </>
      )}

      <DetailBarang barang={detail} onTutup={() => setDetail(null)}>
        {detail && (
          <PilihBarang barang={detail} onUsulkan={() => {
            setUsulan({ barang: detail })
            setDetail(null)
          }} />
        )}
      </DetailBarang>

      {usulan && <FormUsulan barang={usulan.barang} onTutup={() => setUsulan(null)} />}

      {jumlahDipilih > 0 && (
        // Admin: geser ke kanan selebar sidebar (w-72). Pemohon di HP: di atas menu bawah.
        <div className={`fixed inset-x-0 z-20 px-4 sm:px-6 ${
          isAdmin ? 'bottom-4 lg:pl-[calc(18rem+2.5rem)] lg:pr-10' : 'bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4'
        }`}>
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-xl latar-merek-datar px-4 py-3 text-white shadow-lg" data-gelap>
            <p className="text-sm">
              <strong>{jumlahDipilih} barang</strong> dipilih
            </p>
            <Link to="/permintaan/baru" className="btn bg-white text-fuchsia-800 hover:bg-fuchsia-50">
              Lanjut ajukan
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

// Tombol pilih, atau pengatur jumlah bila barang sudah ada di keranjang.
// Barang yang stoknya habis tidak bisa diminta, tetapi bisa diusulkan untuk dibeli.
function PilihBarang({ barang, onUsulkan }) {
  const { keranjang, tambahKeKeranjang, ubahJumlah, hapusDariKeranjang } = usePermintaan()
  const dipilih = keranjang.find((k) => k.id === barang.id)

  if (barang.stok === 0) {
    return (
      <button type="button" className="btn-sekunder w-full" onClick={onUsulkan}>
        <PackagePlus className="h-4 w-4" aria-hidden="true" />
        Usulkan pengadaan
      </button>
    )
  }

  if (!dipilih) {
    return (
      <button type="button" className="btn-sekunder w-full" onClick={() => tambahKeKeranjang(barang)}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        Pilih barang ini
      </button>
    )
  }

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm font-medium text-primer-800">Dipilih</span>
      <div className="flex items-center gap-1" role="group" aria-label={`Jumlah ${barang.nama}`}>
        <button type="button" className="btn-sekunder h-11 w-11 px-0"
          onClick={() => (dipilih.jumlah <= 1 ? hapusDariKeranjang(barang.id) : ubahJumlah(barang.id, dipilih.jumlah - 1))}
          aria-label={dipilih.jumlah <= 1 ? 'Batalkan pilihan' : 'Kurangi satu'}>
          <Minus className="h-4 w-4" />
        </button>
        <span className="min-w-[3rem] text-center text-sm font-semibold tabular-nums" aria-live="polite">
          {dipilih.jumlah} {barang.satuan}
        </span>
        <button type="button" className="btn-sekunder h-11 w-11 px-0" disabled={dipilih.jumlah >= barang.stok}
          onClick={() => ubahJumlah(barang.id, dipilih.jumlah + 1)} aria-label="Tambah satu">
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
