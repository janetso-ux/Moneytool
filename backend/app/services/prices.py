"""Price fetching with a local SQLite cache so we don't hammer free APIs.

Stocks/ETFs/Other -> Yahoo Finance via yfinance
Crypto            -> CoinGecko free public API
"""

import os
from datetime import datetime, timedelta, timezone
from typing import Optional

import requests
from sqlalchemy.orm import Session

from app.models import AssetType, Holding, PriceCache

CACHE_MINUTES = int(os.getenv("PRICE_CACHE_MINUTES", "5"))
COINGECKO_BASE = "https://api.coingecko.com/api/v3"

# Common ticker -> CoinGecko id mapping, so we don't hit the search endpoint
# for the coins people actually hold.
_COINGECKO_ID_MAP = {
    "BTC": "bitcoin",
    "ETH": "ethereum",
    "SOL": "solana",
    "ADA": "cardano",
    "DOGE": "dogecoin",
    "XRP": "ripple",
    "MATIC": "matic-network",
    "POL": "polygon-ecosystem-token",
    "DOT": "polkadot",
    "LTC": "litecoin",
    "LINK": "chainlink",
    "AVAX": "avalanche-2",
    "UNI": "uniswap",
    "BCH": "bitcoin-cash",
    "XLM": "stellar",
    "ATOM": "cosmos",
    "ETC": "ethereum-classic",
    "FIL": "filecoin",
    "APT": "aptos",
    "ARB": "arbitrum",
    "OP": "optimism",
    "USDT": "tether",
    "USDC": "usd-coin",
    "SHIB": "shiba-inu",
    "TRX": "tron",
    "NEAR": "near",
    "ICP": "internet-computer",
    "SUI": "sui",
    "TON": "the-open-network",
}

# In-memory cache for symbol -> id lookups discovered via the search endpoint,
# so a session doesn't repeat the same lookup call.
_coingecko_id_cache: dict[str, Optional[str]] = {}


def _resolve_coingecko_id(ticker: str) -> Optional[str]:
    symbol = ticker.upper().strip()
    if symbol in _COINGECKO_ID_MAP:
        return _COINGECKO_ID_MAP[symbol]
    if symbol in _coingecko_id_cache:
        return _coingecko_id_cache[symbol]
    try:
        resp = requests.get(
            f"{COINGECKO_BASE}/search", params={"query": symbol}, timeout=10
        )
        resp.raise_for_status()
        coins = resp.json().get("coins", [])
        match = next(
            (c for c in coins if c.get("symbol", "").upper() == symbol), None
        )
        coin_id = match["id"] if match else None
        _coingecko_id_cache[symbol] = coin_id
        return coin_id
    except requests.RequestException:
        return None


def _fetch_crypto_prices(tickers: list[str]) -> dict[str, Optional[float]]:
    ids_by_ticker = {t: _resolve_coingecko_id(t) for t in tickers}
    ids = [i for i in ids_by_ticker.values() if i]
    prices: dict[str, Optional[float]] = {t: None for t in tickers}
    if not ids:
        return prices
    try:
        resp = requests.get(
            f"{COINGECKO_BASE}/simple/price",
            params={"ids": ",".join(sorted(set(ids))), "vs_currencies": "usd"},
            timeout=10,
        )
        resp.raise_for_status()
        data = resp.json()
        for ticker, coin_id in ids_by_ticker.items():
            if coin_id and coin_id in data:
                prices[ticker] = data[coin_id].get("usd")
    except requests.RequestException:
        pass
    return prices


def _fetch_stock_price_yfinance(ticker: str) -> Optional[float]:
    try:
        import yfinance as yf

        t = yf.Ticker(ticker)
        fast_info = getattr(t, "fast_info", None)
        if fast_info:
            price = fast_info.get("last_price") or fast_info.get("lastPrice")
            if price:
                return float(price)
        # Fallback: slower .info lookup
        info = t.info
        price = info.get("currentPrice") or info.get("regularMarketPrice")
        return float(price) if price is not None else None
    except Exception:
        return None


def _fetch_stock_price_chart_api(ticker: str) -> Optional[float]:
    """Direct call to Yahoo's public chart endpoint.

    yfinance wraps this same endpoint but its bundled session occasionally
    fails the crumb/cookie handshake (rate limiting, environment quirks).
    A plain request with a normal User-Agent is a reliable fallback.
    """
    try:
        resp = requests.get(
            f"https://query1.finance.yahoo.com/v8/finance/chart/{ticker}",
            params={"interval": "1d", "range": "1d"},
            headers={"User-Agent": "Mozilla/5.0 (Moneytool portfolio tracker)"},
            timeout=10,
        )
        resp.raise_for_status()
        result = resp.json()["chart"]["result"][0]
        meta = result["meta"]
        price = meta.get("regularMarketPrice")
        return float(price) if price is not None else None
    except (requests.RequestException, KeyError, IndexError, TypeError, ValueError):
        return None


def _fetch_stock_price(ticker: str) -> Optional[float]:
    price = _fetch_stock_price_yfinance(ticker)
    if price is not None:
        return price
    return _fetch_stock_price_chart_api(ticker)


def _is_fresh(cache_row: Optional[PriceCache]) -> bool:
    if not cache_row or cache_row.price is None or not cache_row.last_updated:
        return False
    last_updated = cache_row.last_updated
    if last_updated.tzinfo is None:
        last_updated = last_updated.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc) - last_updated < timedelta(minutes=CACHE_MINUTES)


def refresh_prices(db: Session, holdings: list[Holding], force: bool = False) -> list[dict]:
    """Refresh the price cache for the given holdings' tickers.

    Returns a list of {ticker, price, ok, error} dicts.
    """
    results: list[dict] = []

    tickers_by_type: dict[AssetType, list[str]] = {}
    unique_holdings_by_ticker: dict[str, Holding] = {}
    for h in holdings:
        unique_holdings_by_ticker.setdefault(h.ticker, h)
        tickers_by_type.setdefault(h.asset_type, []).append(h.ticker)

    existing_cache = {
        row.ticker: row
        for row in db.query(PriceCache)
        .filter(PriceCache.ticker.in_(unique_holdings_by_ticker.keys()))
        .all()
    }

    tickers_to_fetch: dict[AssetType, list[str]] = {}
    for ticker, holding in unique_holdings_by_ticker.items():
        if not force and _is_fresh(existing_cache.get(ticker)):
            row = existing_cache[ticker]
            results.append({"ticker": ticker, "price": row.price, "ok": True, "error": None})
            continue
        tickers_to_fetch.setdefault(holding.asset_type, []).append(ticker)

    # Crypto: batch fetch
    crypto_tickers = list(dict.fromkeys(tickers_to_fetch.get(AssetType.CRYPTO, [])))
    if crypto_tickers:
        crypto_prices = _fetch_crypto_prices(crypto_tickers)
        for ticker, price in crypto_prices.items():
            _upsert_cache(db, ticker, price)
            results.append({
                "ticker": ticker,
                "price": price,
                "ok": price is not None,
                "error": None if price is not None else "Price not found on CoinGecko",
            })

    # Stocks/ETF/Other: one request per ticker (yfinance has no cheap batch call
    # that plays nicely with fast_info)
    other_tickers = list(dict.fromkeys(
        tickers_to_fetch.get(AssetType.STOCK, [])
        + tickers_to_fetch.get(AssetType.ETF, [])
        + tickers_to_fetch.get(AssetType.OTHER, [])
    ))
    for ticker in other_tickers:
        price = _fetch_stock_price(ticker)
        _upsert_cache(db, ticker, price)
        results.append({
            "ticker": ticker,
            "price": price,
            "ok": price is not None,
            "error": None if price is not None else "Price not found on Yahoo Finance",
        })

    db.commit()
    return results


def _upsert_cache(db: Session, ticker: str, price: Optional[float]) -> None:
    row = db.query(PriceCache).filter(PriceCache.ticker == ticker).one_or_none()
    if row is None:
        row = PriceCache(ticker=ticker)
        db.add(row)
    if price is not None:
        row.price = price
    row.last_updated = datetime.now(timezone.utc)


def get_cached_prices(db: Session, tickers: list[str]) -> dict[str, PriceCache]:
    if not tickers:
        return {}
    rows = db.query(PriceCache).filter(PriceCache.ticker.in_(set(tickers))).all()
    return {row.ticker: row for row in rows}
