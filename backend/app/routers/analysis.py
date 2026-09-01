from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Holding
from app.schemas import PortfolioAnalysisOut
from app.services.analytics import analyze_portfolio
from app.services.prices import refresh_prices

router = APIRouter(prefix="/api/portfolio/analysis", tags=["analysis"])


@router.get("", response_model=PortfolioAnalysisOut)
def get_portfolio_analysis(
    benchmark: str = Query("SPY", min_length=1, max_length=30),
    refresh_metadata: bool = Query(False),
    db: Session = Depends(get_db),
):
    holdings = db.query(Holding).order_by(Holding.ticker).all()
    if not holdings:
        raise HTTPException(400, "Add some holdings first")
    refresh_prices(db, holdings, force=False)
    return analyze_portfolio(db, holdings, benchmark, refresh_metadata)
