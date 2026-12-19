import { useEffect, useState } from 'react'
import { Loader2, PackagePlus, Search, X } from 'lucide-react'
import { pesanError } from '../../lib/supabaseClient'
import { ambilBarang } from '../../services/itemService'
import { formatAngka } from '../../utils/format'
import useTunda from '../../utils/useTunda'
import { FotoBarang, KodeBarang } from './TampilanBarang'

// Kotak pencarian barang aktif berdasarkan nama atau kode unik.
// `kecuali` berisi id barang yang tidak boleh dipilih. Tautan tambah barang
// baru hanya muncul bila `onTambahBaru` diisi.
export default function CariBarang({ labelId, error, hanyaTersedia = false, kecuali = [], onPilih, onTambahBaru }) {
  const [cari, setCari] = useState('')
  const cariTertunda = useTunda(cari)
  const [hasil, setHasil] = useState([])
  const [memuat, setMemuat] = useState(false)
  const [gagal, setGagal] = useState('')

  useEffect(() => {
    if (!cariTertunda.trim()) {
      setHasil([])
      return
    }
    let batal = false
    setMemuat(true)
    setGagal('')
    ambilBarang({ cari: cariTertunda, status: 'aktif', hanyaBisaDiminta: hanyaTersedia, batas: 8 + kecuali.length })
      .then((data) => !batal && setHasil(data))
      .catch((err) => !batal && setGagal(pesanError(err)))
      .finally(() => !batal && setMemuat(false))
    // Abaikan hasil pencarian lama bila pengguna sudah mengetik kata lain.
    return () => {
      batal = true
    }
  }, [cariTertunda, hanyaTersedia, kecuali.length])

  const bisaDipilih = hasil.filter((b) => !kecuali.includes(b.id))

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        <input type="search" value={cari} onChange={(e) => setCari(e.target.value)} aria-labelledby={labelId}
          className={`input pl-9 pr-11 [&::-webkit-search-cancel-button]:appearance-none ${error ? 'input-error' : ''}`} placeholder="Ketik nama atau kode unik barang" />
        {cari && (
          <button type="button" onClick={() => setCari('')} aria-label="Kosongkan pencarian"
            className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-slate-500 hover:text-slate-700">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {error && <p className="teks-error">{error}</p>}

      {cariTertunda.trim() && (
        <div className="mt-2 rounded-lg border border-slate-200" aria-live="polite">
          {memuat ? (
            <p className="flex items-center gap-2 px-3 py-3 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Mencari barang...
            </p>
          ) : gagal ? (
            <p className="px-3 py-3 text-sm text-red-700 dark:text-red-400">Pencarian gagal: {gagal}</p>
          ) : bisaDipilih.length === 0 ? (
            <p className="px-3 py-3 text-sm text-slate-600">
              Tidak ada barang {hanyaTersedia ? 'lain yang tersedia' : 'aktif'} dengan nama atau kode &ldquo;{cariTertunda}&rdquo;.
            </p>
          ) : (
            <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
              {bisaDipilih.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => onPilih(b)}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50">
                    <FotoBarang url={b.foto_url} nama={b.nama} className="h-10 w-10" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium text-slate-900">{b.nama}</span>
                      <KodeBarang kode={b.kode_unik} />
                    </span>
                    <span className="shrink-0 text-sm text-slate-600">
                      {hanyaTersedia ? `Bisa ${formatAngka(b.stok_bisa_diminta ?? b.stok)}` : formatAngka(b.stok)} {b.satuan}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {onTambahBaru && (
        <button type="button" onClick={onTambahBaru}
          className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primer-700 hover:underline">
          <PackagePlus className="h-4 w-4" aria-hidden="true" />
          Barang belum terdaftar? Tambah barang baru
        </button>
      )}
    </div>
  )
}
