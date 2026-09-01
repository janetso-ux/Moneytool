import { convertAmount, formatMoney } from '../currency'

const COLORS = ['bg-indigo-500', 'bg-sky-500', 'bg-emerald-500', 'bg-amber-500', 'bg-violet-500', 'bg-rose-400', 'bg-slate-400']

export default function BreakdownBars({ title, items, empty = 'No classified holdings', currency = 'USD', fxRate }) {
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <h3 className="mb-3 text-sm font-semibold text-slate-700">{title}</h3>
      {!items?.length ? (
        <p className="text-sm text-slate-400">{empty}</p>
      ) : (
        <div className="space-y-3">
          {items.slice(0, 8).map((item, index) => (
            <div key={item.label}>
              <div className="mb-1 flex items-center justify-between gap-3 text-xs">
                <span className="truncate font-medium text-slate-600" title={item.label}>{item.label}</span>
                <span className="shrink-0 text-slate-400">
                  {item.pct.toFixed(1)}% · {formatMoney(convertAmount(item.value, currency, fxRate), currency)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full ${COLORS[index % COLORS.length]}`} style={{ width: `${Math.max(item.pct, 0.5)}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
