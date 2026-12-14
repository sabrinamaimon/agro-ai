"""Weather-based disease alerts: warn a farmer before a disease breaks out, not after.

Potato late blight (নাবি ধসা) is the first rule. It uses the Hutton Criteria, the late blight
warning rule the UK's potato board (AHDB) has used since 2017 in place of the older Smith Period:
on each of two days in a row the temperature never falls below 10°C and the relative humidity is
90% or more for at least 6 hours. In Bangladesh the season for this disease is November to
February (DAE), and outbreaks appear within 2-3 days of such weather (BAMIS), so a warning a day
or two ahead leaves time for a protective spray.
"""
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

BD_TZ = timezone(timedelta(hours=6))
HUMID_RH = 90.0          # % relative humidity that counts as a wet hour
HUMID_HOURS = 6          # wet hours needed in one day (Hutton Criteria)
MIN_TEMP = 10.0          # °C: the day's lowest temperature must stay at or above this
LATE_BLIGHT_MONTHS = (11, 12, 1, 2)

# Rice blast (Magnaporthe oryzae): warm-cool Boro/Aman transition with prolonged leaf wetness (RH >= 85%)
BLAST_RH = 85.0
BLAST_HOURS = 8
BLAST_MONTHS = (1, 2, 3, 4, 8, 9, 10, 11, 12)

# Early blight (Alternaria solani on Potato/Tomato): warm days (20-32°C) + humid nights (RH >= 80% 7h+)
EARLY_BLIGHT_RH = 80.0
EARLY_BLIGHT_HOURS = 7
EARLY_BLIGHT_MONTHS = (10, 11, 12, 1, 2, 3, 4)

BN_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
BN_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই",
             "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"]

_cache: Dict[str, Any] = {}
CACHE_SECONDS = 30 * 60


def _day_label(d: date, today: date, language: str) -> str:
    if language == "bn":
        if d == today:
            return "আজ"
        if d == today + timedelta(days=1):
            return "আগামীকাল"
        return f"{str(d.day).translate(BN_DIGITS)} {BN_MONTHS[d.month - 1]}"
    if d == today:
        return "today"
    if d == today + timedelta(days=1):
        return "tomorrow"
    return d.strftime("%d %B").lstrip("0")


def daily_wet_summary(hourly: Dict[str, List]) -> List[Dict[str, Any]]:
    """Per calendar day (Bangladesh time): temp bounds and hours at 90% / 85% / 80% humidity."""
    days: Dict[str, Dict[str, Any]] = {}
    for t, temp, rh in zip(hourly.get("time", []), hourly.get("temperature_2m", []),
                           hourly.get("relative_humidity_2m", [])):
        if temp is None or rh is None:
            continue
        key = t[:10]
        d = days.setdefault(
            key,
            {
                "date": key,
                "minTemp": temp,
                "maxTemp": temp,
                "tempSum": 0.0,
                "wetHours": 0,
                "rh85Hours": 0,
                "rh80Hours": 0,
                "hours": 0,
            },
        )
        d["minTemp"] = min(d["minTemp"], temp)
        d["maxTemp"] = max(d["maxTemp"], temp)
        d["tempSum"] += float(temp)
        d["hours"] += 1
        if rh >= HUMID_RH:
            d["wetHours"] += 1
        if rh >= BLAST_RH:
            d["rh85Hours"] += 1
        if rh >= EARLY_BLIGHT_RH:
            d["rh80Hours"] += 1
    # a day with only a few hours of data (the end of the forecast) cannot be judged
    out = []
    for d in days.values():
        if d["hours"] >= 20:
            d["avgTemp"] = d["tempSum"] / d["hours"]
            out.append(d)
    return out


def late_blight_risk(hourly: Dict[str, List], language: str = "bn",
                     today: Optional[date] = None) -> Dict[str, Any]:
    """Potato late blight risk for the coming days from an Open-Meteo hourly forecast."""
    today = today or datetime.now(BD_TZ).date()
    in_season = today.month in LATE_BLIGHT_MONTHS
    days = [d for d in daily_wet_summary(hourly) if d["date"] >= today.isoformat()]
    for d in days:
        d["favourable"] = d["minTemp"] >= MIN_TEMP and d["wetHours"] >= HUMID_HOURS

    level, first = "low", None
    for a, b in zip(days, days[1:]):
        if a["favourable"] and b["favourable"]:
            level, first = "high", a["date"]
            break
    if level == "low":
        first = next((d["date"] for d in days if d["favourable"]), None)
        if first:
            level = "medium"
    if not in_season:
        level = "low"

    bn = language == "bn"
    when = _day_label(date.fromisoformat(first), today, language) if first else ""
    if level == "high":
        title = "আলুর নাবি ধসার ঝুঁকি বেশি" if bn else "High risk of potato late blight"
        message = (
            f"{when} থেকে টানা দুই দিন আবহাওয়া ঠান্ডা ও খুব আর্দ্র থাকবে। এই আবহাওয়ায় ২-৩ দিনের মধ্যে নাবি ধসা ছড়িয়ে পড়তে পারে।"
            if bn else
            f"From {when}, two cool and very humid days in a row. Late blight can break out within 2-3 days of such weather."
        )
    elif level == "medium":
        title = "আলুর নাবি ধসার ঝুঁকি আছে" if bn else "Some risk of potato late blight"
        message = (
            f"{when} আবহাওয়া ঠান্ডা ও খুব আর্দ্র থাকবে, যা নাবি ধসার অনুকূল। ক্ষেতের দিকে নজর রাখুন।"
            if bn else
            f"{when.capitalize()} will be cool and very humid, which favours late blight. Watch the field."
        )
    else:
        title = "আলুর নাবি ধসার ঝুঁকি কম" if bn else "Low risk of potato late blight"
        message = (
            "আগামী কয়েক দিন আবহাওয়া নাবি ধসার জন্য অনুকূল নয়।"
            if bn else "The next few days are not favourable for late blight."
        )
        if not in_season:
            message = ("এখন আলুর নাবি ধসার মৌসুম নয় (নভেম্বর থেকে ফেব্রুয়ারি)।" if bn
                       else "It is not the late blight season now (November to February).")

    actions = [
        "রোগ দেখা দেওয়ার আগেই প্রতিরোধমূলক ছত্রাকনাশক দিন, যেমন ম্যানকোজেব প্রতি লিটার পানিতে ২ গ্রাম, ৭ দিন পরপর। প্যাকেটের লেবেলের মাত্রা মানুন।",
        "বৃষ্টি বা ঘন কুয়াশার মধ্যে স্প্রে করবেন না; পাতা শুকনো থাকলে স্প্রে করুন।",
        "প্রতিদিন ক্ষেত দেখুন। পাতায় পানিভেজা কালচে দাগ দেখলে অঙ্কুরে ছবি তুলে পরীক্ষা করুন।",
    ] if bn else [
        "Spray a protective fungicide before the disease appears, e.g. mancozeb 2 g per litre of water every 7 days. Follow the dose on the label.",
        "Do not spray in rain or thick fog; spray when the leaves are dry.",
        "Check the field every day. If leaves show dark water-soaked spots, scan a photo in Onkur.",
    ]
    return {
        "id": "potato-late-blight",
        "crop": "potato",
        "disease": "late_blight",
        "level": level,
        "inSeason": in_season,
        "firstDay": first,
        "title": title,
        "message": message,
        "actions": actions if level != "low" else [],
        "days": [{"date": d["date"], "minTemp": round(d["minTemp"], 1), "wetHours": d["wetHours"],
                  "favourable": d["favourable"]} for d in days],
        "rule": ("Hutton Criteria: two days in a row with the lowest temperature 10°C or more and "
                 "at least 6 hours at 90%+ relative humidity"),
    }


def fetch_hourly(lat: float, lon: float):
    """Hourly temperature and humidity for today and the next days (cached 30 minutes), and
    which forecast it came from: Open-Meteo, or MET Norway when Open-Meteo does not answer."""
    from backend.services.forecast_source import met_no, open_meteo
    key = f"{round(lat, 2)},{round(lon, 2)}"
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < CACHE_SECONDS:
        return hit[1]
    try:
        hourly = open_meteo({"latitude": lat, "longitude": lon,
                             "hourly": "temperature_2m,relative_humidity_2m",
                             "timezone": "Asia/Dhaka", "forecast_days": 4}).get("hourly", {})
        result = (hourly, "Open-Meteo")
    except Exception:
        result = (met_no(lat, lon)["hourly"], "MET Norway")
    _cache[key] = (time.time(), result)
    if len(_cache) > 500:
        _cache.pop(next(iter(_cache)))
    return result


def _evaluate_two_day_rule(days: List[Dict[str, Any]]) -> tuple[str, Optional[str]]:
    level, first = "low", None
    for a, b in zip(days, days[1:]):
        if a["favourable"] and b["favourable"]:
            level, first = "high", a["date"]
            break
    if level == "low":
        first = next((d["date"] for d in days if d["favourable"]), None)
        if first:
            level = "medium"
    return level, first


def rice_blast_risk(hourly: Dict[str, List], language: str = "bn",
                    today: Optional[date] = None) -> Dict[str, Any]:
    """Rice blast (ধানের ব্লাস্ট) weather risk: mild 18-28°C mean temp and 8+ hours >= 85% humidity."""
    today = today or datetime.now(BD_TZ).date()
    in_season = today.month in BLAST_MONTHS
    days = [dict(d) for d in daily_wet_summary(hourly) if d["date"] >= today.isoformat()]
    for d in days:
        d["favourable"] = 17.5 <= d["avgTemp"] <= 28.5 and d["rh85Hours"] >= BLAST_HOURS

    level, first = _evaluate_two_day_rule(days)
    if not in_season:
        level = "low"

    bn = language == "bn"
    when = _day_label(date.fromisoformat(first), today, language) if first else ""
    if level == "high":
        title = "ধানের ব্লাস্ট রোগের ঝুঁকি বেশি" if bn else "High risk of rice blast"
        message = (
            f"{when} থেকে টানা দুই দিন মাঝারি তাপমাত্রা ও দীর্ঘ আর্দ্রতার কারণে বোরো/আমন ধানে ব্লাস্ট (গিঁট পচা/পাতা ব্লাস্ট) ছড়াতে পারে।"
            if bn else
            f"From {when}, two days of mild temperatures and prolonged >=85% humidity favour rice blast outbreak."
        )
    elif level == "medium":
        title = "ধানের ব্লাস্ট রোগের ঝুঁকি আছে" if bn else "Moderate risk of rice blast"
        message = (
            f"{when} রাতে শিশির ও আর্দ্রতা বেশি থাকায় ধানের ক্ষেত নজরে রাখুন; পাতায় চোখের মতো দাগ দেখলে পরীক্ষা করুন।"
            if bn else
            f"{when.capitalize()} brings prolonged leaf wetness favourable for rice blast; monitor leaves for spindle-shaped lesions."
        )
    else:
        title = "ধানের ব্লাস্টের ঝুঁকি কম" if bn else "Low risk of rice blast"
        message = (
            "আগামী কয়েক দিন আবহাওয়া ধানের ব্লাস্টের জন্য তেমন অনুকূল নয়।"
            if bn else
            "Upcoming conditions are not strongly favourable for rice blast."
        )

    actions = [
        "জমিতে অতিরিক্ত ইউরিয়া সার দেওয়া বন্ধ রাখুন এবং জমিতে নিয়মিত ২–৩ ইঞ্চি পানি ধরে রাখুন।",
        "আগাম লক্ষণ (চোখের মতো মাকু-আকৃতির দাগ) দেখা গেলে প্যাকেটের মাত্রা অনুযায়ী ট্রাইসাইক্লাজল বা অ্যাজোক্সিস্ট্রবিন + ডাইফেনোকোনাজল স্প্রে সম্পর্কে SAAO-এর পরামর্শ নিন।",
    ] if bn else [
        "Avoid excess nitrogen top-dressing and keep standing water in the paddy field.",
        "If spindle-shaped leaf lesions appear, consult your local SAAO on labelled tricyclazole or azoxystrobin + difenoconazole sprays.",
    ]
    return {
        "id": "rice-blast",
        "crop": "rice",
        "disease": "blast",
        "shortName": "ধানের ব্লাস্ট" if bn else "Rice Blast",
        "level": level,
        "inSeason": in_season,
        "firstDay": first,
        "title": title,
        "message": message,
        "actions": actions if level != "low" else [],
        "days": [{"date": d["date"], "minTemp": round(d["minTemp"], 1), "wetHours": d["rh85Hours"],
                  "favourable": d["favourable"]} for d in days],
        "rule": "Rice Blast Risk: daily mean 17.5-28.5°C and >= 8 hours at >= 85% RH",
    }


def early_blight_risk(hourly: Dict[str, List], language: str = "bn",
                      today: Optional[date] = None) -> Dict[str, Any]:
    """Early blight (আলু ও টমেটোর আগাম ধসা) risk: warm days (20-32°C) + 7+ hours >= 80% RH."""
    today = today or datetime.now(BD_TZ).date()
    in_season = today.month in EARLY_BLIGHT_MONTHS
    days = [dict(d) for d in daily_wet_summary(hourly) if d["date"] >= today.isoformat()]
    for d in days:
        d["favourable"] = 20.0 <= d["maxTemp"] <= 33.0 and d["rh80Hours"] >= EARLY_BLIGHT_HOURS

    level, first = _evaluate_two_day_rule(days)
    if not in_season:
        level = "low"

    bn = language == "bn"
    when = _day_label(date.fromisoformat(first), today, language) if first else ""
    if level == "high":
        title = "আলু/টমেটোর আগাম ধসার ঝুঁকি বেশি" if bn else "High risk of potato/tomato early blight"
        message = (
            f"{when} থেকে দিনের উষ্ণতা ও রাতের আর্দ্রতার কারণে পুরোনো পাতায় গোল বলয়াকার আগাম ধসা (Early Blight) বাড়তে পারে।"
            if bn else
            f"From {when}, warm days and >=7h humid nights favour Alternaria early blight spread on older leaves."
        )
    elif level == "medium":
        title = "আলু/টমেটোর আগাম ধসার ঝুঁকি আছে" if bn else "Moderate risk of early blight"
        message = (
            f"{when} উষ্ণ-আর্দ্র চক্র থাকবে; আলু ও টমেটোর নিচের পাতায় বাদামী গোল দাগ হচ্ছে কি না দেখুন।"
            if bn else
            f"{when.capitalize()} has warm-humid conditions; check lower leaves of potato and tomato for target-ring spots."
        )
    else:
        title = "আগাম ধসার ঝুঁকি কম" if bn else "Low risk of early blight"
        message = (
            "আগাম ধসা ছড়ানোর মতো তীব্র উষ্ণ-আর্দ্র চক্র এখন নেই।"
            if bn else
            "Strong warm-humid Alternaria blight cycles are not indicated right now."
        )

    actions = [
        "গাছের গোড়ার আক্রান্ত পুরোনো পাতা সংগ্রহ করে ধ্বংস করুন এবং জমিতে সুষম পটাশ ও জৈব সার বজায় রাখুন।",
        "রোগের দাগ ছড়ালে স্ক্যানারে ছবি পরীক্ষা করে অনুমোদিত ছত্রাকনাশক (যেমন ম্যানকোজেব/অ্যাজোক্সিস্ট্রবিন গ্রুপ) ব্যবহার করুন।",
    ] if bn else [
        "Remove infected lower leaves and keep balanced potassium nutrition.",
        "If target-ring spots spread, scan a leaf photo in Onkur for registered treatment and PHI.",
    ]
    return {
        "id": "early-blight",
        "crop": "potato_tomato",
        "disease": "early_blight",
        "shortName": "আগাম ধসা" if bn else "Early Blight",
        "level": level,
        "inSeason": in_season,
        "firstDay": first,
        "title": title,
        "message": message,
        "actions": actions if level != "low" else [],
        "days": [{"date": d["date"], "minTemp": round(d["minTemp"], 1), "wetHours": d["rh80Hours"],
                  "favourable": d["favourable"]} for d in days],
        "rule": "Early Blight Risk: daily max 20-33°C and >= 7 hours at >= 80% RH",
    }


def get_alerts(lat: float, lon: float, language: str = "bn") -> Dict[str, Any]:
    """All disease risks for a field (Late Blight, Rice Blast, Early Blight). Higher risks surface first."""
    hourly, source = fetch_hourly(lat, lon)
    late = late_blight_risk(hourly, language)
    late["shortName"] = "আলুর নাবি ধসা" if language == "bn" else "Potato Late Blight"
    risks = [
        late,
        rice_blast_risk(hourly, language),
        early_blight_risk(hourly, language),
    ]
    rank = {"high": 0, "medium": 1, "low": 2}
    risks.sort(key=lambda r: rank.get(r["level"], 2))
    return {
        "source": source,
        "risks": risks,
        "alerts": [r for r in risks if r["level"] in ("high", "medium")],
        "checkedAt": datetime.now(BD_TZ).isoformat(timespec="minutes"),
    }
