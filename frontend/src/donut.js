// Shared arc math for the hand-rolled SVG donut charts. See AllocationChart
// for why this isn't a charting library — single-slice (100%) pies render as
// a degenerate zero-length arc in most libraries; plain SVG sidesteps it.

export const DONUT_SIZE = 200
export const DONUT_CENTER = DONUT_SIZE / 2
export const DONUT_RADIUS = 78
export const DONUT_STROKE = 26
const GAP_DEGREES = 3

function polarPoint(angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return [DONUT_CENTER + DONUT_RADIUS * Math.cos(rad), DONUT_CENTER + DONUT_RADIUS * Math.sin(rad)]
}

export function arcPath(startDeg, endDeg) {
  const [x1, y1] = polarPoint(startDeg)
  const [x2, y2] = polarPoint(endDeg)
  const largeArc = endDeg - startDeg > 180 ? 1 : 0
  return `M ${x1} ${y1} A ${DONUT_RADIUS} ${DONUT_RADIUS} 0 ${largeArc} 1 ${x2} ${y2}`
}

// slices: array of { value, ... }. Returns the same objects with start/end
// angles attached, in degrees, ready for arcPath().
export function computeArcs(slices) {
  const total = slices.reduce((sum, s) => sum + s.value, 0)
  const gap = slices.length > 1 ? GAP_DEGREES : 0
  let cursor = 0
  return slices.map((slice) => {
    const sweep = total > 0 ? (slice.value / total) * 360 : 0
    const start = cursor + gap / 2
    // A single slice spanning the full 360° has coincident start/end points,
    // which browsers render as a zero-length arc. Stop just shy of a full
    // revolution so the endpoints stay distinct.
    const end = slices.length === 1 ? 359.99 : cursor + sweep - gap / 2
    cursor += sweep
    return { ...slice, start: Math.min(start, end), end: Math.max(start, end) }
  })
}
