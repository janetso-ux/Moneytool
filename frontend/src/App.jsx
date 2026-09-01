import { useEffect, useState } from 'react'
import {
  apiErrorMessage,
  createHolding,
  createSnapshot,
  deleteHolding,
  exportCsvUrl,
  getDashboard,
  getPortfolioHistory,
  getPortfolioSummary,
  importCsv,
  refreshPrices,
  updateHolding,
} from './api'
import HoldingsTable from './components/HoldingsTable'
import HoldingFormModal from './components/HoldingFormModal'
import ReportsModal from './components/ReportsModal'
import ResearchInboxModal from './components/ResearchInboxModal'
import AllocationChart from './components/AllocationChart'
import SectorAllocationChart from './components/SectorAllocationChart'
import HistoryChart from './components/HistoryChart'
import PortfolioAnalysis from './components/PortfolioAnalysis'
import { convertAmount, formatMoney } from './currency'

function fmtPct(v) {
  return `${(v ?? 0) >= 0 ? '+' : ''}${(v ?? 0).toFixed(2)}%`
}

function StatTile({ label, value, sub, tone }) {
  const toneClass = tone === 'gain' ? 'text-emerald-600' : tone === 'loss' ? 'text-red-600' : 'text-slate-900'
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${toneClass}`}>{value}</p>
      {sub && <p className={`text-xs ${toneClass}`}>{sub}</p>}
    </div>
  )
}

export default function App() {
  const [dashboard, setDashboard] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [refreshing, setRefreshing] = useState(false)

  const [formOpen, setFormOpen] = useState(false)
  const [editingHolding, setEditingHolding] = useState(null)
  const [reportsHolding, setReportsHolding] = useState(null)
  const [researchInboxOpen, setResearchInboxOpen] = useState(false)

  const [summary, setSummary] = useState(null)
  const [diversificationRecommendations, setDiversificationRecommendations] = useState([])
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [summaryError, setSummaryError] = useState(null)

  const [importBusy, setImportBusy] = useState(false)
  const [importMessage, setImportMessage] = useState(null)

  const [currency, setCurrency] = useState('USD')
  const [allocationView, setAllocationView] = useState('asset')
  const fxRate = dashboard?.usd_to_cad_rate
  const fmt = (v) => formatMoney(convertAmount(v, currency, fxRate), currency)

  const loadDashboard = async () => {
    try {
      const data = await getDashboard()
      setDashboard(data)
      setError(null)
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const loadHistory = async () => {
    try {
      setHistory(await getPortfolioHistory())
    } catch {
      // history is a nice-to-have; ignore failures silently
    }
  }

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- these functions start asynchronous API reads
    loadDashboard()
    loadHistory()
  }, [])

  const handleRefreshPrices = async () => {
    setRefreshing(true)
    try {
      await refreshPrices(true)
      await loadDashboard()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setRefreshing(false)
    }
  }

  const handleSaveHolding = async (payload) => {
    if (editingHolding) {
      await updateHolding(editingHolding.id, payload)
    } else {
      await createHolding(payload)
    }
    setFormOpen(false)
    setEditingHolding(null)
    await loadDashboard()
  }

  const handleDelete = async (holding) => {
    if (!confirm(`Delete ${holding.ticker}? This also deletes its research reports.`)) return
    await deleteHolding(holding.id)
    await loadDashboard()
  }

  const handleSummary = async () => {
    setSummaryLoading(true)
    setSummaryError(null)
    try {
      const res = await getPortfolioSummary()
      setSummary(res.summary)
      setDiversificationRecommendations(res.diversification_recommendations || [])
    } catch (err) {
      setSummaryError(apiErrorMessage(err))
    } finally {
      setSummaryLoading(false)
    }
  }

  const handleSnapshot = async () => {
    await createSnapshot()
    await loadHistory()
  }

  const handleImport = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImportBusy(true)
    setImportMessage(null)
    try {
      const res = await importCsv(file)
      setImportMessage(
        `Imported ${res.created} holding(s)` + (res.errors?.length ? ` — ${res.errors.length} row(s) skipped` : ''),
      )
      await loadDashboard()
    } catch (err) {
      setImportMessage(apiErrorMessage(err))
    } finally {
      setImportBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Moneytool</h1>
          <p className="text-sm text-slate-500">Your personal portfolio, tracked locally.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-slate-300 bg-white p-0.5 text-xs font-medium">
            {['USD', 'CAD'].map((c) => (
              <button
                key={c}
                onClick={() => setCurrency(c)}
                disabled={c === 'CAD' && !fxRate}
                title={c === 'CAD' && !fxRate ? 'FX rate not loaded yet' : undefined}
                className={`rounded px-2.5 py-1.5 disabled:cursor-not-allowed disabled:opacity-40 ${
                  currency === c ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <button
            onClick={() => setResearchInboxOpen(true)}
            disabled={!dashboard?.holdings?.length}
            className="rounded-md border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
          >
            Upload research
          </button>
          <button
            onClick={handleRefreshPrices}
            disabled={refreshing}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {refreshing ? 'Refreshing…' : 'Refresh prices'}
          </button>
          <button
            onClick={() => {
              setEditingHolding(null)
              setFormOpen(true)
            }}
            className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            + Add holding
          </button>
        </div>
      </header>

      {error && (
        <div className="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-inset ring-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <>
          {dashboard?.prices_stale && (
            <div className="mb-4 rounded-md bg-amber-50 px-4 py-2 text-xs text-amber-700 ring-1 ring-inset ring-amber-200">
              Some prices may be stale — click "Refresh prices" for the latest.
            </div>
          )}

          {currency === 'CAD' && fxRate && (
            <p className="mb-2 text-xs text-slate-400">
              Converted at 1 USD = {fxRate.toFixed(4)} CAD. Moneytool prices everything in USD internally; this is a display-only conversion.
            </p>
          )}

          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatTile label="Total value" value={fmt(dashboard.total_value)} />
            <StatTile label="Total cost basis" value={fmt(dashboard.total_cost)} />
            <StatTile
              label="Total gain / loss"
              value={fmt(dashboard.total_gain_loss)}
              sub={fmtPct(dashboard.total_gain_loss_pct)}
              tone={dashboard.total_gain_loss >= 0 ? 'gain' : 'loss'}
            />
          </div>

          <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-700">Portfolio allocation</h2>
                <div className="flex rounded-md border border-slate-300 bg-white p-0.5 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setAllocationView('asset')}
                    aria-pressed={allocationView === 'asset'}
                    className={`rounded px-2.5 py-1 ${allocationView === 'asset' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
                  >
                    Asset type
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllocationView('sector')}
                    aria-pressed={allocationView === 'sector'}
                    className={`rounded px-2.5 py-1 ${allocationView === 'sector' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
                  >
                    Sector
                  </button>
                </div>
              </div>
              {allocationView === 'asset' ? (
                <AllocationChart allocation={dashboard.allocation} currency={currency} fxRate={fxRate} />
              ) : (
                <div>
                  <SectorAllocationChart slices={dashboard.sector_allocation} currency={currency} fxRate={fxRate} />
                  <p className="mt-2 text-center text-xs text-slate-400">
                    {dashboard.sector_coverage_pct.toFixed(0)}% of portfolio value classified
                  </p>
                </div>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-700">Value over time</h2>
                <button
                  onClick={handleSnapshot}
                  className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Snapshot today
                </button>
              </div>
              <HistoryChart history={history} currency={currency} fxRate={fxRate} />
            </div>
          </div>

          <PortfolioAnalysis onAnalysisComplete={loadDashboard} currency={currency} fxRate={fxRate} />

          <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-700">Portfolio health check</h2>
              <button
                onClick={handleSummary}
                disabled={summaryLoading}
                className="rounded-md bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
              >
                {summaryLoading ? 'Asking Claude…' : 'Summarize my whole portfolio'}
              </button>
            </div>
            {summaryError && <p className="text-sm text-red-600">{summaryError}</p>}
            {summary && <p className="text-sm leading-relaxed text-slate-700">{summary}</p>}
            {diversificationRecommendations.length > 0 && (
              <div className="mt-4 rounded-lg bg-indigo-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Diversification ideas</p>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-sm text-slate-700">
                  {diversificationRecommendations.map((recommendation) => (
                    <li key={recommendation}>{recommendation}</li>
                  ))}
                </ul>
              </div>
            )}
            {!summary && !summaryError && (
              <p className="text-sm text-slate-400">
                Sends your holdings + latest research summaries to Claude for a one-paragraph read.
              </p>
            )}
          </div>

          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-700">Holdings</h2>
            <div className="flex items-center gap-2 text-xs">
              <a
                href={exportCsvUrl}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
              >
                Export CSV
              </a>
              <label className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50">
                {importBusy ? 'Importing…' : 'Import CSV'}
                <input type="file" accept=".csv" className="hidden" onChange={handleImport} disabled={importBusy} />
              </label>
            </div>
          </div>
          {importMessage && <p className="mb-2 text-xs text-slate-500">{importMessage}</p>}

          <HoldingsTable
            holdings={dashboard.holdings}
            onEdit={(h) => {
              setEditingHolding(h)
              setFormOpen(true)
            }}
            onDelete={handleDelete}
            onOpenReports={setReportsHolding}
            currency={currency}
            fxRate={fxRate}
          />
        </>
      )}

      {formOpen && (
        <HoldingFormModal
          initial={editingHolding}
          onClose={() => {
            setFormOpen(false)
            setEditingHolding(null)
          }}
          onSubmit={handleSaveHolding}
        />
      )}

      {reportsHolding && <ReportsModal holding={reportsHolding} onClose={() => setReportsHolding(null)} />}
      {researchInboxOpen && (
        <ResearchInboxModal
          holdings={dashboard?.holdings || []}
          onClose={() => setResearchInboxOpen(false)}
          onResearchChanged={loadDashboard}
        />
      )}
    </div>
  )
}
