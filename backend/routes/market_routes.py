import asyncio
import time
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from backend.database import get_db
from backend.models.schema import MarketCheck
from backend.schemas.pydantic_models import PriceAnomalyRequest, PriceAnomalyResponse
from backend.services.anomaly_detector import analyze_price_anomaly, load_dam_market_data
from backend.services.market_prices import date_label, refresh_from_tcb

router = APIRouter(prefix="/api", tags=["Task 4: Market Price Anomaly Detection"])
_last_refresh = {"at": 0.0}
REFRESH_COOLDOWN_SECONDS = 600

@router.post("/price-anomaly", response_model=PriceAnomalyResponse)
async def check_price_anomaly_endpoint(payload: PriceAnomalyRequest, db: Session = Depends(get_db)):
    result = analyze_price_anomaly(
        crop_input=payload.crop, 
        offered_price=payload.offeredPrice,
        language=payload.language or "bn"
    )

    # Log to Database
    log_entry = MarketCheck(
        crop_name=payload.crop,
        offered_price=payload.offeredPrice,
        benchmark_price=result["benchmarkPrice"],
        is_undercut=result["isUndercut"],
        undercut_pct=result["undercutPercentage"],
        volatility=result["volatility"],
        optimal_window=result["optimalSellingWindow"]
    )
    db.add(log_entry)
    db.commit()

    return PriceAnomalyResponse(
        crop=result["crop"],
        offeredPrice=result["offeredPrice"],
        benchmarkPrice=result["benchmarkPrice"],
        retailPrice=result.get("retailPrice"),
        retailSource=result.get("retailSource"),
        volatility=result["volatility"],
        isUndercut=result["isUndercut"],
        undercutPercentage=result["undercutPercentage"],
        optimalSellingWindow=result["optimalSellingWindow"]
    )

@router.get("/market-benchmarks")
async def get_market_benchmarks(language: str = "bn"):
    data = load_dam_market_data()
    benchmarks = []
    for k, v in data.items():
        crop_title = f"{v.get('name_bn')} ({v.get('name_en')})" if language == "bn" else f"{v.get('name_en')} ({v.get('name_bn')})"
        bn = language == "bn"
        benchmarks.append({
            "id": k,
            "crop": crop_title,
            "name_en": v.get("name_en"),
            "name_bn": v.get("name_bn"),
            "averagePrice": v.get("average_benchmark"),
            "retailPrice": v.get("retail_price"),
            "retailSource": v.get("retail_source", "আধুনিক সুপারশপ ও খুচরা বাজার") if bn
                            else v.get("retail_source_en") or v.get("retail_source"),
            "minPrice": v.get("min_price"),
            "maxPrice": v.get("max_price"),
            "unit": v.get("unit"),
            # where each price comes from and when it was last updated (TCB, or our hand-checked list)
            "retailMin": v.get("retail_min"),
            "retailMax": v.get("retail_max"),
            "retailDate": date_label(v.get("retail_date"), language),
            "retailUrl": v.get("retail_url"),
            "wholesaleSource": (v.get("wholesale_source") if bn else v.get("wholesale_source_en")),
            "wholesaleDate": date_label(v.get("wholesale_date"), language),
            "wholesaleEstimated": bool(v.get("wholesale_estimated")),
            "manualDate": v.get("manual_date"),
            "live": bool(v.get("retail_date")),
        })
    return benchmarks


@router.post("/market-benchmarks/refresh")
async def refresh_market_benchmarks():
    """Fetch and OCR the newest retail/wholesale price reports from TCB on demand (10-min cooldown)."""
    now = time.time()
    elapsed = now - _last_refresh["at"]
    if _last_refresh["at"] > 0 and elapsed < REFRESH_COOLDOWN_SECONDS:
        return {
            "status": "skipped",
            "reason": "refreshed less than 10 minutes ago",
            "retry_after_seconds": int(REFRESH_COOLDOWN_SECONDS - elapsed),
        }
    _last_refresh["at"] = now
    snap = await asyncio.to_thread(refresh_from_tcb)
    return {
        "status": "ok",
        "updated_at": snap.get("updated_at"),
        "retail_date": (snap.get("retail") or {}).get("date"),
        "retail_items": list(((snap.get("retail") or {}).get("items") or {}).keys()),
        "wholesale_date": (snap.get("wholesale") or {}).get("date"),
        "wholesale_items": list(((snap.get("wholesale") or {}).get("items") or {}).keys()),
    }
