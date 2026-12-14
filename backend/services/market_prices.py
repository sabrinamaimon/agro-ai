"""
Crop market prices kept up to date from the Trading Corporation of Bangladesh (TCB).

TCB publishes Dhaka's retail prices (দৈনিক খুচরা বাজার দর) and wholesale prices (পাইকারি বাজার দর)
every working day. About once a week the report is an Excel file, which we read directly; other days
it is a scanned PDF, which tcb_ocr.py reads (it matches TCB's printed digits and row names against
stored pictures and drops anything uncertain). A background thread checks TCB once a day: the two list
pages and the newest reports, going back at most MAX_REPORTS reports until every item has a price.

What is updated:
  * Retail price (min-max and middle) for potato, onion, green chilli, brinjal, rice (miniket) and
    wheat (packet atta), and tomato whenever TCB lists it.
  * Wholesale benchmark: onion from TCB's wholesale list. For fresh produce TCB has no wholesale price
    for (potato, green chilli, brinjal), the benchmark is estimated from TCB's retail price with the
    crop's usual wholesale/retail ratio, and marked as estimated.
  * Everything else keeps the hand-checked values in dam_market_prices.json, shown with that file's date.

A TCB price older than MAX_AGE_DAYS is not used. The last good TCB snapshot is kept in
backend/data/tcb_prices.json.
"""
import datetime as dt
import html
import io
import json
import logging
import re
import threading
import time
import unicodedata
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import certifi
import requests

logger = logging.getLogger(__name__)

DATA_DIR = Path(__file__).resolve().parents[1] / "data"
BASE_FILE = DATA_DIR / "dam_market_prices.json"
SNAPSHOT = DATA_DIR / "tcb_prices.json"
# tcb.gov.bd does not send its intermediate certificate, so the usual root bundle cannot verify it.
# We add that public intermediate (Sectigo DV R36, issued by Sectigo Root R46) to the bundle;
# verification stays on.
INTERMEDIATE = DATA_DIR / "certs" / "sectigo_dv_r36.pem"

RETAIL_LIST = "https://tcb.gov.bd/pages/daily-rmps"
WHOLESALE_LIST = "https://tcb.gov.bd/pages/monthly-rmps/"
HEADERS = {"User-Agent": "OnkurPriceBot/1.0 (daily check of TCB market price reports)"}
REFRESH_EVERY_H = 24
MAX_AGE_DAYS = 21
MAX_REPORTS = 6
# a price read from a scanned PDF must stay within this factor of the last known price
OCR_MAX_JUMP = 2.0

# Our crop key -> words that must all appear in TCB's item name (compared after Unicode normalisation,
# spaces removed). The first matching row wins.
RETAIL_ITEMS = {
    "potato": [["আলু"]],
    "onion": [["য়াজ", "দেশী"]],
    "chilli": [["কাঁচামরিচ"]],
    "brinjal": [["বেগুন"]],
    "tomato": [["টমেটো"]],
    "rice": [["চাল", "মিনিকেট"]],
    "wheat": [["আটা", "প্যাকেট"]],
}
RETAIL_LABELS = {
    "rice": ("মিনিকেট চাল", "miniket rice"),
    "wheat": ("প্যাকেট আটা", "packet atta"),
}
WHOLESALE_ITEMS = {"onion": [["য়াজ", "দেশী"]]}
# crop -> (name picture key in tcb_templates.npz, TCB's item name) for scanned PDF reports
OCR_ITEMS = {
    "retail": {"potato": ("potato", "আলু (পুরাতন)"), "onion": ("onion", "পিঁয়াজ (দেশী)"),
               "chilli": ("chilli", "কাঁচামরিচ"), "brinjal": ("brinjal", "বেগুন"),
               "rice": ("rice", "চাল সরু (মিনিকেট)"), "wheat": ("wheat", "আটা (প্যাকেট)")},
    "wholesale": {"onion": ("onion_wholesale", "পিঁয়াজ (দেশী)")},
}
# Fresh produce whose wholesale benchmark may be estimated from the TCB retail price
ESTIMATE_FROM_RETAIL = {"potato", "chilli", "brinjal", "tomato"}

_BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
_EN_TO_BN = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
_MONTHS_BN = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর",
              "অক্টোবর", "নভেম্বর", "ডিসেম্বর"]
_lock = threading.Lock()
_cache: Dict[str, Any] = {}


def _norm(text: str) -> str:
    return re.sub(r"\s+", "", unicodedata.normalize("NFC", text or "")).replace("‌", "").replace("‍", "")


def date_label(iso: Optional[str], language: str = "bn") -> Optional[str]:
    if not iso:
        return None
    d = dt.date.fromisoformat(iso)
    if language == "bn":
        return f"{str(d.day).zfill(2).translate(_EN_TO_BN)} {_MONTHS_BN[d.month - 1]} {str(d.year).translate(_EN_TO_BN)}"
    return d.strftime("%-d %b %Y")


# ---------- TCB ----------

def _reports(session: requests.Session, list_url: str) -> List[Tuple[str, str]]:
    """Reports on a TCB list page, newest first: (publish date ISO, Excel or PDF file URL)."""
    page = session.get(list_url, timeout=30).text
    found = {}
    for row in re.findall(r"<tr.*?</tr>", page, flags=re.S):
        files = re.findall(r'href="([^"]+\.(?:xlsx?|pdf))"', row)
        m = re.search(r"(\d{1,2})/(\d{1,2})/(\d{4})", re.sub(r"<[^>]+>", " ", row))
        if not files or not m:
            continue
        day = dt.date(int(m.group(3)), int(m.group(1)), int(m.group(2))).isoformat()   # shown as M/D/YYYY
        found.setdefault(day, files[0])
    return sorted(found.items(), reverse=True)


def _read_excel(data: bytes) -> Tuple[Optional[str], List[Tuple[str, float, float]]]:
    """TCB price sheet -> (report date ISO from 'তারিখঃ dd-mm-yyyy', [(item, today's min, today's max)])."""
    z = zipfile.ZipFile(io.BytesIO(data))
    strings = []
    if "xl/sharedStrings.xml" in z.namelist():
        strings = [html.unescape(re.sub(r"<[^>]+>", "", s))
                   for s in re.findall(r"<si>(.*?)</si>", z.read("xl/sharedStrings.xml").decode("utf-8"), flags=re.S)]
    sheet = z.read("xl/worksheets/sheet1.xml").decode("utf-8")
    report_date, rows = None, []
    for row in re.findall(r"<row[^>]*>(.*?)</row>", sheet, flags=re.S):
        vals = []
        for attrs, body in re.findall(r"<c ([^>]*?)(?:/>|>(.*?)</c>)", row, flags=re.S):
            v = re.search(r"<v>(.*?)</v>", body or "") or re.search(r"<t[^>]*>(.*?)</t>", body or "")
            if not v:
                continue
            vals.append(strings[int(v.group(1))] if 't="s"' in attrs else html.unescape(v.group(1)))
        text = " ".join(vals)
        if report_date is None:
            m = re.search(r"তারিখ\S*\s*([০-৯0-9]{1,2})[-./]([০-৯0-9]{1,2})[-./]([০-৯0-9]{4})", text)
            if m:
                d, mo, y = (int(x.translate(_BN_DIGITS)) for x in m.groups())
                report_date = dt.date(y, mo, d).isoformat()
        if len(vals) >= 3 and not re.fullmatch(r"[\d.]+", vals[0].strip()):
            nums = []
            for x in vals[1:]:
                try:
                    nums.append(float(x))
                except ValueError:
                    continue
            # retail sheet: name, unit, min, max ...; wholesale sheet: name, min, max ...
            if len(nums) >= 2 and nums[0] > 0 and nums[1] >= nums[0]:
                rows.append((vals[0].strip(), nums[0], nums[1]))
    return report_date, rows


def _pick(rows: List[Tuple[str, float, float]], items: Dict[str, List[List[str]]]) -> Dict[str, Any]:
    out = {}
    for crop, alternatives in items.items():
        for words in alternatives:
            want = [_norm(w) for w in words]
            hit = next((r for r in rows if all(w in _norm(r[0]) for w in want)), None)
            if hit:
                out[crop] = {"item": hit[0], "min": hit[1], "max": hit[2]}
                break
    return out


_bundle_path: Optional[str] = None


def _ca_bundle() -> str:
    global _bundle_path
    if _bundle_path is None:
        import tempfile
        f = tempfile.NamedTemporaryFile("w", suffix=".pem", delete=False, encoding="utf-8")
        f.write(Path(certifi.where()).read_text(encoding="utf-8") + "\n")
        if INTERMEDIATE.exists():
            f.write(INTERMEDIATE.read_text(encoding="utf-8"))
        f.close()
        _bundle_path = f.name
    return _bundle_path


def _read_report(data: bytes, url: str, kind: str, items: Dict[str, Any]) -> Tuple[Optional[str], Dict[str, Any]]:
    """One TCB report -> (date printed in it if known, {crop: {item, min, max, from}})."""
    if re.search(r"\.xlsx?$", url):
        report_date, rows = _read_excel(data)
        return report_date, {k: dict(v, **{"from": "excel"}) for k, v in _pick(rows, items).items()}
    from backend.services import tcb_ocr          # OpenCV is only needed for scanned reports
    wanted = OCR_ITEMS[kind]
    read = tcb_ocr.read_report(data, kind == "wholesale", [key for key, _ in wanted.values()])
    out = {}
    for crop, (key, item) in wanted.items():
        if key in read:
            out[crop] = {"item": item, "min": read[key][0], "max": read[key][1], "from": "scanned-pdf"}
    return None, out


def _plausible(new: Dict[str, Any], old: Optional[Dict[str, Any]]) -> bool:
    if not old or new.get("from") != "scanned-pdf":
        return True
    ratio = (new["min"] + new["max"]) / max(1e-6, old["min"] + old["max"])
    return 1 / OCR_MAX_JUMP <= ratio <= OCR_MAX_JUMP


def refresh_from_tcb() -> Dict[str, Any]:
    """Read TCB's newest retail and wholesale reports (Excel or scanned PDF). Returns the new snapshot.

    Each crop takes its price from the newest report in which it could be read, going back at most
    MAX_REPORTS reports; every price keeps the date of its own report.
    """
    session = requests.Session()
    session.headers.update(HEADERS)
    session.verify = _ca_bundle()
    previous = _snapshot()
    snap: Dict[str, Any] = {"updated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")}
    for kind, list_url, items in (("retail", RETAIL_LIST, RETAIL_ITEMS), ("wholesale", WHOLESALE_LIST, WHOLESALE_ITEMS)):
        try:
            got: Dict[str, Any] = {}
            old_items = (previous.get(kind) or {}).get("items", {})
            for listed, url in _reports(session, list_url)[:MAX_REPORTS]:
                if all(crop in got for crop in items):
                    break
                time.sleep(2)
                try:
                    report_date, read = _read_report(session.get(url, timeout=90).content, url, kind, items)
                except Exception as e:     # one bad file: try the next older report
                    logger.warning("TCB %s report %s not read: %s", kind, listed, e)
                    continue
                for crop, value in read.items():
                    if crop in got:
                        continue
                    if not _plausible(value, old_items.get(crop)):
                        logger.warning("TCB %s %s from %s looks wrong (%s-%s), skipped",
                                       kind, crop, listed, value["min"], value["max"])
                        continue
                    got[crop] = dict(value, date=report_date or listed, url=url)
            if got:
                snap[kind] = {"date": max(v["date"] for v in got.values()), "list": list_url, "items": got}
        except Exception as e:      # one list failing must not lose the other
            logger.warning("TCB %s prices not read: %s", kind, e)
    if snap.get("retail") or snap.get("wholesale"):    # never replace a good snapshot with an empty one
        SNAPSHOT.write_text(json.dumps(snap, ensure_ascii=False, indent=1), encoding="utf-8")
        with _lock:
            _cache.clear()
            _cache.update(snap)
        logger.info("TCB prices refreshed: retail %s, wholesale %s",
                    (snap.get("retail") or {}).get("date"), (snap.get("wholesale") or {}).get("date"))
    return snap


def _snapshot() -> Dict[str, Any]:
    with _lock:
        if not _cache and SNAPSHOT.exists():
            try:
                _cache.update(json.loads(SNAPSHOT.read_text(encoding="utf-8")))
            except ValueError:
                pass
        return dict(_cache)


def start_daily_refresh() -> None:
    """Background thread: refresh at start-up if the snapshot is older than a day, then every day."""
    def loop():
        while True:
            try:
                updated = _snapshot().get("updated_at")
                age_h = ((dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(updated)).total_seconds() / 3600
                         if updated else 1e9)
                if age_h >= REFRESH_EVERY_H - 1:
                    refresh_from_tcb()
            except Exception as e:   # network down etc.: keep the old snapshot, try again later
                logger.warning("TCB price refresh failed: %s", e)
            time.sleep(3600)
    threading.Thread(target=loop, name="tcb-price-refresh", daemon=True).start()


# ---------- merged prices ----------

def _fresh_item(part: Optional[Dict[str, Any]], crop: str) -> Optional[Dict[str, Any]]:
    """The crop's TCB price if it is recent enough, with its own report date."""
    item = ((part or {}).get("items") or {}).get(crop)
    if not item:
        return None
    day = item.get("date") or part.get("date")
    if not day or (dt.date.today() - dt.date.fromisoformat(day)).days > MAX_AGE_DAYS:
        return None
    return dict(item, date=day)


def base_data() -> Dict[str, Any]:
    try:
        return json.loads(BASE_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def current_crops() -> Dict[str, Any]:
    """The hand-checked crop prices with TCB's latest prices laid over them (see module docstring)."""
    base = base_data()
    crops = json.loads(json.dumps(base.get("crops", {})))       # deep copy
    snap = _snapshot()
    retail, whole = snap.get("retail"), snap.get("wholesale")
    manual_date = base.get("updated_date")
    for key, c in crops.items():
        c["manual_date"] = manual_date
        old_bench, old_retail = float(c.get("average_benchmark") or 0), float(c.get("retail_price") or 0)
        r = _fresh_item(retail, key)
        if r:
            c["retail_price"] = round((r["min"] + r["max"]) / 2)
            c["retail_min"], c["retail_max"] = r["min"], r["max"]
            label = RETAIL_LABELS.get(key)
            c["retail_source"] = "টিসিবি, ঢাকা মহানগরীর খুচরা দর" + (f" ({label[0]})" if label else "")
            c["retail_source_en"] = "TCB, Dhaka retail price" + (f" ({label[1]})" if label else "")
            c["retail_date"] = r["date"]
            c["retail_url"] = retail.get("list")
        new_bench = None
        w = _fresh_item(whole, key)
        if w:
            new_bench = round((w["min"] + w["max"]) / 2, 1)
            c["wholesale_source"], c["wholesale_source_en"] = "টিসিবি পাইকারি দর", "TCB wholesale price"
            c["wholesale_date"] = w["date"]
        elif r and key in ESTIMATE_FROM_RETAIL and old_bench > 0 and old_retail > 0:
            new_bench = round(c["retail_price"] * old_bench / old_retail, 1)
            c["wholesale_estimated"] = True
            c["wholesale_source"] = "আনুমানিক, টিসিবি খুচরা দর থেকে"
            c["wholesale_source_en"] = "estimated from TCB retail price"
            c["wholesale_date"] = r["date"]
        if new_bench and old_bench > 0:
            f = new_bench / old_bench           # keep the price history's shape around the new level
            c["average_benchmark"] = new_bench
            for k in ("min_price", "max_price", "volatility_std"):
                if c.get(k) is not None:
                    c[k] = round(float(c[k]) * f, 1)
            if c.get("historical_samples"):
                c["historical_samples"] = [round(float(x) * f, 1) for x in c["historical_samples"]]
    return crops
