"""
Pre-build the result card for every class of ONKUR's two models, in Bengali and English, with the
server's own code (same medicines, doses, care advice and label notes as an online scan), for
offline scanning in the browser. Writes frontend/public/offline/cards.json.

Weather, lesion area and severity depend on the photo and the day, so they are left out (null);
the browser fills in the crop and the model's confidence.

    venv/bin/python tests/cv_eval/train/export_offline_cards.py
"""
import asyncio
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
os.environ["GROQ_API_KEY"] = ""            # never call the LLM: cards must come from our own data only
os.environ["DISABLE_PRICE_REFRESH"] = "1"

from backend.services import leaf_model as lm, vision_engine as ve   # noqa: E402

ve.GROQ_API_KEY = ""
OUT = ROOT / "frontend" / "public" / "offline" / "cards.json"
# the parts of the route's response the result card shows
KEEP = ["id", "name", "plantPart", "pathogen", "isHealthy", "description", "organicRemedy", "chemicalRemedy",
        "commercialMedicines", "phiDays", "sprayAdvice", "inDatabase", "causeType", "labelCheck", "labelNote",
        "careOnly"]


def part_key_of(which: str, info: dict) -> str:
    if which == "leaf":
        return "leaf"
    return "stem" if info.get("part") == "stem" else "fruit"


async def card(which: str, cid: str, info: dict, language: str) -> dict:
    top = {"id": cid, "confidence": 1.0, **info}
    pred = {"crop": info.get("crop"), "class_id": cid, "confidence": 1.0, "top": [top], "info": info,
            "model": which, "decided_by": "model"}

    async def fixed(*_a, **_k):
        return dict(pred, top=[dict(top)])

    ve.run_leaf_model = fixed
    res = await ve.diagnose_pathology_with_ai(
        cv_metrics={"damagePercentage": 0, "severity": "Moderate", "color_profile": "", "lesion_count": 0},
        crop_hint=info.get("crop_en") or info.get("crop") or "", weather_data={}, language=language,
        plant_part=part_key_of(which, info), image_bytes=b"offline")
    out = {k: res.get(k) for k in KEEP}
    out["isHealthy"] = bool(res.get("isHealthy"))
    out["inDatabase"] = res.get("inDatabase", True)
    out["labelCheck"] = bool(res.get("labelCheck"))
    out["careOnly"] = bool(res.get("careOnly"))
    if out["isHealthy"]:   # the healthy text quotes the photo's lesion area, which offline scans do not measure
        out["description"] = re.sub(r"\s*\((আক্রান্ত অংশ|affected area) [^)]*\)", "", out["description"] or "")
    return out


async def main() -> None:
    data = {"version": 1, "crop_aliases": lm.CROP_ALIASES,
            "thresholds": {"default": lm.TIE_BREAK_BELOW, "weak": lm.WEAK_CROP_TIE_BREAK,
                           "organ": lm.ORGAN_TIE_BREAK},
            "disabled": sorted(lm.DISABLED_CLASSES), "organ_parts": {k: sorted(v) for k, v in lm.ORGAN_PARTS.items()},
            "classes": {}, "cards": {"bn": {}, "en": {}}}
    for which in ("leaf", "organ"):
        m = lm._pick(which)
        assert m.load(), f"{which} model missing"
        data["classes"][which] = {c: {"crop": m.labels["crop_of"][c],
                                      **{k: m.info.get(c, {}).get(k) for k in ("name_bn", "name_en", "part", "cause_type")}}
                                  for c in m.labels["classes"]}
        for lang in ("bn", "en"):
            data["cards"][lang][which] = {}
            for c in m.labels["classes"]:
                info = dict(m.info.get(c, {}), crop=m.labels["crop_of"][c])
                data["cards"][lang][which][c] = await card(which, c, info, lang)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    n = sum(len(v) for v in data["cards"]["bn"].values())
    meds = sum(bool(c["commercialMedicines"]) for v in data["cards"]["bn"].values() for c in v.values())
    print(f"{n} classes x 2 languages, {meds} with medicines -> {OUT} ({OUT.stat().st_size / 1e6:.2f} MB)")


if __name__ == "__main__":
    asyncio.run(main())
