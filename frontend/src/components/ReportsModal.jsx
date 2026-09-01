import { useEffect, useState } from 'react'
import { analyzeArchivedReport, createReportFromFile, createReportFromText, listReports, apiErrorMessage } from '../api'

function RatingBadge({ rating }) {
  if (!rating) return null
  const lower = rating.toLowerCase()
  const isPositive = /buy|overweight|outperform/.test(lower)
  const isNegative = /sell|underweight|underperform/.test(lower)
  const cls = isPositive
    ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'
    : isNegative
      ? 'bg-red-50 text-red-700 ring-red-600/20'
      : 'bg-slate-100 text-slate-700 ring-slate-500/20'
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}>
      {rating}
    </span>
  )
}

function AnalysisCard({ report, onRetry, retrying }) {
  const a = report.analysis
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <RatingBadge rating={a?.rating} />
          {a?.price_target && (
            <span className="text-xs font-medium text-slate-500">Target: {a.price_target}</span>
          )}
        </div>
        <span className="text-xs text-slate-400">
          {new Date(report.created_at).toLocaleString()}
          {report.source_filename ? ` · ${report.source_filename}` : ''}
        </span>
      </div>
      {a?.summary && <p className="mb-2 text-sm text-slate-700">{a.summary}</p>}
      {a?.thesis && (
        <div className="mb-2 text-sm">
          <span className="font-medium text-slate-600">Thesis: </span>
          <span className="text-slate-700">{a.thesis}</span>
        </div>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {a?.risks?.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-red-500">Risks</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm text-slate-700">
              {a.risks.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        )}
        {a?.opportunities?.length > 0 && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600">Opportunities</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm text-slate-700">
              {a.opportunities.map((o, i) => (
                <li key={i}>{o}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {a?.key_metrics && Object.keys(a.key_metrics).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(a.key_metrics).map(([k, v]) => (
            <span key={k} className="rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-600 ring-1 ring-inset ring-slate-200">
              <span className="font-medium">{k}:</span> {String(v)}
            </span>
          ))}
        </div>
      )}
      {!a && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm italic text-amber-600">Report archived; AI analysis is not available yet.</p>
          <button
            onClick={() => onRetry(report)}
            disabled={retrying}
            className="shrink-0 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100 disabled:opacity-50"
          >
            {retrying ? 'Retrying…' : 'Retry analysis'}
          </button>
        </div>
      )}
    </div>
  )
}

export default function ReportsModal({ holding, onClose }) {
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [retryingId, setRetryingId] = useState(null)
  const [error, setError] = useState(null)

  const load = () => {
    setLoading(true)
    listReports(holding.id)
      .then(setReports)
      .catch((err) => setError(apiErrorMessage(err)))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holding.id])

  const handleAnalyzeText = async () => {
    if (!text.trim()) return
    setAnalyzing(true)
    setError(null)
    try {
      await createReportFromText(holding.id, text)
      setText('')
      load()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setAnalyzing(false)
    }
  }

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setAnalyzing(true)
    setError(null)
    try {
      await createReportFromFile(holding.id, file)
      load()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setAnalyzing(false)
    }
  }

  const handleRetry = async (report) => {
    setRetryingId(report.id)
    setError(null)
    try {
      const updated = await analyzeArchivedReport(holding.id, report.id)
      setReports((current) => current.map((item) => (item.id === updated.id ? updated : item)))
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setRetryingId(null)
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Research reports — {holding.ticker}
            </h2>
            <p className="text-xs text-slate-500">{holding.name}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            ✕
          </button>
        </div>

        <div className="space-y-3 border-b border-slate-200 px-6 py-4">
          <textarea
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste analyst report text here…"
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          <div className="flex items-center justify-between">
            <label className="cursor-pointer text-xs font-medium text-indigo-600 hover:text-indigo-800">
              Upload .txt or .pdf instead
              <input type="file" accept=".txt,.pdf" className="hidden" onChange={handleFileChange} />
            </label>
            <button
              onClick={handleAnalyzeText}
              disabled={analyzing || !text.trim()}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {analyzing ? 'Analyzing with Claude…' : 'Analyze with Claude'}
            </button>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {loading ? (
            <p className="text-sm text-slate-400">Loading history…</p>
          ) : reports.length === 0 ? (
            <p className="text-sm text-slate-400">No reports yet for this holding.</p>
          ) : (
            <div className="space-y-4">
              {reports.map((r) => (
                <AnalysisCard key={r.id} report={r} onRetry={handleRetry} retrying={retryingId === r.id} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
