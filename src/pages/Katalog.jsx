import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Minus, PackagePlus, PackageX, Plus, Search, SearchX } from 'lucide-react'
import PageHeader from '../components/PageHeader'
import Sapaan from '../components/Sapaan'
import EmptyState from '../components/EmptyState'
import Loading from '../components/Loading'
import ItemCard from '../components/ItemCard'
import DetailBarang from '../components/barang/DetailBarang'
import { bisaDiminta } from '../components/barang/TampilanBarang'
import FormUsulan from '../components/usulan/FormUsulan'
import Penomoran from '../components/Penomoran'
import { useAuth } from '../context/AuthContext'
import { usePermintaan } from '../context/PermintaanContext'
import { pesanError } from '../lib/supabaseClient'
import { ambilHalamanBarang } from '../services/itemService'
import { formatAngka } from '../utils/format'
import useTunda from '../utils/useTunda'
import useHalaman from '../utils/useHalaman'

const UKURAN_HALAMAN = 24

export default function Katalog() {
  const { isAdmin } = useAuth()
  const { keranjang } = usePermintaan()
  const [daftar, setDaftar] = useState([])
  const [total, setTotal] = useState(0)
  const [memuat, setMemuat] = useState(true)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState(null)
  // { barang, jenis } saat form usulan terbuka. barang diisi dari kartu yang stoknya habis;
  // tanpa barang, pengguna memilih sendiri dengan jenis sebagai pilihan awal ('katalog' | 'baru').
  const [usulan, setUsulan] = useState(null)

  const [cari, setCari] = useState('')
  const [hanyaTersedia, setHanyaTersedia] = useState(true)
  const cariTertunda = useTunda(cari)
  const { halaman, keHalaman, keAwal } = useHalaman(`${cariTertunda}|${hanyaTersedia}`)

  const muat = useCallback(async () => {
    setMemuat(true)
    setError('')
    try {
      const hasil = await ambilHalamanBarang({
        cari: cariTertunda,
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
  }, [cariTertunda, hanyaTersedia, halaman])

  useEffect(() => {
    muat()
  }, [muat])

  const jumlahDipilih = keranjang.length

  return (
    <div className={jumlahDipilih > 0 ? 'pb-24' : ''}>
      <Sapaan />
      <PageHeader
        judul="Katalog Barang"
        keterangan="Pilih barang dan jumlahnya, lalu ajukan permintaan. Barang yang perlu ditambah stoknya atau belum ada di katalog bisa diusulkan untuk dibeli."
        aksi={
          <button type="button" className="btn-sekunder" onClick={() => setUsulan({ barang: null, jenis: 'katalog' })}>
            <PackagePlus className="h-4 w-4" aria-hidden="true" />
            Usulkan pengadaan
          </button>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <label htmlFor="cari" className="sr-only">Cari nama atau kode barang</label>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input id="cari" type="search" value={cari} onChange={(e) => setCari(e.target.value)} className="input pl-9"
            placeholder="Cari nama atau kode barang" />
        </div>
        {/* Dua pilihan tampilan stok. Barang yang stoknya habis hanya muncul di "Semua barang",
            dan di sanalah tombol usulan pengadaannya. */}
        <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-slate-300 bg-permukaan sm:w-72" role="group" aria-label="Tampilkan barang">
          {[[true, 'Stok tersedia'], [false, 'Semua barang']].map(([nilai, label]) => (
            <button key={label} type="button" aria-pressed={hanyaTersedia === nilai} onClick={() => setHanyaTersedia(nilai)}
              className={`min-h-11 px-3 text-sm font-medium transition-colors ${
                hanyaTersedia === nilai ? 'latar-merek-datar text-white' : 'text-slate-700 hover:bg-slate-100'
              }`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {memuat && daftar.length === 0 ? (
        <div className="kartu"><Loading teks="Memuat katalog barang..." /></div>
      ) : error ? (
        <div className="kartu">
          <EmptyState ikon={AlertTriangle} judul="Katalog gagal dimuat" pesan={error}
            aksi={<button type="button" className="btn-sekunder" onClick={muat}>Coba lagi</button>} />
        </div>
      ) : daftar.length === 0 ? (
        <div className="kartu">
          {cariTertunda ? (
            <EmptyState ikon={SearchX} judul="Tidak ada barang yang cocok"
              pesan={hanyaTersedia
                ? 'Coba kata lain, atau pilih "Semua barang" untuk ikut mencari barang yang stoknya habis. Bila barangnya memang belum ada, usulkan untuk dibeli.'
                : 'Coba kata pencarian lain. Bila barangnya memang belum ada, usulkan untuk dibeli.'}
              aksi={
                <button type="button" className="btn-sekunder" onClick={() => setUsulan({ barang: null, jenis: 'baru' })}>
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
              <ItemCard key={b.id} barang={b} horizontal tampilKategori={false} onBuka={() => setDetail(b)}>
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

      {usulan && <FormUsulan barang={usulan.barang} jenisAwal={usulan.jenis} onTutup={() => setUsulan(null)} />}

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

  // Stok masih ada di gudang, tetapi seluruhnya sudah diajukan orang lain.
  const bisa = bisaDiminta(barang)
  if (bisa === 0 && !dipilih) {
    return (
      <p className="flex min-h-11 items-center rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Belum bisa diminta: seluruh stok sudah diajukan dan menunggu persetujuan admin.
      </p>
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
        <button type="button" className="btn-sekunder h-11 w-11 px-0" disabled={dipilih.jumlah >= bisa}
          onClick={() => ubahJumlah(barang.id, dipilih.jumlah + 1)} aria-label="Tambah satu">
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
