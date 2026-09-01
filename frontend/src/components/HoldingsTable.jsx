const TYPE_BADGE = {
  Stock: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  ETF: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  Crypto: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  Other: 'bg-pink-50 text-pink-700 ring-pink-600/20',
}

function fmtCurrency(v) {
  if (v === null || v === undefined) return '—'
  return v.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
}

function fmtPct(v) {
  if (v === null || v === undefined) return '—'
  return `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`
}

export default function HoldingsTable({ holdings, onEdit, onDelete, onOpenReports }) {
  if (holdings.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
        No holdings yet. Click "Add holding" to get started.
      </div>
    )
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        <thead className="bg-slate-50">
          <tr className="text-left text-xs font-medium uppercase tracking-wide text-slate-500">
            <th className="px-4 py-3">Holding</th>
            <th className="px-4 py-3">Type</th>
            <th className="px-4 py-3 text-right">Qty</th>
            <th className="px-4 py-3 text-right">Cost / unit</th>
            <th className="px-4 py-3 text-right">Price</th>
            <th className="px-4 py-3 text-right">Market value</th>
            <th className="px-4 py-3 text-right">Gain / loss</th>
            <th className="px-4 py-3">Research</th>
            <th className="px-4 py-3" />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {holdings.map((h) => {
            const isGain = (h.gain_loss ?? 0) >= 0
            return (
              <tr key={h.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{h.ticker}</div>
                  <div className="text-xs text-slate-500">{h.name}</div>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TYPE_BADGE[h.asset_type] || 'bg-slate-100 text-slate-700 ring-slate-500/20'}`}>
                    {h.asset_type}
                  </span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{h.quantity}</td>
                <td className="px-4 py-3 text-right tabular-nums">{fmtCurrency(h.cost_basis)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{fmtCurrency(h.current_price)}</td>
                <td className="px-4 py-3 text-right tabular-nums font-medium">{fmtCurrency(h.market_value)}</td>
                <td className={`px-4 py-3 text-right tabular-nums font-medium ${h.gain_loss == null ? 'text-slate-400' : isGain ? 'text-emerald-600' : 'text-red-600'}`}>
                  {fmtCurrency(h.gain_loss)}
                  <div className="text-xs font-normal">{fmtPct(h.gain_loss_pct)}</div>
                </td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {h.latest_report_at ? new Date(h.latest_report_at).toLocaleDateString() : 'None'}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-3 text-xs font-medium">
                    <button onClick={() => onOpenReports(h)} className="text-indigo-600 hover:text-indigo-800">
                      Reports
                    </button>
                    <button onClick={() => onEdit(h)} className="text-slate-600 hover:text-slate-900">
                      Edit
                    </button>
                    <button onClick={() => onDelete(h)} className="text-red-500 hover:text-red-700">
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
