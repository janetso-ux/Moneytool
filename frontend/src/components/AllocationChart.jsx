import { arcPath, computeArcs, DONUT_SIZE, DONUT_STROKE } from '../donut'
import { formatConverted } from '../currency'

// Fixed categorical order + colors (colorblind-safe, Okabe-Ito derived).
// Never reassign a color based on which types are present — always look up by name.
const COLORS = {
  Stock: '#0072B2',
  ETF: '#E69F00',
  Crypto: '#009E73',
  Other: '#CC79A7',
}

export default function AllocationChart({ allocation, currency = 'USD', fxRate }) {
  if (!allocation || allocation.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-400">
        Add holdings to see your allocation
      </div>
    )
  }

  const arcs = computeArcs(allocation.map((s) => ({ ...s, value: s.value })))

  return (
    <div className="flex flex-col items-center gap-4">
      <svg viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`} width={200} height={200} role="img" aria-label="Portfolio allocation by asset type">
        {arcs.map((slice) => (
          <path
            key={slice.asset_type}
            d={arcPath(slice.start, slice.end)}
            fill="none"
            stroke={COLORS[slice.asset_type] || '#94a3b8'}
            strokeWidth={DONUT_STROKE}
            strokeLinecap="round"
          >
            <title>
              {slice.asset_type}: {formatConverted(slice.value, currency, fxRate)} ({slice.pct.toFixed(1)}%)
            </title>
          </path>
        ))}
      </svg>
      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2">
        {allocation.map((slice) => (
          <li key={slice.asset_type} className="flex items-center gap-1.5 text-sm text-slate-600">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: COLORS[slice.asset_type] || '#94a3b8' }}
            />
            {slice.asset_type}
            <span className="text-slate-400">{slice.pct.toFixed(0)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
