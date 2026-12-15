import logging
import uvicorn
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text
from backend.config import STATIC_DIR
from backend.database import engine, Base
from backend.routes.intake_routes import router as intake_router
from backend.routes.vision_routes import router as vision_router
from backend.routes.weather_routes import router as weather_router
from backend.routes.market_routes import router as market_router
from backend.routes.passport_routes import router as passport_router
from backend.routes.medicine_price_routes import router as medicine_price_router
from backend.routes.alert_routes import router as alert_router
from backend.services.medicine_prices import start_daily_refresh
from backend.services.market_prices import start_daily_refresh as start_market_refresh
import os

# Initialize Database tables
Base.metadata.create_all(bind=engine)


def _ensure_passport_columns():
    """Safely add HMAC columns to pre-existing crop_passports tables without dropping data."""
    try:
        insp = inspect(engine)
        if "crop_passports" not in insp.get_table_names():
            return
        cols = {c["name"] for c in insp.get_columns("crop_passports")}
        with engine.begin() as conn:
            if "signature" not in cols:
                conn.execute(text("ALTER TABLE crop_passports ADD COLUMN signature VARCHAR(128)"))
            if "signed_payload" not in cols:
                conn.execute(text("ALTER TABLE crop_passports ADD COLUMN signed_payload TEXT"))
    except Exception:
        pass


_ensure_passport_columns()

app = FastAPI(
    title="Onkur (অঙ্কুর) API",
    description="Onkur: crop disease diagnosis, treatment, spray timing and fair-price checks for Bangladeshi farmers. Built by Team Gray Metrics.",
    version="1.0.0"
)

logger = logging.getLogger(__name__)

# Enable CORS for frontend Vite development server (localhost:5173)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Return a structured JSON 500 inside CORSMiddleware so CORS headers are preserved."""
    logger.exception("Unhandled error on %s %s", request.method, request.url.path, exc_info=exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred. Please try again."},
    )

# Mount static folder for images and audio files
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# Register Routers
app.include_router(intake_router)
app.include_router(vision_router)
app.include_router(weather_router)
app.include_router(market_router)
app.include_router(passport_router)
app.include_router(medicine_price_router)
app.include_router(alert_router)

# Medicine prices: refresh from the online shop once a day in the background
if os.getenv("DISABLE_PRICE_REFRESH") != "1":
    start_daily_refresh()
    start_market_refresh()      # crop market prices from TCB, once a day

@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "Onkur (অঙ্কুর) crop advisory API",
        "version": "1.0.0",
        "tasks_supported": [
            "Task 1: Voice-Guided Farmer Query Intake & Intent Extraction",
            "Task 2: Visual Crop Disease Detection & Damage Severity Estimation",
            "Task 3: Multimodal Agronomic Reasoning & Treatment Engine",
            "Task 4: Yield Risk & Market Price Anomaly Detection",
            "Task 5: Bengali Audio Advisory & Digital Crop Passport Generation"
        ]
    }

@app.get("/")
async def root():
    return {
        "message": "Welcome to the Onkur (অঙ্কুর) API. Documentation is at /docs",
        "docs_url": "/docs"
    }

if __name__ == "__main__":
    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)
