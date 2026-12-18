import StatusBadge from '../StatusBadge'
import { FotoBisaDiperbesar, KodeBarang } from '../barang/TampilanBarang'
import { formatAngka, formatTanggal, formatWaktu } from '../../utils/format'

// Baris yang diganti admin dipasangkan dengan barang penggantinya.
function pasangkanPengganti(rincian) {
  const pengganti = new Map(rincian.filter((r) => r.menggantikan).map((r) => [r.menggantikan, r]))
  return rincian.filter((r) => !r.menggantikan).map((r) => ({ ...r, pengganti: pengganti.get(r.id) }))
}

// Barang yang akhirnya dipakai tiap baris: pengganti bila ada.
export function barangPermintaan(rincian) {
  return pasangkanPengganti(rincian).map((r) => (r.pengganti ?? r).barang)
}

// "Ballpoint Pilot, Map Gobi, dan 2 barang lain"
export function ringkasBarang(rincian) {
  const nama = barangPermintaan(rincian).map((b) => b?.nama ?? 'Barang nonaktif')
  if (nama.length <= 2) return nama.join(', ')
  return `${nama.slice(0, 2).join(', ')}, dan ${nama.length - 2} barang lain`
}

export function KepalaPermintaan({ permintaan, tampilkanPemohon = false }) {
  const p = permintaan
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-slate-600">Nomor</dt>
        <dd className="mt-0.5 flex flex-wrap items-center gap-2">
          <span className="font-mono font-semibold text-slate-900">{p.nomor}</span>
          <StatusBadge status={p.status} />
        </dd>
      </div>
      {tampilkanPemohon && (
        <div>
          <dt className="text-slate-600">Pemohon</dt>
          <dd className="mt-0.5 font-medium text-slate-900">
            {p.pemohon?.nama ?? '-'}
            <span className="block text-xs font-normal text-slate-600">
              {[p.pemohon?.nip, p.pemohon?.unit_kerja].filter(Boolean).join(', ')}
            </span>
          </dd>
        </div>
      )}
      <div>
        <dt className="text-slate-600">Diajukan</dt>
        <dd className="mt-0.5 text-slate-900">{formatWaktu(p.created_at)}</dd>
      </div>
      <div>
        <dt className="text-slate-600">Dibutuhkan</dt>
        <dd className="mt-0.5 text-slate-900">{formatTanggal(p.tanggal_dibutuhkan)}</dd>
      </div>
      <div className="sm:col-span-2">
        <dt className="text-slate-600">Keperluan</dt>
        <dd className="mt-0.5 whitespace-pre-line text-slate-900">{p.keperluan}</dd>
      </div>
      {p.catatan_admin && (
        <div className="sm:col-span-2">
          <dt className="text-slate-600">{p.status === 'ditolak' ? 'Alasan penolakan' : 'Catatan admin'}</dt>
          <dd className="mt-0.5 whitespace-pre-line text-slate-900">{p.catatan_admin}</dd>
        </div>
      )}
    </dl>
  )
}

// Daftar barang yang diminta, hanya baca.
export function RincianBarang({ rincian }) {
  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
      {pasangkanPengganti(rincian).map((r) => (
        <li key={r.id} className="space-y-3 px-4 py-3 text-sm">
          <BarisBarang barang={r.barang}>
            <p className="text-slate-700">Diminta {formatAngka(r.jumlah_diminta)} {r.barang?.satuan}</p>
            {!r.pengganti && <JumlahDisetujui baris={r} />}
          </BarisBarang>
          {r.pengganti && (
            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <p className="mb-1 text-slate-600">Diganti admin dengan</p>
              <BarisBarang barang={r.pengganti.barang}>
                <JumlahDisetujui baris={r.pengganti} />
              </BarisBarang>
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}

function BarisBarang({ barang, children }) {
  return (
    <div className="flex items-start gap-3">
      <FotoBisaDiperbesar barang={barang} className="h-14 w-14" />
      <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="font-medium text-slate-900">{barang?.nama ?? 'Barang sudah dinonaktifkan'}</p>
          {barang && <KodeBarang kode={barang.kode_unik} />}
        </div>
        <div className="text-right tabular-nums">{children}</div>
      </div>
    </div>
  )
}

// Kuning bila kurang dari yang diminta.
function JumlahDisetujui({ baris }) {
  if (baris.jumlah_disetujui === null) return null
  const kurang = baris.jumlah_disetujui < baris.jumlah_diminta
  return (
    <p className={`font-semibold ${kurang ? 'text-amber-900 dark:text-amber-200' : 'text-slate-900'}`}>
      Disetujui {formatAngka(baris.jumlah_disetujui)} {baris.barang?.satuan}
    </p>
  )
}
