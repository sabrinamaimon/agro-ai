"""Builds backend/data/disease_targets.json and docs/disease_targets.md.

The target list says, for every disease Onkur should recognise, which public
image dataset (and which class folder inside it) can teach and test the model.

status:
  image_data            class confirmed from the dataset's published description
  check_after_download  dataset likely has it; confirm the class folder after download
  vision_ai_only        no public images found yet: handled by the vision AI model
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DB = json.loads((ROOT / "backend/data/crop_disease_dataset.json").read_text())["diseases"]
BY_ID = {d["id"]: d for d in DB}

DATASETS = {
    "riceleafbd": ("RiceLeafBD (rice, Dhaka fields)", "https://data.mendeley.com/datasets/sjkptpgv79"),
    "potato_bari": ("Potato Leaf Disease Dataset (BARI Chattogram)", "https://data.mendeley.com/datasets/d5b3fzpw3g"),
    "plantdoc": ("PlantDoc (field photos)", "https://github.com/pratikkayal/PlantDoc-Dataset"),
    "plantvillage": ("PlantVillage (lab photos)", "https://github.com/spMohanty/PlantVillage-Dataset"),
    "mangoleafbd": ("MangoLeafBD", "https://data.mendeley.com/datasets/hxsnvwty3r"),
    "bananalsd": ("BananaLSD", "https://doaj.org/article/3a4786efac574ee2aadb0be11d903db1"),
    "citrus_bd": ("Sweet orange leaf dataset (Bangladesh)", "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11295629/"),
    "tea_bd": ("TeaLeafDiseaseBD (one 4.9 GB zip)", "https://data.mendeley.com/datasets/jcvxm4gh7d"),
    "wheat_bd": ("Disease Dataset of Wheat (Bangladesh)", "https://data.mendeley.com/datasets/5gc7hwydwg"),
    "maize_bd": ("Maize Leaf Image Dataset (Bangladesh)", "https://data.mendeley.com/datasets/sb4wwjs8bz"),
    "jute_bd": ("Jute Leaf Disease Classification Dataset", "https://data.mendeley.com/datasets/5294gb7b5p"),
    "lentil_bd": ("Lentil Plant Disease Image Dataset", "https://data.mendeley.com/datasets/7vb77bz2st"),
    "multi7_bd": ("Leaf Image Dataset, 7 crops (incl. mung bean)", "https://data.mendeley.com/datasets/hgshn2zg3t"),
    "betel_bd": ("Comprehensive Betel Leaf Disease Dataset", "https://data.mendeley.com/datasets/vpzkntzjty"),
    "betel_paan": ("Paan_Pata (betel, Sreemangal)", "https://data.mendeley.com/datasets/47d4txp3dx"),
    "guava_ugv": ("UGV Guava Leaves Disease Dataset", "https://data.mendeley.com/datasets/cc3rttngdr"),
    "guavaleafbd": ("GuavaLeafBD", "https://data.mendeley.com/datasets/gtmz34sjvc"),
    "veghealth14": ("VegHealth14 (14 vegetables, 53 classes)", "https://data.mendeley.com/datasets/c93cpkfb5p"),
    "bottlegourd_diu": ("Bottle Gourd Leaf Diseases (DIU)", "https://data.mendeley.com/datasets/4tdcmmmmtx"),
    "vegnet": ("VegNet (cauliflower)", "https://data.mendeley.com/datasets/t5sssfgn2v"),
}

I, C, V = "image_data", "check_after_download", "vision_ai_only"

def ex(did, status, *sources, note=""):
    """Disease already in crop_disease_dataset.json."""
    d = BY_ID[did]
    return dict(id=did, crop_en=d["crop_en"], crop_bn=d["crop_bn"], name_en=d["name_en"], name_bn=d["name_bn"],
                kind="pest" if d.get("category") == "Pest" else "disease", in_db=True, status=status,
                sources=[dict(dataset=s, cls=c) for s, c in sources], note=note)

def new(did, crop_en, crop_bn, name_en, name_bn, status, *sources, kind="disease", note=""):
    """Common in Bangladesh, has public images, not yet in the database (needs medicine data)."""
    return dict(id=did, crop_en=crop_en, crop_bn=crop_bn, name_en=name_en, name_bn=name_bn, kind=kind,
                in_db=False, status=status, sources=[dict(dataset=s, cls=c) for s, c in sources], note=note)

T = [
    # Rice
    ex("rice-blast", I, ("riceleafbd", "Blast")),
    ex("rice-sheath-blight", I, ("riceleafbd", "Sheath Blight")),
    new("rice-tungro", "Rice", "ধান", "Rice Tungro Virus", "ধানের টুংরো ভাইরাস রোগ", I, ("riceleafbd", "Tungro")),
    new("rice-narrow-brown-spot", "Rice", "ধান", "Rice Narrow Brown Leaf Spot (Cercospora janseana)",
        "ধানের সরু বাদামী দাগ রোগ", I, ("riceleafbd", "Narrow Brown Spot"),
        note="Not the same disease as Brown Spot (Bipolaris); keep them apart."),
    ex("rice-brown-spot", V, note="RiceLeafBD has Narrow Brown Spot only; look for a Brown Spot dataset."),
    ex("rice-bacterial-leaf-blight", V, note="Look for a Bacterial Leaf Blight dataset."),
    ex("rice-false-smut", V),
    ex("rice-brown-planthopper", V),
    # Potato
    ex("potato-late-blight", I, ("potato_bari", "Fungal Late Blight"), ("plantdoc", "Potato leaf late blight"),
       ("plantvillage", "Potato___Late_blight")),
    ex("potato-early-blight", I, ("plantdoc", "Potato leaf early blight"), ("plantvillage", "Potato___Early_blight")),
    new("potato-leaf-roll", "Potato", "আলু", "Potato Leaf Roll Virus (PLRV)", "আলুর পাতা মোড়ানো ভাইরাস রোগ", I,
        ("potato_bari", "Viral Leaf Roll")),
    new("potato-mosaic-virus", "Potato", "আলু", "Potato Mosaic Virus (PVX / PVY)", "আলুর মোজাইক ভাইরাস রোগ", I,
        ("potato_bari", "Viral PVX"), ("potato_bari", "Viral PVY"), note="PVX and PVY share one treatment."),
    new("potato-soft-rot", "Potato", "আলু", "Potato Bacterial Soft Rot (Pectobacterium)", "আলুর নরম পচা রোগ", I,
        ("potato_bari", "Bacterial Soft Rot")),
    ex("potato-bacterial-wilt", V),
    # Tomato
    ex("tomato-late-blight", I, ("plantdoc", "Tomato leaf late blight"), ("plantvillage", "Tomato___Late_blight")),
    ex("tomato-early-blight", I, ("plantdoc", "Tomato Early blight leaf"), ("plantvillage", "Tomato___Early_blight")),
    ex("tomato-leaf-curl", I, ("plantdoc", "Tomato leaf yellow virus"),
       ("plantvillage", "Tomato___Tomato_Yellow_Leaf_Curl_Virus")),
    new("tomato-septoria-leaf-spot", "Tomato", "টমেটো", "Tomato Septoria Leaf Spot", "টমেটোর সেপটোরিয়া পাতার দাগ রোগ", I,
        ("plantdoc", "Tomato Septoria leaf spot"), ("plantvillage", "Tomato___Septoria_leaf_spot")),
    new("tomato-bacterial-spot", "Tomato", "টমেটো", "Tomato Bacterial Spot", "টমেটোর ব্যাকটেরিয়াজনিত দাগ রোগ", I,
        ("plantdoc", "Tomato leaf bacterial spot"), ("plantvillage", "Tomato___Bacterial_spot")),
    new("tomato-mosaic-virus", "Tomato", "টমেটো", "Tomato Mosaic Virus", "টমেটোর মোজাইক ভাইরাস রোগ", I,
        ("plantdoc", "Tomato leaf mosaic virus"), ("plantvillage", "Tomato___Tomato_mosaic_virus")),
    new("tomato-leaf-mold", "Tomato", "টমেটো", "Tomato Leaf Mold", "টমেটোর পাতার ছাতা রোগ", I,
        ("plantdoc", "Tomato mold leaf"), ("plantvillage", "Tomato___Leaf_Mold")),
    ex("tomato-blossom-end-rot", V),
    # Chilli, brinjal, cucurbits, okra, cabbage (VegHealth14 and others: confirm class folders after download)
    ex("chilli-anthracnose-dieback", C, ("veghealth14", "chilli anthracnose?")),
    ex("chilli-leaf-curl-thrips", C, ("veghealth14", "chilli leaf curl?")),
    ex("chilli-powdery-mildew", C, ("veghealth14", "chilli powdery mildew?")),
    new("chilli-bacterial-spot", "Chilli", "মরিচ", "Chilli / Pepper Bacterial Leaf Spot", "মরিচের ব্যাকটেরিয়াজনিত পাতার দাগ", I,
        ("plantdoc", "Bell_pepper leaf spot"), ("plantvillage", "Pepper,_bell___Bacterial_spot")),
    ex("brinjal-phomopsis-blight", C, ("veghealth14", "eggplant phomopsis?")),
    ex("brinjal-shoot-and-fruit-borer", C, ("veghealth14", "eggplant shoot and fruit borer?")),
    ex("cucumber-downy-mildew", C, ("veghealth14", "cucumber downy mildew?")),
    ex("cucumber-powdery-mildew", C, ("veghealth14", "cucumber powdery mildew?")),
    ex("cucumber-fruit-fly", V),
    ex("bottlegourd-anthracnose", C, ("bottlegourd_diu", "anthracnose?"), ("veghealth14", "bottle gourd anthracnose?")),
    ex("bottlegourd-powdery-mildew", C, ("bottlegourd_diu", "powdery mildew?")),
    new("bottlegourd-downy-mildew", "Bottle Gourd", "লাউ", "Bottle Gourd Downy Mildew", "লাউয়ের ডাউনি মিলডিউ রোগ", I,
        ("bottlegourd_diu", "Downy Mildew")),
    ex("bottlegourd-red-pumpkin-beetle", C, ("bottlegourd_diu", "red pumpkin beetle?")),
    ex("bittergourd-fruit-fly", V),
    ex("okra-yellow-vein-mosaic", I, ("multi7_bd", "Ladies finger/Yellow Vein Mosaic Virus (YVMV)")),
    new("okra-cercospora-leaf-spot", "Okra (Ladyfinger)", "ঢ্যাঁড়শ", "Okra Cercospora Leaf Spot", "ঢ্যাঁড়শের সারকোস্পোরা পাতার দাগ রোগ", I,
        ("multi7_bd", "Ladies finger/Cercospora Leaf Spot")),
    new("okra-leaf-curl", "Okra (Ladyfinger)", "ঢ্যাঁড়শ", "Okra Leaf Curl Virus", "ঢ্যাঁড়শের পাতা কোঁকড়ানো রোগ", I,
        ("multi7_bd", "Ladies finger/Leaf curl")),
    new("bittergourd-downy-mildew", "Bitter Gourd", "করলা", "Bitter Gourd Downy Mildew", "করলার ডাউনি মিলডিউ রোগ", I,
        ("multi7_bd", "Bitter gourd/Downy Mildew")),
    new("bittergourd-mosaic-leaf-curl", "Bitter Gourd", "করলা", "Bitter Gourd Mosaic / Leaf Curl Virus", "করলার মোজাইক ও পাতা কোঁকড়ানো রোগ", I,
        ("multi7_bd", "Bitter gourd/Leaf curl (Mosaic virus)")),
    new("brinjal-cercospora-leaf-spot", "Brinjal / Eggplant", "বেগুন", "Brinjal Cercospora Leaf Spot", "বেগুনের সারকোস্পোরা পাতার দাগ রোগ", I,
        ("multi7_bd", "Brinjal/Cercospora Leaf Spot")),
    new("brinjal-early-blight", "Brinjal / Eggplant", "বেগুন", "Brinjal Early Blight (Alternaria)", "বেগুনের আগাম ধসা রোগ", I,
        ("multi7_bd", "Brinjal/Early blight")),
    new("brinjal-leaf-curl", "Brinjal / Eggplant", "বেগুন", "Brinjal Leaf Curl Virus", "বেগুনের পাতা কোঁকড়ানো রোগ", I,
        ("multi7_bd", "Brinjal/Leaf curl")),
    new("sesame-bacterial-leaf-spot", "Sesame (Til)", "তিল", "Sesame Bacterial Leaf Spot (Pseudomonas sesami)", "তিলের ব্যাকটেরিয়াজনিত পাতার দাগ", I,
        ("multi7_bd", "Sesame/Bacterial leaf spot")),
    new("sesame-leaf-curl", "Sesame (Til)", "তিল", "Sesame Leaf Curl", "তিলের পাতা কোঁকড়ানো রোগ", I, ("multi7_bd", "Sesame/Leaf curl")),
    new("sesame-caterpillar", "Sesame (Til)", "তিল", "Sesame Leaf-eating Caterpillar", "তিলের পাতা খেকো শুঁয়োপোকা", I,
        ("multi7_bd", "Sesame/caterpillars"), kind="pest"),
    new("mungbean-caterpillar", "Mung Bean", "মুগ", "Mung Bean Leaf-eating Caterpillar", "মুগের পাতা খেকো শুঁয়োপোকা", I,
        ("multi7_bd", "Mung bean/caterpillars"), kind="pest"),
    ex("okra-shoot-and-fruit-borer", V),
    ex("cabbage-black-rot", C, ("vegnet", "Black Rot?"), ("veghealth14", "cauliflower/cabbage black rot?")),
    ex("cabbage-diamondback-moth", C, ("veghealth14", "cabbage diamondback moth?")),
    # Mango
    ex("mango-anthracnose", I, ("mangoleafbd", "Anthracnose")),
    ex("mango-dieback", I, ("mangoleafbd", "Die Back")),
    ex("mango-powdery-mildew", I, ("mangoleafbd", "Powdery Mildew")),
    new("mango-bacterial-canker", "Mango", "আম", "Mango Bacterial Canker", "আমের ব্যাকটেরিয়াজনিত ক্যাংকার রোগ", I,
        ("mangoleafbd", "Bacterial Canker")),
    new("mango-sooty-mould", "Mango", "আম", "Mango Sooty Mould", "আমের শুটি মোল্ড বা কালো ছত্রাক", I, ("mangoleafbd", "Sooty Mould")),
    new("mango-gall-midge", "Mango", "আম", "Mango Leaf Gall Midge", "আমের পাতার গল মাছি", I, ("mangoleafbd", "Gall Midge"), kind="pest"),
    new("mango-cutting-weevil", "Mango", "আম", "Mango Leaf Cutting Weevil", "আমের পাতা কাটা উইভিল পোকা", I,
        ("mangoleafbd", "Cutting Weevil"), kind="pest"),
    # Banana
    ex("banana-sigatoka", C, ("bananalsd", "Sigatoka"),
       note="Banana Leaf Disease Dataset of Bangladesh (wzshm7ky49) is unavailable on Mendeley (HTTP 451, 11 Dec 2026)."),
    ex("banana-panama-wilt", V, note="Only the unavailable Bangladesh banana dataset had Panama images."),
    new("banana-cordana-leaf-spot", "Banana", "কলা", "Banana Cordana Leaf Spot", "কলার কর্ডানা পাতার দাগ রোগ", C,
        ("bananalsd", "Cordana")),
    # Citrus
    ex("lemon-citrus-canker", I, ("citrus_bd", "Citrus canker")),
    ex("citrus-greening-hlb", I, ("citrus_bd", "Citrus greening")),
    # Cereals
    ex("wheat-blast", I, ("wheat_bd", "Wheat Blast"), note="The dataset has 4 more wheat classes: check them after download."),
    ex("maize-maydis-leaf-blight", I, ("maize_bd", "Southern Corn Leaf Blight")),
    new("maize-northern-leaf-blight", "Maize (Corn)", "ভুট্টা", "Maize Northern Leaf Blight (Turcicum)", "ভুট্টার টারসিকাম পাতা ঝলসানো রোগ", I,
        ("maize_bd", "Northern Corn Leaf Blight"), ("plantdoc", "Corn leaf blight"),
        ("plantvillage", "Corn_(maize)___Northern_Leaf_Blight")),
    new("maize-common-rust", "Maize (Corn)", "ভুট্টা", "Maize Common Rust", "ভুট্টার মরিচা রোগ", I,
        ("plantdoc", "Corn rust leaf"), ("plantvillage", "Corn_(maize)___Common_rust_"), ("maize_bd", "rust?")),
    new("maize-gray-leaf-spot", "Maize (Corn)", "ভুট্টা", "Maize Gray Leaf Spot", "ভুট্টার ধূসর পাতার দাগ রোগ", I,
        ("plantdoc", "Corn Gray leaf spot"), ("plantvillage", "Corn_(maize)___Cercospora_leaf_spot Gray_leaf_spot")),
    ex("maize-fall-armyworm", V),
    # Tea
    ex("tea-red-rust", I, ("tea_bd", "Red Rust")),
    ex("tea-mosquito-bug", I, ("tea_bd", "Helopelties")),
    new("tea-brown-blight", "Tea", "চা", "Tea Brown Blight", "চায়ের বাদামী ঝলসানো রোগ", I, ("tea_bd", "Brown Blight")),
    new("tea-gray-blight", "Tea", "চা", "Tea Gray Blight", "চায়ের ধূসর ঝলসানো রোগ", I, ("tea_bd", "Gray Blight")),
    new("tea-algal-leaf-spot", "Tea", "চা", "Tea Algal Leaf Spot", "চায়ের শৈবালজনিত পাতার দাগ", I, ("tea_bd", "Algal leaf spot")),
    new("tea-red-spider-mite", "Tea", "চা", "Tea Red Spider Mite", "চায়ের লাল মাকড়", I, ("tea_bd", "Red Spider"), kind="pest"),
    # Jute
    new("jute-cercospora-leaf-spot", "Jute", "পাট", "Jute Cercospora Leaf Spot", "পাটের সারকোস্পোরা পাতার দাগ রোগ", I,
        ("jute_bd", "Cercospora leaf spot")),
    new("jute-golden-mosaic", "Jute", "পাট", "Jute Golden Mosaic Virus", "পাটের সোনালি মোজাইক ভাইরাস রোগ", I,
        ("jute_bd", "Golden mosaic")),
    ex("jute-stem-rot", V),
    ex("jute-yellow-mite", V),
    # Pulses
    # lentil_bd: the labelled photos are augmented copies; families are grouped before splitting.
    new("lentil-rust", "Lentil (Masur)", "মসুর", "Lentil Rust", "মসুরের মরিচা রোগ", I, ("lentil_bd", "Lentil Rust")),
    new("lentil-ascochyta-blight", "Lentil (Masur)", "মসুর", "Lentil Ascochyta Blight", "মসুরের এসকোকাইটা ব্লাইট রোগ", I,
        ("lentil_bd", "Ascochyta Blight")),
    new("lentil-powdery-mildew", "Lentil (Masur)", "মসুর", "Lentil Powdery Mildew", "মসুরের পাউডারি মিলডিউ রোগ", I,
        ("lentil_bd", "Powdery Mildew")),
    ex("lentil-stemphylium-blight", V),
    ex("mungbean-yellow-mosaic", V, note="multi7_bd has only 12 original photos: too few to train or test."),
    new("mungbean-leaf-curl", "Mung Bean", "মুগ", "Mung Bean Leaf Curl", "মুগের পাতা কোঁকড়ানো রোগ", I, ("multi7_bd", "Mung bean/Leaf curll")),
    # Betel leaf
    ex("betelleaf-foot-and-leaf-rot", I, ("betel_bd", "Leaf Rot")),
    new("betelleaf-leaf-spot", "Betel Leaf", "পান", "Betel Leaf Spot", "পানের পাতার দাগ রোগ", I, ("betel_bd", "Leaf Spot")),
    new("betelleaf-anthracnose", "Betel Leaf", "পান", "Betel Leaf Anthracnose", "পানের এ্যানথ্রাকনোজ রোগ", I, ("betel_paan", "Anthracnose")),
    # Guava
    new("guava-red-rust", "Guava", "পেয়ারা", "Guava Red Rust (algal)", "পেয়ারার লাল মরিচা রোগ", I,
        ("guava_ugv", "Rust"), ("guavaleafbd", "Red Rust")),
    new("guava-canker", "Guava", "পেয়ারা", "Guava Canker", "পেয়ারার ক্যাংকার রোগ", I, ("guava_ugv", "Canker")),
    new("guava-leaf-spot", "Guava", "পেয়ারা", "Guava Leaf Spot", "পেয়ারার পাতার দাগ রোগ", I, ("guava_ugv", "Leaf Spot")),
    new("guava-leaf-curl", "Guava", "পেয়ারা", "Guava Leaf Curling", "পেয়ারার পাতা কোঁকড়ানো", I, ("guava_ugv", "Curling")),
    new("guava-nutrient-deficiency", "Guava", "পেয়ারা", "Guava Nutrient Deficiency", "পেয়ারার পুষ্টির অভাবজনিত সমস্যা", I,
        ("guava_ugv", "Nutritional Deficiency"), kind="physiological"),
    ex("guava-wilt", V),
]

# Everything else in the database has no public images yet.
listed = {t["id"] for t in T}
for d in DB:
    if d["id"] not in listed:
        T.append(ex(d["id"], V))

out = {"version": "0.1", "note": __doc__.strip(), "datasets": {k: {"name": n, "url": u} for k, (n, u) in DATASETS.items()},
       "targets": T}
(ROOT / "backend/data/disease_targets.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")

# Markdown summary
cnt = lambda st: sum(t["status"] == st for t in T)
lines = ["# Onkur disease targets", "",
         "Generated by `tests/cv_eval/build_disease_targets.py` from `backend/data/disease_targets.json`.", "",
         f"- With confirmed public images: **{cnt(I)}**",
         f"- Likely in a dataset, confirm after download: **{cnt(C)}**",
         f"- No public images yet (vision AI only): **{cnt(V)}**",
         f"- New diseases not yet in the medicine database: **{sum(not t['in_db'] for t in T)}**", "",
         "| Crop | Disease | Kind | In DB | Status | Image source (class folder) |", "|---|---|---|---|---|---|"]
order = {I: 0, C: 1, V: 2}
for t in sorted(T, key=lambda t: (order[t["status"]], t["crop_en"], t["name_en"])):
    src = "; ".join(f"{s['dataset']}: {s['cls']}" for s in t["sources"]) or "-"
    lines.append(f"| {t['crop_en']} | {t['name_en']} | {t['kind']} | {'yes' if t['in_db'] else 'new'} | {t['status']} | {src} |")
lines += ["", "## Datasets", ""] + [f"- `{k}`: [{n}]({u})" for k, (n, u) in DATASETS.items()]
(ROOT / "docs/disease_targets.md").write_text("\n".join(lines) + "\n")
print(f"targets {len(T)} | image_data {cnt(I)} | check {cnt(C)} | vision_only {cnt(V)} | new {sum(not t['in_db'] for t in T)}")
