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
    """Per calendar day (Bangladesh time): lowest temperature and hours at 90%+ humidity."""
    days: Dict[str, Dict[str, Any]] = {}
    for t, temp, rh in zip(hourly.get("time", []), hourly.get("temperature_2m", []),
                           hourly.get("relative_humidity_2m", [])):
        if temp is None or rh is None:
            continue
        key = t[:10]
        d = days.setdefault(key, {"date": key, "minTemp": temp, "wetHours": 0, "hours": 0})
        d["minTemp"] = min(d["minTemp"], temp)
        d["hours"] += 1
        if rh >= HUMID_RH:
            d["wetHours"] += 1
    # a day with only a few hours of data (the end of the forecast) cannot be judged
    return [d for d in days.values() if d["hours"] >= 20]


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


def get_alerts(lat: float, lon: float, language: str = "bn") -> Dict[str, Any]:
    """All disease risks for a field. `alerts` holds only the ones worth warning about."""
    hourly, source = fetch_hourly(lat, lon)
    risks = [late_blight_risk(hourly, language)]
    return {
        "source": source,
        "risks": risks,
        "alerts": [r for r in risks if r["level"] in ("high", "medium")],
        "checkedAt": datetime.now(BD_TZ).isoformat(timespec="minutes"),
    }
