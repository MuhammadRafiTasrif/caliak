import './antarPaket.css'

// Mobil boks mengantar paket ke kantor, berulang terus (lihat antarPaket.css).
export default function IlustrasiAntar({ className = '' }) {
  return (
    <svg viewBox="0 0 240 96" className={className} aria-hidden="true" strokeWidth="2" strokeLinejoin="round">
      <path d="M4 87H236" className="stroke-slate-300" strokeLinecap="round" />

      {/* Kantor */}
      <path d="M170 50 199 30 228 50" className="fill-none stroke-slate-400" strokeLinecap="round" />
      <rect x="174" y="48" width="50" height="38" rx="2" className="fill-slate-100 stroke-slate-400" />
      <rect x="181" y="62" width="14" height="24" rx="1.5" className="fill-primer-100 stroke-primer-700" />
      <rect x="204" y="57" width="12" height="10" rx="1" className="fill-cyan-100 stroke-cyan-700 dark:fill-cyan-950 dark:stroke-cyan-400" />

      {/* Paket, posisi akhirnya di tanah di samping pintu */}
      <g transform="translate(156 73)">
        <g className="antar-kardus">
          <rect width="15" height="13" rx="1.5" className="fill-amber-200 stroke-amber-700 dark:fill-amber-900 dark:stroke-amber-400" />
          <path d="M7.5 0V13" className="stroke-amber-700 dark:stroke-amber-400" />
        </g>
      </g>

      {/* Mobil boks, posisi diamnya parkir di depan kantor */}
      <g transform="translate(84 52)">
        <g className="antar-mobil">
          <rect width="46" height="27" rx="3" className="fill-primer-700 dark:fill-primer-500" />
          <path d="M46 8H56L64 17V27H46Z" className="fill-primer-800 dark:fill-primer-600" />
          <path d="M49 11H55L60 17H49Z" className="fill-cyan-100 dark:fill-cyan-950" />
          <path d="M7 9H29" className="stroke-white/70" strokeLinecap="round" />
          <path d="M7 15H21" className="stroke-white/70" strokeLinecap="round" />
          {[13, 52].map((x) => (
            <g key={x} transform={`translate(${x} 28)`}>
              <g className="antar-roda">
                <circle r="6.5" className="fill-slate-700 stroke-permukaan" />
                <path d="M0 -3.5V3.5M-3.5 0H3.5" className="stroke-slate-300" strokeLinecap="round" />
              </g>
            </g>
          ))}
        </g>
      </g>
    </svg>
  )
}
