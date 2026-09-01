import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { convertAmount, formatMoney } from '../currency'

export default function HistoryChart({ history, currency = 'USD', fxRate }) {
  if (!history || history.length < 2) {
    return (
      <div className="flex h-56 items-center justify-center text-sm text-slate-400">
        Click "Snapshot today" a few times over multiple days to build a history chart
      </div>
    )
  }

  const fmt = (v) => formatMoney(convertAmount(v, currency, fxRate), currency)
  const data = history.map((h) => ({
    date: h.snapshot_date,
    value: convertAmount(h.total_value, currency, fxRate),
    cost: convertAmount(h.total_cost, currency, fxRate),
  }))

  return (
    <ResponsiveContainer width="100%" height={224}>
      <AreaChart data={data} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
        <defs>
          <linearGradient id="valueFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0072B2" stopOpacity={0.25} />
            <stop offset="100%" stopColor="#0072B2" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
        <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
        <YAxis
          tick={{ fontSize: 12, fill: '#64748b' }}
          tickLine={false}
          axisLine={false}
          tickFormatter={(v) => fmt(v)}
          width={80}
        />
        <Tooltip formatter={(value) => fmt(value)} contentStyle={{ borderRadius: 8, fontSize: 13 }} />
        <Area type="monotone" dataKey="value" stroke="#0072B2" strokeWidth={2} fill="url(#valueFill)" name="Portfolio value" />
      </AreaChart>
    </ResponsiveContainer>
  )
}
