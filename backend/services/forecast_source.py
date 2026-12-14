"""Where the weather forecast comes from.

Open-Meteo is the main source. Its free API limits requests per server address, and a shared
cloud server (Render's free tier) can hit that limit because of other people's apps on the same
address. When Open-Meteo does not answer, MET Norway's free forecast (api.met.no, the source
behind yr.no) is used instead, turned into the same shape as Open-Meteo's answer so the rest of
the code does not change.

MET Norway gives rain amounts but no rain chance for Bangladesh, so for its data an hour with a
forecast of 0.2 mm or more counts as rain (100%) and any other hour as dry (0%).
"""
import logging
import time
from collections import OrderedDict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Tuple

import requests

logger = logging.getLogger(__name__)
BD_TZ = timezone(timedelta(hours=6))
MET_NO_URL = "https://api.met.no/weatherapi/locationforecast/2.0/complete"
# MET Norway's terms ask every app to name itself in the User-Agent
MET_NO_HEADERS = {"User-Agent": "Onkur-Crop-Advisory/1.0 (+https://github.com/sabrinamaimon/agro-ai)"}
RAIN_MM = 0.2

last_status: Dict[str, Any] = {"open_meteo": None, "met_no": None}
_met_cache: "OrderedDict[str, Tuple[float, Dict]]" = OrderedDict()
MET_CACHE_SECONDS = 30 * 60    # MET Norway asks apps not to ask again before the forecast changes

# MET Norway symbol (without _day / _night) -> the WMO weather code Open-Meteo uses
SYMBOL_TO_WMO = {
    "clearsky": 0, "fair": 1, "partlycloudy": 2, "cloudy": 3, "fog": 45,
    "lightrainshowers": 80, "rainshowers": 81, "heavyrainshowers": 82,
    "lightrain": 61, "rain": 63, "heavyrain": 65,
    "lightsleet": 66, "sleet": 67, "heavysleet": 67, "lightsleetshowers": 66, "sleetshowers": 67,
    "lightsnow": 71, "snow": 73, "heavysnow": 75, "lightsnowshowers": 85, "snowshowers": 85,
}


def _wmo(symbol: str) -> int:
    base = (symbol or "").split("_")[0]
    if "thunder" in base:
        return 95
    return SYMBOL_TO_WMO.get(base, 2)


def open_meteo(params: Dict[str, Any], timeout: float = 8) -> Dict[str, Any]:
    """Call Open-Meteo's forecast API. Raises on any failure, noting the reason."""
    try:
        res = requests.get("https://api.open-meteo.com/v1/forecast", params=params, timeout=timeout)
    except Exception as e:
        last_status["open_meteo"] = f"no answer ({type(e).__name__})"
        raise
    last_status["open_meteo"] = res.status_code
    if res.status_code != 200:
        logger.warning(f"Open-Meteo answered {res.status_code}: {res.text[:200]}")
        raise RuntimeError(f"Open-Meteo answered {res.status_code}")
    return res.json()


def met_no(lat: float, lon: float, timeout: float = 8) -> Dict[str, Any]:
    """MET Norway's forecast in Open-Meteo's shape: current, hourly (about 2.5 days) and
    daily (about 9 days), in Bangladesh time."""
    key = f"{round(lat, 2)},{round(lon, 2)}"
    hit = _met_cache.get(key)
    if hit and time.time() - hit[0] < MET_CACHE_SECONDS:
        return hit[1]
    try:
        res = requests.get(MET_NO_URL, params={"lat": round(lat, 4), "lon": round(lon, 4)},
                           headers=MET_NO_HEADERS, timeout=timeout)
    except Exception as e:
        last_status["met_no"] = f"no answer ({type(e).__name__})"
        raise
    last_status["met_no"] = res.status_code
    res.raise_for_status()
    series = res.json()["properties"]["timeseries"]

    hourly = {k: [] for k in ("time", "temperature_2m", "relative_humidity_2m", "precipitation",
                              "precipitation_probability", "weather_code")}
    days: "OrderedDict[str, Dict[str, Any]]" = OrderedDict()
    for step in series:
        when = datetime.fromisoformat(step["time"].replace("Z", "+00:00")).astimezone(BD_TZ)
        inst = step["data"]["instant"]["details"]
        one = step["data"].get("next_1_hours")
        six = step["data"].get("next_6_hours")
        day = days.setdefault(when.date().isoformat(),
                              {"max": None, "min": None, "rain": 0.0, "code": 0})
        temps = [inst.get("air_temperature")]
        if one:     # hourly part of the forecast
            mm = float(one["details"].get("precipitation_amount", 0.0))
            code = _wmo(one["summary"]["symbol_code"])
            hourly["time"].append(when.strftime("%Y-%m-%dT%H:00"))
            hourly["temperature_2m"].append(inst.get("air_temperature"))
            hourly["relative_humidity_2m"].append(inst.get("relative_humidity"))
            hourly["precipitation"].append(mm)
            hourly["precipitation_probability"].append(100 if mm >= RAIN_MM else 0)
            hourly["weather_code"].append(code)
            day["rain"] += mm
        elif six:   # further ahead the forecast comes in 6-hour steps
            mm = float(six["details"].get("precipitation_amount", 0.0))
            code = _wmo(six["summary"]["symbol_code"])
            temps += [six["details"].get("air_temperature_max"), six["details"].get("air_temperature_min")]
            day["rain"] += mm
        else:
            continue
        day["code"] = max(day["code"], code)
        for t in temps:
            if t is None:
                continue
            day["max"] = t if day["max"] is None else max(day["max"], t)
            day["min"] = t if day["min"] is None else min(day["min"], t)

    daily_items = [(d, v) for d, v in days.items() if v["max"] is not None]
    first = series[0]["data"]
    now = first["instant"]["details"]
    now_1h = first.get("next_1_hours") or {"details": {}, "summary": {"symbol_code": "partlycloudy"}}
    data = {
        "source": "MET Norway",
        "current": {
            "temperature_2m": now.get("air_temperature"),
            "relative_humidity_2m": now.get("relative_humidity"),
            "apparent_temperature": now.get("apparent_air_temperature", now.get("air_temperature")),
            "precipitation": now_1h["details"].get("precipitation_amount", 0.0),
            "weather_code": _wmo(now_1h["summary"]["symbol_code"]),
            "wind_speed_10m": round(float(now.get("wind_speed", 0.0)) * 3.6, 1),   # m/s -> km/h
        },
        "hourly": hourly,
        "daily": {
            "time": [d for d, _ in daily_items],
            "weather_code": [v["code"] for _, v in daily_items],
            "temperature_2m_max": [v["max"] for _, v in daily_items],
            "temperature_2m_min": [v["min"] for _, v in daily_items],
            "precipitation_sum": [round(v["rain"], 1) for _, v in daily_items],
            "precipitation_probability_max": [100 if v["rain"] >= RAIN_MM else 0 for _, v in daily_items],
        },
    }
    _met_cache[key] = (time.time(), data)
    if len(_met_cache) > 300:
        _met_cache.popitem(last=False)
    return data
