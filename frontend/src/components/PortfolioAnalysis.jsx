import { useState } from 'react'
import { apiErrorMessage, getPortfolioAnalysis } from '../api'
import BreakdownBars from './BreakdownBars'
import SectorAllocationChart from './SectorAllocationChart'

function metric(value, suffix = '', digits = 2) {
  return value === null || value === undefined ? '—' : `${Number(value).toFixed(digits)}${suffix}`
}

function RiskTile({ label, value, note, tone }) {
  const color = tone === 'bad' ? 'text-red-600' : tone === 'good' ? 'text-emerald-600' : 'text-slate-900'
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold ${color}`}>{value}</p>
      {note && <p className="mt-0.5 text-[11px] text-slate-400">{note}</p>}
    </div>
  )
}

export default function PortfolioAnalysis({ onAnalysisComplete, currency = 'USD', fxRate }) {
  const [analysis, setAnalysis] = useState(null)
  const [benchmark, setBenchmark] = useState('SPY')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [expanded, setExpanded] = useState(true)

  const load = async (refreshMetadata = false) => {
    setLoading(true)
    setError(null)
    try {
      const result = await getPortfolioAnalysis(benchmark.trim().toUpperCase() || 'SPY', refreshMetadata)
      setAnalysis(result)
      await onAnalysisComplete?.()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-700">Portfolio risk & exposure</h2>
          <p className="mt-1 text-xs text-slate-400">One-year market risk, concentration, sector, country, and currency breakdowns.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {expanded && (
            <>
              <label className="text-xs text-slate-500">
                Benchmark
                <input
                  value={benchmark}
                  onChange={(event) => setBenchmark(event.target.value)}
                  maxLength={30}
                  className="ml-2 w-20 rounded-md border border-slate-300 px-2 py-1.5 uppercase text-slate-700"
                />
              </label>
              <button
                onClick={() => load(false)}
                disabled={loading}
                className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {loading ? 'Calculating…' : analysis ? 'Refresh analysis' : 'Run analysis'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            aria-controls="portfolio-analysis-details"
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            {expanded ? 'Hide details ▲' : 'Show details ▼'}
          </button>
        </div>
      </div>

      {expanded && (
        <div id="portfolio-analysis-details">
          {error && <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
          {!analysis && !error && (
            <div className="mt-5 rounded-lg border border-dashed border-slate-300 px-5 py-8 text-center">
              <p className="text-sm text-slate-500">Run analysis to fetch market history and classify your holdings.</p>
              <p className="mt-1 text-xs text-slate-400">The first run can take a few seconds.</p>
            </div>
          )}

          {analysis && (
            <div className="mt-5 space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <RiskTile label="Annualized volatility" value={metric(analysis.risk.annualized_volatility_pct, '%')} note="Daily returns, annualized" />
            <RiskTile label="Maximum drawdown" value={metric(analysis.risk.max_drawdown_pct, '%')} note="Largest peak-to-trough decline" tone={analysis.risk.max_drawdown_pct == null ? undefined : 'bad'} />
            <RiskTile label={`Beta vs ${analysis.benchmark}`} value={metric(analysis.risk.beta, '', 2)} note="Market sensitivity" />
            <RiskTile label="Sharpe ratio" value={metric(analysis.risk.sharpe_ratio, '', 2)} note="Excess return per unit of risk" />
            <RiskTile label="Annualized return proxy" value={metric(analysis.risk.annualized_return_pct, '%')} note="Current-weight portfolio" tone={analysis.risk.annualized_return_pct == null ? undefined : analysis.risk.annualized_return_pct >= 0 ? 'good' : 'bad'} />
            <RiskTile label={`${analysis.benchmark} return`} value={metric(analysis.risk.benchmark_return_pct, '%')} note="Same observation window" />
            <RiskTile label="Benchmark correlation" value={metric(analysis.risk.benchmark_correlation, '', 2)} note="-1 to +1" />
            <RiskTile label="Sortino ratio" value={metric(analysis.risk.sortino_ratio, '', 2)} note="Return per unit of downside risk" />
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <RiskTile label="Concentration risk" value={analysis.concentration.level} note={`HHI ${analysis.concentration.hhi.toFixed(0)}`} tone={analysis.concentration.level === 'High' ? 'bad' : undefined} />
            <RiskTile label="Largest holding" value={metric(analysis.concentration.largest_holding_pct, '%', 1)} />
            <RiskTile label="Top three holdings" value={metric(analysis.concentration.top_three_pct, '%', 1)} />
            <RiskTile label="Effective holdings" value={metric(analysis.concentration.effective_holdings, '', 1)} note="Diversification-adjusted count" />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="rounded-lg border border-slate-200 p-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-700">
                Sector · {analysis.sector_coverage_pct.toFixed(0)}% classified
              </h3>
              <SectorAllocationChart slices={analysis.sector_allocation} currency={currency} fxRate={fxRate} />
            </div>
            <BreakdownBars title="Holding domicile" items={analysis.country_allocation} currency={currency} fxRate={fxRate} />
            <BreakdownBars title="Quote currency" items={analysis.currency_allocation} currency={currency} fxRate={fxRate} />
          </div>

          <div className="rounded-lg bg-amber-50 px-4 py-3 text-xs text-amber-800">
            <p className="font-medium">Data notes</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>Price-history coverage: {analysis.history_coverage_pct.toFixed(0)}%; {analysis.risk.observations} common daily observations.</li>
              {analysis.warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
