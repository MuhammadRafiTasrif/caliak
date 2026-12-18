import { PackagePlus } from 'lucide-react'
import StatusBadge, { LABEL_USULAN } from '../StatusBadge'
import { FotoBisaDiperbesar, KodeBarang } from '../barang/TampilanBarang'
import { formatAngka, formatWaktu } from '../../utils/format'

// Barang yang diusulkan: tambah stok barang katalog, atau barang baru.
export function BarangUsulan({ usulan, besar = false }) {
  const u = usulan
  return (
    <div className="flex items-start gap-3">
      {u.foto_url ? (
        <FotoBisaDiperbesar barang={{ nama: u.nama_barang, foto_url: u.foto_url }} className={besar ? 'h-16 w-16' : 'h-12 w-12'} />
      ) : u.item_id ? (
        <FotoBisaDiperbesar barang={u.barang} className={besar ? 'h-16 w-16' : 'h-12 w-12'} />
      ) : (
        <div className={`flex shrink-0 items-center justify-center rounded-lg bg-primer-50 text-primer-700 ${besar ? 'h-16 w-16' : 'h-12 w-12'}`}>
          <PackagePlus className="h-1/2 w-1/2" aria-hidden="true" />
        </div>
      )}
      <div className="min-w-0">
        <p className="font-medium text-slate-900">{u.nama_barang}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          {u.item_id ? (
            <>
              {u.barang && <KodeBarang kode={u.barang.kode_unik} />}
              <span>Tambah stok</span>
            </>
          ) : (
            <span className="rounded bg-primer-50 px-1.5 py-0.5 text-xs font-medium text-primer-800">Belum ada di katalog</span>
          )}
          <span className="font-semibold text-slate-900">{formatAngka(u.jumlah)} {u.satuan}</span>
        </div>
        {u.foto_url && <p className="mt-1 text-xs text-slate-600">Foto contoh barang. Klik foto untuk memperbesar.</p>}
      </div>
    </div>
  )
}

export function KepalaUsulan({ usulan, tampilkanPemohon = false }) {
  const u = usulan
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-slate-600">Nomor</dt>
        <dd className="mt-0.5 flex flex-wrap items-center gap-2">
          <span className="font-mono font-semibold text-slate-900">{u.nomor}</span>
          <StatusBadge status={u.status} label={LABEL_USULAN} />
        </dd>
      </div>
      {tampilkanPemohon && (
        <div>
          <dt className="text-slate-600">Pemohon</dt>
          <dd className="mt-0.5 font-medium text-slate-900">
            {u.pemohon?.nama ?? '-'}
            <span className="block text-xs font-normal text-slate-600">
              {[u.pemohon?.nip, u.pemohon?.unit_kerja].filter(Boolean).join(', ')}
            </span>
          </dd>
        </div>
      )}
      <div>
        <dt className="text-slate-600">Diajukan</dt>
        <dd className="mt-0.5 text-slate-900">{formatWaktu(u.created_at)}</dd>
      </div>
      <div className="sm:col-span-2">
        <dt className="mb-1 text-slate-600">Barang</dt>
        <dd><BarangUsulan usulan={u} besar /></dd>
      </div>
      {u.spesifikasi && (
        <div className="sm:col-span-2">
          <dt className="text-slate-600">Spesifikasi</dt>
          <dd className="mt-0.5 whitespace-pre-line text-slate-900">{u.spesifikasi}</dd>
        </div>
      )}
      <div className="sm:col-span-2">
        <dt className="text-slate-600">Keperluan</dt>
        <dd className="mt-0.5 whitespace-pre-line text-slate-900">{u.keperluan}</dd>
      </div>
      {u.catatan_admin && (
        <div className="sm:col-span-2">
          <dt className="text-slate-600">{u.status === 'ditolak' ? 'Alasan penolakan' : 'Catatan admin'}</dt>
          <dd className="mt-0.5 whitespace-pre-line text-slate-900">{u.catatan_admin}</dd>
        </div>
      )}
    </dl>
  )
}
