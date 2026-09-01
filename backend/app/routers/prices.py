from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Holding
from app.schemas import PriceRefreshOut
from app.services.prices import refresh_prices

router = APIRouter(prefix="/api/prices", tags=["prices"])


@router.post("/refresh", response_model=PriceRefreshOut)
def refresh(force: bool = Query(False), db: Session = Depends(get_db)):
    holdings = db.query(Holding).all()
    results = refresh_prices(db, holdings, force=force)
    return {"results": results}
