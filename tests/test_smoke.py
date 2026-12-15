"""Offline API smoke tests (work with both `unittest` and `pytest`, no Groq key or internet needed)."""
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import cv2
from dotenv import dotenv_values

_TMP_DIR = tempfile.TemporaryDirectory()
os.environ.setdefault("DATABASE_URL", f"sqlite:///{Path(_TMP_DIR.name) / 'test_smoke.db'}")
os.environ["DISABLE_PRICE_REFRESH"] = "1"
os.environ["GROQ_API_KEY"] = ""

from fastapi.testclient import TestClient  # noqa: E402
from backend.main import app  # noqa: E402

ROOT_DIR = Path(__file__).resolve().parents[1]
SAMPLES_DIR = ROOT_DIR / "backend" / "data" / "samples"


class OnkurSmokeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_env_example_has_valid_database_url_and_empty_vapid(self):
        env_map = dotenv_values(ROOT_DIR / ".env.example")
        db_url = env_map.get("DATABASE_URL", "")
        self.assertTrue(db_url.startswith("sqlite:///"), f"Unexpected DATABASE_URL: {db_url!r}")
        self.assertEqual(env_map.get("VAPID_PRIVATE_KEY", ""), "")

    def test_health_endpoint(self):
        res = self.client.get("/api/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json().get("status"), "healthy")

    def test_passport_hmac_generation_and_verification(self):
        create = self.client.post(
            "/api/generate-passport",
            json={
                "union": "Rangpur Sadar",
                "pathogen": "Potato Late Blight",
                "severity": "Moderate",
                "damage_pct": 24.5,
                "phi_days": 10,
                "dosage": "2g/L",
                "spray_schedule": "Dry morning spray",
            },
        )
        self.assertEqual(create.status_code, 200, create.text)
        data = create.json()
        pid = data["passport_id"]
        sig = data["signature"]
        self.assertTrue(sig and len(sig) == 64)

        ok = self.client.get(f"/api/verify-passport/{pid}", params={"signature": sig})
        self.assertEqual(ok.status_code, 200)
        self.assertTrue(ok.json()["valid"])
        self.assertFalse(ok.json()["tampered"])

        tampered = self.client.get(f"/api/verify-passport/{pid}", params={"signature": "0" * 64})
        self.assertEqual(tampered.status_code, 200)
        self.assertFalse(tampered.json()["valid"])
        self.assertTrue(tampered.json()["tampered"])

        missing = self.client.get("/api/verify-passport/AGRO-BD-DOESNOTEXIST")
        self.assertEqual(missing.status_code, 404)

    def test_market_refresh_cooldown(self):
        fake_snap = {"updated_at": "2026-12-16T00:00:00Z", "retail": {"date": "2026-12-15", "items": {}}, "wholesale": {"date": "2026-12-15", "items": {}}}
        with patch("backend.routes.market_routes.refresh_from_tcb", return_value=fake_snap):
            first = self.client.post("/api/market-benchmarks/refresh")
            self.assertEqual(first.status_code, 200)
            self.assertEqual(first.json()["status"], "ok")
            second = self.client.post("/api/market-benchmarks/refresh")
            self.assertEqual(second.status_code, 200)
            self.assertEqual(second.json()["status"], "skipped")

    def test_diagnose_vision_guards_and_uncertain_care_only(self):
        mango = self.client.post("/api/diagnose-vision", data={"sampleId": "mango"})
        self.assertEqual(mango.status_code, 400)

        green = np.full((256, 256, 3), (34, 139, 34), dtype=np.uint8)
        _, buf = cv2.imencode(".png", green)
        ood = self.client.post(
            "/api/diagnose-vision",
            headers={"Origin": "https://agro-ai-sooty.vercel.app"},
            files={"image": ("blank.png", buf.tobytes(), "image/png")},
            data={"cropType": "Potato (আলু)", "plantPart": "leaf", "language": "en"},
        )
        self.assertEqual(ood.status_code, 400)
        self.assertEqual(ood.headers.get("access-control-allow-origin"), "https://agro-ai-sooty.vercel.app")

        huge = self.client.post(
            "/api/diagnose-vision",
            files={"image": ("huge.jpg", b"x" * (10 * 1024 * 1024 + 10), "image/jpeg")},
        )
        self.assertEqual(huge.status_code, 413)

        rice_path = SAMPLES_DIR / "rice_blast.jpg"
        fake_weather = {
            "temperature": 26.0, "humidity": 84.0, "condition": "Cloudy",
            "rainInHours": 24, "rainForecast": "Dry", "spraySafety": "Safe to spray",
            "sprayRisk": "safe", "rainNext6h": False, "rainExpected24h": False,
        }
        with patch("backend.routes.vision_routes.fetch_weather", return_value=fake_weather), \
             patch("backend.services.vision_engine.GROQ_API_KEY", ""), \
             patch("backend.services.vision_engine._vision_pick_sync", return_value=None):
            with open(rice_path, "rb") as f:
                rice = self.client.post(
                    "/api/diagnose-vision",
                    files={"image": ("rice_blast.jpg", f.read(), "image/jpeg")},
                    data={"cropType": "Rice / Paddy (ধান)", "plantPart": "auto", "language": "en"},
                )
        self.assertEqual(rice.status_code, 200, rice.text)
        body = rice.json()
        self.assertTrue(body["careOnly"])
        self.assertFalse(body["inDatabase"])
        self.assertEqual(body["commercialMedicines"], [])
        self.assertEqual(body["phiDays"], 0)
        self.assertEqual(body["plantingDate"], "")
        self.assertIsNone(body["market"])

        # Also verify low-confidence ONNX prediction (<60%) without vision confirmation stays careOnly
        low_conf_pred = {
            "crop": "rice",
            "class_id": "rice-narrow-brown-spot",
            "confidence": 0.438,
            "top": [{"id": "rice-narrow-brown-spot", "confidence": 0.438, "name_en": "Narrow Brown Spot", "name_bn": "দাগ", "cause_type": "fungal"}],
            "info": {},
            "model": "leaf",
            "decided_by": "model",
        }

        async def _low_conf(*_a, **_k):
            return dict(low_conf_pred)

        with patch("backend.routes.vision_routes.fetch_weather", return_value=fake_weather), \
             patch("backend.services.vision_engine.run_leaf_model", side_effect=_low_conf), \
             patch("backend.services.vision_engine.GROQ_API_KEY", ""):
            with open(rice_path, "rb") as f:
                leaf_low = self.client.post(
                    "/api/diagnose-vision",
                    files={"image": ("rice_blast.jpg", f.read(), "image/jpeg")},
                    data={"cropType": "Rice / Paddy (ধান)", "plantPart": "leaf", "language": "en"},
                )
        self.assertEqual(leaf_low.status_code, 200, leaf_low.text)
        low_body = leaf_low.json()
        self.assertTrue(low_body["careOnly"])
        self.assertEqual(low_body["commercialMedicines"], [])


if __name__ == "__main__":
    unittest.main()
