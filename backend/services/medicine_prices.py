"""
Live retail prices for the medicines Onkur recommends.

Two sources, combined:
  1. Online agri shop (krishigor.com, whose robots.txt allows product pages): refreshed
     automatically once a day by a background thread, politely (one request every 2 s).
  2. Farmers and dealers: "how much did you pay?" reports sent from the app; the median
     of the last 30 days is used, so a single wrong report cannot move the price.

Every price carries its source and the date it was checked. A price older than
STALE_DAYS is marked stale, so the app never shows an old price as today's.
The last good snapshot is kept in backend/data/medicine_prices.json.
"""
import datetime as dt
import json
import logging
import re
import statistics
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests

logger = logging.getLogger(__name__)

DATA_DIR = Path(__file__).resolve().parents[1] / "data"
SNAPSHOT = DATA_DIR / "medicine_prices.json"
DISEASE_DB = DATA_DIR / "crop_disease_dataset.json"

SHOP = "krishigor.com"
SITEMAP = "https://krishigor.com/sitemaps/sitemap_products_bn_1.xml"
HEADERS = {"User-Agent": "OnkurPriceBot/1.0 (daily price check, one request every 2s)"}
REQUEST_GAP_S = 2.0
REFRESH_EVERY_H = 24
STALE_DAYS = 30
REPORT_WINDOW_DAYS = 30
MIN_REPORTS = 3

_BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
_lock = threading.Lock()
_cache: Dict[str, Any] = {}


# ---------- helpers ----------

def _now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


def _tokens(text: str) -> List[str]:
    return re.findall(r"[a-z]+|\d+", text.lower())


def _pack_amount(text: str) -> Optional[float]:
    """'১০০ গ্রাম' / '100g' / '1 লিটার' -> grams or millilitres (litre/kg x 1000)."""
    t = (text or "").translate(_BN_DIGITS).lower()
    m = re.search(r"(\d+(?:\.\d+)?)\s*(kg|কেজি|l\b|লিটার|litre|liter|g\b|gm|গ্রাম|ml|মিলি)", t)
    if not m:
        return None
    n, unit = float(m.group(1)), m.group(2)
    return n * 1000 if unit in ("kg", "কেজি", "l", "লিটার", "litre", "liter") else n


def brand_names() -> List[str]:
    """Every distinct brand in the disease database ('A / B' gives both A and B)."""
    try:
        diseases = json.loads(DISEASE_DB.read_text(encoding="utf-8")).get("diseases", [])
    except Exception:
        return []
    meds = [m for d in diseases for m in d.get("commercial_medicines", [])]
    for name in ("leaf_classes.json", "organ_classes.json"):   # DAE registered brands chosen for our models' classes
        try:
            classes = json.loads((DISEASE_DB.parent / name).read_text(encoding="utf-8")).get("classes", {})
            meds += [m for c in classes.values() for m in c.get("dae_medicines", [])]
        except Exception:
            pass
    names = set()
    for m in meds:
        for part in str(m.get("brand_name", "")).split("/"):
            if part.strip():
                names.add(part.strip())
    return sorted(names)


def _db_pack(brand: str) -> str:
    """Pack size the disease database lists for this brand (used when the caller gives none)."""
    try:
        diseases = json.loads(DISEASE_DB.read_text(encoding="utf-8")).get("diseases", [])
    except Exception:
        return ""
    for d in diseases:
        for m in d.get("commercial_medicines", []):
            if brand.lower() in [x.strip().lower() for x in str(m.get("brand_name", "")).split("/")]:
                return m.get("pack_size") or ""
    return ""


def _match_slug(brand: str, slugs: List[str]) -> Optional[str]:
    """Product slug for a brand: its first word must appear, and any number in the slug must agree."""
    bt = _tokens(brand)
    if not bt or bt[0].isdigit():
        return None
    nums = {t for t in bt if t.isdigit()}
    words = {t for t in bt if t.isalpha() and len(t) >= 4}  # every real word of the name must appear
    best, best_score = None, 0.0
    for s in slugs:
        st = _tokens(s)
        if bt[0] not in st or not words <= set(st):
            continue
        snums = {t for t in st if t.isdigit()}
        if snums and nums and not (snums & nums):
            continue
        score = sum(t in st for t in bt) / len(bt) - 0.01 * len(st)
        if score > best_score:
            best, best_score = s, score
    return best


def _parse_product(html: str) -> List[Dict[str, Any]]:
    """Pack variants from the shop's product page data: name, regular and offer price, stock."""
    i = html.find('"variants"')
    if i < 0:
        return []
    j = html.find("[", i)
    try:
        arr, _ = json.JSONDecoder().raw_decode(html[j:])
    except ValueError:
        return []
    out = []
    for v in arr:
        try:
            regular = float(v["price"]["amount"])
            special = float((v.get("special_price") or {}).get("amount") or 0) or None
        except (KeyError, TypeError, ValueError):
            continue
        if not v.get("is_active", True):
            continue
        out.append({"pack": v.get("name", ""), "amount": _pack_amount(v.get("name", "")),
                    "price": round(special or regular), "regular_price": round(regular),
                    "in_stock": bool(v.get("is_in_stock", True))})
    return out


# ---------- shop refresh ----------

def refresh_from_shop() -> Dict[str, Any]:
    """Fetch today's shop prices for every brand we recommend. Returns the new snapshot."""
    session = requests.Session()
    session.headers.update(HEADERS)
    xml = session.get(SITEMAP, timeout=30).text
    slugs = re.findall(r"<loc>https://krishigor\.com/bn/products/([^<]+)</loc>", xml)
    checked = _now().isoformat(timespec="seconds")
    items: Dict[str, Any] = {}
    for brand in brand_names():
        slug = _match_slug(brand, slugs)
        if not slug:
            continue
        url = f"https://krishigor.com/bn/products/{slug}"
        time.sleep(REQUEST_GAP_S)
        try:
            variants = _parse_product(session.get(url, timeout=30).text)
        except requests.RequestException as e:
            logger.warning("price fetch failed for %s: %s", brand, e)
            continue
        if variants:
            items[brand] = {"source": SHOP, "url": url, "checked_at": checked, "variants": variants}
    snap = {"updated_at": checked, "shop": SHOP, "items": items}
    if items:  # never replace a good snapshot with an empty one
        SNAPSHOT.write_text(json.dumps(snap, ensure_ascii=False, indent=1), encoding="utf-8")
        with _lock:
            _cache.clear()
            _cache.update(snap)
    logger.info("medicine prices refreshed: %d brands from %s", len(items), SHOP)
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
                age_h = (_now() - dt.datetime.fromisoformat(updated)).total_seconds() / 3600 if updated else 1e9
                if age_h >= REFRESH_EVERY_H - 1:
                    refresh_from_shop()
            except Exception as e:  # network down etc.: keep the old snapshot, try again later
                logger.warning("medicine price refresh failed: %s", e)
            time.sleep(3600)
    threading.Thread(target=loop, name="medicine-price-refresh", daemon=True).start()


# ---------- farmer reports ----------

def farmer_median(db, brand: str, pack_amount: Optional[float]) -> Optional[Dict[str, Any]]:
    from backend.models.schema import MedicinePriceReport
    since = dt.datetime.utcnow() - dt.timedelta(days=REPORT_WINDOW_DAYS)
    q = db.query(MedicinePriceReport).filter(MedicinePriceReport.brand == brand,
                                             MedicinePriceReport.created_at >= since)
    rows = [r for r in q.all() if pack_amount is None or r.pack_amount == pack_amount]
    if len(rows) < MIN_REPORTS:
        return None
    prices = [r.price for r in rows]
    med = statistics.median(prices)
    kept = [p for p in prices if 0.5 * med <= p <= 2 * med]  # drop obviously wrong reports
    return {"source": "farmers", "price": round(statistics.median(kept)), "reports": len(kept),
            "checked_at": max(r.created_at for r in rows).replace(tzinfo=dt.timezone.utc).isoformat(timespec="seconds")}


# ---------- public API ----------

def price_info(brand_field: str, db_pack: str = "", db=None) -> Optional[Dict[str, Any]]:
    """Best current price for a database brand entry ('A / B' tries A then B)."""
    snap = _snapshot().get("items", {})
    db_pack = db_pack or _db_pack(str(brand_field).split("/")[0].strip())
    wanted = [_pack_amount(p) for p in re.split(r"[/,]", db_pack or "")]
    wanted = [w for w in wanted if w]
    for brand in [b.strip() for b in str(brand_field).split("/") if b.strip()]:
        item = snap.get(brand)
        if item:
            vs = item["variants"]
            pool = [v for v in vs if v["in_stock"]] or vs
            # same pack as the database entry if sold, else the closest pack size, else the first one
            pick = next((v for w in reversed(wanted) for v in pool if v["amount"] == w), None)
            if not pick and wanted:
                sized = [v for v in pool if v["amount"]]
                pick = min(sized, key=lambda v: abs(v["amount"] - wanted[-1])) if sized else None
            pick = pick or pool[0]
            checked = dt.datetime.fromisoformat(item["checked_at"])
            info = {"brand": brand, "price": pick["price"], "pack": pick["pack"], "source": item["source"],
                    "url": item["url"], "checked_at": item["checked_at"],
                    "stale": (_now() - checked).days > STALE_DAYS, "variants": vs}
            if db is not None:
                info["farmers"] = farmer_median(db, brand, pick["amount"])
            return info
        if db is not None:
            fm = farmer_median(db, brand, None)
            if fm:
                return {"brand": brand, "price": fm["price"], "pack": "", "source": "farmers",
                        "checked_at": fm["checked_at"], "stale": False, "farmers": fm}
    return None


def with_live_prices(meds: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Copies of medicine entries with today's price and pack filled in where we have one.
    Entries without a live price keep the database price, marked as an estimate."""
    out = []
    db = None
    try:  # farmer reports cover brands the shop does not sell
        from backend.database import SessionLocal
        db = SessionLocal()
    except Exception:
        db = None
    for m in meds or []:
        m = dict(m)
        try:
            info = price_info(m.get("brand_name", ""), m.get("pack_size", ""), db=db)
        except Exception:  # e.g. reports table not created yet
            info = price_info(m.get("brand_name", ""), m.get("pack_size", ""))
        if info and not info["stale"]:
            m["approx_price_bdt"] = info["price"]
            m["pack_size"] = info["pack"]
            m["price_source"] = info["source"]
            m["price_checked_at"] = info["checked_at"]
            m["price_url"] = info.get("url")
            m["price_is_live"] = True
        else:
            m["price_is_live"] = False
        out.append(m)
    if db is not None:
        db.close()
    return out


def price_label(m: Dict[str, Any], language: str = "bn") -> str:
    """' [খুচরা দাম: ৮৬০ টাকা (১০০ গ্রাম) · krishigor.com, ১২ ডিসেম্বর]' style suffix."""
    price = m.get("approx_price_bdt")
    if not price:
        return ""
    pack = f" ({m['pack_size']})" if m.get("pack_size") else ""
    if m.get("price_is_live"):
        day = dt.datetime.fromisoformat(m["price_checked_at"]).strftime("%d-%m-%Y")
        src = m.get("price_source")
        src_bn = "কৃষকদের জানানো দাম" if src == "farmers" else src
        return (f" [খুচরা দাম: {price} টাকা{pack} · {src_bn}, {day}]" if language == "bn"
                else f" [Retail: ৳{price}{pack} · {src}, {day}]")
    return f" [আনুমানিক দাম: {price} টাকা{pack}]" if language == "bn" else f" [Approx.: ৳{price}{pack}]"
