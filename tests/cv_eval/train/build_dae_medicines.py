"""
Chooses the medicines for every leaf-model disease from DAE's list of registered agricultural
pesticides (backend/data/dae_registered_pesticides.json, made by parse_dae_pesticides.py), and
writes them into backend/data/leaf_classes.json. Three levels, best first:

  exact     registered by DAE for this crop and this disease/pest
  group     registered by DAE for this disease/pest on the same crop family (e.g. "Cucurbits")
  ingredient no registration found for this crop: the earlier active-ingredient choice
            (build_leaf_classes.py MEDICINES) is kept and labelled as such

For viral diseases the registration looked for is the insect that carries the virus.
Also writes docs/leaf_class_medicines.md (every choice with its DAE registration number).

Run after build_leaf_classes.py: venv-ml/bin/python -I tests/cv_eval/train/build_dae_medicines.py
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DAE = ROOT / "backend/data/dae_registered_pesticides.json"
# --classes organ: the fruit, stem and tuber model's classes (organ_classes.json) instead of the leaf model's
WHICH = sys.argv[sys.argv.index("--classes") + 1] if "--classes" in sys.argv else "leaf"
CLASSES = ROOT / f"backend/data/{WHICH}_classes.json"
DB = ROOT / "backend/data/crop_disease_dataset.json"
DOC = ROOT / f"docs/{WHICH}_class_medicines.md"
MAX_MEDS = 3

# Our crop -> (DAE names for this crop, DAE names for its family)
CROP_NAMES = {
    "rice": (["rice"], []), "wheat": (["wheat"], []), "maize": (["maize"], []),
    "potato": (["potato"], []), "tomato": (["tomato"], []), "brinjal": (["brinjal", "eggplant"], ["vegetables"]),
    "chilli": (["chili", "chilli"], []), "cucumber": (["cucumber"], ["cucurbit", "cucurbits"]),
    "bottlegourd": (["bottle gourd"], ["cucurbit", "cucurbits"]),
    "bittergourd": (["bitter gourd"], ["cucurbit", "cucurbits"]),
    "pumpkin": (["sweet gourd", "pumpkin"], ["cucurbit", "cucurbits"]),
    "ridgegourd": (["ribbed gourd", "ridge gourd"], ["cucurbit", "cucurbits"]),
    "snakegourd": (["snake gourd"], ["cucurbit", "cucurbits"]),
    "okra": (["okra", "lady's finger", "ladies finger"], ["vegetables"]),
    "cabbage": (["cabbage"], ["vegetables"]), "cauliflower": (["cauliflower"], ["cabbage", "vegetables"]),
    "radish": (["radish"], ["vegetables"]),
    "mango": (["mango"], []), "banana": (["banana"], []), "papaya": (["papaya"], []),
    "guava": (["guava"], []), "jackfruit": (["jackfruit"], []), "lemon": (["lemon", "lime", "citrus"], []),
    "betelleaf": (["betel vine", "betel leaf", "betelvine"], []),
    "lentil": (["lentil"], ["pulse", "pulses", "pulse & oilseed"]),
    "mungbean": (["mungbean", "mung bean"], ["pulse", "pulses", "pulse & oilseed"]),
    "sesame": (["sesame"], ["oilseed", "pulse & oilseed"]),
    "jute": (["jute"], []), "tea": (["tea"], []),
}

WHITEFLY = ["white fly", "whitefly"]
APHID = ["aphid"]
# (substring of our class id, words that must appear in the DAE pest text) - first match wins
PEST_RULES = [
    ("fruit-borer", ["fruit borer"]),
    ("downy-mildew", ["downy", "downey"]), ("powdery-mildew", ["powder"]), ("red-rust", ["red rust"]),
    ("red-spider-mite", ["mite"]), ("mite", ["mite"]), ("common-rust", ["rust"]), ("-rust", ["rust"]),
    ("anthracnose", ["anthracnose", "amthacnose"]), ("sigatoka", ["sigatoka"]),
    ("cordana", ["leaf spot"]), ("pestalotiopsis", ["leaf spot"]),
    ("sheath-blight", ["sheath blight"]), ("blast", ["blast"]), ("late-blight", ["late blight"]),
    ("early-blight", ["early blight"]), ("alternaria", ["alternaria", "leaf spot"]),
    ("black-leaf-spot", ["alternaria", "leaf spot"]), ("gray-leaf-spot", ["gray leaf spot", "grey leaf spot", "leaf spot"]),
    ("cercospora", ["cercospora", "leaf spot"]), ("narrow-brown-spot", ["brown spot", "leaf spot"]),
    ("septoria", ["leaf spot", "septoria"]), ("leaf-mold", ["leaf mold", "leaf mould"]),
    ("black-point", ["black point"]), ("leaf-blight", ["leaf blight", "bipolar"]),
    ("eyespot", ["eye spot", "eyespot"]), ("brown-blight", ["brown blight", "blight"]),
    ("gray-blight", ["grey blight", "gray blight", "blight"]), ("foot-rot", ["foot rot"]),
    ("foot-and-leaf-rot", ["foot rot", "leaf rot"]), ("white-mold", ["white mold", "sclerotinia", "stem rot"]),
    ("scab", ["scab"]), ("black-spot", ["black spot", "leaf spot"]), ("yellow-spot", ["leaf spot"]),
    ("algal-leaf-spot", ["red rust", "algal"]), ("canker", ["canker"]), ("black-rot", ["black rot"]),
    ("soft-rot", ["soft rot"]), ("bacterial-wilt", ["wilt"]), ("-wilt", ["wilt"]),
    ("bacterial-spot", ["bacterial spot", "bacterial leaf spot"]), ("bacterial-leaf-spot", ["bacterial leaf spot", "bacterial spot"]),
    ("bacterial-leaf-streak", ["bacterial leaf streak"]), ("dieback", ["die back", "dieback"]), ("sooty-mould", ["sooty", "hopper"]),
    ("greening", ["psyllid"]), ("tungro", ["green leaf hopper", "glh"]), ("streak-virus", ["leaf hopper", "jassid"]),
    ("golden-mosaic", WHITEFLY), ("yellow-vein-mosaic", WHITEFLY), ("yellow-mosaic", WHITEFLY),
    ("leaf-curl", WHITEFLY), ("ringspot", APHID), ("mosaic", APHID), ("leaf-roll", APHID),
    ("caterpillar", ["caterpillar"]), ("leaf-eating-insect", ["leaf eating", "beetle", "caterpillar"]),
    ("jassid", ["jassid"]), ("mealybug", ["mealy"]), ("leaf-miner", ["leaf miner"]), ("weevil", ["weevil"]),
    ("gall-midge", ["midge", "gall"]), ("mosquito-bug", ["helopel", "mosquito bug"]),
    ("pest-damage", ["caterpillar", "leaf miner", "leaf eating"]), ("leaf-spot", ["leaf spot"]),
]


def pest_words(class_id: str):
    for key, words in PEST_RULES:
        if key in class_id:
            return words
    return None


_BN = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")


def dose_bn(dose: str) -> str:
    """'2 g/L of water' -> 'প্রতি লিটার পানিতে ২ গ্রাম'; '1.00 L/ha' -> 'হেক্টর প্রতি ১ লিটার'."""
    d = re.sub(r"/\s*L\s*of", "/L of", dose.strip())
    d = re.sub(r"(\d+(?:\.\d+)?)\.00?\b", r"\1", d)
    m = re.match(r"^([\d.,]+(?:\s*-\s*[\d.,]+)?)\s*(gm|g|gg|kg|Kg|ml|mL|L|l)\s*/\s*(L|l|ha|Ha)", d)
    if not m:
        return d.translate(_BN)
    qty = re.sub(r"\.0+\b", "", m.group(1)).translate(_BN)
    unit = {"gm": "গ্রাম", "g": "গ্রাম", "gg": "গ্রাম", "kg": "কেজি", "Kg": "কেজি", "ml": "মিলি", "mL": "মিলি",
            "L": "লিটার", "l": "লিটার"}[m.group(2)]
    if m.group(3).lower() == "ha":
        try:   # 1 hectare = 7.47 bigha (33 decimal); a range uses its middle
            nums = [float(x) for x in re.split(r"\s*-\s*", m.group(1).replace(",", ""))]
            per_bigha = sum(nums) / len(nums) * (1000 if m.group(2).lower() in ("l", "kg") else 1) / 7.47
            small = "মিলি" if m.group(2).lower() in ("l", "ml") else "গ্রাম"
            approx = str(int(round(per_bigha / 5) * 5) or round(per_bigha, 1)).translate(_BN)
            return f"বিঘা প্রতি প্রায় {approx} {small} (হেক্টর প্রতি {qty} {unit})"
        except ValueError:
            return f"হেক্টর প্রতি {qty} {unit}"
    return f"প্রতি লিটার পানিতে {qty} {unit}"


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", s.lower())


def main():
    recs = json.loads(DAE.read_text())["records"]
    classes = json.loads(CLASSES.read_text(encoding="utf-8"))
    db = {d["id"]: d for d in json.loads(DB.read_text(encoding="utf-8"))["diseases"]}
    on_shop = {norm(b) for b in json.loads((ROOT / "backend/data/medicine_prices.json").read_text()).get("items", {})}

    # Which part of the DAE list a class may take medicines from (never herbicides, rodenticides, store-grain products)
    SECTIONS = {"fungal": {"FUNGICIDE"}, "bacterial": {"FUNGICIDE"}, "viral": {"INSECTICIDE"},
                "insect": {"INSECTICIDE"}, "mite": {"MITICIDE", "INSECTICIDE"}}

    def usable(r):
        b = r["brand"].strip()
        if len(b) < 4 or re.match(r"^(WP|EC|SC|WG|WDG|SL|SG|DF|DG|TB|P)\b", b, re.I):
            return False                                            # brand name broken by the PDF layout
        if re.search(r"seed", r["pest"] + " " + r["dose"], re.I):
            return False                                            # seed treatment, not a spray for a leaf disease
        return True

    INSECT_WORDS = {"hopper", "white fly", "whitefly", "aphid", "jassid", "psyllid", "green leaf hopper", "glh",
                    "leaf hopper"}

    def registered(crop_names, words, cause, cid):
        # a disease controlled through the insect that spreads it (virus, sooty mould, greening) takes insecticides
        sections = {"INSECTICIDE"} if set(words) & INSECT_WORDS else SECTIONS.get(cause, set())
        pats = [re.compile(r"\b" + re.escape(w) + (r"s?\b" if w[-1].isalpha() else ""), re.I) for w in words]
        out = []
        for r in recs:
            if (r["crop"].lower() in crop_names and r["section"] in sections
                    and any(p.search(r["pest"]) for p in pats) and usable(r)):
                out.append(r)
        return out

    def pick(rs):
        """Prefer well-known brands (in our database or sold on the price-tracked shop), then by registration age."""
        known = {norm(m["brand_name"].split("/")[0]) for d in db.values() for m in d.get("commercial_medicines", [])}
        seen, out = set(), []
        def rank(r):
            b = norm(r["brand"])
            return (not any(b.startswith(k[:6]) for k in known | on_shop), int(r["reg"].split("-")[1]))
        for r in sorted(rs, key=rank):
            ing = norm(r["common"])[:12]
            if r["reg"] in seen or ing in {norm(o["common"])[:12] for o in out}:
                continue            # one brand per active ingredient, so the alternatives really differ
            seen.add(r["reg"])
            out.append(r)
            if len(out) == MAX_MEDS:
                break
        return out

    def med_from(r, level, crop_bn):
        badge = {"exact": (f"DAE নিবন্ধিত ({r['reg']})", f"DAE registered ({r['reg']})"),
                 "group": (f"DAE নিবন্ধিত: {r['crop']} ({r['reg']})", f"DAE registered for {r['crop']} ({r['reg']})")}[level]
        return {"brand_name": r["brand"], "generic_name": r["common"], "company": r["holder"],
                "dosage_bn": dose_bn(r["dose"]) + " স্প্রে করুন।",
                "dosage_en": r["dose"], "reg_no": r["reg"], "dae_crop": r["crop"], "dae_pest": r["pest"],
                "dae_level": level, "badge_bn": badge[0], "badge_en": badge[1]}

    stats = {"exact": 0, "group": 0, "ingredient": 0, "none": 0, "db": 0}
    rows = []
    for cid, info in classes["classes"].items():
        if info["cause_type"] == "healthy":
            continue
        if info.get("care_only"):
            continue          # a spray is the wrong answer: care advice only (build_organ_classes.py)
        if info["db_id"]:
            stats["db"] += 1
            continue
        words = pest_words(cid)
        own, family = CROP_NAMES[info["crop"]]
        level, chosen = None, []
        if words:
            chosen = pick(registered(own, words, info["cause_type"], cid))
            level = "exact" if chosen else None
            if not chosen and family:
                chosen = pick(registered(family, words, info["cause_type"], cid))
                level = "group" if chosen else None
        if chosen:
            meds = [med_from(r, level, info["crop_bn"]) for r in chosen]
            for i, m in enumerate(meds):
                m["is_recommended"] = i == 0
            info["dae_medicines"] = meds
            info["medicine_level"] = level
            stats[level] += 1
            rows.append((info, level, [f"{m['brand_name']} ({m['generic_name']}) {m['reg_no']} [{m['dae_crop']}: {m['dae_pest']}]" for m in meds]))
        else:
            info["dae_medicines"] = []
            info["medicine_level"] = "ingredient" if info.get("medicines") else "none"
            stats[info["medicine_level"]] += 1
            rows.append((info, info["medicine_level"], [f"{m['brand']} [{m['from']}]" for m in info.get("medicines", [])]))

    CLASSES.write_text(json.dumps(classes, ensure_ascii=False, indent=1), encoding="utf-8")
    label = {"exact": "DAE: this crop + this problem", "group": "DAE: same problem, crop family",
             "ingredient": "active ingredient only (no DAE registration found for this crop)", "none": "no medicine (care only)"}
    lines = [f"# Medicines for {WHICH}-model diseases", "",
             "Generated by `tests/cv_eval/train/build_dae_medicines.py` from DAE Plant Protection Wing's "
             "*List of Registered Agricultural Pesticides* (upload of Jan 2026). Diseases that have their own entry in "
             "`crop_disease_dataset.json` keep its medicines and are not listed here.", "",
             f"Summary: {stats['exact']} exact, {stats['group']} crop family, {stats['ingredient']} active ingredient only, "
             f"{stats['none']} care only, {stats['db']} from the disease database.", "",
             "| Disease | Level | Medicines |", "|---|---|---|"]
    for info, level, meds in rows:
        lines.append(f"| {info['name_bn']} / {info['name_en']} | {label[level]} | {'; '.join(meds) or '-'} |")
    DOC.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(stats)


if __name__ == "__main__":
    main()
