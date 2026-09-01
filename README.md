# Moneytool

A local, single-user investment portfolio tracker. Runs entirely on your machine —
no login, no auth, no deployment. Your data lives in a SQLite file in
`backend/data/portfolio.db`.

## Stack

- **Backend:** FastAPI (Python) + SQLAlchemy + SQLite
- **Frontend:** React + Vite + Tailwind CSS
- **Prices:** [yfinance](https://pypi.org/project/yfinance/) for stocks/ETFs, [CoinGecko](https://www.coingecko.com/en/api) free API for crypto
- **Research analysis:** Claude API (`claude-sonnet-4-6`), via [pdfplumber](https://github.com/jsvine/pdfplumber) for PDF text extraction

## Setup

1. **Anthropic API key** (only needed for the research-report and portfolio-summary features):

   ```bash
   cp backend/.env.example backend/.env
   ```

   Then edit `backend/.env` and set `ANTHROPIC_API_KEY=sk-ant-...`. Get a key at
   [console.anthropic.com](https://console.anthropic.com/). Everything else
   (holdings, live prices, dashboard, CSV import/export, history) works without a key.

2. **Run it:**

   ```bash
   ./run.sh
   ```

   First run creates a Python virtualenv and installs both backend and frontend
   dependencies (may take a minute); subsequent runs start instantly. Then open
   **http://localhost:5173**.

   Stop with `Ctrl+C` — it shuts down both servers.

### Running the two halves manually (optional)

```bash
# Terminal 1 — backend
cd backend
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --port 8000

# Terminal 2 — frontend
cd frontend
npm install
npm run dev
```

The Vite dev server proxies `/api/*` to `http://127.0.0.1:8000`, so the frontend
just calls relative `/api/...` paths — no CORS configuration to worry about.

## Features

- **Holdings** — add/edit/delete positions (name, ticker, type, quantity, cost
  basis per unit, purchase date).
- **Live prices** — fetched automatically on dashboard load (cached for 5
  minutes by default so you don't hammer the free APIs); a "Refresh prices"
  button forces an immediate re-fetch. Stocks/ETFs/Other go through Yahoo
  Finance; Crypto goes through CoinGecko.
- **Dashboard** — total value, total cost basis, total gain/loss ($ and %),
  a full holdings table with per-position gain/loss, and a donut chart of
  allocation by asset type.
- **Risk and exposure analysis** — one-year annualized volatility and return,
  maximum drawdown, beta/correlation versus a configurable benchmark, Sharpe
  and Sortino ratios, concentration risk, and sector/country/currency
  breakdowns. Market metadata is filled automatically where available and can
  be corrected manually on each holding.
- **Research reports** — use the portfolio-wide weekly research inbox or open a
  single holding to paste text/upload one or more `.txt`/`.pdf` reports.
  Claude extracts a structured summary, rating, price target, thesis, risks,
  opportunities, and key metrics. Every report is archived even if AI analysis
  is temporarily unavailable, and weekly freshness is shown per holding.
- **CSV import/export** — export your holdings to CSV, or import a CSV with
  columns `name,ticker,asset_type,quantity,cost_basis,purchase_date`
  (`asset_type` is one of `Stock`, `ETF`, `Crypto`, `Other`).
- **Value history** — click "Snapshot today" to record today's portfolio
  value; once you have a few days of snapshots, a chart of value over time
  appears. (Run it from cron/Task Scheduler if you want a fully automatic
  daily snapshot.)
- **Portfolio health check** — sends your holdings plus the latest research
  summary for each one to Claude and returns a concise read on overall
  performance plus 2–4 diversification ideas grounded in the portfolio's
  actual position, asset-type, and sector weights.

## Data model

- `holdings` — id, name, ticker, asset_type, quantity, **cost_basis (per
  unit, not total)**, purchase_date, sector, country, currency
- `price_cache` — ticker, price, last_updated
- `reports` — id, holding_id, raw_text, analysis_json, source_filename,
  created_at
- `portfolio_snapshots` — id, snapshot_date, total_value, total_cost

## Notes

- This is built for single-user local use: there's no authentication, and CORS
  is limited to localhost origins. Don't expose port 8000 or 5173 to the network.
- `backend/data/portfolio.db` is the only file that matters for backups —
  copy it to preserve your holdings and report history.
