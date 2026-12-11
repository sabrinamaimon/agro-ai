"""
Builds backend/data/leaf_classes.json: what the app needs to know about every class the leaf
model can output (Bengali and English name, crop, cause type, and the id of the matching entry
in crop_disease_dataset.json when that entry has verified medicines).

Names come from backend/data/disease_targets.json where a target exists; classes added later
(lemon, papaya, jackfruit, wheat, maize, VegHealth14 ...) are named in EXTRA below.

Run: venv-ml/bin/python -I tests/cv_eval/train/build_leaf_classes.py
"""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SPLITS = ROOT / "tests/cv_eval/data/prepared/splits.csv"
OUT = ROOT / "backend/data/leaf_classes.json"

CROP_BN = {
    "banana": ("কলা", "Banana"), "betelleaf": ("পান", "Betel leaf"), "bittergourd": ("করলা", "Bitter gourd"),
    "bottlegourd": ("লাউ", "Bottle gourd"), "brinjal": ("বেগুন", "Brinjal"), "cabbage": ("বাঁধাকপি", "Cabbage"),
    "cauliflower": ("ফুলকপি", "Cauliflower"), "chilli": ("মরিচ", "Chilli"), "cucumber": ("শসা", "Cucumber"),
    "guava": ("পেয়ারা", "Guava"), "jackfruit": ("কাঁঠাল", "Jackfruit"), "jute": ("পাট", "Jute"),
    "lemon": ("লেবু", "Lemon"), "lentil": ("মসুর", "Lentil"), "maize": ("ভুট্টা", "Maize"),
    "mango": ("আম", "Mango"), "mungbean": ("মুগ", "Mung bean"), "okra": ("ঢ্যাঁড়শ", "Okra"),
    "papaya": ("পেঁপে", "Papaya"), "potato": ("আলু", "Potato"), "pumpkin": ("মিষ্টি কুমড়া", "Pumpkin"),
    "radish": ("মুলা", "Radish"), "rice": ("ধান", "Rice"), "ridgegourd": ("ঝিঙা", "Ridge gourd"),
    "sesame": ("তিল", "Sesame"), "snakegourd": ("চিচিঙ্গা", "Snake gourd"), "tea": ("চা", "Tea"),
    "tomato": ("টমেটো", "Tomato"), "wheat": ("গম", "Wheat"),
}

# Model class -> a database entry with the same disease under another id.
DB_ALIAS = {
    "lemon-greening": "citrus-greening-hlb",
    "maize-leaf-blight": "maize-maydis-leaf-blight",
    "cauliflower-black-rot": "cabbage-black-rot",
}

# (name_bn, name_en, pathogen) for classes that have no entry in disease_targets.json.
EXTRA = {
    "banana-pestalotiopsis": ("কলার পেস্টালোশিয়া পাতার দাগ", "Banana Pestalotiopsis Leaf Spot", "Pestalotiopsis sp."),
    "bittergourd-anthracnose": ("করলার এ্যানথ্রাকনোজ রোগ", "Bitter Gourd Anthracnose", "Colletotrichum sp."),
    "bittergourd-jassid": ("করলার জ্যাসিড পোকা", "Bitter Gourd Jassid (Leafhopper)", "Amrasca biguttula"),
    "bittergourd-leaf-spot": ("করলার পাতার দাগ রোগ", "Bitter Gourd Leaf Spot", "Cercospora / Alternaria sp."),
    "brinjal-leaf-spot": ("বেগুনের পাতার দাগ রোগ", "Brinjal Leaf Spot", "Alternaria / Cercospora sp."),
    "brinjal-mosaic-virus": ("বেগুনের মোজাইক ভাইরাস রোগ", "Brinjal Mosaic Virus", "Mosaic virus (aphid-borne)"),
    "brinjal-white-mold": ("বেগুনের সাদা ছত্রাক রোগ", "Brinjal White Mold", "Sclerotinia sclerotiorum"),
    "brinjal-wilt": ("বেগুনের ঢলে পড়া রোগ", "Brinjal Wilt", "Ralstonia solanacearum"),
    "cabbage-alternaria-spot": ("বাঁধাকপির অল্টারনারিয়া পাতার দাগ", "Cabbage Alternaria Leaf Spot", "Alternaria brassicae"),
    "cabbage-downy-mildew": ("বাঁধাকপির ডাউনি মিলডিউ রোগ", "Cabbage Downy Mildew", "Hyaloperonospora parasitica"),
    "cauliflower-alternaria-spot": ("ফুলকপির অল্টারনারিয়া পাতার দাগ", "Cauliflower Alternaria Leaf Spot", "Alternaria brassicae"),
    "cauliflower-downy-mildew": ("ফুলকপির ডাউনি মিলডিউ রোগ", "Cauliflower Downy Mildew", "Hyaloperonospora parasitica"),
    "chilli-cercospora-leaf-spot": ("মরিচের সারকোস্পোরা পাতার দাগ", "Chilli Cercospora Leaf Spot", "Cercospora capsici"),
    "chilli-leaf-curl-virus": ("মরিচের পাতা কোঁকড়ানো ভাইরাস", "Chilli Leaf Curl Virus", "Chilli leaf curl virus (whitefly-borne)"),
    "cucumber-anthracnose": ("শসার এ্যানথ্রাকনোজ রোগ", "Cucumber Anthracnose", "Colletotrichum orbiculare"),
    "cucumber-bacterial-wilt": ("শসার ব্যাকটেরিয়াজনিত ঢলে পড়া", "Cucumber Bacterial Wilt", "Erwinia tracheiphila"),
    "jackfruit-blight": ("কাঁঠাল পাতার ঝলসানো রোগ", "Jackfruit Leaf Blight", "Fungal blight"),
    "jackfruit-dried-leaf": ("কাঁঠালের পাতা শুকিয়ে যাওয়া", "Jackfruit Dried Leaf", "Drought, sun scorch or root stress"),
    "jackfruit-fungal-spot": ("কাঁঠাল পাতার ছত্রাকজনিত দাগ", "Jackfruit Fungal Leaf Spot", "Fungal leaf spot"),
    "jackfruit-leaf-miner": ("কাঁঠালের পাতা সুড়ঙ্গকারী পোকা", "Jackfruit Leaf Miner", "Leaf miner larvae"),
    "jackfruit-pest-damage": ("কাঁঠাল পাতায় পোকার আক্রমণ", "Jackfruit Pest Damage", "Leaf-feeding insects"),
    "lemon-algal-leaf-spot": ("লেবুর শৈবালজনিত পাতার দাগ", "Lemon Algal Leaf Spot", "Cephaleuros virescens"),
    "lemon-black-spot": ("লেবুর কালো দাগ রোগ", "Citrus Black Spot", "Phyllosticta citricarpa"),
    "lemon-greening": ("লেবুর গ্রিনিং রোগ", "Citrus Greening (HLB)", "Candidatus Liberibacter asiaticus"),
    "lemon-leaf-curl": ("লেবুর পাতা কোঁকড়ানো", "Lemon Leaf Curl", "Aphid, leaf miner or mite feeding"),
    "lemon-pest-damage": ("লেবু পাতায় পোকার আক্রমণ", "Citrus Pest Damage", "Leaf miner, caterpillar or aphid"),
    "lemon-scab": ("লেবুর স্ক্যাব রোগ", "Citrus Scab", "Elsinoe fawcettii"),
    "lemon-yellow-spot": ("লেবুর হলুদ দাগ রোগ", "Citrus Yellow (Greasy) Spot", "Zasmidium citri"),
    "maize-bacterial-leaf-streak": ("ভুট্টার ব্যাকটেরিয়াজনিত পাতার রেখা", "Maize Bacterial Leaf Streak", "Xanthomonas vasicola pv. vasculorum"),
    "maize-eyespot": ("ভুট্টার আইস্পট রোগ", "Maize Eyespot", "Kabatiella zeae"),
    "maize-leaf-blight": ("ভুট্টার পাতা ঝলসানো রোগ", "Maize Leaf Blight", "Bipolaris maydis / Exserohilum turcicum"),
    "maize-streak-virus": ("ভুট্টার স্ট্রিক ভাইরাস", "Maize Streak Virus", "Maize streak virus (leafhopper-borne)"),
    "okra-downy-mildew": ("ঢ্যাঁড়শের ডাউনি মিলডিউ রোগ", "Okra Downy Mildew", "Pseudoperonospora sp."),
    "papaya-bacterial-spot": ("পেঁপের ব্যাকটেরিয়াজনিত পাতার দাগ", "Papaya Bacterial Leaf Spot", "Xanthomonas campestris pv. caricae"),
    "papaya-leaf-curl": ("পেঁপের পাতা কোঁকড়ানো ভাইরাস", "Papaya Leaf Curl Virus", "Papaya leaf curl virus (whitefly-borne)"),
    "papaya-mealybug": ("পেঁপের ছাতরা পোকা", "Papaya Mealybug", "Paracoccus marginatus"),
    "papaya-mite": ("পেঁপের মাকড়", "Papaya Mite", "Tetranychus / Polyphagotarsonemus sp."),
    "papaya-mosaic": ("পেঁপের মোজাইক রোগ", "Papaya Mosaic Virus", "Papaya mosaic virus"),
    "pumpkin-downy-mildew": ("মিষ্টি কুমড়ার ডাউনি মিলডিউ", "Pumpkin Downy Mildew", "Pseudoperonospora cubensis"),
    "radish-black-leaf-spot": ("মুলার কালো পাতার দাগ", "Radish Black Leaf Spot", "Alternaria raphani"),
    "radish-downy-mildew": ("মুলার ডাউনি মিলডিউ রোগ", "Radish Downy Mildew", "Hyaloperonospora parasitica"),
    "ridgegourd-downy-mildew": ("ঝিঙার ডাউনি মিলডিউ রোগ", "Ridge Gourd Downy Mildew", "Pseudoperonospora cubensis"),
    "ridgegourd-leaf-eating-insect": ("ঝিঙার পাতা খেকো পোকা", "Ridge Gourd Leaf-eating Insect", "Red pumpkin beetle / caterpillars"),
    "snakegourd-anthracnose": ("চিচিঙ্গার এ্যানথ্রাকনোজ রোগ", "Snake Gourd Anthracnose", "Colletotrichum sp."),
    "snakegourd-yellow-mosaic": ("চিচিঙ্গার হলুদ মোজাইক ভাইরাস", "Snake Gourd Yellow Mosaic Virus", "Yellow mosaic virus (whitefly-borne)"),
    "wheat-black-point": ("গমের কালো দানা (ব্ল্যাক পয়েন্ট) রোগ", "Wheat Black Point", "Bipolaris sorokiniana / Alternaria sp."),
    "wheat-fusarium-foot-rot": ("গমের গোড়া পচা রোগ", "Wheat Fusarium Foot Rot", "Fusarium sp."),
    "wheat-leaf-blight": ("গমের পাতা ঝলসানো রোগ", "Wheat Leaf Blight (Spot Blotch)", "Bipolaris sorokiniana"),
}


# Medicines for model classes that have no entry of their own in crop_disease_dataset.json.
# Only brands already in that database are used (brand, company and dose are copied from the
# entry named first in each pair), chosen by the active ingredient that controls this kind of
# problem. docs/leaf_class_medicines.md lists every choice for the team to check.
_RIDOMIL = ("potato-late-blight", "Ridomil Gold MZ 68 WG")
_SECURE = ("litchi-downy-blight", "Secure 600 WG")
_MANCOZEB = ("brinjal-phomopsis-blight", "Dithane M-45 / Indofil M-45")
_SCORE = ("potato-early-blight", "Score 250 EC")
_AMISTAR = ("rice-blast", "Amistar Top 325 SC")
_NATIVO = ("rice-blast", "Nativo 75 WG")
_TILT = ("rice-sheath-blight", "Tilt 250 EC")
_CARBENDAZIM = ("countrybean-anthracnose", "Autostin 50 WDG")
_ROVRAL = ("mustard-alternaria-blight", "Rovral 50 WP")
_SULPHUR = ("mango-powdery-mildew", "Thiovit 80 WG / Kumulus 80 DF")
_SULCOX = ("lemon-citrus-canker", "Sulcox 50 WP")
_CHAMPION = ("rice-bacterial-leaf-blight", "Champion 50 WP")
_STREPTO = ("pomegranate-bacterial-blight", "Antibac 10 SP")
_BORDEAUX = ("betelleaf-foot-and-leaf-rot", "Bordeaux Mixture (1:1:100)")
_BLEACHING = ("potato-bacterial-wilt", "Bleaching Powder / Copper Oxychloride")
_CHAMPION77 = ("potato-bacterial-wilt", "Champion 77 WP")
_IMIDA_WG = ("tomato-leaf-curl", "Confidor 70 WG / Imidagold")
_PEGASUS = ("tomato-leaf-curl", "Pegasus 500 SC")
_ACTARA = ("papaya-ringspot-virus", "Actara 25 WG")
_ADMIRE = ("countrybean-aphid", "Admire 200 SL")
_CONFIDOR = ("rice-brown-planthopper", "Confidor 70 WG")
_PROCLAIM = ("brinjal-shoot-and-fruit-borer", "Proclaim 5 SG")
_CORAGEN = ("brinjal-shoot-and-fruit-borer", "Coragen 18.5 SC")
_VERTIMEC = ("chilli-leaf-curl-thrips", "Vertimec 018 EC")
_KARATE = ("bottlegourd-red-pumpkin-beetle", "Karate 2.5 EC")
_SEVIN = ("bottlegourd-red-pumpkin-beetle", "Sevin 85 SP")
_OMITE = ("jute-yellow-mite", "Omite 57 EC")
_MOVENTO = ("citrus-greening-hlb", "Movento 150 OD")
_BAVISTIN = ("jute-stem-rot", "Bavistin 50 WP / Autostin")

DOWNY = [_RIDOMIL, _SECURE, _MANCOZEB]
LEAF_SPOT = [_SCORE, _AMISTAR, _MANCOZEB]
CERCOSPORA = [_CARBENDAZIM, _SCORE, _MANCOZEB]
ALTERNARIA = [_ROVRAL, _SCORE, _MANCOZEB]
ANTHRACNOSE = [_CARBENDAZIM, _AMISTAR, _MANCOZEB]
CEREAL_BLIGHT = [_TILT, _NATIVO, _AMISTAR]
RUST = [_TILT, _NATIVO]
BACTERIAL = [_SULCOX, _CHAMPION, _STREPTO]
BACTERIAL_WILT = [_BLEACHING, _CHAMPION77]
ALGAL = [_SULCOX, _BORDEAUX]
WHITEFLY_VIRUS = [_IMIDA_WG, _PEGASUS, _ACTARA]       # the virus has no cure: these control its carrier
APHID_VIRUS = [_ACTARA, _ADMIRE]
CATERPILLAR = [_PROCLAIM, _CORAGEN]
SUCKING_BUG = [_CONFIDOR, _ACTARA]
LEAF_MINER = [_VERTIMEC, _CORAGEN]
BEETLE = [_KARATE, _SEVIN]
MITE = [_OMITE, _VERTIMEC, _SULPHUR]

MEDICINES = {
    "banana-cordana-leaf-spot": LEAF_SPOT, "banana-pestalotiopsis": LEAF_SPOT,
    "betelleaf-leaf-spot": [_BORDEAUX, _CARBENDAZIM, _MANCOZEB],
    "bittergourd-anthracnose": ANTHRACNOSE, "bittergourd-downy-mildew": DOWNY, "bittergourd-jassid": SUCKING_BUG,
    "bittergourd-leaf-spot": CERCOSPORA, "bittergourd-mosaic-leaf-curl": WHITEFLY_VIRUS,
    "bottlegourd-downy-mildew": DOWNY,
    "brinjal-cercospora-leaf-spot": CERCOSPORA, "brinjal-early-blight": [_SCORE, _ROVRAL, _MANCOZEB],
    "brinjal-leaf-curl": WHITEFLY_VIRUS, "brinjal-leaf-spot": LEAF_SPOT, "brinjal-mosaic-virus": APHID_VIRUS,
    "brinjal-white-mold": [_ROVRAL, _CARBENDAZIM], "brinjal-wilt": BACTERIAL_WILT,
    "cabbage-alternaria-spot": ALTERNARIA, "cabbage-downy-mildew": DOWNY,
    "cauliflower-alternaria-spot": ALTERNARIA, "cauliflower-downy-mildew": DOWNY,
    "chilli-bacterial-spot": BACTERIAL, "chilli-cercospora-leaf-spot": CERCOSPORA, "chilli-leaf-curl-virus": WHITEFLY_VIRUS,
    "cucumber-anthracnose": ANTHRACNOSE, "cucumber-bacterial-wilt": [_BLEACHING, _KARATE],
    "guava-canker": [_SULCOX, _CHAMPION], "guava-leaf-curl": SUCKING_BUG, "guava-leaf-spot": ANTHRACNOSE,
    "guava-red-rust": ALGAL,
    "jackfruit-blight": ANTHRACNOSE, "jackfruit-fungal-spot": LEAF_SPOT, "jackfruit-leaf-miner": LEAF_MINER,
    "jackfruit-pest-damage": [_PROCLAIM, _ADMIRE],
    "jute-cercospora-leaf-spot": CERCOSPORA, "jute-golden-mosaic": WHITEFLY_VIRUS,
    "lemon-algal-leaf-spot": ALGAL, "lemon-black-spot": [_AMISTAR, _SULCOX, _MANCOZEB],
    "lemon-leaf-curl": [_VERTIMEC, _ADMIRE], "lemon-pest-damage": [_PROCLAIM, _ADMIRE],
    "lemon-scab": [_CARBENDAZIM, _SULCOX], "lemon-yellow-spot": [_SULCOX, _AMISTAR],
    "lentil-ascochyta-blight": [_SCORE, _CARBENDAZIM, _MANCOZEB], "lentil-powdery-mildew": [_SULPHUR, _TILT],
    "lentil-rust": RUST,
    "maize-bacterial-leaf-streak": [_SULCOX, _STREPTO], "maize-common-rust": RUST, "maize-eyespot": CEREAL_BLIGHT,
    "maize-gray-leaf-spot": CEREAL_BLIGHT, "maize-streak-virus": [_CONFIDOR, _ACTARA],
    "mango-bacterial-canker": [_SULCOX, _STREPTO], "mango-cutting-weevil": BEETLE,
    "mango-gall-midge": [_CONFIDOR, _KARATE], "mango-sooty-mould": [_CONFIDOR, _SULCOX],
    "mungbean-caterpillar": CATERPILLAR, "mungbean-leaf-curl": WHITEFLY_VIRUS,
    "okra-cercospora-leaf-spot": CERCOSPORA, "okra-downy-mildew": DOWNY, "okra-leaf-curl": WHITEFLY_VIRUS,
    "papaya-bacterial-spot": BACTERIAL, "papaya-leaf-curl": WHITEFLY_VIRUS, "papaya-mealybug": [_MOVENTO, _ACTARA],
    "papaya-mite": MITE, "papaya-mosaic": APHID_VIRUS,
    "potato-leaf-roll": APHID_VIRUS, "potato-mosaic-virus": APHID_VIRUS, "potato-soft-rot": BACTERIAL_WILT,
    "pumpkin-downy-mildew": DOWNY,
    "radish-black-leaf-spot": ALTERNARIA, "radish-downy-mildew": DOWNY,
    "rice-narrow-brown-spot": [_TILT, _NATIVO, _AMISTAR], "rice-tungro": [_CONFIDOR, ("rice-brown-planthopper", "Virtako 40 WG")],
    "ridgegourd-downy-mildew": DOWNY, "ridgegourd-leaf-eating-insect": BEETLE,
    "sesame-bacterial-leaf-spot": BACTERIAL, "sesame-caterpillar": CATERPILLAR, "sesame-leaf-curl": WHITEFLY_VIRUS,
    "snakegourd-anthracnose": ANTHRACNOSE, "snakegourd-yellow-mosaic": WHITEFLY_VIRUS,
    "tea-algal-leaf-spot": ALGAL, "tea-brown-blight": ANTHRACNOSE, "tea-gray-blight": ANTHRACNOSE,
    "tea-red-spider-mite": MITE,
    "tomato-bacterial-spot": BACTERIAL, "tomato-leaf-mold": [_SCORE, _MANCOZEB], "tomato-septoria-leaf-spot": LEAF_SPOT,
    "wheat-black-point": CEREAL_BLIGHT, "wheat-fusarium-foot-rot": [_BAVISTIN, _TILT], "wheat-leaf-blight": CEREAL_BLIGHT,
}
# guava-nutrient-deficiency and jackfruit-dried-leaf need care, not pesticide: no medicine on purpose.
NO_MEDICINE = {"guava-nutrient-deficiency", "jackfruit-dried-leaf"}

INSECT = {"bittergourd-jassid", "jackfruit-leaf-miner", "jackfruit-pest-damage", "lemon-pest-damage", "lemon-leaf-curl",
          "mango-cutting-weevil", "mango-gall-midge", "mungbean-caterpillar", "papaya-mealybug",
          "ridgegourd-leaf-eating-insect", "sesame-caterpillar", "tea-mosquito-bug"}
MITE = {"papaya-mite", "tea-red-spider-mite"}
BACTERIAL = {"brinjal-wilt", "cabbage-black-rot", "chilli-bacterial-spot", "cucumber-bacterial-wilt", "lemon-citrus-canker",
             "lemon-greening", "maize-bacterial-leaf-streak", "mango-bacterial-canker", "papaya-bacterial-spot",
             "potato-soft-rot", "sesame-bacterial-leaf-spot", "tomato-bacterial-spot", "guava-canker"}
VIRAL_WORDS = ("virus", "mosaic", "tungro", "leaf-roll", "leaf-curl", "mosaic-leaf-curl")
NUTRIENT = {"guava-nutrient-deficiency"}
PHYSIOLOGICAL = {"jackfruit-dried-leaf"}


def cause_of(c: str) -> str:
    if c.endswith("-healthy"):
        return "healthy"
    for group, name in ((INSECT, "insect"), (MITE, "mite"), (BACTERIAL, "bacterial"),
                        (NUTRIENT, "nutrient"), (PHYSIOLOGICAL, "physiological")):
        if c in group:
            return name
    if any(w in c for w in VIRAL_WORDS):
        return "viral"
    return "fungal"


def main():
    classes = sorted({r["target"] for r in csv.DictReader(open(SPLITS, encoding="utf-8"))})
    targets = {t["id"]: t for t in json.load(open(ROOT / "backend/data/disease_targets.json", encoding="utf-8"))["targets"]}
    db = {d["id"]: d for d in json.load(open(ROOT / "backend/data/crop_disease_dataset.json", encoding="utf-8"))["diseases"]}

    out, missing = {}, []
    for c in classes:
        crop = c.split("-")[0]
        crop_bn, crop_en = CROP_BN[crop]
        if c.endswith("-healthy"):
            name_bn, name_en, pathogen = f"সুস্থ {crop_bn} পাতা", f"Healthy {crop_en} leaf", ""
        elif c in EXTRA:
            name_bn, name_en, pathogen = EXTRA[c]
        elif c in targets:
            t = targets[c]
            name_bn, name_en = t["name_bn"], t["name_en"]
            pathogen = db.get(c, {}).get("pathogen", "")
        else:
            missing.append(c)
            continue
        db_id = c if c in db else DB_ALIAS.get(c) if DB_ALIAS.get(c) in db else None
        if db_id:
            pathogen = db[db_id].get("pathogen") or pathogen
        meds = []
        if not db_id and not c.endswith("-healthy") and c not in NO_MEDICINE:
            if c not in MEDICINES:
                missing.append(c)
                continue
            for src, brand in MEDICINES[c]:
                if not any(m["brand_name"] == brand for m in db.get(src, {}).get("commercial_medicines", [])):
                    raise SystemExit(f"{c}: brand {brand!r} not found in database entry {src!r}")
                meds.append({"from": src, "brand": brand})
        out[c] = {"crop": crop, "crop_bn": crop_bn, "crop_en": crop_en, "name_bn": name_bn, "name_en": name_en,
                  "pathogen": pathogen, "cause_type": cause_of(c), "db_id": db_id, "medicines": meds}
    if missing:
        raise SystemExit(f"no name for: {missing}")
    OUT.write_text(json.dumps({"note": "generated by tests/cv_eval/train/build_leaf_classes.py", "classes": out},
                              ensure_ascii=False, indent=1), encoding="utf-8")
    with_db = sum(1 for v in out.values() if v["db_id"])
    mapped = sum(1 for v in out.values() if v["medicines"])
    print(f"{len(out)} classes: {with_db} linked to a database entry, {mapped} with mapped medicines -> {OUT}")
    write_doc(out, db)


def write_doc(out, db):
    """docs/leaf_class_medicines.md: every mapped medicine, for the team to check against DAE/BARI advice."""
    lines = ["# Medicines for model diseases without their own database entry", "",
             "Generated by `tests/cv_eval/train/build_leaf_classes.py`. Each brand already exists in "
             "`backend/data/crop_disease_dataset.json`; brand, company and dose are copied from the entry named in "
             "brackets. Choices follow the active ingredient used against that kind of problem. "
             "Please check each row against DAE / BARI recommendations and correct `MEDICINES` in the script.", "",
             "| Disease | Medicines (active ingredient) |", "|---|---|"]
    for c, v in out.items():
        if not v["medicines"]:
            continue
        parts = []
        for m in v["medicines"]:
            med = next(x for x in db[m["from"]]["commercial_medicines"] if x["brand_name"] == m["brand"])
            parts.append(f"{m['brand']} ({med.get('generic_name')}) [{m['from']}]")
        lines.append(f"| {v['name_bn']} / {v['name_en']} | {'; '.join(parts)} |")
    (ROOT / "docs/leaf_class_medicines.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
