import asyncio
import shutil
import uuid
from typing import Optional
from pathlib import Path
from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException
from sqlalchemy.orm import Session
from backend.database import get_db
from backend.models.schema import DiagnosisRecord, AdvisoryPlan
from backend.services.vision_engine import analyze_crop_image, analyze_leaf_image, diagnose_pathology_with_ai
from backend.services.weather_service import fetch_weather
from backend.services.external_science import fetch_gbif_pathogen_occurrence
from backend.services.anomaly_detector import analyze_price_anomaly
from backend.config import UPLOADS_DIR, DATA_DIR

router = APIRouter(prefix="/api", tags=["Task 2: Visual CV Disease Detection"])

@router.post("/diagnose-vision")
async def diagnose_leaf_image_endpoint(
    image: Optional[UploadFile] = File(None),
    sampleId: Optional[str] = Form(None),
    cropType: Optional[str] = Form(None),
    plantPart: Optional[str] = Form("auto"),
    union: Optional[str] = Form("Rangpur Sadar"),
    language: Optional[str] = Form("bn"),
    db: Session = Depends(get_db)
):
    filename = "uploaded_crop_leaf.jpg"
    image_bytes = b""

    # 1. Resolve image bytes from upload or sample
    if image and image.filename:
        # Never trust the client filename: generate a unique, safe name
        # (prevents path traversal and one user's upload overwriting another's)
        ext = Path(image.filename).suffix.lower()
        if ext not in {".jpg", ".jpeg", ".png", ".webp", ".bmp"}:
            ext = ".jpg"
        filename = f"{uuid.uuid4().hex}{ext}"
        image_bytes = await image.read()
        if not image_bytes:
            raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
        saved_file = UPLOADS_DIR / filename
        with open(saved_file, "wb") as f:
            f.write(image_bytes)
    elif sampleId and "rice" in str(sampleId).lower():
        filename = "rice_blast.jpg"
        sample_path = DATA_DIR / "samples" / filename
        if sample_path.exists():
            with open(sample_path, "rb") as f:
                image_bytes = f.read()
        if not cropType:
            cropType = "Rice / Paddy (ধান)"
    elif sampleId and "mango" in str(sampleId).lower():
        filename = "potato_late_blight.jpg"
        sample_path = DATA_DIR / "samples" / filename
        if sample_path.exists():
            with open(sample_path, "rb") as f:
                image_bytes = f.read()
        if not cropType:
            cropType = "Mango (আম)"
    else:
        filename = "potato_late_blight.jpg"
        sample_path = DATA_DIR / "samples" / filename
        if sample_path.exists():
            with open(sample_path, "rb") as f:
                image_bytes = f.read()
        if not cropType:
            cropType = "Potato (আলু)"

    if not image_bytes:
        raise HTTPException(status_code=400, detail="No image provided for diagnosis.")

    # 2. Run Physical Computer Vision Pipeline (OpenCV)
    try:
        cv_result = analyze_crop_image(image_bytes, filename=filename, plant_part=plantPart or "auto")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    # 3. Fetch Live Hyperlocal Weather (Open-Meteo)
    target_union = union or "Rangpur Sadar"
    weather = fetch_weather(target_union, language=language or "bn")

    # 4. Crop-Enforced Precision AI Pathology & Agronomic Reasoning (Groq 120B)
    diagnosis = await diagnose_pathology_with_ai(
        cv_metrics=cv_result,
        crop_hint=cropType,
        weather_data=weather,
        union_name=target_union,
        language=language or "bn",
        plant_part=plantPart or "auto",
        image_bytes=image_bytes,
    )

    # 5. Market Price Anomaly Check & Optional GBIF Biodiversity Occurrence Record
    market = analyze_price_anomaly(diagnosis.get("cropType", "Potato"), 20.0, language=language or "bn")
    gbif_occurrence = None
    if not diagnosis.get("isHealthy") and diagnosis.get("pathogen"):
        try:
            gbif_occurrence = await asyncio.wait_for(
                asyncio.to_thread(fetch_gbif_pathogen_occurrence, diagnosis.get("pathogen")),
                timeout=3.5
            )
        except Exception:
            gbif_occurrence = None

    # 6. Save to Relational Database
    diagnosis_entry = DiagnosisRecord(
        original_image_path=f"/static/uploads/{filename}",
        annotated_image_path=cv_result.get("annotated_file_path"),
        pathogen_name=diagnosis.get("name"),
        scientific_name=diagnosis.get("pathogen"),
        crop_type=diagnosis.get("cropType"),
        damage_percentage=cv_result.get("damagePercentage"),
        severity_level=diagnosis.get("severity"),
        bounding_boxes=cv_result.get("bounding_boxes", [])
    )
    db.add(diagnosis_entry)
    db.commit()
    db.refresh(diagnosis_entry)

    advisory_entry = AdvisoryPlan(
        diagnosis_id=diagnosis_entry.id,
        temp_celsius=weather.get("temperature"),
        humidity_pct=weather.get("humidity"),
        weather_condition=weather.get("condition"),
        rain_in_hours=weather.get("rainInHours"),
        root_cause=diagnosis.get("root_cause"),
        organic_control=diagnosis.get("organicRemedy"),
        chemical_control=diagnosis.get("chemicalRemedy"),
        phi_days=diagnosis.get("phiDays", 14),
        spray_schedule=diagnosis.get("sprayAdvice"),
        spray_safety=weather.get("spraySafety")
    )
    db.add(advisory_entry)
    db.commit()

    return {
        "id": diagnosis.get("id"),
        "name": diagnosis.get("name"),
        "cropType": diagnosis.get("cropType"),
        "plantPart": diagnosis.get("plantPart", cv_result.get("plant_part_display", "পাতা (Leaf)")),
        "pathogen": diagnosis.get("pathogen"),
        "severity": diagnosis.get("severity"),
        "isHealthy": bool(diagnosis.get("isHealthy", False)),
        "damagePercentage": cv_result.get("damagePercentage"),
        "union": target_union,
        "plantingDate": "15 days ago",
        "description": diagnosis.get("description"),
        "root_cause": diagnosis.get("root_cause"),
        "image": f"/static/uploads/{filename}",
        "annotated_image": cv_result.get("annotated_image"),
        "bounding_boxes": cv_result.get("bounding_boxes", []),
        "weather": weather,
        "organicRemedy": diagnosis.get("organicRemedy"),
        "chemicalRemedy": diagnosis.get("chemicalRemedy"),
        "commercialMedicines": diagnosis.get("commercialMedicines", []),
        "phiDays": diagnosis.get("phiDays", 14),
        "sprayAdvice": diagnosis.get("sprayAdvice"),
        "possibleDiseases": diagnosis.get("possibleDiseases", []),
        "visibleSymptoms": diagnosis.get("visibleSymptoms", ""),
        "inDatabase": diagnosis.get("inDatabase", True),
        "causeType": diagnosis.get("causeType"),
        "diagnosedBy": diagnosis.get("diagnosedBy", "vision-ai"),
        "modelConfidence": diagnosis.get("modelConfidence"),
        "labelCheck": bool(diagnosis.get("labelCheck", False)),
        "labelNote": diagnosis.get("labelNote"),
        "careOnly": bool(diagnosis.get("careOnly", False)),
        "modelKind": diagnosis.get("modelKind"),
        "gbifOccurrence": gbif_occurrence,
        "market": market
    }


@router.get("/leaf-model")
def leaf_model_info():
    """What ONKUR's own leaf model covers and how it scored on held-out test photos (for the accuracy page)."""
    import json
    from backend.services import leaf_model
    report_file = DATA_DIR / "leaf_model_report.json"
    credits_file = DATA_DIR / "dataset_credits.json"
    report = json.loads(report_file.read_text(encoding="utf-8")) if report_file.exists() else None
    credits = json.loads(credits_file.read_text(encoding="utf-8"))["datasets"] if credits_file.exists() else []
    organ_file = DATA_DIR / "organ_model_report.json"
    organ = json.loads(organ_file.read_text(encoding="utf-8")) if organ_file.exists() else None
    return {"model": leaf_model.model_version(), "report": report, "organ_report": organ, "datasets": credits}
