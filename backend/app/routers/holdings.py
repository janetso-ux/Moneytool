from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Holding
from app.schemas import HoldingCreate, HoldingOut, HoldingUpdate

router = APIRouter(prefix="/api/holdings", tags=["holdings"])


@router.get("", response_model=list[HoldingOut])
def list_holdings(db: Session = Depends(get_db)):
    return db.query(Holding).order_by(Holding.ticker).all()


@router.post("", response_model=HoldingOut, status_code=201)
def create_holding(payload: HoldingCreate, db: Session = Depends(get_db)):
    holding = Holding(**payload.model_dump())
    holding.ticker = holding.ticker.upper().strip()
    db.add(holding)
    db.commit()
    db.refresh(holding)
    return holding


@router.get("/{holding_id}", response_model=HoldingOut)
def get_holding(holding_id: int, db: Session = Depends(get_db)):
    holding = db.get(Holding, holding_id)
    if not holding:
        raise HTTPException(404, "Holding not found")
    return holding


@router.put("/{holding_id}", response_model=HoldingOut)
def update_holding(holding_id: int, payload: HoldingUpdate, db: Session = Depends(get_db)):
    holding = db.get(Holding, holding_id)
    if not holding:
        raise HTTPException(404, "Holding not found")
    updates = payload.model_dump(exclude_unset=True)
    if "ticker" in updates and updates["ticker"]:
        updates["ticker"] = updates["ticker"].upper().strip()
    if "currency" in updates and updates["currency"]:
        updates["currency"] = updates["currency"].upper().strip()
    for key, value in updates.items():
        setattr(holding, key, value)
    db.commit()
    db.refresh(holding)
    return holding


@router.delete("/{holding_id}", status_code=204)
def delete_holding(holding_id: int, db: Session = Depends(get_db)):
    holding = db.get(Holding, holding_id)
    if not holding:
        raise HTTPException(404, "Holding not found")
    db.delete(holding)
    db.commit()
    return None
