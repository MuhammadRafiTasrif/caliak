import Modal from '../Modal'
import { FotoBarang, KodeBarang, StokBarang } from './TampilanBarang'

// Barang dalam ukuran besar, dibuka dari kartu Katalog.
// `children` berisi tombol pilih dan pengatur jumlah.
export default function DetailBarang({ barang, onTutup, children }) {
  return (
    <Modal terbuka={Boolean(barang)} onTutup={onTutup} judul={barang?.nama} lebar="max-w-2xl">
      {barang && (
        <div className="space-y-5">
          <FotoBarang url={barang.foto_url} nama={barang.nama} utuh
            className={barang.foto_url ? 'h-64 w-full sm:h-96' : 'h-40 w-full'} />
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <Baris label="Stok"><StokBarang barang={barang} /></Baris>
            <Baris label="Kode barang"><KodeBarang kode={barang.kode_unik} /></Baris>
            <Baris label="Kategori">{barang.kategori?.nama || 'Tanpa kategori'}</Baris>
            {barang.lokasi && <Baris label="Lokasi">{barang.lokasi}</Baris>}
            {barang.deskripsi && (
              <div className="sm:col-span-2">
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
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className="mt-0.5 text-slate-900">{children}</dd>
    </div>
  )
}
