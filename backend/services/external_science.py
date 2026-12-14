"""
Lightweight integrations for global open agro-science APIs (no API keys required):
1. NASA POWER API (Agroclimatology Community) — satellite solar irradiance & topsoil wetness.
2. GBIF (Global Biodiversity Information Facility) — regional & global pathogen occurrence verification.

Both functions use strict short timeouts and in-memory TTL caches so core diagnostic
and weather workflows never block or fail if upstream APIs are slow.
"""

import logging
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import requests

logger = logging.getLogger(__name__)

_NASA_CACHE: Dict[str, tuple[float, Optional[Dict[str, Any]]]] = {}
_GBIF_CACHE: Dict[str, tuple[float, Optional[Dict[str, Any]]]] = {}

_NASA_TTL_SEC = 6 * 3600
_GBIF_TTL_SEC = 12 * 3600


def _pick_latest_valid(series: Dict[str, Any]) -> tuple[Optional[str], Optional[float]]:
    if not isinstance(series, dict):
        return None, None
    for day in sorted(series.keys(), reverse=True):
        val = series.get(day)
        try:
            num = float(val)
        except (TypeError, ValueError):
            continue
        if num > -900.0:
            iso = f"{day[:4]}-{day[4:6]}-{day[6:8]}" if len(day) == 8 else day
            return iso, round(num, 2)
    return None, None


def fetch_nasa_power_climate(lat: Any, lon: Any, language: str = "bn", timeout: float = 3.5) -> Optional[Dict[str, Any]]:
    """Fetch latest valid NASA POWER satellite agro-climate metrics for a GPS point."""
    try:
        lat_f = round(float(lat), 2)
        lon_f = round(float(lon), 2)
    except (TypeError, ValueError):
        return None

    key = f"{lat_f}:{lon_f}"
    now_ts = time.time()
    cached = _NASA_CACHE.get(key)
    if cached and (now_ts - cached[0]) < _NASA_TTL_SEC:
        data = cached[1]
        if data is None:
            return None
        return _localize_nasa_note(data, language)

    try:
        today_bd = datetime.now(timezone(timedelta(hours=6))).date()
        end_dt = today_bd - timedelta(days=1)
        start_dt = today_bd - timedelta(days=10)
        resp = requests.get(
            "https://power.larc.nasa.gov/api/temporal/daily/point",
            params={
                "parameters": "ALLSKY_SFC_SW_DWN,T2M,RH2M,GWETTOP",
                "community": "AG",
                "longitude": lon_f,
                "latitude": lat_f,
                "start": start_dt.strftime("%Y%m%d"),
                "end": end_dt.strftime("%Y%m%d"),
                "format": "JSON",
            },
            timeout=timeout,
        )
        if resp.status_code != 200:
            _NASA_CACHE[key] = (now_ts, None)
            return None

        params = ((resp.json().get("properties") or {}).get("parameter")) or {}
        sol_date, solar_mj = _pick_latest_valid(params.get("ALLSKY_SFC_SW_DWN", {}))
        t_date, temp_2m = _pick_latest_valid(params.get("T2M", {}))
        rh_date, rh_2m = _pick_latest_valid(params.get("RH2M", {}))
        soil_date, soil_wet = _pick_latest_valid(params.get("GWETTOP", {}))

        latest_date = sol_date or t_date or rh_date or soil_date
        if solar_mj is None and temp_2m is None:
            _NASA_CACHE[key] = (now_ts, None)
            return None

        soil_pct = round(soil_wet * 100) if soil_wet is not None else None
        payload = {
            "source": "NASA POWER (AG Community)",
            "sourceUrl": "https://power.larc.nasa.gov/",
            "latestDate": latest_date,
            "solarIrradianceMj": solar_mj,
            "temp2m": temp_2m,
            "humidity2m": rh_2m,
            "soilWetnessPct": soil_pct,
        }
        _NASA_CACHE[key] = (now_ts, payload)
        return _localize_nasa_note(payload, language)
    except Exception as exc:
        logger.debug("NASA POWER fetch skipped: %s", exc)
        return None


def _localize_nasa_note(base: Dict[str, Any], language: str) -> Dict[str, Any]:
    out = dict(base)
    solar = base.get("solarIrradianceMj")
    soil_pct = base.get("soilWetnessPct")
    is_bn = language == "bn"

    notes = []
    if solar is not None:
        if solar < 10.0:
            notes.append(
                "কম সূর্যালোক (মেঘ/কুয়াশা) — পাতায় শিশির বেশিক্ষণ থাকতে পারে ও ছত্রাকের ঝুঁকি বাড়তে পারে।"
                if is_bn
                else "Low solar irradiance — extended leaf wetness favors fungal spores."
            )
        elif solar >= 13.0:
            notes.append(
                "ভালো রোদ ও সৌর-বিকিরণ — পাতা দ্রুত শুকানো ও স্প্রে শোষণের জন্য সহায়ক।"
                if is_bn
                else "Strong solar radiation — favorable for rapid leaf drying and photosynthesis."
            )
        else:
            notes.append(
                "মাঝারি সৌর-বিকিরণ — স্বাভাবিক ক্ষেতের পরিবেশ বজায় রয়েছে।"
                if is_bn
                else "Moderate solar radiation under normal field conditions."
            )
    if soil_pct is not None and soil_pct >= 75:
        notes.append(
            "উপরের মাটিতে আর্দ্রতা বেশি — অতিরিক্ত সেচ এড়িয়ে ড্রেনেজ ঠিক রাখুন।"
            if is_bn
            else "High topsoil wetness — avoid excess irrigation and maintain drainage."
        )
    out["agroSummary"] = " ".join(notes)
    return out


def extract_scientific_binomial(raw_name: Any) -> Optional[str]:
    """Extract canonical Genus species binomial (e.g. 'Phytophthora infestans') cleanly."""
    if not raw_name or not isinstance(raw_name, str):
        return None
    m = re.search(r"\b([A-Z][a-z]{2,}\s+[a-z]{3,})\b", raw_name)
    if not m:
        return None
    candidate = m.group(1).strip()
    if candidate.lower().startswith(("no ", "not ", "auto ")):
        return None
    return candidate


def _gbif_count(binomial: str, country: Optional[str], timeout: float) -> Optional[int]:
    params: Dict[str, Any] = {"scientificName": binomial, "limit": 0}
    if country:
        params["country"] = country
    resp = requests.get("https://api.gbif.org/v1/occurrence/search", params=params, timeout=timeout)
    if resp.status_code != 200:
        return None
    return int(resp.json().get("count") or 0)


def fetch_gbif_pathogen_occurrence(raw_pathogen: Any, timeout: float = 3.0) -> Optional[Dict[str, Any]]:
    """Look up Bangladesh and global biodiversity occurrence records for a diagnosed pathogen on GBIF."""
    binomial = extract_scientific_binomial(raw_pathogen)
    if not binomial:
        return None

    key = binomial.lower()
    now_ts = time.time()
    cached = _GBIF_CACHE.get(key)
    if cached and (now_ts - cached[0]) < _GBIF_TTL_SEC:
        return cached[1]

    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            f_bd = pool.submit(_gbif_count, binomial, "BD", timeout)
            f_global = pool.submit(_gbif_count, binomial, None, timeout)
            bd_count = f_bd.result()
            global_count = f_global.result()

        if bd_count is None and global_count is None:
            return None

        out = {
            "scientificName": binomial,
            "bdRecords": bd_count if bd_count is not None else 0,
            "globalRecords": global_count if global_count is not None else 0,
            "gbifUrl": f"https://www.gbif.org/occurrence/search?scientific_name={binomial.replace(' ', '+')}",
            "source": "GBIF",
        }
        _GBIF_CACHE[key] = (now_ts, out)
        return out
    except Exception as exc:
        logger.debug("GBIF lookup skipped for %s: %s", binomial, exc)
        return None
