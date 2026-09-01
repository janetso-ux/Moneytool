"""Foreign-exchange rate lookup with a DB-backed cache.

Moneytool prices everything in USD internally (that's what Yahoo Finance and
CoinGecko return). This service fetches a display-only conversion rate so the
frontend can show a "≈ $X CAD" figure alongside the USD totals — it never
converts stored data, only what's rendered.
"""

import os
from datetime import datetime, timedelta, timezone
from typing import Optional

import requests
from sqlalchemy.orm import Session

from app.models import FxRate

FX_CACHE_MINUTES = int(os.getenv("FX_CACHE_MINUTES", "60"))
FRANKFURTER_URL = "https://api.frankfurter.dev/v1/latest"


def _fetch_rate(base: str, quote: str) -> Optional[float]:
    try:
        resp = requests.get(
            FRANKFURTER_URL, params={"base": base, "symbols": quote}, timeout=10
        )
        resp.raise_for_status()
        rate = resp.json().get("rates", {}).get(quote)
        return float(rate) if rate is not None else None
    except requests.RequestException:
        return None


def get_rate(db: Session, base: str, quote: str, force: bool = False) -> Optional[float]:
    pair = f"{base.upper()}_{quote.upper()}"
    row = db.query(FxRate).filter(FxRate.pair == pair).one_or_none()
    now = datetime.now(timezone.utc)

    if not force and row:
        last_updated = row.last_updated
        if last_updated.tzinfo is None:
            last_updated = last_updated.replace(tzinfo=timezone.utc)
        if now - last_updated < timedelta(minutes=FX_CACHE_MINUTES):
            return row.rate

    rate = _fetch_rate(base, quote)
    if rate is None:
        # Fall back to a stale cached rate rather than showing nothing.
        return row.rate if row else None

    if row is None:
        row = FxRate(pair=pair)
        db.add(row)
    row.rate = rate
    row.last_updated = now
    db.commit()
    return rate
