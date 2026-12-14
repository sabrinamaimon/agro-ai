import asyncio
from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from backend.services.weather_service import fetch_weather
from backend.services.external_science import fetch_nasa_power_climate
from backend.services.agronomic_reasoning import generate_agronomic_advisory
from backend.schemas.pydantic_models import AgronomicReasoningRequest, AgronomicReasoningResponse

router = APIRouter(prefix="/api", tags=["Task 3: Weather & Agronomic Reasoning"])

@router.get("/weather-advisory")
async def get_weather_advisory(
    union: Optional[str] = Query("Rangpur Sadar"),
    lat: Optional[float] = Query(None),
    lon: Optional[float] = Query(None),
    language: Optional[str] = Query("bn")
):
    lang = language or "bn"
    weather = await asyncio.to_thread(fetch_weather, union_name=union or "Rangpur Sadar", lat=lat, lon=lon, language=lang)
    if weather.get("isFallback"):
        # no forecast from either source: say so instead of showing made-up numbers
        raise HTTPException(status_code=503, detail="Weather forecast not available right now")
    target_lat = weather.get("lat") if weather.get("lat") is not None else lat
    target_lon = weather.get("lon") if weather.get("lon") is not None else lon
    try:
        nasa = await asyncio.wait_for(
            asyncio.to_thread(fetch_nasa_power_climate, target_lat, target_lon, lang),
            timeout=4.0
        )
        if nasa:
            weather["nasaPower"] = nasa
    except Exception:
        pass
    return weather

@router.post("/agronomic-reasoning", response_model=AgronomicReasoningResponse)
async def get_agronomic_reasoning(payload: AgronomicReasoningRequest):
    union_name = payload.union or "Rangpur Sadar"
    weather = fetch_weather(union_name=union_name, language=payload.language or "bn")
    
    if payload.temperature is not None:
        weather["temperature"] = payload.temperature
    if payload.humidity is not None:
        weather["humidity"] = payload.humidity

    result = await generate_agronomic_advisory(
        crop_type=payload.crop_type,
        pathogen_name=payload.pathogen_name,
        damage_percentage=payload.damage_percentage,
        severity=payload.severity,
        weather_data=weather,
        union_name=union_name,
        language=payload.language or "bn"
    )
    return AgronomicReasoningResponse(**result)
