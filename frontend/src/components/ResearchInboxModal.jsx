import { useMemo, useState } from 'react'
import { apiErrorMessage, createReportFromFile } from '../api'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

function freshness(holding) {
  if (!holding.latest_report_at) return { label: 'No research yet', cls: 'text-amber-700 bg-amber-50' }
  const ageMs = Date.now() - new Date(holding.latest_report_at).getTime()
  const days = Math.max(0, Math.floor(ageMs / (24 * 60 * 60 * 1000)))
  if (ageMs <= WEEK_MS) return { label: days === 0 ? 'Updated today' : `Updated ${days}d ago`, cls: 'text-emerald-700 bg-emerald-50' }
  return { label: `Stale · ${days}d ago`, cls: 'text-amber-700 bg-amber-50' }
}

export default function ResearchInboxModal({ holdings, onClose, onResearchChanged }) {
  const ordered = useMemo(
    () => [...holdings].sort((a, b) => (a.latest_report_at || '').localeCompare(b.latest_report_at || '')),
    [holdings],
  )
  const [holdingId, setHoldingId] = useState(ordered[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)

  const upload = async (event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (!files.length || !holdingId) return
    setBusy(true)
    setMessage(null)
    setError(null)
    let analyzed = 0
    let archived = 0
    const failures = []
    for (const file of files) {
      try {
        const report = await createReportFromFile(holdingId, file)
        archived += 1
        if (report.analysis) analyzed += 1
      } catch (err) {
        failures.push(`${file.name}: ${apiErrorMessage(err)}`)
      }
    }
    if (archived) {
      const pending = archived - analyzed
      setMessage(
        `${archived} report(s) archived; ${analyzed} analyzed` +
          (pending ? `; ${pending} awaiting AI analysis` : '') +
          '.',
      )
      await onResearchChanged()
    }
    if (failures.length) setError(failures.join(' · '))
    setBusy(false)
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Weekly research inbox</h2>
            <p className="text-xs text-slate-500">Archive PDF or text reports and feed them into portfolio analysis.</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">✕</button>
        </div>

        <div className="border-b border-slate-200 px-6 py-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-600">Attach reports to</label>
              <select
                value={holdingId}
                onChange={(e) => setHoldingId(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              >
                {ordered.map((holding) => (
                  <option key={holding.id} value={holding.id}>{holding.ticker} · {holding.name}</option>
                ))}
              </select>
            </div>
            <label className={`rounded-md bg-indigo-600 px-4 py-2 text-center text-sm font-medium text-white ${busy ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-indigo-500'}`}>
              {busy ? 'Importing…' : 'Choose report(s)'}
              <input type="file" accept=".txt,.pdf" multiple className="hidden" onChange={upload} disabled={busy || !holdingId} />
            </label>
          </div>
          <p className="mt-2 text-xs text-slate-400">PDF or TXT, up to 10 MB each. You can select several reports for the same holding.</p>
          {message && <p className="mt-2 text-sm text-emerald-700">{message}</p>}
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Coverage</h3>
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {ordered.map((holding) => {
              const status = freshness(holding)
              return (
                <button
                  key={holding.id}
                  onClick={() => setHoldingId(holding.id)}
                  className={`flex w-full items-center justify-between px-3 py-2 text-left hover:bg-slate-50 ${holdingId === holding.id ? 'ring-1 ring-inset ring-indigo-300' : ''}`}
                >
                  <span><span className="text-sm font-medium text-slate-800">{holding.ticker}</span><span className="ml-2 text-xs text-slate-400">{holding.name}</span></span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${status.cls}`}>{status.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
