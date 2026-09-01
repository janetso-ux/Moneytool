import { arcPath, computeArcs, DONUT_SIZE, DONUT_STROKE } from '../donut'
import { formatConverted } from '../currency'

// Sectors are open-ended (unlike the fixed 4 asset types), so colors are
// assigned by position in a larger colorblind-safe palette (Okabe-Ito,
// extended) rather than a fixed identity map. Order is stable across
// renders because the backend always returns slices sorted by value desc.
const PALETTE = [
  '#0072B2', '#E69F00', '#009E73', '#CC79A7',
  '#56B4E9', '#D55E00', '#F0E442', '#999999',
]

export default function SectorAllocationChart({ slices, currency = 'USD', fxRate }) {
  if (!slices || slices.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-400">
        Add holdings with a sector set to see this breakdown
      </div>
    )
  }

  const colorFor = (index) => PALETTE[index % PALETTE.length]
  const arcs = computeArcs(slices)

  return (
    <div className="flex flex-col items-center gap-4">
      <svg viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`} width={200} height={200} role="img" aria-label="Portfolio allocation by sector">
        {arcs.map((slice, index) => (
          <path
            key={slice.label}
            d={arcPath(slice.start, slice.end)}
            fill="none"
            stroke={colorFor(index)}
            strokeWidth={DONUT_STROKE}
            strokeLinecap="round"
          >
            <title>
              {slice.label}: {formatConverted(slice.value, currency, fxRate)} ({slice.pct.toFixed(1)}%)
            </title>
          </path>
        ))}
      </svg>
      <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2">
        {slices.map((slice, index) => (
          <li key={slice.label} className="flex items-center gap-1.5 text-sm text-slate-600">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: colorFor(index) }} />
            {slice.label}
            <span className="text-slate-400">{slice.pct.toFixed(0)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
