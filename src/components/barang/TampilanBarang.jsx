import { useState } from 'react'
import { Package } from 'lucide-react'
import Modal from '../Modal'
import { formatAngka } from '../../utils/format'

// Potongan tampilan barang yang dipakai di beberapa halaman.

// `utuh` menampilkan seluruh foto tanpa terpotong, untuk tampilan besar.
export function FotoBarang({ url, nama, className = 'h-12 w-12', utuh = false }) {
  const [gagal, setGagal] = useState(false)
  if (!url || gagal) {
    return (
      <div className={`flex shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 ${className}`}>
        <Package className="h-1/3 w-1/3 min-h-5 min-w-5" aria-label="Belum ada foto" />
      </div>
    )
  }
  return (
    <img
      src={url}
      alt={`Foto ${nama}`}
      loading="lazy"
      onError={() => setGagal(true)}
      className={`shrink-0 rounded-lg bg-slate-100 ${utuh ? 'object-contain' : 'object-cover'} ${className}`}
    />
  )
}

// Foto yang bisa diklik untuk dilihat besar. Tanpa foto, hanya ikon biasa.
export function FotoBisaDiperbesar({ barang, className = 'h-16 w-16' }) {
  const [buka, setBuka] = useState(false)
  if (!barang?.foto_url) return <FotoBarang nama={barang?.nama} className={className} />
  // Foto sering ada di baris yang bisa diklik untuk membuka detail. Klik di foto
  // dan di jendela fotonya tidak boleh ikut membuka detail itu.
  return (
    <span className="contents" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={() => setBuka(true)} aria-label={`Perbesar foto ${barang.nama}`}
        className="shrink-0 rounded-lg ring-primer-600 transition-shadow hover:ring-2">
        <FotoBarang url={barang.foto_url} nama={barang.nama} className={className} />
      </button>
      <Modal terbuka={buka} onTutup={() => setBuka(false)} judul={barang.nama} lebar="max-w-xl">
        <FotoBarang url={barang.foto_url} nama={barang.nama} utuh className="aspect-square w-full" />
      </Modal>
    </span>
  )
}

// Foto kecil berjajar untuk daftar, paling banyak `maks`, sisanya ditulis +n.
export function DeretFoto({ daftar, maks = 3 }) {
  const lebih = daftar.length - maks
  return (
    <div className="flex items-center gap-1.5" aria-hidden="true">
      {daftar.slice(0, maks).map((b, i) => (
        <FotoBarang key={b?.kode_unik ?? i} url={b?.foto_url} nama={b?.nama} className="h-10 w-10" />
      ))}
      {lebih > 0 && <span className="text-xs font-medium text-slate-600">+{lebih}</span>}
    </div>
  )
}

// Kode unik selalu tampil dengan huruf tetap supaya mudah dicocokkan
// dengan label di barang (lihat DESIGN.md, motif identitas).
export function KodeBarang({ kode }) {
  return (
    <span className="inline-block whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-700">
      {kode}
    </span>
  )
}

// Jumlah yang masih bisa diminta: stok gudang dikurangi yang sudah diajukan
// di permintaan lain yang menunggu persetujuan.
export function bisaDiminta(barang) {
  return barang.stok_bisa_diminta ?? barang.stok
}

export function kondisiStok(barang) {
  if (barang.stok === 0) return 'habis'
  if (barang.stok_minimum > 0 && barang.stok <= barang.stok_minimum) return 'menipis'
  return 'aman'
}

export function StokBarang({ barang }) {
  const kondisi = kondisiStok(barang)
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="font-semibold tabular-nums text-slate-900">
        {formatAngka(barang.stok)} {barang.satuan}
      </span>
      {kondisi === 'habis' && (
        <span className="rounded bg-red-50 dark:bg-red-950/40 px-1.5 py-0.5 text-xs font-medium text-red-700 dark:text-red-400">Stok habis</span>
      )}
      {kondisi === 'menipis' && (
        <span className="rounded bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-200">
          Menipis (min. {formatAngka(barang.stok_minimum)})
        </span>
      )}
      {barang.stok > 0 && barang.stok_diajukan > 0 && (
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-medium text-slate-700">
          {formatAngka(Math.min(barang.stok_diajukan, barang.stok))} sedang diajukan
        </span>
      )}
    </span>
  )
}
