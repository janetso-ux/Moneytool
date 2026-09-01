import csv
import io
import json
from datetime import date, datetime

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AssetType, Holding, PortfolioSnapshot, Report
from app.schemas import HoldingCreate, PortfolioSummaryOut, SnapshotCreateOut, SnapshotOut
from app.services.claude_client import ClaudeNotConfiguredError, summarize_portfolio
from app.services.prices import get_cached_prices, refresh_prices

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])

CSV_FIELDS = [
    "name", "ticker", "asset_type", "quantity", "cost_basis", "purchase_date",
    "sector", "country", "currency",
]


def _portfolio_diagnostics(holdings_context: list[dict]) -> dict:
    priced = [holding for holding in holdings_context if holding["market_value"] is not None]
    total_value = sum(holding["market_value"] for holding in priced)
    if total_value <= 0:
        return {
            "priced_portfolio_value": 0,
            "largest_holding_pct": 0,
            "top_three_pct": 0,
            "top_positions": [],
            "asset_type_weights_pct": {},
            "sector_weights_pct": {},
            "sector_coverage_pct": 0,
        }

    asset_values: dict[str, float] = {}
    sector_values: dict[str, float] = {}
    sector_covered = 0.0
    positions = []
    for holding in priced:
        value = holding["market_value"]
        asset = holding["asset_type"]
        sector = holding.get("sector") or "Unknown"
        asset_values[asset] = asset_values.get(asset, 0.0) + value
        sector_values[sector] = sector_values.get(sector, 0.0) + value
        if sector != "Unknown":
            sector_covered += value
        positions.append({"ticker": holding["ticker"], "pct": value / total_value * 100})
    positions.sort(key=lambda item: -item["pct"])

    return {
        "priced_portfolio_value": round(total_value, 2),
        "largest_holding_pct": round(positions[0]["pct"], 1),
        "top_three_pct": round(sum(item["pct"] for item in positions[:3]), 1),
        "top_positions": [{**item, "pct": round(item["pct"], 1)} for item in positions[:5]],
        "asset_type_weights_pct": {
            label: round(value / total_value * 100, 1) for label, value in asset_values.items()
        },
        "sector_weights_pct": {
            label: round(value / total_value * 100, 1) for label, value in sector_values.items()
        },
        "sector_coverage_pct": round(sector_covered / total_value * 100, 1),
    }


@router.get("/export")
def export_csv(db: Session = Depends(get_db)):
    holdings = db.query(Holding).order_by(Holding.ticker).all()

    buffer = io.StringIO()
    writer = csv.DictWriter(buffer, fieldnames=CSV_FIELDS)
    writer.writeheader()
    for h in holdings:
        writer.writerow({
            "name": h.name,
            "ticker": h.ticker,
            "asset_type": h.asset_type.value,
            "quantity": h.quantity,
            "cost_basis": h.cost_basis,
            "purchase_date": h.purchase_date.isoformat() if h.purchase_date else "",
            "sector": h.sector or "",
            "country": h.country or "",
            "currency": h.currency or "",
        })
    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=holdings_export.csv"},
    )


@router.post("/import")
async def import_csv(file: UploadFile = File(...), db: Session = Depends(get_db)):
    contents = (await file.read()).decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(contents))

    required = {"name", "ticker", "asset_type", "quantity", "cost_basis"}
    if reader.fieldnames is None or not required.issubset(set(reader.fieldnames)):
        raise HTTPException(
            400, f"CSV must include columns: {', '.join(sorted(required))}"
        )

    created = 0
    errors: list[str] = []
    for i, row in enumerate(reader, start=2):  # row 1 is the header
        try:
            asset_type = AssetType(row["asset_type"].strip())
            purchase_date = None
            if row.get("purchase_date"):
                purchase_date = date.fromisoformat(row["purchase_date"].strip())
            validated = HoldingCreate(
                name=row["name"],
                ticker=row["ticker"].upper(),
                asset_type=asset_type,
                quantity=float(row["quantity"]),
                cost_basis=float(row["cost_basis"]),
                purchase_date=purchase_date,
                sector=row.get("sector") or None,
                country=row.get("country") or None,
                currency=row.get("currency") or None,
            )
            holding = Holding(**validated.model_dump())
            db.add(holding)
            created += 1
        except Exception as e:
            errors.append(f"Row {i}: {e}")

    db.commit()
    return {"created": created, "errors": errors}


@router.post("/snapshot", response_model=SnapshotCreateOut)
def create_snapshot(db: Session = Depends(get_db)):
    holdings = db.query(Holding).all()
    if holdings:
        refresh_prices(db, holdings, force=False)
    price_rows = get_cached_prices(db, [h.ticker for h in holdings])

    total_value = 0.0
    total_cost = 0.0
    missing_prices: list[str] = []
    for h in holdings:
        row = price_rows.get(h.ticker)
        if row and row.price is not None:
            total_value += row.price * h.quantity
        else:
            missing_prices.append(h.ticker)
        total_cost += h.quantity * h.cost_basis

    if missing_prices:
        raise HTTPException(
            409,
            "Cannot create an accurate snapshot; missing prices for: "
            + ", ".join(sorted(set(missing_prices))),
        )

    today = date.today()
    existing = (
        db.query(PortfolioSnapshot)
        .filter(PortfolioSnapshot.snapshot_date == today)
        .one_or_none()
    )
    created = existing is None
    if existing:
        existing.total_value = total_value
        existing.total_cost = total_cost
        snapshot = existing
    else:
        snapshot = PortfolioSnapshot(
            snapshot_date=today, total_value=total_value, total_cost=total_cost
        )
        db.add(snapshot)
    db.commit()
    db.refresh(snapshot)
    return SnapshotCreateOut(snapshot=snapshot, created=created)


@router.get("/history", response_model=list[SnapshotOut])
def get_history(db: Session = Depends(get_db)):
    return (
        db.query(PortfolioSnapshot)
        .order_by(PortfolioSnapshot.snapshot_date)
        .all()
    )


@router.get("/summary", response_model=PortfolioSummaryOut)
def get_portfolio_summary(db: Session = Depends(get_db)):
    holdings = db.query(Holding).order_by(Holding.ticker).all()
    if not holdings:
        raise HTTPException(400, "Add some holdings first")

    if holdings:
        refresh_prices(db, holdings, force=False)
    price_rows = get_cached_prices(db, [h.ticker for h in holdings])

    holdings_context = []
    for h in holdings:
        row = price_rows.get(h.ticker)
        current_price = row.price if row else None
        market_value = current_price * h.quantity if current_price is not None else None
        total_cost = h.quantity * h.cost_basis
        gain_loss = (market_value - total_cost) if market_value is not None else None
        holdings_context.append({
            "name": h.name,
            "ticker": h.ticker,
            "asset_type": h.asset_type.value,
            "quantity": h.quantity,
            "cost_basis_per_unit": h.cost_basis,
            "current_price": current_price,
            "market_value": market_value,
            "gain_loss": gain_loss,
            "sector": h.sector,
            "country": h.country,
            "currency": h.currency,
        })

    # Latest report summary per holding, if any.
    report_summaries = []
    for h in holdings:
        latest = (
            db.query(Report)
            .filter(Report.holding_id == h.id)
            .order_by(Report.created_at.desc())
            .first()
        )
        if latest and latest.analysis_json:
            try:
                analysis = json.loads(latest.analysis_json)
            except json.JSONDecodeError:
                continue
            if analysis.get("summary"):
                report_summaries.append({
                    "ticker": h.ticker,
                    "summary": analysis["summary"],
                    "rating": analysis.get("rating"),
                })

    try:
        result = summarize_portfolio(
            holdings_context,
            report_summaries,
            _portfolio_diagnostics(holdings_context),
        )
    except ClaudeNotConfiguredError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        raise HTTPException(502, f"Claude summary failed: {e}")

    return PortfolioSummaryOut(**result)
