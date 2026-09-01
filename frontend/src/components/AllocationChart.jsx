// Fixed categorical order + colors (colorblind-safe, Okabe-Ito derived).
// Never reassign a color based on which types are present — always look up by name.
const COLORS = {
  Stock: '#0072B2',
  ETF: '#E69F00',
  Crypto: '#009E73',
  Other: '#CC79A7',
}

const SIZE = 200
const CENTER = SIZE / 2
const RADIUS = 78
const STROKE = 26
const GAP_DEGREES = 3

function formatCurrency(value) {
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
}

function polarPoint(angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return [CENTER + RADIUS * Math.cos(rad), CENTER + RADIUS * Math.sin(rad)]
}

function arcPath(startDeg, endDeg) {
  const [x1, y1] = polarPoint(startDeg)
  const [x2, y2] = polarPoint(endDeg)
  const largeArc = endDeg - startDeg > 180 ? 1 : 0
  return `M ${x1} ${y1} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${x2} ${y2}`
}

// Hand-rolled SVG donut instead of a chart library: it's a handful of lines
// of arc math, and it sidesteps the degenerate-single-slice rendering some
// pie chart libraries produce when one category is 100% of the total.
export default function AllocationChart({ allocation }) {
  if (!allocation || allocation.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-400">
        Add holdings to see your allocation
      </div>
    )
  }

  const total = allocation.reduce((sum, s) => sum + s.value, 0)
  const gap = allocation.length > 1 ? GAP_DEGREES : 0

  let cursor = 0
  const arcs = allocation.map((slice) => {
    const sweep = total > 0 ? (slice.value / total) * 360 : 0
    const start = cursor + gap / 2
    // A single slice sweeps the full 360° back to its own start point, which
    // makes the SVG arc's start and end coincide — the browser then draws a
    // zero-length arc (just the round line-cap dot) instead of a ring.
    // Stopping just shy of a full revolution keeps the endpoints distinct.
    const end = allocation.length === 1 ? 359.99 : cursor + sweep - gap / 2
    cursor += sweep
    return { ...slice, start: Math.min(start, end), end: Math.max(start, end) }
  })

  return (
    <div className="flex flex-col items-center gap-4">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={200} height={200} role="img" aria-label="Portfolio allocation by asset type">
        {arcs.map((slice) => (
          <path
            key={slice.asset_type}
            d={arcPath(slice.start, slice.end)}
            fill="none"
            stroke={COLORS[slice.asset_type] || '#94a3b8'}
            strokeWidth={STROKE}
            strokeLinecap="round"
          >
            <title>
              {slice.asset_type}: {formatCurrency(slice.value)} ({slice.pct.toFixed(1)}%)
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
