"""Which class folder of which downloaded dataset feeds which Onkur target.

Paths are relative to tests/cv_eval/data/<dataset>/raw. "<crop>-healthy" targets
are the healthy-leaf class of each crop. Classes with fewer than MIN_ORIGINALS
original photos are left out of training (too few to learn or to test honestly).
"""

MIN_ORIGINALS = 30

_P = "Potato Leaf Disease Dataset/Potato Leaf Disease Dataset-20260521T130709Z-3-001/Potato Leaf Disease Dataset"
_J = "Jute Leaf Disease Classification Dataset/Jute Leaf Disease Detection/Jute Leaf Disease Detection"
_M7 = "Leaf Image Dataset for Plant disease Classificatio/Resize plant_leaves dataset(1545)/resize plant_leaves dataset(1545)"
_L = "Lentil Plant Disease Image Dataset (4 Class)/Lentil Disease Dataset"

# (crop, target id, dataset, [folders]); a "*" folder segment means every split folder (Train/Validation/Test).
SOURCES = [
    ("rice", "rice-blast", "riceleafbd", ["rar/RiceLeafBD/Blast"]),
    ("rice", "rice-sheath-blight", "riceleafbd", ["rar/RiceLeafBD/Sheath_Blight"]),
    ("rice", "rice-tungro", "riceleafbd", ["rar/RiceLeafBD/Tungro"]),
    ("rice", "rice-narrow-brown-spot", "riceleafbd", ["rar/RiceLeafBD/Narrow_Brown_Spot"]),
    ("rice", "rice-healthy", "riceleafbd", ["rar/RiceLeafBD/Normal_Leaf"]),

    ("potato", "potato-late-blight", "potato_bari", [f"{_P}/Fungal Late Blight"]),
    ("potato", "potato-leaf-roll", "potato_bari", [f"{_P}/Viral Leaf Roll"]),
    ("potato", "potato-mosaic-virus", "potato_bari", [f"{_P}/Viral PVX", f"{_P}/Viral PVY"]),
    ("potato", "potato-soft-rot", "potato_bari", [f"{_P}/Bacterial Soft Rot"]),
    ("potato", "potato-healthy", "potato_bari", [f"{_P}/Healthy"]),

    ("mango", "mango-anthracnose", "mangoleafbd", ["MangoLeafBD Dataset/Anthracnose"]),
    ("mango", "mango-bacterial-canker", "mangoleafbd", ["MangoLeafBD Dataset/Bacterial Canker"]),
    ("mango", "mango-cutting-weevil", "mangoleafbd", ["MangoLeafBD Dataset/Cutting Weevil"]),
    ("mango", "mango-dieback", "mangoleafbd", ["MangoLeafBD Dataset/Die Back"]),
    ("mango", "mango-gall-midge", "mangoleafbd", ["MangoLeafBD Dataset/Gall Midge"]),
    ("mango", "mango-powdery-mildew", "mangoleafbd", ["MangoLeafBD Dataset/Powdery Mildew"]),
    ("mango", "mango-sooty-mould", "mangoleafbd", ["MangoLeafBD Dataset/Sooty Mould"]),
    ("mango", "mango-healthy", "mangoleafbd", ["MangoLeafBD Dataset/Healthy"]),

    ("jute", "jute-cercospora-leaf-spot", "jute_bd", [f"{_J}/Cercospora Leaf Spot"]),
    ("jute", "jute-golden-mosaic", "jute_bd", [f"{_J}/Golden Mosaic"]),
    ("jute", "jute-healthy", "jute_bd", [f"{_J}/Healthy Leaf"]),

    ("lentil", "lentil-ascochyta-blight", "lentil_bd", [f"{_L}/*/Ascochyta blight"]),
    ("lentil", "lentil-rust", "lentil_bd", [f"{_L}/*/Lentil Rust"]),
    ("lentil", "lentil-powdery-mildew", "lentil_bd", [f"{_L}/*/Powdery Mildew"]),
    ("lentil", "lentil-healthy", "lentil_bd", [f"{_L}/*/Normal"]),

    ("bittergourd", "bittergourd-downy-mildew", "multi7_bd", [f"{_M7}/Bitter gourd(303)/Downy Mildew(118)"]),
    ("bittergourd", "bittergourd-mosaic-leaf-curl", "multi7_bd", [f"{_M7}/Bitter gourd(303)/Leaf curl (Mosaic virus)(132)"]),
    ("bittergourd", "bittergourd-healthy", "multi7_bd", [f"{_M7}/Bitter gourd(303)/Healthy leaf(41)"]),
    ("bittergourd", "bittergourd-bunchy-top", "multi7_bd", [f"{_M7}/Bitter gourd(303)/bunchy top of bitter gourd(12)"]),

    ("brinjal", "brinjal-cercospora-leaf-spot", "multi7_bd", [f"{_M7}/Brinjal(298)/Cercospora Leaf Spot(110)"]),
    ("brinjal", "brinjal-early-blight", "multi7_bd", [f"{_M7}/Brinjal(298)/Early blight(81)"]),
    ("brinjal", "brinjal-leaf-curl", "multi7_bd", [f"{_M7}/Brinjal(298)/Leaf curl(58)"]),
    ("brinjal", "brinjal-healthy", "multi7_bd", [f"{_M7}/Brinjal(298)/Healthy leaf(49)"]),

    ("okra", "okra-cercospora-leaf-spot", "multi7_bd", [f"{_M7}/Ladies finger(252)/Cercospora Leaf Spot(41)"]),
    ("okra", "okra-leaf-curl", "multi7_bd", [f"{_M7}/Ladies finger(252)/Leaf curl(68)"]),
    ("okra", "okra-yellow-vein-mosaic", "multi7_bd", [f"{_M7}/Ladies finger(252)/Yellow Vein Mosaic Virus (YVMV)(97)"]),
    ("okra", "okra-healthy", "multi7_bd", [f"{_M7}/Ladies finger(252)/Healty leaf(46)"]),

    ("mungbean", "mungbean-leaf-curl", "multi7_bd", [f"{_M7}/Mung bean(135)/Leaf curll(50)"]),
    ("mungbean", "mungbean-caterpillar", "multi7_bd", [f"{_M7}/Mung bean(135)/caterpillars(Phaseolus vulgaris)(37)"]),
    ("mungbean", "mungbean-yellow-mosaic", "multi7_bd", [f"{_M7}/Mung bean(135)/Mungbean Yellow Mosaic Virus (MYMV)(12)"]),
    ("mungbean", "mungbean-healthy", "multi7_bd", [f"{_M7}/Mung bean(135)/Healty leaf(36)"]),

    ("sesame", "sesame-bacterial-leaf-spot", "multi7_bd", [f"{_M7}/Sesame(222)/Bacterial leaf spot (Pseudomonas sesami)(36)"]),
    ("sesame", "sesame-leaf-curl", "multi7_bd", [f"{_M7}/Sesame(222)/Leaf curl(38)"]),
    ("sesame", "sesame-caterpillar", "multi7_bd", [f"{_M7}/Sesame(222)/caterpillars(Phaseolus vulgaris)(65)"]),
    ("sesame", "sesame-yellow-mosaic", "multi7_bd", [f"{_M7}/Sesame(222)/Sesame yellow mosaic virus (SYMV)(27)"]),
    ("sesame", "sesame-healthy", "multi7_bd", [f"{_M7}/Sesame(222)/Healthy leaf(56)"]),

    # guava_ugv: only the RAW (original) folder is extracted; its Augmented copies are not used.
    ("guava", "guava-canker", "guava_ugv", ["Canker"]),
    ("guava", "guava-leaf-curl", "guava_ugv", ["Curling"]),
    ("guava", "guava-leaf-spot", "guava_ugv", ["Leaf Spot"]),
    ("guava", "guava-nutrient-deficiency", "guava_ugv", ["Nutritional Deficiency"]),
    ("guava", "guava-powdery-mildew", "guava_ugv", ["Powdery Mildew"]),
    ("guava", "guava-red-rust", "guava_ugv", ["Rust"]),
    ("guava", "guava-healthy", "guava_ugv", ["Healthy"]),
]
