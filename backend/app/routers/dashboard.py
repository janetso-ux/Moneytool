from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Holding, Report
from app.schemas import AllocationSlice, DashboardOut, HoldingWithMetrics, SectorAllocationSlice
from app.services.fx import get_rate
from app.services.prices import CACHE_MINUTES, get_cached_prices, refresh_prices

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("", response_model=DashboardOut)
def get_dashboard(db: Session = Depends(get_db)):
    holdings = db.query(Holding).order_by(Holding.ticker).all()

    # Opportunistically fill in any missing/stale prices without hammering the
    # APIs — refresh_prices() itself skips tickers that are still fresh.
    if holdings:
        refresh_prices(db, holdings, force=False)

    price_rows = get_cached_prices(db, [h.ticker for h in holdings])
    latest_reports = dict(
        db.query(Report.holding_id, func.max(Report.created_at))
        .group_by(Report.holding_id)
        .all()
    )

    total_value = 0.0
    total_cost = 0.0
    priced_cost = 0.0
    priced_gain_loss = 0.0
    allocation_totals: dict[str, float] = {}
    sector_totals: dict[str, float] = {}
    sector_covered_value = 0.0
    holdings_out: list[HoldingWithMetrics] = []
    prices_stale = False
    now = datetime.now(timezone.utc)

    for h in holdings:
        row = price_rows.get(h.ticker)
        current_price = row.price if row else None
        price_last_updated = row.last_updated if row else None

        total_cost_for_holding = h.quantity * h.cost_basis
        market_value = current_price * h.quantity if current_price is not None else None
        gain_loss = (market_value - total_cost_for_holding) if market_value is not None else None
        gain_loss_pct = (
            (gain_loss / total_cost_for_holding * 100)
            if gain_loss is not None and total_cost_for_holding > 0
            else None
        )

        if market_value is not None:
            total_value += market_value
            priced_cost += total_cost_for_holding
            priced_gain_loss += gain_loss
            allocation_totals[h.asset_type.value] = (
                allocation_totals.get(h.asset_type.value, 0.0) + market_value
            )
            sector = h.sector or "Unknown"
            sector_totals[sector] = sector_totals.get(sector, 0.0) + market_value
            if h.sector:
                sector_covered_value += market_value
        total_cost += total_cost_for_holding

        if price_last_updated:
            last_updated_aware = (
                price_last_updated
                if price_last_updated.tzinfo
                else price_last_updated.replace(tzinfo=timezone.utc)
            )
            if now - last_updated_aware > timedelta(minutes=CACHE_MINUTES * 3):
                prices_stale = True
        else:
            prices_stale = True

        holdings_out.append(
            HoldingWithMetrics(
                id=h.id,
                name=h.name,
                ticker=h.ticker,
                asset_type=h.asset_type,
                quantity=h.quantity,
                cost_basis=h.cost_basis,
                purchase_date=h.purchase_date,
                sector=h.sector,
                country=h.country,
                currency=h.currency,
                created_at=h.created_at,
                updated_at=h.updated_at,
                current_price=current_price,
                price_last_updated=price_last_updated,
                market_value=market_value,
                total_cost=total_cost_for_holding,
                gain_loss=gain_loss,
                gain_loss_pct=gain_loss_pct,
                latest_report_at=latest_reports.get(h.id),
            )
        )

    # Never count a holding with a missing price as a 100% loss. Aggregate
    # performance only across positions for which a market value is available.
    total_gain_loss = priced_gain_loss
    total_gain_loss_pct = (total_gain_loss / priced_cost * 100) if priced_cost > 0 else 0.0

    allocation = [
        AllocationSlice(
            asset_type=asset_type,
            value=value,
            pct=(value / total_value * 100) if total_value > 0 else 0.0,
        )
        for asset_type, value in sorted(allocation_totals.items(), key=lambda kv: -kv[1])
    ]
    sector_allocation = [
        SectorAllocationSlice(
            label=sector,
            value=value,
            pct=(value / total_value * 100) if total_value > 0 else 0.0,
        )
        for sector, value in sorted(sector_totals.items(), key=lambda item: -item[1])
    ]

    usd_to_cad_rate = get_rate(db, "USD", "CAD")

    return DashboardOut(
        total_value=total_value,
        total_cost=total_cost,
        total_gain_loss=total_gain_loss,
        total_gain_loss_pct=total_gain_loss_pct,
        holdings=holdings_out,
        allocation=allocation,
        sector_allocation=sector_allocation,
        sector_coverage_pct=(sector_covered_value / total_value * 100) if total_value > 0 else 0.0,
        prices_stale=prices_stale,
        usd_to_cad_rate=usd_to_cad_rate,
    )
