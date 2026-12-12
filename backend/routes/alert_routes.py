"""Disease alerts: the risk for a field, and push notifications to phones that asked for them.

Push needs a VAPID key pair (web push's sender identity) in the environment:
VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (both base64url; make a pair with `python -m backend.make_push_keys`). Without them the risk endpoint still works and push answers 503.
"""
import asyncio
import datetime
import json
import logging
import os
import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models.schema import PushSubscription
from backend.services.disease_alerts import BD_TZ, get_alerts

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/alerts", tags=["Disease alerts"])

VAPID_PUBLIC_KEY = os.getenv("VAPID_PUBLIC_KEY", "")
VAPID_PRIVATE_KEY = os.getenv("VAPID_PRIVATE_KEY", "")
VAPID_SUBJECT = os.getenv("VAPID_SUBJECT", "https://agro-ai-sooty.vercel.app")
QUIET_HOURS = range(21, 24), range(0, 7)     # Bangladesh time: no alerts at night
_last_run = {"at": 0.0}


class Keys(BaseModel):
    p256dh: str
    auth: str


class Subscription(BaseModel):
    endpoint: str
    keys: Keys


class SubscribeRequest(BaseModel):
    subscription: Subscription
    lat: float
    lon: float
    area: Optional[str] = None
    language: str = "bn"


class EndpointRequest(BaseModel):
    endpoint: str


@router.get("")
async def field_alerts(lat: float = Query(...), lon: float = Query(...), language: str = Query("bn")):
    """Disease risks for a field from its weather forecast."""
    try:
        return await asyncio.to_thread(get_alerts, lat, lon, language)
    except Exception as e:
        from backend.services.forecast_source import last_status
        logger.warning(f"Alert check failed: {e}")
        raise HTTPException(status_code=503, detail=(
            f"Weather forecast not available right now (Open-Meteo: {last_status['open_meteo']}, "
            f"MET Norway: {last_status['met_no']})"))


def _push_ready():
    if not (VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY):
        raise HTTPException(status_code=503, detail="Push alerts are not set up on this server")


@router.get("/push-key")
async def push_key():
    _push_ready()
    return {"publicKey": VAPID_PUBLIC_KEY}


@router.post("/subscribe")
async def subscribe(req: SubscribeRequest, db: Session = Depends(get_db)):
    """Save (or update) a phone's subscription. The app sends it again every time it opens,
    so the list comes back even if the server's storage was reset."""
    _push_ready()
    if not req.subscription.endpoint.startswith("https://"):
        raise HTTPException(status_code=400, detail="Not a push subscription")
    row = db.query(PushSubscription).filter_by(endpoint=req.subscription.endpoint).first()
    if not row:
        row = PushSubscription(endpoint=req.subscription.endpoint)
        db.add(row)
    row.p256dh = req.subscription.keys.p256dh
    row.auth = req.subscription.keys.auth
    row.lat, row.lon = req.lat, req.lon
    row.area = (req.area or "")[:200]
    row.language = "en" if req.language == "en" else "bn"
    db.commit()
    return {"subscribed": True}


@router.post("/unsubscribe")
async def unsubscribe(req: EndpointRequest, db: Session = Depends(get_db)):
    db.query(PushSubscription).filter_by(endpoint=req.endpoint).delete()
    db.commit()
    return {"subscribed": False}


def _send(row: PushSubscription, payload: dict) -> str:
    """Send one notification. Returns 'sent', 'gone' (phone unsubscribed) or 'failed'."""
    from pywebpush import webpush, WebPushException
    try:
        webpush(
            subscription_info={"endpoint": row.endpoint, "keys": {"p256dh": row.p256dh, "auth": row.auth}},
            data=json.dumps(payload, ensure_ascii=False),
            vapid_private_key=VAPID_PRIVATE_KEY,
            vapid_claims={"sub": VAPID_SUBJECT},
            ttl=12 * 3600,
            timeout=10,
        )
        return "sent"
    except WebPushException as e:
        code = getattr(e.response, "status_code", None)
        if code in (404, 410):
            return "gone"
        logger.warning(f"Push failed ({code}): {e}")
        return "failed"
    except Exception as e:
        logger.warning(f"Push failed: {e}")
        return "failed"


def _payload(alert: dict, area: Optional[str], language: str, test: bool = False) -> dict:
    bn = language != "en"
    title = alert["title"] + (f" ({area})" if area else "")
    if test:
        title = ("পরীক্ষামূলক বার্তা: " if bn else "Test alert: ") + title
    body = alert["message"]
    if alert.get("actions"):
        body += " " + alert["actions"][0]
    return {"title": "⚠️ " + title, "body": body, "tag": alert["id"], "url": "/?tab=task3"}


@router.post("/test")
async def send_test(req: EndpointRequest, db: Session = Depends(get_db)):
    """Send this phone its current alert now (for a demo), marked as a test.
    It only ever sends to the phone that asks, so it cannot be used to message others."""
    _push_ready()
    row = db.query(PushSubscription).filter_by(endpoint=req.endpoint).first()
    if not row:
        raise HTTPException(status_code=404, detail="Turn on alerts first")
    report = await asyncio.to_thread(get_alerts, row.lat, row.lon, row.language)
    alert = (report["alerts"] or report["risks"])[0]
    result = await asyncio.to_thread(_send, row, _payload(alert, row.area, row.language, test=True))
    if result == "gone":
        db.delete(row)
        db.commit()
    return {"result": result, "level": alert["level"]}


@router.post("/run")
async def run_alerts(db: Session = Depends(get_db)):
    """Check every subscribed field and notify the phones whose risk is new.
    Called by a scheduled GitHub Action. Safe to call by anyone: a phone hears about a risk at most
    once a day (again the same day only if the level changes), nothing goes out at night, and calls within 10 minutes of each other do nothing."""
    _push_ready()
    now_bd = datetime.datetime.now(BD_TZ)
    if any(now_bd.hour in r for r in QUIET_HOURS):
        return {"skipped": "night"}
    if time.time() - _last_run["at"] < 600:
        return {"skipped": "ran less than 10 minutes ago"}
    _last_run["at"] = time.time()

    rows = db.query(PushSubscription).all()
    reports: dict = {}
    counts = {"subscriptions": len(rows), "sent": 0, "unchanged": 0, "no_risk": 0, "gone": 0, "failed": 0}
    for row in rows:
        key = (round(row.lat, 2), round(row.lon, 2), row.language)
        if key not in reports:
            try:
                reports[key] = await asyncio.to_thread(get_alerts, row.lat, row.lon, row.language)
            except Exception as e:
                logger.warning(f"Alert check failed for {key}: {e}")
                reports[key] = None
        report = reports[key]
        if not report or not report["alerts"]:
            counts["no_risk"] += 1
            continue
        alert = report["alerts"][0]
        alert_key = f'{alert["id"]}:{alert["firstDay"]}:{alert["level"]}'
        if row.last_alert_key == alert_key:
            counts["unchanged"] += 1
            continue
        result = await asyncio.to_thread(_send, row, _payload(alert, row.area, row.language))
        if result == "sent":
            row.last_alert_key = alert_key
            row.last_alert_at = datetime.datetime.utcnow()
            counts["sent"] += 1
        elif result == "gone":
            db.delete(row)
            counts["gone"] += 1
        else:
            counts["failed"] += 1
    db.commit()
    return counts
