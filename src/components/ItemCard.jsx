import { MapPin } from 'lucide-react'
import { FotoBarang, KodeBarang, StokBarang } from './barang/TampilanBarang'

// Kartu barang. `horizontal` untuk daftar ringkas di HP (Kelola Barang),
// tanpa `horizontal` untuk grid katalog. `children` berisi tombol aksi.
// Bila `onBuka` diisi, bagian atas kartu bisa diklik untuk melihat detail barang.
// `tampilKategori={false}` memendekkan kartu; kategori tetap ada di detail barang.
export default function ItemCard({ barang, horizontal = false, tampilKategori = true, onBuka, children }) {
  return (
    <article className={`kartu flex flex-col overflow-hidden ${onBuka ? 'transition-colors hover:border-primer-200' : ''}`}>
      <div className={`relative ${horizontal ? 'flex gap-3 p-4' : ''} ${onBuka ? 'transition-colors hover:bg-primer-50/40' : ''}`}>
        {onBuka && (
          <button type="button" onClick={onBuka} aria-label={`Lihat detail ${barang.nama}`}
            className="absolute inset-0 rounded-t-xl focus-visible:-outline-offset-2" />
        )}
        <FotoBarang
          url={barang.foto_url}
          nama={barang.nama}
          className={horizontal ? 'h-16 w-16' : 'aspect-[4/3] w-full rounded-none rounded-t-xl'}
        />
        <div className={`flex min-w-0 flex-col items-start gap-1.5 ${horizontal ? '' : 'p-4'}`}>
          <h3 className="font-semibold leading-snug text-slate-900">{barang.nama}</h3>
          <KodeBarang kode={barang.kode_unik} />
          {tampilKategori && <p className="text-sm text-slate-600">{barang.kategori?.nama || 'Tanpa kategori'}</p>}
          <StokBarang barang={barang} />
          {barang.lokasi && (
            <p className="flex items-start gap-1 text-sm text-slate-600">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {barang.lokasi}
            </p>
          )}
        </div>
      </div>
      {children && <div className="mt-auto border-t border-slate-100 p-3">{children}</div>}
    </article>
  )
}
