import { useState } from 'react'

const ASSET_TYPES = ['Stock', 'ETF', 'Crypto', 'Other']

const emptyForm = {
  name: '',
  ticker: '',
  asset_type: 'Stock',
  quantity: '',
  cost_basis: '',
  purchase_date: '',
  sector: '',
  country: '',
  currency: 'USD',
}

export default function HoldingFormModal({ initial, onClose, onSubmit }) {
  const [form, setForm] = useState(
    initial
      ? {
          name: initial.name,
          ticker: initial.ticker,
          asset_type: initial.asset_type,
          quantity: initial.quantity,
          cost_basis: initial.cost_basis,
          purchase_date: initial.purchase_date || '',
          sector: initial.sector || '',
          country: initial.country || '',
          currency: initial.currency || 'USD',
        }
      : emptyForm,
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await onSubmit({
        name: form.name.trim(),
        ticker: form.ticker.trim().toUpperCase(),
        asset_type: form.asset_type,
        quantity: parseFloat(form.quantity),
        cost_basis: parseFloat(form.cost_basis),
        purchase_date: form.purchase_date || null,
        sector: form.sector.trim() || null,
        country: form.country.trim() || null,
        currency: form.currency.trim().toUpperCase() || null,
      })
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Failed to save')
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">
          {initial ? 'Edit holding' : 'Add holding'}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-600">Name</label>
              <input
                required
                value={form.name}
                onChange={update('name')}
                placeholder="Apple Inc."
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Ticker</label>
              <input
                required
                value={form.ticker}
                onChange={update('ticker')}
                placeholder="AAPL"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm uppercase focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Asset type</label>
              <select
                value={form.asset_type}
                onChange={update('asset_type')}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {ASSET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Quantity</label>
              <input
                required
                type="number"
                step="any"
                min="0"
                value={form.quantity}
                onChange={update('quantity')}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Cost basis / unit</label>
              <input
                required
                type="number"
                step="any"
                min="0"
                value={form.cost_basis}
                onChange={update('cost_basis')}
                placeholder="150.00"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-600">Purchase date</label>
              <input
                type="date"
                value={form.purchase_date}
                onChange={update('purchase_date')}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Sector</label>
              <input
                value={form.sector}
                onChange={update('sector')}
                placeholder="Technology"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Country</label>
              <input
                value={form.country}
                onChange={update('country')}
                placeholder="United States"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">Currency</label>
              <input
                value={form.currency}
                onChange={update('currency')}
                maxLength={3}
                placeholder="USD"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm uppercase focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? 'Saving…' : initial ? 'Save changes' : 'Add holding'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
