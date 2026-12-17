import './ilustrasiPerbaikan.css'

const KARDUS_MAGENTA = 'fill-primer-100 stroke-primer-700'
const KARDUS_CYAN = 'fill-cyan-100 stroke-cyan-700 dark:fill-cyan-950 dark:stroke-cyan-400'

// Posisi baut, berurutan sesuai giliran dikencangkan.
const BAUT = [
  [76, 126],
  [324, 126],
  [76, 218],
  [324, 218],
]

// Rak barang persediaan yang bautnya dikencangkan satu per satu. Papan bawah
// yang miring menjadi rata saat baut terakhir dikencangkan.
// Tanpa animasi, gambar menampilkan keadaan akhirnya: rak sudah rata.
export default function IlustrasiPerbaikan({ className = '' }) {
  return (
    <svg
      viewBox="0 0 400 280"
      className={className}
      role="img"
      aria-label="Kunci pas mengencangkan baut rak barang satu per satu"
      strokeWidth="2.5"
      strokeLinejoin="round"
    >
      <path d="M36 263H364" className="stroke-slate-300" strokeLinecap="round" />

      <g className="rak-adegan">
        <rect x="70" y="40" width="12" height="222" rx="2" className="fill-slate-300" />
        <rect x="318" y="40" width="12" height="222" rx="2" className="fill-slate-300" />

        <rect x="64" y="120" width="272" height="12" rx="2" className="fill-slate-500" />
        <Kardus x={100} y={71} lebar={62} tinggi={48} warna={KARDUS_MAGENTA} />
        <Kardus x={170} y={87} lebar={44} tinggi={32} warna={KARDUS_CYAN} />
        <Kardus x={240} y={79} lebar={56} tinggi={40} warna={KARDUS_MAGENTA} />

        <g className="rak-papan-bawah">
          <rect x="64" y="212" width="272" height="12" rx="2" className="fill-slate-500" />
          <Kardus x={104} y={175} lebar={50} tinggi={36} warna={KARDUS_CYAN} />
          <Kardus x={162} y={159} lebar={72} tinggi={52} warna={KARDUS_MAGENTA} />
          <Kardus x={242} y={179} lebar={44} tinggi={32} warna={KARDUS_CYAN} />
        </g>

        {BAUT.map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path d="M10 0 5 8.7H-5L-10 0-5-8.7H5Z" className="fill-permukaan stroke-slate-500" />
            <path
              d="M10 0 5 8.7H-5L-10 0-5-8.7H5Z"
              className={`fill-cyan-500 stroke-cyan-800 dark:stroke-cyan-200 rak-baut-${i + 1}`}
            />
          </g>
        ))}

        {/* Kunci pas digambar dengan pusat rahang di titik 0,0 supaya berputar mengelilingi baut. */}
        <g className="rak-kunci">
          <path
            d="M-9 -17A19 19 0 0 1 17 -8L62 -8A8 8 0 0 1 62 8L17 8A19 19 0 0 1 -9 17L-4 10H6L12 0 6 -10H-4Z"
            className="fill-primer-700 stroke-permukaan dark:fill-primer-500"
          />
        </g>
      </g>
    </svg>
  )
}

function Kardus({ x, y, lebar, tinggi, warna }) {
  const tengah = x + lebar / 2
  return (
    <g className={warna}>
      <rect x={x} y={y} width={lebar} height={tinggi} rx="2" />
      <path d={`M${tengah - 5} ${y}v${tinggi * 0.35}h10v-${tinggi * 0.35}`} fill="none" />
    </g>
  )
}
