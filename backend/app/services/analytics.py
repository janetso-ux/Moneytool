"""Portfolio exposure and market-risk analytics.

Risk statistics use current portfolio weights applied to one year of daily
returns. They are a useful risk proxy, not a historical account return: the
app does not yet have a transaction ledger from which past weights can be
reconstructed.
"""

from __future__ import annotations

import math
import os
from collections import defaultdict
from datetime import date
from typing import Optional

import numpy as np
import pandas as pd
import yfinance as yf
from sqlalchemy.orm import Session

from app.models import AssetType, Holding, PriceCache

TRADING_DAYS = 252
RISK_FREE_RATE = float(os.getenv("RISK_FREE_RATE", "0"))
MIN_OBSERVATIONS = 30


def _history_symbol(holding: Holding) -> str:
    if holding.asset_type == AssetType.CRYPTO and not holding.ticker.endswith("-USD"):
        return f"{holding.ticker}-USD"
    return holding.ticker


def enrich_holding_metadata(db: Session, holdings: list[Holding], force: bool = False) -> list[str]:
    """Fill missing sector/country/currency values from Yahoo when possible."""
    warnings: list[str] = []
    failed: list[str] = []
    changed = False
    for holding in holdings:
        if holding.asset_type == AssetType.CRYPTO:
            values = {"sector": "Cryptocurrency", "country": "Global", "currency": "USD"}
        elif not force and holding.sector and holding.country and holding.currency:
            continue
        else:
            try:
                info = yf.Ticker(holding.ticker).info or {}
                values = {
                    "sector": info.get("sector"),
                    "country": info.get("country"),
                    "currency": info.get("currency") or info.get("financialCurrency"),
                }
                if holding.asset_type == AssetType.ETF and not values["sector"]:
                    values["sector"] = "Diversified ETF"
            except Exception:
                failed.append(holding.ticker)
                continue

        for field, value in values.items():
            # Preserve manual corrections. "force" refreshes the lookup but
            # never overwrites user-supplied metadata.
            if value and not getattr(holding, field):
                setattr(holding, field, str(value).strip())
                changed = True
    if changed:
        db.commit()
    if failed:
        preview = ", ".join(failed[:5]) + ("…" if len(failed) > 5 else "")
        warnings.append(f"Could not refresh metadata for {len(failed)} holding(s): {preview}.")
    return warnings


def fetch_adjusted_close(symbols: list[str]) -> pd.DataFrame:
    """Fetch one year of adjusted daily closes with stable column names."""
    unique = list(dict.fromkeys(symbols))
    if not unique:
        return pd.DataFrame()
    data = yf.download(
        unique,
        period="1y",
        interval="1d",
        auto_adjust=True,
        progress=False,
        threads=True,
    )
    if data.empty:
        return pd.DataFrame()
    close = data["Close"]
    if isinstance(close, pd.Series):
        close = close.to_frame(name=unique[0])
    close.columns = [str(column) for column in close.columns]
    return close.sort_index()


def calculate_risk_metrics(
    close: pd.DataFrame,
    weights: dict[str, float],
    benchmark: str,
) -> dict:
    selected = [symbol for symbol in weights if symbol in close.columns]
    if not selected:
        return {"observations": 0}

    normalized = np.array([weights[symbol] for symbol in selected], dtype=float)
    normalized = normalized / normalized.sum()
    returns = close[selected].pct_change(fill_method=None).dropna(how="any")
    if len(returns) < MIN_OBSERVATIONS:
        return {"observations": int(len(returns))}

    portfolio = returns.mul(normalized, axis=1).sum(axis=1)
    cumulative = (1 + portfolio).cumprod()
    annualized_return = float(cumulative.iloc[-1] ** (TRADING_DAYS / len(portfolio)) - 1)
    volatility = float(portfolio.std(ddof=1) * math.sqrt(TRADING_DAYS))
    drawdown = cumulative / cumulative.cummax() - 1
    excess_return = annualized_return - RISK_FREE_RATE
    sharpe = excess_return / volatility if volatility > 0 else None
    downside = portfolio[portfolio < 0].std(ddof=1) * math.sqrt(TRADING_DAYS)
    sortino = excess_return / downside if downside and not math.isnan(downside) else None

    result = {
        "annualized_return_pct": annualized_return * 100,
        "annualized_volatility_pct": volatility * 100,
        "max_drawdown_pct": float(drawdown.min() * 100),
        "sharpe_ratio": float(sharpe) if sharpe is not None and math.isfinite(sharpe) else None,
        "sortino_ratio": float(sortino) if sortino is not None and math.isfinite(sortino) else None,
        "observations": int(len(portfolio)),
        "period_start": portfolio.index[0].date(),
        "period_end": portfolio.index[-1].date(),
    }

    if benchmark in close.columns:
        benchmark_returns = close[benchmark].pct_change(fill_method=None).rename("benchmark")
        aligned = pd.concat(
            [portfolio.rename("portfolio"), benchmark_returns], axis=1, sort=False
        ).dropna()
        if len(aligned) >= MIN_OBSERVATIONS:
            benchmark_variance = aligned["benchmark"].var(ddof=1)
            result["beta"] = (
                float(aligned["portfolio"].cov(aligned["benchmark"]) / benchmark_variance)
                if benchmark_variance > 0
                else None
            )
            correlation = float(aligned["portfolio"].corr(aligned["benchmark"]))
            result["benchmark_correlation"] = correlation if math.isfinite(correlation) else None
            benchmark_growth = float((1 + aligned["benchmark"]).prod())
            result["benchmark_return_pct"] = (
                benchmark_growth ** (TRADING_DAYS / len(aligned)) - 1
            ) * 100
    return result


def _breakdown(
    holdings: list[Holding], values: dict[int, float], field: str
) -> tuple[list[dict], float]:
    totals: dict[str, float] = defaultdict(float)
    covered = 0.0
    total = sum(values.values())
    for holding in holdings:
        value = values.get(holding.id, 0.0)
        label = getattr(holding, field) or "Unknown"
        totals[label] += value
        if label != "Unknown":
            covered += value
    slices = [
        {"label": label, "value": value, "pct": value / total * 100 if total else 0.0}
        for label, value in sorted(totals.items(), key=lambda item: -item[1])
        if value > 0
    ]
    return slices, covered / total * 100 if total else 0.0


def analyze_portfolio(
    db: Session,
    holdings: list[Holding],
    benchmark: str = "SPY",
    refresh_metadata: bool = False,
) -> dict:
    warnings = enrich_holding_metadata(db, holdings, force=refresh_metadata)
    price_rows = {
        row.ticker: row
        for row in db.query(PriceCache).filter(PriceCache.ticker.in_([h.ticker for h in holdings])).all()
    }
    values = {
        holding.id: holding.quantity * price_rows[holding.ticker].price
        for holding in holdings
        if holding.ticker in price_rows and price_rows[holding.ticker].price is not None
    }
    total_value = sum(values.values())
    portfolio_weights: dict[str, float] = defaultdict(float)
    for holding in holdings:
        value = values.get(holding.id)
        if value and total_value:
            portfolio_weights[_history_symbol(holding)] += value / total_value

    sector, sector_coverage = _breakdown(holdings, values, "sector")
    country, _ = _breakdown(holdings, values, "country")
    currency, _ = _breakdown(holdings, values, "currency")

    weight_values = sorted((value / total_value for value in values.values()), reverse=True) if total_value else []
    largest = weight_values[0] * 100 if weight_values else 0.0
    top_three = sum(weight_values[:3]) * 100
    hhi_fraction = sum(weight * weight for weight in weight_values)
    hhi = hhi_fraction * 10_000
    effective = 1 / hhi_fraction if hhi_fraction else 0.0
    level = "High" if largest >= 40 or hhi >= 2500 else "Moderate" if largest >= 25 or hhi >= 1500 else "Low"

    benchmark = benchmark.upper().strip() or "SPY"
    history_symbols = list(portfolio_weights) + [benchmark]
    risk: dict = {"observations": 0}
    history_coverage = 0.0
    try:
        close = fetch_adjusted_close(history_symbols)
        available_weight = sum(weight for symbol, weight in portfolio_weights.items() if symbol in close.columns)
        history_coverage = available_weight * 100
        risk = calculate_risk_metrics(close, dict(portfolio_weights), benchmark)
        if risk.get("observations", 0) < MIN_OBSERVATIONS:
            warnings.append("Not enough common price history to calculate reliable risk statistics.")
    except Exception:
        warnings.append("Historical prices are currently unavailable; exposure analysis is still shown.")

    if sector_coverage < 90:
        warnings.append("Sector exposure is incomplete; edit holdings or refresh metadata to improve coverage.")
    if history_coverage < 90 and portfolio_weights:
        warnings.append("Risk metrics cover less than 90% of the priced portfolio.")
    if any(holding.asset_type == AssetType.ETF for holding in holdings):
        warnings.append(
            "ETF classifications are not look-through exposures; edit diversified or sector ETFs manually if needed."
        )
    warnings.append("Risk metrics are a one-year current-weight proxy, not a transaction-based historical return.")

    return {
        "benchmark": benchmark,
        "risk": risk,
        "concentration": {
            "largest_holding_pct": largest,
            "top_three_pct": top_three,
            "hhi": hhi,
            "effective_holdings": effective,
            "level": level,
        },
        "sector_allocation": sector,
        "country_allocation": country,
        "currency_allocation": currency,
        "sector_coverage_pct": sector_coverage,
        "history_coverage_pct": history_coverage,
        "warnings": list(dict.fromkeys(warnings)),
    }
