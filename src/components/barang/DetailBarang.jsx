import Modal from '../Modal'
import { FotoBarang, KodeBarang, StokBarang } from './TampilanBarang'

// Barang dalam ukuran besar, dibuka dari kartu Katalog.
// `children` berisi tombol pilih dan pengatur jumlah.
export default function DetailBarang({ barang, onTutup, children }) {
  return (
    <Modal terbuka={Boolean(barang)} onTutup={onTutup} judul={barang?.nama} lebar="max-w-2xl">
      {barang && (
        <div className="space-y-4 sm:space-y-5">
          {/* Di HP foto dibuat pendek supaya detail dan tombol pilih terlihat tanpa menggulir. */}
          <FotoBarang url={barang.foto_url} nama={barang.nama} utuh
            className={barang.foto_url ? 'h-44 w-full sm:h-80' : 'h-20 w-full sm:h-32'} />
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:gap-x-6 sm:text-base">
            <Baris label="Stok"><StokBarang barang={barang} /></Baris>
            <Baris label="Kategori">{barang.kategori?.nama || 'Tanpa kategori'}</Baris>
            <Baris label="Kode barang"><KodeBarang kode={barang.kode_unik} /></Baris>
            {barang.lokasi && <Baris label="Lokasi">{barang.lokasi}</Baris>}
            {barang.deskripsi && (
              <div className="col-span-2">
                <Baris label="Deskripsi"><span className="whitespace-pre-line">{barang.deskripsi}</span></Baris>
              </div>
            )}
          </dl>
          <div className="border-t border-slate-100 pt-4">{children}</div>
        </div>
      )}
    </Modal>
  )
}

function Baris({ label, children }) {
  return (
    <div>
      <dt className="text-xs text-slate-600 sm:text-sm">{label}</dt>
      <dd className="mt-0.5 text-slate-900">{children}</dd>
    </div>
  )
}
