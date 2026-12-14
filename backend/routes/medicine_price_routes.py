from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.schema import MedicinePriceReport
from backend.services import medicine_prices as mp

router = APIRouter(prefix="/api/medicine-prices", tags=["Medicine prices"])


class PriceReport(BaseModel):
    brand: str = Field(..., min_length=2, max_length=120)
    pack: Optional[str] = Field(None, max_length=60)
    price: float = Field(..., gt=0, lt=100000)
    district: Optional[str] = Field(None, max_length=100)
    reporter: str = Field("farmer", pattern="^(farmer|dealer)$")


@router.get("")
async def all_prices(db: Session = Depends(get_db)):
    """Current price of every recommended brand, with source and check date."""
    snap = mp._snapshot()
    items = []
    for brand in mp.brand_names():
        info = mp.price_info(brand, db=db)
        items.append(info or {"brand": brand, "price": None, "source": None})
    return {"updated_at": snap.get("updated_at"), "shop": snap.get("shop"), "items": items}


@router.get("/{brand}")
async def one_price(brand: str, db: Session = Depends(get_db)):
    info = mp.price_info(brand, db=db)
    if not info:
        raise HTTPException(404, "No price yet for this brand")
    return info


@router.post("/report")
async def report_price(payload: PriceReport, db: Session = Depends(get_db)):
    """'আপনি কত দামে কিনলেন?' A farmer or dealer reports the price they paid."""
    known = {b.lower(): b for b in mp.brand_names()}
    brand = known.get(payload.brand.strip().lower())
    if not brand:
        raise HTTPException(400, "Unknown brand")
    row = MedicinePriceReport(brand=brand, pack=payload.pack, pack_amount=mp._pack_amount(payload.pack or ""),
                              price=payload.price, district=payload.district, reporter=payload.reporter)
    db.add(row)
    db.commit()
    return {"ok": True, "brand": brand, "current": mp.price_info(brand, payload.pack or "", db=db)}
