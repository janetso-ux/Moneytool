from dotenv import load_dotenv

load_dotenv()  # load backend/.env before anything reads ANTHROPIC_API_KEY

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import init_db
from app.routers import analysis, dashboard, holdings, portfolio, prices, reports

app = FastAPI(title="Moneytool Portfolio Tracker", version="0.1.0")

# Single-user local app — the frontend dev server runs on a different port,
# so allow it freely. Nothing here is exposed beyond localhost.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[],
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    init_db()


app.include_router(holdings.router)
app.include_router(prices.router)
app.include_router(dashboard.router)
app.include_router(reports.router)
app.include_router(portfolio.router)
app.include_router(analysis.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}
