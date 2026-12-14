import math
import re
import json
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional
from backend.config import DATA_DIR

logger = logging.getLogger(__name__)

PRIMARY_PATHOLOGY_FILE = DATA_DIR / "crop_disease_dataset.json"
BACKUP_PATHOLOGY_FILE = DATA_DIR / "crop_pathology_db.json"

# In-memory cache
_CACHED_DB: Optional[List[Dict[str, Any]]] = None
_CACHED_MTIME: float = 0.0

BANGLISH_CROP_MAP = {
    "dhan": "ধান", "dhaan": "ধান", "rice": "ধান", "paddy": "ধান",
    "alu": "আলু", "potato": "আলু",
    "tomato": "টমেটো", "tamatar": "টমেটো",
    "begun": "বেগুন", "brinjal": "বেগুন", "eggplant": "বেগুন", "baigun": "বেগুন",
    "morich": "মরিচ", "chilli": "মরিচ", "chili": "মরিচ", "marich": "মরিচ",
    "am": "আম", "aam": "আম", "mango": "আম",
    "kola": "কলা", "banana": "কলা",
    "gom": "গম", "wheat": "গম",
    "bhutta": "ভুট্টা", "vutta": "ভুট্টা", "maize": "ভুট্টা", "corn": "ভুট্টা",
    "shorisha": "সরিষা", "sorisha": "সরিষা", "mustard": "সরিষা",
    "pat": "পাট", "paat": "পাট", "jute": "পাট",
    "piaj": "পেঁয়াজ", "peyaj": "পেঁয়াজ", "peyaz": "পেঁয়াজ", "onion": "পেঁয়াজ",
    "shosa": "শসা", "shosha": "শসা", "cucumber": "শসা",
    "lau": "লাউ", "lao": "লাউ", "bottlegourd": "লাউ", "kaddu": "লাউ",
    "korola": "করলা", "uchhe": "করলা", "bittergourd": "করলা",
    "shim": "শিম", "seem": "শিম", "bean": "শিম",
    "dherosh": "ঢ্যাঁড়শ", "dheros": "ঢ্যাঁড়শ", "okra": "ঢ্যাঁড়শ", "bhendi": "ঢ্যাঁড়শ",
    "potol": "পটল", "pointedgourd": "পটল",
    "kophi": "ফুলকপি ও বাঁধাকপি", "kopi": "ফুলকপি ও বাঁধাকপি", "cabbage": "বাঁধাকপি", "fulkopi": "ফুলকপি ও বাঁধাকপি", "badhakopi": "বাঁধাকপি",
    "pepe": "পেঁপে", "pepey": "পেঁপে", "papaya": "পেঁপে",
    "peyara": "পেয়ারা", "guava": "পেয়ারা",
    "lebu": "লেবু", "lemon": "লেবু", "lime": "লেবু",
    "pan": "পান", "paan": "পান", "betelleaf": "পান",
    "tormuj": "তরমুজ", "tormuz": "তরমুজ", "watermelon": "তরমুজ",
    "mosur": "মসুর", "lentil": "মসুর", "masur": "মসুর",
    "mug": "মুগ", "mung": "মুগ",
    "chinabadam": "চীনাবাদাম", "badam": "চীনাবাদাম", "groundnut": "চীনাবাদাম", "peanut": "চীনাবাদাম",
    "cha": "চা", "tea": "চা",
    "ada": "আদা", "ginger": "আদা",
    "holud": "হলুদ", "turmeric": "হলুদ",
    "roshun": "রসুন", "roshon": "রসুন", "garlic": "রসুন",
    "dragon": "ড্রাগন ফল", "dragonfruit": "ড্রাগন ফল",
    "dalim": "ডালিম", "bedana": "ডালিম", "anar": "ডালিম", "pomegranate": "ডালিম",
    "boroi": "কুল/বরই", "kul": "কুল/বরই", "jujube": "কুল/বরই",
    "lichu": "লিচু", "litchi": "লিচু",
    "narikel": "নারিকেল", "narkel": "নারিকেল", "coconut": "নারিকেল",
    "anaros": "আনারস", "anaras": "আনারস", "pineapple": "আনারস",
    "suryomukhi": "সূর্যমুখী", "surjomukhi": "সূর্যমুখী", "sunflower": "সূর্যমুখী",
    "chola": "ছোলা", "chickpea": "ছোলা",
    "til": "তিল", "sesame": "তিল",
    "khesari": "খেসারি", "grasspea": "খেসারি",
    "mashkalai": "মাষকলাই", "blackgram": "মাষকলাই",
    "malta": "মাল্টা ও কমলা", "komla": "মাল্টা ও কমলা", "orange": "মাল্টা ও কমলা", "citrus": "লেবু",
    "amra": "আমড়া", "hogplum": "আমড়া",
    "angur": "আঙুর", "grape": "আঙুর",
    "jolpai": "জলপাই", "olive": "জলপাই"
}

def load_pathology_db() -> List[Dict[str, Any]]:
    """Loads and caches the 70+ authentic Bangladesh crop diseases dataset."""
    global _CACHED_DB, _CACHED_MTIME
    target = PRIMARY_PATHOLOGY_FILE if PRIMARY_PATHOLOGY_FILE.exists() else BACKUP_PATHOLOGY_FILE
    if not target.exists():
        return []

    try:
        mtime = target.stat().st_mtime
        if _CACHED_DB is not None and mtime == _CACHED_MTIME:
            return _CACHED_DB

        with open(target, "r", encoding="utf-8") as f:
            data = json.load(f)
            diseases = data.get("diseases", [])
            _CACHED_DB = diseases
            _CACHED_MTIME = mtime
            return diseases
    except Exception as e:
        logger.error(f"Error reading crop disease database from {target}: {e}")
        return _CACHED_DB or []

def stem_banglish(word: str) -> str:
    """Stems common Bengali/Banglish grammatical suffixes."""
    word = word.lower().strip()
    for suffix in ["gulo", "gula", "guli", "der", "er", "ur", "te", "ye", "e", "r"]:
        if word.endswith(suffix) and len(word) - len(suffix) >= 2:
            base = word[:-len(suffix)]
            if base in BANGLISH_CROP_MAP:
                return base
    return word

def match_pathologies(
    query_or_crop: str, 
    plant_part: Optional[str] = None, 
    max_results: int = 4,
    visual_traits: Optional[str] = None
) -> List[Dict[str, Any]]:
    """
    Intelligently retrieves authentic registered diseases matching a crop or user query.
    Handles Bangla script, English names, phonetic Banglish with grammatical suffixes,
    and visual lesion traits (e.g. powdery, scarring, sunken rot).
    """
    diseases = load_pathology_db()
    if not diseases:
        return []

    q_clean = query_or_crop.lower().strip()
    matched_crop_bn = None
    
    # 1. Match from words or stemmed Banglish
    words = re.findall(r"\b[a-zA-Z]+\b", q_clean)
    for word in words:
        if word in BANGLISH_CROP_MAP:
            matched_crop_bn = BANGLISH_CROP_MAP[word]
            break
        stemmed = stem_banglish(word)
        if stemmed in BANGLISH_CROP_MAP:
            matched_crop_bn = BANGLISH_CROP_MAP[stemmed]
            break
            
    # 2. Check Bengali substring in query
    if not matched_crop_bn:
        for d in diseases:
            c_bn = d.get("crop_bn", "")
            if c_bn:
                bn_stem = c_bn.replace("ের", "").replace("র", "").strip()
                if bn_stem and (bn_stem in query_or_crop or c_bn in query_or_crop):
                    matched_crop_bn = c_bn
                    break

    # 3. If crop matched, filter and score its diseases
    results = []
    if matched_crop_bn:
        crop_diseases = [
            d for d in diseases 
            if matched_crop_bn in d.get("crop_bn", "") or d.get("crop_bn", "") in matched_crop_bn
        ]
        
        scored = []
        for d in crop_diseases:
            score = 1
            # Prefer matching plant organ
            if plant_part and plant_part in d.get("plant_parts", []):
                score += 10
            
            n_en = d.get("name_en", "").lower()
            n_bn = d.get("name_bn", "").lower()
            symptom_bn = d.get("symptoms_bn", "").lower()
            symptom_en = d.get("symptoms_en", "").lower()
            d_id = d.get("id", "").lower()
            
            for w in words:
                if len(w) > 2 and (w in n_en or w in d_id):
                    score += 6
            for bn_w in query_or_crop.split():
                if len(bn_w) > 2 and (bn_w in n_bn or bn_w in symptom_bn):
                    score += 3
                    
            if visual_traits:
                vt_lower = visual_traits.lower()
                if ("powdery" in vt_lower or "ash" in vt_lower) and ("powdery" in d_id or "mildew" in d_id or "powdery" in n_en):
                    score += 20
                if "scarring" in vt_lower and ("scarring" in n_en or "scarring" in symptom_en or "ক্ষত" in symptom_bn):
                    score += 18
                if "sunken" in vt_lower and ("anthracnose" in d_id or "blight" in d_id or "ডেবে" in symptom_bn):
                    score += 10
                if ("mosaic" in vt_lower or "curl" in vt_lower) and ("virus" in d_id or "curl" in d_id or "mosaic" in d_id):
                    score += 15

            scored.append((score, d))
            
        scored.sort(key=lambda x: x[0], reverse=True)
        results = [s[1] for s in scored]
    else:
        # Match disease name keywords directly across all crops
        scored = []
        for d in diseases:
            score = 0
            n_bn = d.get("name_bn", "").lower()
            n_en = d.get("name_en", "").lower()
            symptom_bn = d.get("symptoms_bn", "").lower()
            symptom_en = d.get("symptoms_en", "").lower()
            p_id = d.get("id", "").lower()
            
            # Organ compatibility
            if plant_part and plant_part != "auto":
                if plant_part in d.get("plant_parts", []):
                    score += 8
                else:
                    score -= 8  # Penalize non-matching organs when organ is specified
                    
            if visual_traits:
                vt_lower = visual_traits.lower()
                if ("powdery" in vt_lower or "ash" in vt_lower) and ("powdery" in p_id or "mildew" in p_id or "powdery" in n_en):
                    score += 25
                if "scarring" in vt_lower and ("scarring" in n_en or "scarring" in symptom_en or "ক্ষত" in symptom_bn):
                    score += 20
                if "sunken" in vt_lower and ("anthracnose" in p_id or "blight" in p_id or "ডেবে" in symptom_bn):
                    score += 10
                if ("mosaic" in vt_lower or "curl" in vt_lower) and ("virus" in p_id or "curl" in p_id or "mosaic" in p_id):
                    score += 15

            if any(term in q_clean for term in [p_id, n_en.split()[0].lower()]):
                score += 15
                
            if score > 0:
                scored.append((score, d))
                
        scored.sort(key=lambda x: x[0], reverse=True)
        results = [s[1] for s in scored]

    # If no results matched, return fallback diseases
    return results[:max_results] if results else diseases[:max_results]

def format_ground_truth_for_prompt(candidates: List[Dict[str, Any]]) -> str:
    """Formats candidate diseases into a compact, authoritative ground truth block for LLM prompts."""
    entries = []
    for c in candidates:
        med_lines = []
        from backend.services.medicine_prices import with_live_prices
        for m in with_live_prices(c.get("commercial_medicines", [])):
            med_lines.append(
                f"  - Brand: {m.get('brand_name')} | Generic: {m.get('generic_name')} | Company: {m.get('company')} | Dosage (BN): {m.get('dosage_bn')} | Retail Pack Price: {m.get('approx_price_bdt')} ৳ ({m.get('pack_size', '')}){' live' if m.get('price_is_live') else ' estimate'}"
            )
        meds_str = "\n".join(med_lines)
        entry = (
            f"• Disease ID: {c.get('id')}\n"
            f"  Name (Bengali): {c.get('name_bn')}\n"
            f"  Name (English): {c.get('name_en')}\n"
            f"  Crop: {c.get('crop_bn')} ({c.get('crop_en')})\n"
            f"  Pathogen: {c.get('pathogen')}\n"
            f"  Target Organs: {', '.join(c.get('plant_parts', []))}\n"
            f"  Symptoms (DAE): {c.get('symptoms_bn')}\n"
            f"  Approved Commercial Medicines in Bangladesh:\n{meds_str}\n"
            f"  Organic / Cultural Remedy: {c.get('organic_remedy_bn')}\n"
            f"  Safe Pre-Harvest Interval (PHI): {c.get('phi_days')} days\n"
            f"  Weather Spray Advice: {c.get('spray_advice_bn')}"
        )
        entries.append(entry)
    return "\n\n".join(entries)


# --------------------------------------------------------------------------- symptom ranking
# Visible-symptom tags read from each disease's English symptom text. Phrases describing a
# yellow halo are folded into HALO first so "yellow halos" is not read as general chlorosis.
_HALO_PHRASES = re.compile(r"yellow\w*\s+(?:chlorotic\s+)?(?:halos?|outer ring)|feeding halos?|yellow mites?")
SYMPTOM_TAGS = {
    "white":     (1.0, re.compile(r"powder|talcum|white fungal (?:colonies|growth|bloom|coating)")),
    "yellow":    (1.0, re.compile(r"yellow|chlorosis|chlorotic|vein clearing|mosaic|mottl")),
    "halo":      (1.0, re.compile(r"halo|outer ring")),
    "target":    (1.0, re.compile(r"concentric|target")),
    "large":     (1.0, re.compile(r"water-soaked|greasy|rapidly enlarging|rapidly expanding|coalesc|blighted patches")),
    "elongated": (1.0, re.compile(r"elongated|spindle|streak|stripe|parallel to leaf veins|diamond|rectangular|linear")),
    "purple":    (1.0, re.compile(r"purpl|violet|reddish")),
    "rust":      (1.0, re.compile(r"rust|orange|pustule")),
    "spots":     (0.5, re.compile(r"\bspots?\b|sesame|circular|oval|pin-head")),
    "gray":      (0.5, re.compile(r"\bgr[ae]y")),
    "dark":      (0.5, re.compile(r"black|\bdark\b")),
    "edge":      (0.5, re.compile(r"leaf margins?|leaf tips?|top margins")),
    "nonvisual": (0.5, re.compile(r"curl|cupping|pucker|stunt|wilt|ragged|frass|\bholes?\b|larva|caterpillar|"
                                  r"beetle|aphid|maggot|\bbore|hopper|skeleton|windowpane|nymph")),
}


def symptom_tags(disease: Dict[str, Any]) -> Dict[str, float]:
    """Tag -> weight for the visible symptoms the dataset describes for this disease."""
    text = (disease.get("symptoms_en") or "").lower()
    halo_text = " ".join(_HALO_PHRASES.findall(text))
    rest = _HALO_PHRASES.sub(" ", text)
    tags = {}
    for tag, (weight, rx) in SYMPTOM_TAGS.items():
        if rx.search(halo_text if tag == "halo" else rest) or (tag == "halo" and rx.search(rest)):
            tags[tag] = weight
    return tags


def _clip01(x: float) -> float:
    return float(min(1.0, max(0.0, x)))


def symptom_evidence(f: Dict[str, Any]) -> Dict[str, float]:
    """How strongly the measured lesion features (vision_engine.lesion_features) show each tag, 0..1."""
    spotty = _clip01((1.0 - f.get("largest_share", 0.0)) / 0.7) if f.get("n_spots", 0) >= 3 else 0.0
    halo = _clip01(f.get("halo", 0.0) * 4.0)
    return {
        "white": _clip01(f.get("white", 0.0) / 0.3),
        "yellow": _clip01(f.get("yellow", 0.0) / 0.4),
        "halo": halo,
        "target": 0.7 * spotty + 0.3 * halo,
        "large": _clip01((f.get("largest_share", 0.0) - 0.3) / 0.5),
        "elongated": _clip01(f.get("elongated", 0.0) / 0.6),
        "purple": _clip01(f.get("purple", 0.0) / 0.2),
        "rust": _clip01(f.get("rust", 0.0) / 0.2),
        "spots": spotty,
        "gray": _clip01(f.get("gray", 0.0) / 0.3),
        "dark": _clip01((f.get("dark", 0.0) + f.get("brown", 0.0)) / 0.4),
        "edge": _clip01(f.get("edge_bias", 0.0) - 1.0),
        "nonvisual": 0.3,      # insects, curling, wilting: colour features cannot confirm or rule out
    }


def rank_candidates(
    candidates: List[Dict[str, Any]],
    features: Optional[Dict[str, Any]],
    plant_part: Optional[str] = None,
    top_k: int = 3,
) -> List[Dict[str, Any]]:
    """
    Orders a crop's candidate diseases by how well the measured lesions match each one's
    described symptoms. Returns [{"disease": d, "score": s, "confidence": c}], best first;
    confidence is a softmax share over the candidates, so it is relative, not a probability
    of being right. Diseases of the inspected organ are preferred.
    """
    if not candidates:
        return []
    if plant_part and plant_part != "auto":
        on_organ = [d for d in candidates if plant_part in d.get("plant_parts", [])]
        candidates = on_organ or candidates
    if not features:     # nothing measured: keep the search order, no preference
        share = round(1.0 / len(candidates), 2)
        return [{"disease": d, "score": 0.0, "confidence": share} for d in candidates[:top_k]]
    ev = symptom_evidence(features)
    scored = []
    for order, d in enumerate(candidates):
        tags = symptom_tags(d)
        total = sum(tags.values())
        score = sum(w * ev[t] for t, w in tags.items()) / total if total else 0.3
        scored.append((score, -order, d))       # ties keep the dataset/search order
    scored.sort(key=lambda s: (s[0], s[1]), reverse=True)

    # Mild temperature: colour rules alone are right ~60% of the time on real photos, so
    # the shares should not look more certain than that
    exps = [math.exp(3.0 * s[0]) for s in scored]
    z = sum(exps)
    return [{"disease": d, "score": round(s, 3), "confidence": round(e / z, 2)}
            for (s, _, d), e in list(zip(scored, exps))[:top_k]]


# --------------------------------------------------------------------------- not-in-database advice
# For a disease the AI recognises but our verified dataset does not list. Only medicines that
# are already in the dataset are reused (looked up by disease id + brand, so price / dosage stay
# the dataset's), and only broad, class-level ones; insects, nutrient and physiological problems
# get no chemical at all because the right product depends on the exact cause.
CAUSE_TYPES = ("fungal", "bacterial", "viral", "insect", "mite", "nutrient", "physiological", "healthy", "unknown")

_GENERIC_MEDICINES = {
    "fungal":    [("potato-late-blight", "Indofil M-45"), ("potato-early-blight", "Score 250 EC")],
    "powdery":   [("cucumber-powdery-mildew", "Kumulus 80 DF")],
    "bacterial": [("potato-bacterial-wilt", "Champion 77 WP"), ("lemon-citrus-canker", "Sulcox 50 WP")],
    "viral":     [("tomato-leaf-curl", "Confidor 70 WG / Imidagold")],     # controls the whitefly/aphid vector
    "mite":      [("jute-yellow-mite", "Omite 57 EC")],
}

_GENERIC_CARE = {
    "fungal": (
        "আক্রান্ত পাতা ও ফল তুলে মাটিতে পুঁতে বা পুড়িয়ে ফেলুন। গাছের ওপর দিয়ে সেচ দেবেন না, গোড়ায় দিন। গাছের মাঝে ফাঁকা রেখে বাতাস চলাচল বাড়ান। ট্রাইকোডার্মা জৈব ছত্রাকনাশক মাটিতে ব্যবহার করুন এবং পরের মৌসুমে একই জমিতে একই ফসল না করে শস্য পর্যায় মেনে চলুন।",
        "Remove and bury or burn infected leaves and fruits. Water at the base, not over the plant. Space plants for air flow. Apply Trichoderma bio-fungicide to the soil and rotate crops next season.",
    ),
    "bacterial": (
        "আক্রান্ত গাছ বা অংশ তুলে জমি থেকে দূরে নষ্ট করুন। গাছ ভেজা অবস্থায় জমিতে কাজ করবেন না। কাটার যন্ত্র ব্লিচিং পাউডার মেশানো পানিতে ধুয়ে নিন। জমিতে পানি জমতে দেবেন না এবং শস্য পর্যায় মেনে চলুন।",
        "Remove infected plants or parts and destroy them away from the field. Do not work among wet plants. Disinfect cutting tools with bleaching-powder water. Avoid waterlogging and rotate crops.",
    ),
    "viral": (
        "ভাইরাসের কোনো ওষুধ নেই। আক্রান্ত গাছ দ্রুত তুলে নষ্ট করুন যাতে অন্য গাছে না ছড়ায়। সাদামাছি ও জাবপোকা ভাইরাস ছড়ায় — জমিতে হলুদ আঠালো ফাঁদ দিন এবং আগাছা পরিষ্কার রাখুন। পরের বার রোগ-সহনশীল জাতের সুস্থ চারা লাগান।",
        "There is no cure for a virus. Pull out and destroy infected plants quickly so it does not spread. Whiteflies and aphids carry viruses: put up yellow sticky traps and keep weeds down. Next time plant healthy seedlings of a tolerant variety.",
    ),
    "insect": (
        "পোকা ও ডিমের গাদা হাতে সংগ্রহ করে নষ্ট করুন। প্রতি লিটার পানিতে ৫ মিলি নিম তেল ও সামান্য সাবান মিশিয়ে বিকেলে স্প্রে করুন। আলোক ফাঁদ বা ফেরোমন ফাঁদ ব্যবহার করুন। পোকা চিনে সঠিক কীটনাশকের জন্য উপসহকারী কৃষি কর্মকর্তাকে দেখান।",
        "Hand-pick and destroy insects and egg masses. Spray 5 ml neem oil per litre of water with a little soap in the afternoon. Use light or pheromone traps. Show the pest to your local agriculture officer for the right insecticide.",
    ),
    "mite": (
        "পাতার নিচে জোরে পানি স্প্রে করে মাকড় ধুয়ে ফেলুন। প্রতি লিটার পানিতে ৫ মিলি নিম তেল স্প্রে করুন। বেশি আক্রান্ত ডগা কেটে নষ্ট করুন।",
        "Wash mites off the leaf undersides with a strong water spray. Spray 5 ml neem oil per litre of water. Cut and destroy badly affected shoot tips.",
    ),
    "nutrient": (
        "এটি পুষ্টির অভাবজনিত সমস্যা হতে পারে, কীটনাশক লাগবে না। উপজেলা কৃষি অফিসে মাটি পরীক্ষা করিয়ে সুষম সার দিন এবং জৈব সার (পচা গোবর বা কম্পোস্ট) ব্যবহার করুন।",
        "This may be a nutrient deficiency; no pesticide is needed. Get the soil tested at the Upazila agriculture office, apply balanced fertiliser and add organic manure or compost.",
    ),
    "physiological": (
        "এটি আবহাওয়া, সেচ বা যত্নজনিত সমস্যা হতে পারে, কীটনাশক লাগবে না। নিয়মিত ও পরিমিত সেচ দিন, অতিরিক্ত রোদ বা পানি জমা থেকে গাছ রক্ষা করুন।",
        "This may be caused by weather, watering or handling; no pesticide is needed. Water regularly and moderately and protect plants from scorching sun and waterlogging.",
    ),
    "unknown": (
        "রোগটি নিশ্চিতভাবে চেনা যায়নি, তাই অনুমানে কোনো ওষুধ দেবেন না। আক্রান্ত অংশ আলাদা করে তুলে ফেলুন এবং গাছের ছবি বা নমুনা নিয়ে উপসহকারী কৃষি কর্মকর্তার সাথে যোগাযোগ করুন।",
        "The problem could not be identified with confidence, so do not spray anything on a guess. Remove the affected parts and show the plant or a sample to your local agriculture officer.",
    ),
}

_GENERIC_SPRAY = (
    "বৃষ্টির পূর্বাভাস থাকলে স্প্রে করবেন না; বাতাস কম থাকলে বিকেলে স্প্রে করুন। স্প্রের সময় মাস্ক ও গ্লাভস পরুন এবং ফসল তোলার আগে নিরাপদ বিরতি (PHI) মেনে চলুন।",
    "Do not spray if rain is forecast; spray in the calm afternoon. Wear a mask and gloves, and respect the pre-harvest interval (PHI) before harvesting.",
)


def generic_treatment(cause_type: str, disease_name_en: str = "") -> Dict[str, Any]:
    """Class-level, dataset-backed advice for a disease that is not in our verified dataset."""
    cause = cause_type if cause_type in _GENERIC_CARE else "unknown"
    key = "powdery" if cause == "fungal" and "powdery" in (disease_name_en or "").lower() else cause
    by_id = {d.get("id"): d for d in load_pathology_db()}
    medicines, phi = [], 0
    for disease_id, brand in _GENERIC_MEDICINES.get(key, []):
        source = by_id.get(disease_id) or {}
        for m in source.get("commercial_medicines", []):
            if m.get("brand_name") == brand:
                med = dict(m)
                med.update(badge_bn="সাধারণ পরামর্শ (রোগ-নির্দিষ্ট নয়)",
                           badge_en="General guidance (not disease-specific)", is_recommended=False)
                medicines.append(med)
                phi = max(phi, int(source.get("phi_days") or 0))
                break
    care_bn, care_en = _GENERIC_CARE[cause]
    from backend.services.medicine_prices import with_live_prices
    return {"cause_type": cause, "medicines": with_live_prices(medicines), "phi_days": phi,
            "organic_bn": care_bn, "organic_en": care_en,
            "spray_bn": _GENERIC_SPRAY[0], "spray_en": _GENERIC_SPRAY[1]}


_CATEGORY = {
    "fungal": ("Fungal", "ছত্রাকজনিত"), "bacterial": ("Bacterial", "ব্যাকটেরিয়াজনিত"),
    "viral": ("Viral", "ভাইরাসজনিত"), "insect": ("Insect Pest", "পোকামাকড়জনিত"), "mite": ("Mite", "মাকড়জনিত"),
    "nutrient": ("Nutrient", "পুষ্টির অভাবজনিত"), "physiological": ("Physiological", "শারীরবৃত্তীয়"),
    "injury": ("Injury", "আঘাতজনিত"),
}


def model_class_entry(class_id: str, info: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """
    A database-style entry for a leaf-model class that has no entry of its own, built from the
    medicines mapped to it in leaf_classes.json (brands, companies and doses copied from existing
    database entries). None when the class has no mapped medicine.
    """
    if info.get("care_only") or (not info.get("medicines") and not info.get("dae_medicines")):
        return None
    by_id = {d.get("id"): d for d in load_pathology_db()}
    meds, phi = [], 0
    for ref in info.get("medicines", []):          # PHI from the active-ingredient choice (the DAE list has none)
        phi = max(phi, int((by_id.get(ref["from"]) or {}).get("phi_days") or 0))
    if info.get("dae_medicines"):
        meds = [dict(m) for m in info["dae_medicines"]]
    for i, ref in enumerate([] if meds else info["medicines"]):
        src = by_id.get(ref["from"]) or {}
        m = next((x for x in src.get("commercial_medicines", []) if x.get("brand_name") == ref["brand"]), None)
        if not m:
            continue
        med = dict(m)
        med.update(is_recommended=i == 0,
                   badge_bn="প্রথম পছন্দ (উপাদান-ভিত্তিক)" if i == 0 else "বিকল্প (উপাদান-ভিত্তিক)",
                   badge_en="First choice (by active ingredient)" if i == 0 else "Alternative (by active ingredient)")
        meds.append(med)
        phi = max(phi, int(src.get("phi_days") or 0))
    if not meds:
        return None
    cause = info.get("cause_type", "unknown")
    care_bn, care_en = _GENERIC_CARE.get(cause, _GENERIC_CARE["unknown"])
    cat_en, cat_bn = _CATEGORY.get(cause, ("Other", "অন্যান্য"))
    part = info.get("part", "leaf")
    part_bn = {"leaf": "পাতার", "fruit": "ফলের", "tuber": "কন্দের", "stem": "কাণ্ডের"}.get(part, "")
    return {
        "id": class_id, "crop_bn": info.get("crop_bn"), "crop_en": info.get("crop_en"),
        "name_bn": info.get("name_bn"), "name_en": info.get("name_en"), "pathogen": info.get("pathogen", ""),
        "category": cat_en, "category_bn": cat_bn, "plant_parts": ["fruit" if part == "tuber" else part],
        "symptoms_bn": f"{info.get('name_bn')} — অঙ্কুরের নিজস্ব মডেল {part_bn} ছবি দেখে এই রোগটি শনাক্ত করেছে ({cat_bn} সমস্যা)।",
        "symptoms_en": f"{info.get('name_en')}, identified from the {part} photo by ONKUR's own model ({cat_en.lower()} problem).",
        "commercial_medicines": meds, "organic_remedy_bn": care_bn, "organic_remedy_en": care_en,
        "phi_days": phi or 14, "spray_advice_bn": _GENERIC_SPRAY[0], "spray_advice_en": _GENERIC_SPRAY[1],
        # A brand DAE registered for exactly this crop and problem needs no extra warning
        "label_check": info.get("medicine_level") != "exact",
        "label_note": GROUP_NOTE if info.get("medicine_level") == "group" else LABEL_CHECK_NOTE,
    }


GROUP_NOTE = (
    "এই ব্র্যান্ডগুলো DAE-তে এই রোগের জন্য একই পরিবারের ফসলে (যেমন কুমড়াজাতীয় ফসল) নিবন্ধিত। কেনার আগে প্যাকেটের গায়ে আপনার ফসলের নাম ও মাত্রা মিলিয়ে নিন, সন্দেহ হলে উপসহকারী কৃষি কর্মকর্তাকে জিজ্ঞেস করুন।",
    "These brands are registered by DAE for this disease on the same crop family (for example cucurbits). Before buying, check that the pack label lists your crop and its dose; if unsure, ask your local agriculture officer.",
)

LABEL_CHECK_NOTE = (
    "ওষুধগুলো এই রোগে কার্যকর সক্রিয় উপাদান দেখে বাছাই করা। কেনার ও স্প্রে করার আগে প্যাকেটের গায়ে আপনার ফসলের নাম ও মাত্রা মিলিয়ে নিন, সন্দেহ হলে উপসহকারী কৃষি কর্মকর্তাকে জিজ্ঞেস করুন।",
    "These medicines were chosen by the active ingredient that works on this disease. Before buying and spraying, check that the pack label lists your crop and its dose; if unsure, ask your local agriculture officer.",
)
