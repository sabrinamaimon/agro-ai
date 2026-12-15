import re
import shutil
import logging
import uuid
from pathlib import Path
from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, Request, UploadFile, File
from sqlalchemy.orm import Session
from backend.database import get_db
from backend.models.schema import IntakeLog
from backend.schemas.pydantic_models import VoiceIntakeResponse
from backend.services.nlp_intake import extract_intent_nlp, transcribe_audio_with_groq
from backend.config import UPLOADS_DIR, GROQ_API_KEY, GROQ_LLM_MODEL

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["Task 1: Voice & NLP Intake & AI Chat"])

@router.post("/intake-voice", response_model=VoiceIntakeResponse)
async def intake_voice_or_text(
    request: Request,
    db: Session = Depends(get_db)
):
    transcript = ""
    lang = "bn"
    gps_location = None

    content_type = request.headers.get("content-type", "")
    
    if "multipart/form-data" in content_type:
        form = await request.form()
        audio_file = form.get("audio_file")
        lang = form.get("language", "bn")
        gps_location = form.get("gps_location") or form.get("gpsLocation")
        if audio_file and hasattr(audio_file, "filename") and audio_file.filename:
            # Never trust the client filename: unique, safe name (no path traversal / overwrite)
            ext = Path(audio_file.filename).suffix.lower()
            if ext not in {".webm", ".wav", ".mp3", ".m4a", ".ogg", ".flac", ".mp4", ".mpeg", ".mpga"}:
                ext = ".webm"
            saved_audio = UPLOADS_DIR / f"{uuid.uuid4().hex}{ext}"
            with open(saved_audio, "wb") as buffer:
                shutil.copyfileobj(audio_file.file, buffer)
            transcript = await transcribe_audio_with_groq(str(saved_audio), language=lang)
        elif form.get("transcript"):
            transcript = form.get("transcript")
    else:
        try:
            body = await request.json()
            transcript = body.get("transcript", "")
            lang = body.get("language", "bn")
            gps_location = body.get("gps_location") or body.get("gpsLocation")
        except Exception:
            transcript = ""

    if not transcript:
        transcript = "কলার পাতায় কালো দাগ দেখা যাচ্ছে"

    # NLP entity extraction with farmer's GPS location
    extracted = await extract_intent_nlp(transcript, language=lang, gps_location=gps_location)

    crop_type = extracted.get("crop_type") or ("অনির্দিষ্ট ফসল" if lang == "bn" else "Unspecified Crop")
    planting_date = extracted.get("estimated_planting_date") or ("উল্লেখ নেই" if lang == "bn" else "Not mentioned")
    damage_desc = extracted.get("observed_damage_description") or transcript
    union = extracted.get("geographic_union") or gps_location or ("মাঠের লোকেশন সনাক্ত হয়নি" if lang == "bn" else "Location not set")
    query_category = extracted.get("query_category") or ("সাধারণ কৃষি পরামর্শ" if lang == "bn" else "General Advice")
    expert_advisory = extracted.get("expert_advisory")

    # Save to database
    intake_record = IntakeLog(
        raw_transcript=transcript,
        detected_crop=crop_type,
        planting_date=planting_date,
        damage_desc=f"[{query_category}] {damage_desc}",
        geographic_union=union,
        language=lang
    )
    db.add(intake_record)
    db.commit()
    db.refresh(intake_record)

    return VoiceIntakeResponse(
        crop_type=crop_type,
        estimated_planting_date=planting_date,
        observed_damage_description=damage_desc,
        geographic_union=union,
        raw_transcript=transcript,
        query_category=query_category,
        expert_advisory=expert_advisory
    )

from backend.services.pathology_service import (
    BANGLISH_CROP_MAP,
    stem_banglish,
    load_pathology_db,
    match_pathologies,
    format_ground_truth_for_prompt
)


_CONFIRMED_DISEASE_TERMS = (
    "late blight", "early blight", "sheath blight", "bacterial leaf blight",
    "bacterial wilt", "fusarium wilt", "powdery mildew", "downy mildew",
    "anthracnose", "brown spot", "leaf curl", "mosaic", "blast", "rust",
    "scab", "stem borer", "brown planthopper", "aphid", "whitefly", "thrips",
    "nabi dhasa", "agam dhasa", "kholpora", "majra", "jab poka", "sada machi",
    "নাবি ধসা", "আগাম ধসা", "লেট ব্লাইট", "আর্লি ব্লাইট", "ব্লাস্ট",
    "শিথ ব্লাইট", "খোলপোড়া", "খোলপোড়া", "বাদামি দাগ", "বাদামী দাগ",
    "মোজাইক", "পাতা কোঁকড়ানো", "পাতা কোঁকড়ানো", "পাউডারি", "ডাউনি",
    "অ্যানথ্রাকনোজ", "মরিচা", "দাদ রোগ", "ঢলে পড়া", "ঢলে পড়া", "নেতিয়ে পড়া",
    "মাজরা", "কারেন্ট পোকা", "বাদামি গাছফড়িং", "জাব পোকা", "সাদা মাছি",
    "থ্রিপস", "ডগা ছিদ্র", "ফল ছিদ্র",
    # Detailed distinguishing symptom phrases (e.g. from clarifying chips or descriptive queries)
    "ভেজা-কালচে", "সাদা ছত্রাক", "টার্গেট", "গোলাকার বলয়", "গোল বাদামী শুকনো",
    "কুঁকড়ে যাচ্ছে", "পোকা দেখা যাচ্ছে", "water-soaked", "white mold", "concentric",
)

_VAGUE_SYMPTOM_TOKENS = (
    "daag", "dag", "spot", "spots", "lesion", "patay", "patai", "patar",
    "pata ", "kalo", "badami", "sada", "pocha", "poca", "shukano", "shukaye",
    "mora", "morche", "nasto", "nosto", "fota", "rog", "disease", "somossa",
    "problem", "poka", "ki holo", "ki hoise", "কি হলো", "কী হলো", "কি হয়েছে",
    "কী হয়েছে", "দাগ", "কালো", "হলুদ", "সাদা", "পচা", "পচে", "শুকিয়ে",
    "শুকিয়ে", "শুকায়", "কুঁকড়ে", "কুঁকড়ে", "মরে যাচ্ছে", "পোকা", "রোগ",
    "সমস্যা", "ফোঁটা", "পাতা",
)

_NON_DISEASE_TERMS = (
    "sar", "urea", "tsp", "mop", "dap", "zinc", "fertilizer", "সার",
    "ইউরিয়া", "ইউরিয়া", "টিএসপি", "পটাশ", "জিংক", "দাম", "dam", "price",
    "বাজার", "বৃষ্টি", "আবহাওয়া", "আবহাওয়া", "weather", "rain", "সেচ", "sech",
)


def _detect_suggested_crop(prompt: str, matched_candidates: list) -> Optional[str]:
    q_clean = prompt.lower().strip()
    words = re.findall(r"\b[a-zA-Z]+\b", q_clean)
    matched_bn = None
    for word in words:
        if word in BANGLISH_CROP_MAP:
            matched_bn = BANGLISH_CROP_MAP[word]
            break
        stemmed = stem_banglish(word)
        if stemmed in BANGLISH_CROP_MAP:
            matched_bn = BANGLISH_CROP_MAP[stemmed]
            break

    if matched_candidates:
        c_bn = matched_candidates[0].get("crop_bn") or matched_bn
        c_en = matched_candidates[0].get("crop_en") or ""
        if c_bn and c_en:
            return f"{c_en} ({c_bn})"
        return c_bn or c_en or None
    return matched_bn


def _analyze_chat_symptom_triage(prompt: str, matched_candidates: list, lang: str) -> Dict[str, Any]:
    """
    Detect when a farmer asks about vague/unconfirmed visual symptoms (e.g. 'alu patai daag')
    without specifying a confirmed diagnosis, so the chatbot recommends scanning a photo
    instead of guessing chemical pesticides.
    """
    q_lower = prompt.lower().strip()
    suggested_crop = _detect_suggested_crop(prompt, matched_candidates)

    has_confirmed = any(term in q_lower for term in _CONFIRMED_DISEASE_TERMS)
    has_vague_symptom = any(tok in q_lower for tok in _VAGUE_SYMPTOM_TOKENS)
    has_non_disease = any(tok in q_lower for tok in _NON_DISEASE_TERMS)

    # Turmeric crop ('holud') alone shouldn't trigger yellow-leaf symptom triage
    if "হলুদ" in q_lower and ("চাষ" in q_lower or "জমি" in q_lower or "সার" in q_lower):
        has_vague_symptom = any(tok in q_lower for tok in _VAGUE_SYMPTOM_TOKENS if tok != "হলুদ")

    # Pure fertilizer/weather/price queries without disease/spot terms stay direct advisory
    if has_non_disease and not any(tok in q_lower for tok in ("দাগ", "daag", "dag", "spot", "পচা", "pocha", "পোকা", "poka", "রোগ", "rog")):
        has_vague_symptom = False

    # Short/underspecified visual symptom descriptions need a photo scan or clarification first
    needs_triage = bool(has_vague_symptom and not has_confirmed and len(prompt.strip()) < 90)

    clarifying_options = []
    if needs_triage:
        crop_bn = matched_candidates[0].get("crop_bn") if matched_candidates else (suggested_crop or "ফসল")
        if lang == "bn":
            clarifying_options = [
                f"{crop_bn} পাতার দাগগুলো ভেজা-কালচে ও নিচে সাদা ছত্রাক আছে",
                f"{crop_bn} পাতায় গোল বাদামী শুকনো দাগের মতো দেখাচ্ছে",
                f"{crop_bn} পাতা হলুদ হয়ে কুঁকড়ে যাচ্ছে বা পোকা দেখা যাচ্ছে",
            ]
        else:
            clarifying_options = [
                "Water-soaked dark spots with white mold underneath",
                "Dry brown concentric rings on older leaves",
                "Yellowing, curling leaves or visible insects",
            ]

    return {
        "needs_triage": needs_triage,
        "suggested_crop": suggested_crop,
        "clarifying_options": clarifying_options,
    }

def _season(month: int) -> str:
    if month in (11, 12, 1, 2):
        return "Rabi season (winter: cool, dry, foggy mornings; potato, wheat, mustard, winter vegetables; Boro rice seedbeds and transplanting)"
    if month in (3, 4, 5, 6):
        return "Kharif-1 season (pre-monsoon summer: hot, nor'wester storms; Aus rice, jute, summer vegetables; Boro harvest)"
    return "Kharif-2 season (monsoon: heavy rain, humid; Aman rice)"


async def _field_context(lat, lon, loc_str: str):
    """Today's date and season in Bangladesh, and the field's real weather when the
    phone sent its coordinates, so the chat never has to guess either."""
    import asyncio
    from datetime import datetime, timedelta, timezone
    now = datetime.now(timezone(timedelta(hours=6)))
    today = f"{now.strftime('%d %B %Y')}, {_season(now.month)}"
    try:
        lat, lon = float(lat), float(lon)
    except (TypeError, ValueError):
        return today, ""
    try:
        from backend.services.weather_service import fetch_weather
        w = await asyncio.wait_for(asyncio.to_thread(fetch_weather, loc_str, lat, lon, "en"), timeout=10)
        if w.get("isFallback"):
            return today, ""        # no real forecast: the chat must not quote made-up weather
        days = w.get("dailyForecast") or []
        spray_status = w.get("sprayStatus", "unknown")
        spray_verdict = (
            "AVOID SPRAYING NOW (unsafe wind/rain/drizzle)"
            if spray_status in ("danger", "warning")
            else "SAFE TO SPRAY"
        )
        parts = [
            f"now {w.get('temperature')}°C, humidity {w.get('humidity')}%, wind {w.get('windSpeed')} km/h, "
            f"condition={w.get('condition')}, rain_forecast={w.get('rainForecast')}"
        ]
        for d in days[:3]:
            parts.append(f"{d.get('day')}: {d.get('minTemp')}-{d.get('maxTemp')}°C, rain chance {d.get('rainProb')}%")
        parts.append(f"SPRAY VERDICT: {spray_verdict} ({w.get('spraySafety', '')})")
        return today, "; ".join(parts)
    except Exception as e:
        logger.warning(f"Chat weather lookup failed: {e}")
        return today, ""


@router.post("/agro-chat")
async def agro_chat_endpoint(request: Request):
    """
    Culturally grounded Agro Chatbot with Banglish comprehension,
    neutral respectful greetings, real commercial medicine recommendations,
    and user GPS location microclimate awareness.
    """
    data = await request.json()
    prompt = data.get("prompt", "")
    lang = data.get("language", "bn")
    user_location = data.get("location") or data.get("gpsLocation") or "বাংলাদেশ (Bangladesh)"

    if not prompt or not prompt.strip():
        return {"response": "অনুগ্রহ করে ফসল, সার, বীজ বা রোগবালাই সম্পর্কে আপনার প্রশ্নটি লিখুন।" if lang == "bn" else "Please enter your agricultural query."}

    loc_str = str(user_location) if isinstance(user_location, str) else str(user_location.get("areaName", "বাংলাদেশ"))
    today_line, weather_line = await _field_context(data.get("lat"), data.get("lon"), loc_str)

    # RAG Retrieval of verified Bangladesh Crop Pathology Ground Truth
    matched_candidates = match_pathologies(query_or_crop=prompt, max_results=3)
    triage = _analyze_chat_symptom_triage(prompt, matched_candidates, lang)
    needs_triage = triage["needs_triage"]
    gt_context = format_ground_truth_for_prompt(matched_candidates) if (matched_candidates and not needs_triage) else ""

    candidate_clues = ""
    if needs_triage and matched_candidates:
        lines = []
        for c in matched_candidates[:3]:
            sym = c.get("symptoms_bn") if lang == "bn" else c.get("symptoms_en", "")
            lines.append(f"- {c.get('name_bn')} ({c.get('name_en')}): {sym}")
        candidate_clues = "\n".join(lines)

    if GROQ_API_KEY:
        try:
            from groq import Groq
            client = Groq(api_key=GROQ_API_KEY)

            grounding_directive = ""
            if needs_triage:
                clues_block = f"\nPOSSIBLE VISUAL CANDIDATES FOR REFERENCE (DO NOT PRESCRIBE CHEMICALS YET):\n{candidate_clues}\n" if candidate_clues else ""
                grounding_directive = (
                    f"\nSTRICT TRIAGE & SAFE AI RULE (UNCONFIRMED SYMPTOM):\n"
                    f"1. The farmer described only a brief/vague visual symptom ('{prompt}'). Multiple diseases, pests, or nutrient issues can look similar.\n"
                    f"2. DO NOT recommend any chemical pesticide brand names, active ingredients, or spray dosages on a guess. Explicitly tell the farmer that prescribing medicine without confirming the exact problem from a photo or clear symptoms is unsafe and wastes money.\n"
                    f"3. Briefly list 2-3 likely possibilities and the exact visible clues to check (spot color, rings, white mold underneath, insects).\n"
                    f"4. Give ONLY 2 safe non-chemical general steps (like isolating badly damaged leaves and checking soil/drainage).\n"
                    f"5. Strongly ask the farmer to scan a clear photo using Onkur's AI Disease Scanner button right below, or reply with exact symptom details.{clues_block}"
                )
            elif gt_context:
                grounding_directive = (
                    f"\nVERIFIED BANGLADESH GROUND TRUTH REPOSITORY (DAE / BARI / BRRI):\n"
                    f"--------------------------------------------------\n"
                    f"{gt_context}\n"
                    f"--------------------------------------------------\n"
                    f"STRICT GROUNDING INSTRUCTIONS:\n"
                    f"1. When the farmer asks about confirmed disease diagnosis, pest control, or medicine, recommend the authentic commercial brand names, companies, exact dilution dosages (e.g. g/L or ml/L), and approximate retail pack prices (৳) provided in the ground truth above.\n"
                    f"2. DO NOT hallucinate fake chemicals, unregistered trade names, or arbitrary dosages.\n"
                    f"3. Always mention the Pre-Harvest Interval (PHI) and organic/cultural control alternatives.\n"
                )

            target_language_name = "Bengali (বাংলা script)" if lang == "bn" else "English"
            greeting_rule = (
                "1. GREETING: If greeting the farmer, use: 'আসসালামু আলাইকুম / শুভদিন! আমি অঙ্কুর কৃষি সহকারী।' NEVER say 'নমস্কার' unless the user specifically used it first.\n"
                "2. LANGUAGE & BANGLISH: Farmers frequently type in phonetic Banglish (e.g., 'alur patay dag', 'dhaner poka'). Understand Banglish perfectly and reply ONLY in fluent, natural Bengali (বাংলা) script.\n"
                if lang == "bn"
                else
                "1. GREETING: If greeting the farmer in English, say 'Hello! I am Onkur Agro Assistant.'\n"
                "2. STRICT LANGUAGE COMPLIANCE: The user selected English (EN). Understand Bengali, Banglish, or English input seamlessly, and reply STRICTLY in clear, simple English (do NOT reply in Bengali paragraphs).\n"
            )

            system_prompt = (
                "You are 'Onkur Agro Assistant (অঙ্কুর কৃষি সহকারী)', an expert Senior Agronomist and Plant Pathologist in Bangladesh.\n"
                f"User Field Location: {loc_str}.\n\n"
                "CRITICAL CULTURAL & LINGUISTIC RULES:\n"
                f"{greeting_rule}"
                "3. LOCATION & WEATHER VERDICT COMPLIANCE: Ground your advice in the user's location, TODAY'S DATE AND SEASON, and FIELD WEATHER below. If FIELD WEATHER says SPRAY VERDICT: AVOID SPRAYING (or shows active rain/drizzle/high rain probability), you MUST explicitly advise NOT spraying right now until dry weather returns—NEVER recommend spraying during rain or drizzle.\n"
                "4. FORMAT FOR A PHONE SCREEN: Keep the answer short (110-210 words), max 3-4 short sections with bold titles like **Section Title** (no # headings, no markdown *italics*, no tables, no code). Use '- ' bullet points.\n"
                "5. NO MADE-UP FACTS: Use ONLY the weather given below; never invent temperatures, rain or forecasts, and if no weather is given, state no weather numbers. "
                "Give a dose, mixing ratio or waiting period (PHI) only when it is in the verified data below or you are certain of it; otherwise tell the farmer to follow the dose printed on the product label. "
                "Give doses per litre of water only; never state spray volume per area (litres per hectare, bigha or decimal) or per kg of seed unless the verified data gives it. "
                "Reference: Bordeaux mixture 1% = 10 g copper sulphate + 10 g lime in 1 litre of water (1:1:100): dissolve each in half the water separately, pour copper sulphate into lime, and use fresh the same day. "
                "If you are not sure what the problem is, say so in one line, give only safe general steps, DO NOT prescribe chemical pesticides, and ask the farmer to scan a photo in Onkur's AI Disease Scanner or ask their local Sub-Assistant Agriculture Officer (SAAO).\n"
                f"TODAY: {today_line}\n"
                f"FIELD WEATHER: {weather_line or 'not available (do not state any weather numbers)'}\n"
                f"{grounding_directive}\n"
                f"IMPORTANT: Write your entire response strictly in {target_language_name}."
            )
            chat_completion = client.chat.completions.create(
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": f"Location: {loc_str}\nFarmer Query: {prompt}"}
                ],
                model=GROQ_LLM_MODEL,
                temperature=0.2
            )
            return {
                "response": chat_completion.choices[0].message.content,
                "suggest_scan": needs_triage,
                "suggested_crop": triage["suggested_crop"],
                "clarifying_options": triage["clarifying_options"],
            }
        except Exception as e:
            logger.warning(f"Groq Chat failed: {e}. Falling back to knowledge-base engine.")

    # Deterministic Fallback when Groq API fails/unavailable
    if needs_triage:
        crop_label = triage["suggested_crop"] or ("আপনার ফসলের" if lang == "bn" else "your crop")
        poss_lines = "\n".join(
            f"- {c.get('name_bn')} ({c.get('name_en')})" for c in (matched_candidates[:3] or [])
        ) or ("- ছত্রাক, ব্যাকটেরিয়া বা পুষ্টির ঘাটতিজনিত সমস্যা হতে পারে।" if lang == "bn" else "- Could be fungal, bacterial, or nutrient deficiency.")
        resp_text = (
            (
                f"আসসালামু আলাইকুম / শুভদিন! আমি অঙ্কুর কৃষি সহকারী।\n\n"
                f"**সঠিক রোগ নিশ্চিত না হয়ে ওষুধ নয়**\n"
                f"- কেবল '{prompt}' শুনে নিশ্চিত রোগ না জেনে রাসায়নিক ওষুধ দিলে ভুল স্প্রে হতে পারে ও টাকা নষ্ট হয়।\n\n"
                f"**{crop_label} সম্ভাব্য কারণ**\n{poss_lines}\n\n"
                f"**পরবর্তী ধাপ (ছবি স্ক্যান করুন)**\n"
                f"- নিচের বোতামে ক্লিক করে আক্রান্ত পাতার স্পষ্ট ছবি তুলে **এআই রোগ নির্ণয়** টুলে স্ক্যান করুন, অথবা দাগের রঙ ও নিচে সাদা ছত্রাক আছে কি না লিখে জানান।"
            )
            if lang == "bn"
            else (
                f"Hello! Without seeing the leaf, '{prompt}' is not enough to safely suggest a chemical spray.\n\n"
                f"**Next step**\n- Tap the button below to scan a clear close-up photo in the AI Disease Scanner, or describe the spot color, rings, and underside texture."
            )
        )
        return {
            "response": resp_text,
            "suggest_scan": True,
            "suggested_crop": triage["suggested_crop"],
            "clarifying_options": triage["clarifying_options"],
        }

    if matched_candidates:
        d = matched_candidates[0]
        from backend.services.medicine_prices import with_live_prices, price_label
        meds = with_live_prices(d.get("commercial_medicines", []))
        if lang == "bn":
            med_text = "\n".join([f"• {m['brand_name']} ({m.get('company','')}): {m.get('dosage_bn', '')}{price_label(m, 'bn')}" for m in meds])
            organic = d.get("organic_remedy_bn", "")
            resp_msg = (
                f"শুভদিন! {loc_str} অঞ্চলের {d.get('crop_bn')} ফসলে {d.get('name_bn')} দমনে DAE ও BARI অনুমোদিত সঠিক নির্দেশনা:\n\n"
                f"📋 অনুমোদিত আসল ওষুধ ও ডোজ:\n{med_text}\n\n"
                f"🌿 জৈব প্রতিকার: {organic}\n\n"
                f"⚠️ পরামর্শ: {d.get('spray_advice_bn', '')} ফসল কাটার পূর্বে নিরাপদ বিরতিকাল (PHI) {d.get('phi_days', 10)} দিন মেনে চলুন।"
            )
        else:
            med_text = "\n".join([f"• {m['brand_name']} ({m.get('company','')}): {m.get('dosage_en') or m.get('dosage_bn', '')}{price_label(m, 'en')}" for m in meds])
            organic = d.get("organic_remedy_en") or d.get("organic_remedy_bn", "")
            resp_msg = (
                f"Hello! Verified DAE & BARI guidance for {d.get('name_en')} on {d.get('crop_en')} ({loc_str}):\n\n"
                f"**Registered Medicines & Dosages**\n{med_text}\n\n"
                f"**Organic / Cultural Care**\n- {organic}\n\n"
                f"**Spray & Safety Note**\n- {d.get('spray_advice_en') or d.get('spray_advice_bn', '')} Observe a {d.get('phi_days', 10)}-day Pre-Harvest Interval (PHI)."
            )
        if weather_line and "AVOID SPRAYING" in weather_line:
            weather_warn = (
                "\n\n🌧️ আবহাওয়া সতর্কতা: এই মুহূর্তে স্প্রে এড়িয়ে চলুন — আবহাওয়া শুষ্ক হলে প্রয়োগ করুন।"
                if lang == "bn"
                else "\n\n🌧️ Weather Warning: Avoid spraying right now due to active rain/wind risk."
            )
            resp_msg += weather_warn
        return {
            "response": resp_msg,
            "suggest_scan": False,
            "suggested_crop": triage["suggested_crop"],
            "clarifying_options": [],
        }

    return {
        "response": (
            (
                f"শুভদিন! আমি আপনার অঙ্কুর কৃষি সহকারী। {loc_str} এলাকার ফসল, সার ও কীটনাশক সংক্রান্ত পরামর্শে সর্বদা প্রস্তুত। "
                "আপনার নির্দিষ্ট ফসল (যেমন ধান, আলু, টমেটো, বেগুন, সরিষা বা মরিচ) এবং কী সমস্যা বা লক্ষণ দেখা যাচ্ছে তা লিখে জানালে বা ছবি স্ক্যান করলে সঠিক পরামর্শ ও ওষুধের তালিকা জানিয়ে দিচ্ছি।"
            )
            if lang == "bn"
            else (
                f"Hello! I am Onkur Agro Assistant, ready to help with crop diseases, fertilizers, and spray timing around {loc_str}. "
                "Share your crop name and specific symptoms—or upload a leaf photo in the AI Disease Scanner—for verified DAE-registered recommendations."
            )
        ),
        "suggest_scan": False,
        "suggested_crop": None,
        "clarifying_options": [],
    }
