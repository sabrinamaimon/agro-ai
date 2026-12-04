import cv2
import json
import base64
import logging
import numpy as np
from pathlib import Path
from typing import Dict, Any, List, Optional
from backend.config import DATA_DIR, ANNOTATED_DIR, GROQ_API_KEY, GROQ_LLM_MODEL
from backend.services.pathology_service import (
    load_pathology_db,
    match_pathologies,
    format_ground_truth_for_prompt
)

logger = logging.getLogger(__name__)


# Below this measured lesion area the organ is treated as healthy: no disease, no medicine
HEALTHY_MAX_DAMAGE_PCT = 2.0


def classify_severity(damage_pct: float) -> str:
    if damage_pct < HEALTHY_MAX_DAMAGE_PCT:
        return "Healthy"
    elif damage_pct < 15.0:
        return "Mild"
    elif damage_pct < 30.0:
        return "Moderate"
    elif damage_pct < 50.0:
        return "Severe"
    else:
        return "Critical"

def extract_color_profile(hsv_img: np.ndarray, lesion_mask: np.ndarray, plant_part: str = "auto") -> str:
    """Extract physical color and shape profile of detected lesions."""
    if cv2.countNonZero(lesion_mask) == 0:
        return "Healthy foliage or fruit with no visible necrotic lesions."

    lesion_hsv = hsv_img[lesion_mask > 0]
    mean_h = np.mean(lesion_hsv[:, 0])
    mean_s = np.mean(lesion_hsv[:, 1])
    mean_v = np.mean(lesion_hsv[:, 2])

    traits = []

    # Check for white / grayish / powdery fungal mycelium or fruit scarring (Low saturation, high brightness)
    white_powdery_mask = (lesion_hsv[:, 1] < 80) & (lesion_hsv[:, 2] > 95)
    powdery_ratio = np.mean(white_powdery_mask)
    if powdery_ratio > 0.20:
        if plant_part == "fruit":
            traits.append("white powdery fungal mycelium and grayish-white calloused fruit scarring patches (powdery mildew / fruit scarring)")
        else:
            traits.append("white powdery fungal coating and grayish ash patches (powdery mildew signature)")
    elif mean_v < 65:
        traits.append("dark brown/blackish sunken necrotic spots")
    elif mean_h < 22:
        traits.append("water-soaked brownish fungal lesions")
    elif 22 <= mean_h <= 36:
        if plant_part == "fruit":
            traits.append("yellowish chlorotic rind discoloration and blemishing")
        else:
            traits.append("yellowish chlorotic margin and leaf curl discoloration")
    else:
        traits.append("irregular discolored patches")

    if mean_s > 140:
        traits.append("dense mycelial sporulation")
    elif mean_v > 150 and powdery_ratio <= 0.20:
        traits.append("bleached grayish/ash centers")

    return ", ".join(traits) if traits else "Fungal lesions with surface discoloration"

def resolve_plant_part_label(plant_part: Optional[str]) -> tuple[str, str]:
    cleaned = (plant_part or "auto").lower().strip()
    if any(k in cleaned for k in ["fruit", "ফল", "টিউবার", "tuber"]):
        return "fruit", "ফল (Fruit)"
    elif any(k in cleaned for k in ["stem", "trunk", "branch", "bark", "body", "কাণ্ড", "ডাল", "শরীর", "বাকল"]):
        return "stem", "কাণ্ড ও শরীর (Stem / Trunk)"
    elif any(k in cleaned for k in ["root", "collar", "গোড়া", "মূল"]):
        return "root", "গোড়া ও মূল (Root / Collar)"
    elif any(k in cleaned for k in ["leaf", "পাতা", "foliage"]):
        return "leaf", "পাতা (Leaf)"
    else:
        return "auto", "আক্রান্ত অংশ (Auto-Detect)"

def _angle_diff(a: np.ndarray, b: float) -> np.ndarray:
    d = np.abs(a - b) % 360.0
    return np.minimum(d, 360.0 - d)


def _drop_leaked_background(inside: np.ndarray, organ: np.ndarray, L: np.ndarray,
                            a: np.ndarray, b: np.ndarray, C: np.ndarray) -> np.ndarray:
    """Remove background that GrabCut left inside the organ mask; returns the tissue mask."""
    # (a) plain backdrop: bright paper / sky / cream, or a black cloth / night backdrop —
    #     nearly colourless regions touching the image border (e.g. gaps between rice
    #     blades). Powdery spots and necrotic spots sit on the leaf, not on the border.
    plain = (((L > 85.0) & (C < 30.0)) | ((L < 18.0) & (C < 12.0))).astype(np.uint8)
    _, cc = cv2.connectedComponents(plain, connectivity=8)
    border = np.unique(np.concatenate([cc[0], cc[-1], cc[:, 0], cc[:, -1]]))
    backdrop = np.isin(cc, border[border > 0]).astype(np.uint8)
    bg_pale = cv2.dilate(backdrop, np.ones((5, 5), np.uint8)) > 0   # plus its blurred edge

    # (b) pixels matching the real backdrop colour: removed when connected to the organ
    #     outline (edge halo), or when a large enclosed patch matches it almost exactly
    #     (gaps between leaflets that GrabCut kept). Skipped when the "backdrop" is itself
    #     plant-coloured (full-frame close-up), where it would erase healthy tissue.
    bg_match = np.zeros_like(inside)
    outside = organ == 0
    if outside.mean() > 0.03:
        Lb, ab, bb = (float(np.median(ch[outside])) for ch in (L, a, b))
        bg_ang = float(np.degrees(np.arctan2(bb, ab)) % 360.0)
        plant_backdrop = np.hypot(ab, bb) > 12.0 and 85.0 < bg_ang < 215.0
        if not plant_backdrop:
            dE = np.sqrt((L - Lb) ** 2 + (a - ab) ** 2 + (b - bb) ** 2)
            cand = (inside & (dE < 14.0)).astype(np.uint8)
            _, cc2 = cv2.connectedComponents(cand, connectivity=8)
            ring = inside & (cv2.dilate((~inside).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0)
            touching = np.unique(cc2[ring & (cand > 0)])
            bg_match |= np.isin(cc2, touching[touching > 0])
            tight = (inside & (dE < 8.0)).astype(np.uint8)
            _, cc3, st3, _ = cv2.connectedComponentsWithStats(tight, 8)
            big = np.zeros(len(st3), bool)
            big[1:] = st3[1:, cv2.CC_STAT_AREA] > 0.002 * inside.sum()
            bg_match |= big[cc3]

    # Never let the clean-up eat (nearly) all of the organ: fall back step by step. A small
    # leaf on a large plain backdrop legitimately loses most of a full-frame organ mask.
    tissue = inside
    for bg in (bg_pale | bg_match, bg_pale):
        candidate = inside & ~bg
        if candidate.sum() >= 0.10 * inside.sum():
            tissue = candidate
            break
    return cv2.morphologyEx(tissue.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)) > 0


def detect_lesion_mask(small_img: np.ndarray, organ: np.ndarray, part_key: str) -> tuple[np.ndarray, np.ndarray]:
    """
    Colour-based lesion segmentation. Returns (lesion_mask, tissue_mask), both 0/255 and the
    same size as small_img. Damage % = lesion pixels / tissue pixels.

    A pixel counts as a lesion only when its *colour* departs from the healthy tissue of the
    same photo, never just because it is darker or brighter: leaf texture, veins, shadows,
    camera colour casts and JPEG noise change brightness but keep the hue angle, while
    necrosis, chlorosis, rust, rot and powdery mildew change the colour itself.

    1. Background that GrabCut left inside the organ is removed from the tissue.
    2. Healthy reference = median Lab colour of the green tissue (leaves) or of the whole
       organ (fruit / stem / root, or a leaf with little green left).
    3. Lesion = hue angle shifted from the reference (brown, yellow halo, rust, purple),
       saturation collapsed relative to brightness (powdery, bleached, grey), or near-black
       (necrosis, holes). The hue tolerance adapts to how much the healthy tissue varies.

    Calibrated on synthetic leaves with known lesion area (healthy leaves with shadows,
    veins and sensor noise read 0%; brown, blight, powdery and chlorotic spots within ~5
    points of the truth) and on the bundled potato / rice samples.
    """
    empty = np.zeros(organ.shape, np.uint8)
    inside = cv2.erode(organ, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) > 0
    if not inside.any():
        return empty, organ

    # Smooth out sensor/JPEG noise and fine vein texture before looking at colour
    h, w = small_img.shape[:2]
    k = max(3, (min(h, w) // 120) | 1)
    lab = cv2.cvtColor(cv2.GaussianBlur(small_img, (k, k), 0), cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[..., 0] * (100.0 / 255.0)
    a = lab[..., 1] - 128.0
    b = lab[..., 2] - 128.0
    C = np.hypot(a, b)
    ang = np.degrees(np.arctan2(b, a)) % 360.0

    # 1. Tissue = organ without leaked background
    tissue = _drop_leaked_background(inside, organ, L, a, b, C)
    n_tissue = int(tissue.sum())
    if n_tissue < 50:
        return empty, (tissue * 255).astype(np.uint8)

    # 2. Healthy reference colour
    ref = tissue
    if part_key in ("leaf", "auto"):
        green = tissue & (ang > 95.0) & (ang < 175.0) & (C > 4.0)
        if green.sum() >= 0.25 * n_tissue:
            ref = green
    a0, b0 = float(np.median(a[ref])), float(np.median(b[ref]))
    L0 = float(np.median(L[ref]))
    C0 = float(np.hypot(a0, b0))
    ang0 = float(np.degrees(np.arctan2(b0, a0)) % 360.0)

    # 3. Lesion rules relative to the healthy reference
    dh = _angle_diff(ang, ang0)
    spread_px = ref & (C > 6.0)
    spread = float(np.median(dh[spread_px])) if spread_px.any() else 5.0
    hue_thr = float(np.clip(4.0 * 1.4826 * spread, 18.0, 40.0))
    color_shift = (dh > hue_thr) & (C > 6.0)
    sat = C / np.maximum(L, 1.0)
    sat0 = C0 / max(L0, 1.0)
    washed_out = (sat < 0.5 * sat0) & (sat0 > 0.2) & (L > 0.5 * L0)
    necrotic = L < 0.45 * L0
    lesion = ((color_shift | washed_out | necrotic) & tissue).astype(np.uint8) * 255

    # Remove speckle (glare, vein crossings); keep only spots of a meaningful size
    ok = max(3, (min(h, w) // 250) | 1)
    lesion = cv2.morphologyEx(lesion, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (ok, ok)))
    min_spot = max(12, int(n_tissue * 0.0004))
    n_lbl, labels, stats, _ = cv2.connectedComponentsWithStats(lesion, connectivity=8)
    small = np.where(stats[1:, cv2.CC_STAT_AREA] < min_spot)[0] + 1
    if len(small):
        lesion[np.isin(labels, small)] = 0
    return lesion, (tissue * 255).astype(np.uint8)


def analyze_crop_image(
    image_bytes: bytes, 
    filename: str = "uploaded_crop.jpg",
    plant_part: str = "auto"
) -> Dict[str, Any]:
    """
    Multi-Organ Computer Vision pipeline:
    1. Reads image into OpenCV
    2. Segments organ surface (Leaf, Fruit, Stem/Trunk, or Universal Foreground)
    3. Detects necrotic lesions, rot, cankers, wounds, and spots via color thresholding
    4. Computes exact surface damage %
    5. Pinpoints bounding boxes around lesions
    6. Produces an annotated image with bounding overlays
    """
    nparr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    
    if img is None:
        raise ValueError("Could not decode image from provided bytes.")

    h, w, _ = img.shape
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)

    part_key, organ_name_bn = resolve_plant_part_label(plant_part)

    # 1. Fast, robust leaf/organ foreground segmentation
    # Downscale for high-speed GrabCut (max 600px dimension)
    scale = min(1.0, 600.0 / max(h, w))
    sh, sw = max(20, int(h * scale)), max(20, int(w * scale))
    small_img = cv2.resize(img, (sw, sh), interpolation=cv2.INTER_AREA)

    mask = np.zeros(small_img.shape[:2], np.uint8)
    bgdModel = np.zeros((1, 65), np.float64)
    fgdModel = np.zeros((1, 65), np.float64)
    # 4% safe inner bounding box for foreground initialization
    rect = (int(sw * 0.04), int(sh * 0.04), int(sw * 0.92), int(sh * 0.92))
    cv2.setRNGSeed(42)  # GrabCut's k-means is random: fix it so the same photo gives the same result
    cv2.grabCut(small_img, mask, rect, bgdModel, fgdModel, 2, cv2.GC_INIT_WITH_RECT)
    small_organ_mask = np.where((mask == 1) | (mask == 3), 255, 0).astype('uint8')

    # Fill internal holes to retain solid leaf lamina (lesions GrabCut left out), but keep
    # holes that look like the backdrop (gaps between leaflets / blades) as background
    cnts, hierarchy = cv2.findContours(small_organ_mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    solid_organ = np.zeros_like(small_organ_mask)
    for c, hier in zip(cnts, hierarchy[0] if hierarchy is not None else []):
        if hier[3] == -1 and cv2.contourArea(c) > (sw * sh * 0.03):
            cv2.drawContours(solid_organ, [c], -1, 255, -1)
    if hierarchy is not None and (small_organ_mask == 0).any():
        small_lab = cv2.cvtColor(cv2.GaussianBlur(small_img, (5, 5), 0), cv2.COLOR_BGR2LAB).astype(np.float32)
        bg_lab = np.median(small_lab[small_organ_mask == 0], axis=0)
        min_gap = sw * sh * 0.002
        for c, hier in zip(cnts, hierarchy[0]):
            if hier[3] != -1 and cv2.contourArea(c) > min_gap:
                hole = np.zeros_like(small_organ_mask)
                cv2.drawContours(hole, [c], -1, 255, -1)
                hole_lab = np.median(small_lab[hole > 0], axis=0)
                if np.linalg.norm(hole_lab - bg_lab) < 15.0:
                    solid_organ[(hole > 0) & (small_organ_mask == 0)] = 0

    # Erode border slightly so bounding boxes never land on the image edges or background bokeh
    solid_organ = cv2.erode(solid_organ, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    organ_mask = cv2.resize(solid_organ, (w, h), interpolation=cv2.INTER_NEAREST)

    total_organ_pixels = cv2.countNonZero(organ_mask)

    # Sanity check for full-frame close-ups (e.g. rice blades filling the photo): there is no
    # real backdrop, so GrabCut splits the plant itself — typically keeping the healthy green
    # blades and throwing the diseased ones (or the gaps) into "background". If most of the
    # "background" is plant-green, GrabCut is unreliable: use the whole frame instead and let
    # detect_lesion_mask drop the pale gaps.
    grabcut_unreliable = False
    if part_key in ("leaf", "auto") and total_organ_pixels > 0:
        s_lab = cv2.cvtColor(small_img, cv2.COLOR_BGR2LAB).astype(np.float32)
        s_a, s_b = s_lab[..., 1] - 128.0, s_lab[..., 2] - 128.0
        s_ang = np.degrees(np.arctan2(s_b, s_a)) % 360.0
        plant = (s_ang > 85.0) & (s_ang < 215.0) & (np.hypot(s_a, s_b) > 12.0)
        fg = solid_organ > 0
        if fg.any() and (~fg).any():
            grabcut_unreliable = plant[~fg].mean() > 0.5

    if grabcut_unreliable or total_organ_pixels < int(h * w * 0.05):
        # Fallback: central 85% area
        organ_mask = np.zeros((h, w), dtype=np.uint8)
        cv2.rectangle(organ_mask, (int(w * 0.06), int(h * 0.06)), (int(w * 0.94), int(h * 0.94)), 255, -1)
        total_organ_pixels = cv2.countNonZero(organ_mask)

    # 2. Colour-based lesion extraction at working resolution (see detect_lesion_mask)
    work_organ = cv2.resize(organ_mask, (sw, sh), interpolation=cv2.INTER_NEAREST)
    small_lesion, small_tissue = detect_lesion_mask(small_img, work_organ, part_key)
    lesion_mask = cv2.resize(small_lesion, (w, h), interpolation=cv2.INTER_NEAREST)
    lesion_mask = cv2.bitwise_and(lesion_mask, organ_mask)
    lesion_pixels = cv2.countNonZero(lesion_mask)

    # 3. Calculate Damage % (ratio measured at working resolution, where the mask was computed)
    raw_damage_pct = (cv2.countNonZero(small_lesion) / max(1, cv2.countNonZero(small_tissue))) * 100.0
    damage_pct = round(float(np.clip(raw_damage_pct, 0.0, 100.0)), 1)

    # 4. Extract precision bounding boxes of infected regions on the leaf
    contours, _ = cv2.findContours(lesion_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    annotated_img = img.copy()
    bounding_boxes: List[List[int]] = []

    min_box_area = max(4, int(w * h * 0.00003))

    for cnt in sorted(contours, key=cv2.contourArea, reverse=True):
        area = cv2.contourArea(cnt)
        if area >= min_box_area:
            x, y, bw, bh = cv2.boundingRect(cnt)
            # Skip full-leaf boxes or huge whole-image boxes
            if bw > w * 0.45 or bh > h * 0.45:
                continue
            # Exclude image borders and corner background artifacts
            if x < int(w * 0.04) or y < int(h * 0.04) or (x + bw) > int(w * 0.96) or (y + bh) > int(h * 0.96):
                continue
            cx, cy = x + bw // 2, y + bh // 2
            # Strictly enforce: box center MUST be inside the leaf mask!
            if organ_mask[min(h - 1, cy), min(w - 1, cx)] > 0:
                bounding_boxes.append([int(x), int(y), int(bw), int(bh)])
                cv2.rectangle(annotated_img, (x, y), (x + bw, y + bh), (0, 0, 235), 2)
                cv2.putText(annotated_img, "Lesion", (x, max(14, y - 4)), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (0, 0, 255), 1)
                if len(bounding_boxes) >= 25:
                    break

    if len(bounding_boxes) == 0 and damage_pct > 10 and contours:
        # Lesions exist but every cluster was filtered as too large: box the biggest real one
        x, y, bw, bh = cv2.boundingRect(max(contours, key=cv2.contourArea))
        bounding_boxes.append([int(x), int(y), int(bw), int(bh)])
        cv2.rectangle(annotated_img, (x, y), (x + bw, y + bh), (0, 0, 235), 2)

    severity = classify_severity(damage_pct)
    color_profile = extract_color_profile(hsv, lesion_mask, plant_part=part_key)

    # Save annotated image
    annotated_filename = f"annotated_{Path(filename).stem}.jpg"
    annotated_path = ANNOTATED_DIR / annotated_filename
    cv2.imwrite(str(annotated_path), annotated_img)

    _, buffer = cv2.imencode('.jpg', annotated_img)
    b64_encoded = base64.b64encode(buffer).decode('utf-8')
    data_url = f"data:image/jpeg;base64,{b64_encoded}"

    return {
        "damagePercentage": damage_pct,
        "severity": severity,
        "bounding_boxes": bounding_boxes,
        "lesion_count": len(bounding_boxes),
        "color_profile": color_profile,
        "total_leaf_pixels": total_organ_pixels,
        "total_organ_pixels": total_organ_pixels,
        "lesion_pixels": lesion_pixels,
        "plant_part": part_key,
        "plant_part_display": organ_name_bn,
        "annotated_image": data_url,
        "annotated_file_path": f"/static/annotated/{annotated_filename}"
    }

# Backward compatibility alias
analyze_leaf_image = analyze_crop_image

def build_healthy_result(
    target_crop: str,
    organ_name_bn: str,
    part_key: str,
    damage_pct: float,
    temp: float,
    humidity: float,
    language: str = "bn",
) -> Dict[str, Any]:
    """Result for an organ with no meaningful lesions: prevention advice only, no medicine."""
    bn = language == "bn"
    crop_known = target_crop != "Auto-Deduce from Visual Profile"
    crop_display = target_crop if crop_known else ("অনির্দিষ্ট ফসল" if bn else "Unspecified crop")
    organ_display = organ_name_bn if bn else f"{part_key.capitalize()} ({organ_name_bn})"
    high_risk_weather = humidity >= 85

    if bn:
        name = "সুস্থ — কোনো রোগের লক্ষণ পাওয়া যায়নি (Healthy)"
        description = (
            f"ছবিতে {organ_name_bn} অংশে উল্লেখযোগ্য কোনো দাগ, পচন, হলদেটে ভাব বা সাদা আস্তরণ পাওয়া যায়নি "
            f"(আক্রান্ত অংশ {damage_pct}%, যা {HEALTHY_MAX_DAMAGE_PCT:g}%-এর কম)। এখন কোনো ওষুধ প্রয়োগের প্রয়োজন নেই। "
            "তবে গাছ নেতিয়ে পড়া, বৃদ্ধি কমে যাওয়া বা শিকড়ে সমস্যার মতো লক্ষণ থাকলে স্থানীয় উপ-সহকারী কৃষি কর্মকর্তার (SAAO) সাথে যোগাযোগ করুন।"
        )
        root_cause = (
            f"বর্তমান আর্দ্রতা বেশি ({humidity}%) ও তাপমাত্রা {temp}°C — এমন আবহাওয়ায় ছত্রাকজনিত রোগ দ্রুত ছড়াতে পারে। ৩–৪ দিন পর পর খেত পর্যবেক্ষণ করুন।"
            if high_risk_weather else
            f"বর্তমান আবহাওয়ায় (আর্দ্রতা {humidity}%, তাপমাত্রা {temp}°C) রোগ ছড়ানোর ঝুঁকি কম। সপ্তাহে একবার খেত পর্যবেক্ষণ করুন।"
        )
        prevention = (
            "• খেতে পানি জমতে দেবেন না, নালা পরিষ্কার রাখুন।\n"
            "• মরা বা আক্রান্ত পাতা দেখলে তুলে নষ্ট করুন।\n"
            "• সুষম সার দিন, অতিরিক্ত ইউরিয়া দেবেন না।\n"
            "• নতুন দাগ দেখা দিলে আবার ছবি তুলে পরীক্ষা করুন।"
        )
        spray = "এখন কোনো রাসায়নিক স্প্রে করার দরকার নেই। অপ্রয়োজনীয় স্প্রে খরচ বাড়ায় এবং মাটি ও পানির ক্ষতি করে।"
    else:
        name = "Healthy — no disease symptoms detected"
        description = (
            f"No significant spots, rot, yellowing or white coating were found on the {part_key} "
            f"(affected area {damage_pct}%, below {HEALTHY_MAX_DAMAGE_PCT:g}%). No treatment is needed now. "
            "If the plant is wilting, stunted or has root problems, contact your local Sub-Assistant Agriculture Officer (SAAO)."
        )
        root_cause = (
            f"Humidity is high ({humidity}%) at {temp}°C, which favours fungal disease. Inspect the field every 3–4 days."
            if high_risk_weather else
            f"Current weather (humidity {humidity}%, {temp}°C) carries low disease risk. Inspect the field weekly."
        )
        prevention = (
            "• Do not let water stand in the field; keep drains clear.\n"
            "• Remove and destroy dead or infected leaves.\n"
            "• Use balanced fertiliser; avoid excess urea.\n"
            "• If new spots appear, take another photo and re-check."
        )
        spray = "No chemical spray is needed now. Unnecessary spraying wastes money and harms soil and water."

    return {
        "id": "healthy",
        "isHealthy": True,
        "name": name,
        "cropType": crop_display,
        "plantPart": organ_display,
        "pathogen": "",
        "severity": "Healthy",
        "damagePercentage": damage_pct,
        "description": description,
        "root_cause": root_cause,
        "organicRemedy": prevention,
        "chemicalRemedy": "",
        "commercialMedicines": [],
        "phiDays": 0,
        "sprayAdvice": spray,
    }


async def diagnose_pathology_with_ai(
    cv_metrics: Dict[str, Any],
    crop_hint: Optional[str] = None,
    weather_data: Optional[Dict[str, Any]] = None,
    union_name: str = "Rangpur Sadar",
    language: str = "bn",
    plant_part: Optional[str] = "auto"
) -> Dict[str, Any]:
    """
    Multimodal AI Diagnostic Reasoning using Groq 120B model:
    Combines real physical OpenCV metrics + live hyperlocal weather + user-selected crop
    + inspected plant organ (Leaf, Fruit, Stem/Trunk, or Collar)
    into dynamic, strictly crop- and organ-specific plant disease diagnosis and agronomic prescriptions.
    """
    weather = weather_data or {}
    temp = weather.get("temperature", 26.0)
    humidity = weather.get("humidity", 85.0)
    rain_in_hours = weather.get("rainInHours", 4)
    damage_pct = cv_metrics.get("damagePercentage", 25.0)
    severity = cv_metrics.get("severity", "Moderate")
    color_profile = cv_metrics.get("color_profile", "Necrotic lesions")
    lesion_count = cv_metrics.get("lesion_count", 5)

    part_key, organ_name_bn = resolve_plant_part_label(plant_part or cv_metrics.get("plant_part", "auto"))
    target_crop = crop_hint.strip() if (crop_hint and crop_hint.strip() and crop_hint.lower() != "auto") else "Auto-Deduce from Visual Profile"

    # Healthy organ: never name a disease or prescribe medicine (no LLM call either)
    if severity == "Healthy":
        return build_healthy_result(
            target_crop=target_crop,
            organ_name_bn=organ_name_bn,
            part_key=part_key,
            damage_pct=damage_pct,
            temp=temp,
            humidity=humidity,
            language=language,
        )

    # Fetch Ground-Truth Candidates from Authentic Bangladesh Pathology Dataset
    candidates = match_pathologies(
        query_or_crop=crop_hint if (crop_hint and crop_hint.lower() != "auto") else target_crop,
        plant_part=part_key,
        max_results=6 if target_crop == "Auto-Deduce from Visual Profile" else 4,
        visual_traits=color_profile
    )
    ground_truth_block = format_ground_truth_for_prompt(candidates) if candidates else "No specific match; use recognized BARI / BRRI guidelines."

    # 1. Live AI Diagnosis via Groq 120B with Ground-Truth RAG Injection
    if GROQ_API_KEY:
        try:
            from groq import Groq
            client = Groq(api_key=GROQ_API_KEY)

            system_prompt = (
                f"You are a Senior Plant Pathologist and Agronomist in Bangladesh (BARI / BRRI / DAE).\n"
                f"The target crop has been specified as: '{target_crop}'.\n"
                f"The affected plant part/organ inspected is: '{organ_name_bn}' (Category: {part_key}).\n\n"
                f"VERIFIED BANGLADESH GROUND TRUTH KNOWLEDGE REPOSITORY:\n"
                f"--------------------------------------------------\n"
                f"{ground_truth_block}\n"
                f"--------------------------------------------------\n\n"
                f"STRICT DIAGNOSIS & PRESCRIPTION CONSTRAINTS:\n"
                f"1. You MUST match the detected lesions with one of the verified candidates above (or the most scientifically accurate recognized Bangladesh pathogen for '{target_crop}').\n"
                f"2. DO NOT diagnose a disease from an unrelated crop.\n"
                f"3. In 'chemicalRemedy', you MUST strictly prescribe the genuine commercial brand names, companies, and dilution dosages provided in the ground truth above (e.g. Indofil M-45, Nativo 75 WG, Ridomil Gold, Tilt 250 EC, Amistar Top, Score 250 EC, Confidor, Virtako, etc.). DO NOT invent unapproved trade names, fictitious Indian brands, or arbitrary dosages.\n"
                f"4. Include retail pack prices in BDT (৳) and safe Pre-Harvest Intervals (PHI) as specified in the ground truth.\n"
                f"5. Correlate the physical computer vision measurements ({damage_pct}% damage, {lesion_count} lesions) with this crop and organ's pathology.\n\n"
                f"Provide actionable agronomic guidance in JSON with these exact keys:\n"
                f"1. 'id': exact disease slug from ground truth (e.g. '{candidates[0]['id'] if candidates else 'potato-late-blight'}')\n"
                f"2. 'name': Common name in Bengali and English (e.g. '{candidates[0]['name_bn'] if candidates else 'রোগের নাম'} ({candidates[0]['name_en'] if candidates else 'Disease Name'})')\n"
                f"3. 'cropType': '{target_crop}'\n"
                f"4. 'plantPart': '{organ_name_bn}'\n"
                f"5. 'pathogen': Full scientific binomial name or causal agent\n"
                f"6. 'severity': '{severity}'\n"
                f"7. 'description': Detailed clinical symptoms in {'Bengali' if language == 'bn' else 'English'} describing the visible physical lesions on this specific plant part ({organ_name_bn}).\n"
                f"8. 'root_cause': Climate trigger explanation in {'Bengali' if language == 'bn' else 'English'} explaining how current temperature ({temp}°C) and humidity ({humidity}%) caused or accelerated this pathogen.\n"
                f"9. 'organicRemedy': Specific biological and cultural control measures in {'Bengali' if language == 'bn' else 'English'} (e.g. pruning infected twigs, applying Bordeaux paste on cut surfaces, Trichoderma bio-fungicide).\n"
                f"10. 'chemicalRemedy': Specific commercial chemical trade names available in Bangladesh markets with exact dilution dosages (e.g. g/L or ml/L) in {'Bengali' if language == 'bn' else 'English'} and retail prices (৳) drawn strictly from ground truth.\n"
                f"11. 'phiDays': Mandatory Pre-Harvest Interval (integer days).\n"
                f"12. 'sprayAdvice': Weather-adjusted spraying or paste application advice in {'Bengali' if language == 'bn' else 'English'} taking into account the rain forecast ({rain_in_hours} hours).\n"
                f"Output ONLY valid JSON."
            )

            user_prompt = (
                f"Target Crop: {target_crop}\n"
                f"Inspected Plant Organ: {organ_name_bn} ({part_key})\n"
                f"Physical Computer Vision Findings:\n"
                f"- Measured Organ Surface Damage: {damage_pct}%\n"
                f"- Lesion / Wound Cluster Count: {lesion_count}\n"
                f"- Physical Lesion Profile: {color_profile}\n"
                f"Hyperlocal Live Weather ({union_name}, Bangladesh):\n"
                f"- Temperature: {temp}°C\n"
                f"- Relative Humidity: {humidity}%\n"
                f"- Rain Forecast: Rain expected in {rain_in_hours} hours\n"
            )

            chat_completion = client.chat.completions.create(
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                model=GROQ_LLM_MODEL,
                response_format={"type": "json_object"},
                temperature=0.1
            )

            res = json.loads(chat_completion.choices[0].message.content)
            res["severity"] = severity
            res["damagePercentage"] = damage_pct
            res["plantPart"] = organ_name_bn
            if target_crop != "Auto-Deduce from Visual Profile":
                res["cropType"] = target_crop

            # Cross-verify with authentic ground truth database to guarantee genuine medicines
            matched_gt = None
            all_diseases = load_pathology_db()
            if res.get("id"):
                for c in candidates:
                    if c.get("id") == res.get("id"):
                        matched_gt = c
                        break
                if not matched_gt:
                    for d in all_diseases:
                        if d.get("id") == res.get("id"):
                            matched_gt = d
                            break
            if not matched_gt and candidates:
                matched_gt = candidates[0]

            if matched_gt:
                res["commercialMedicines"] = matched_gt.get("commercial_medicines", [])
                if not res.get("phiDays") or res.get("phiDays") == 0:
                    res["phiDays"] = matched_gt.get("phi_days", 14)
                med_lines = []
                for m in matched_gt.get("commercial_medicines", []):
                    badge = f"[{m.get('badge_bn', 'অনুমোদিত')}] " if language == 'bn' else f"[{m.get('badge_en', 'Approved')}] "
                    pack = f" ({m.get('pack_size')})" if m.get('pack_size') else ""
                    p_str = f" [খুচরা বাজারদর: {m.get('approx_price_bdt')} টাকা{pack}]" if language == "bn" else f" [Retail: ~{m.get('approx_price_bdt')} BDT{pack}]"
                    dose = m.get('dosage_bn' if language == 'bn' else 'dosage_en')
                    med_lines.append(f"• {badge}{m.get('brand_name')} ({m.get('company')}):\n  প্রয়োগ মাত্রা: {dose}{p_str}")
                res["chemicalRemedy"] = "\n\n".join(med_lines)

            return res
        except Exception as e:
            logger.warning(f"Groq dynamic AI diagnosis error: {e}. Falling back to crop-specific pathology database.")

    # 2. Deterministic Fallback - strictly matched to selected crop & inspected organ
    matched = None
    if candidates:
        vt_lower = color_profile.lower()
        if "powdery" in vt_lower or "scarring" in vt_lower or "ash" in vt_lower:
            for c in candidates:
                if "mildew" in c.get("id", "").lower() or "powdery" in c.get("name_en", "").lower():
                    matched = c
                    break
        elif "mosaic" in vt_lower or "curl" in vt_lower:
            for c in candidates:
                if "virus" in c.get("id", "").lower() or "curl" in c.get("id", "").lower() or "mosaic" in c.get("id", "").lower():
                    matched = c
                    break
        elif "sunken" in vt_lower or "necrotic" in vt_lower:
            for c in candidates:
                if "anthracnose" in c.get("id", "").lower() or "blight" in c.get("id", "").lower():
                    matched = c
                    break
        if not matched:
            matched = candidates[0]
    if not matched:
        pathologies = load_pathology_db()
        matched = pathologies[0] if pathologies else {
            "id": "potato-late-blight",
            "name_bn": "আলুর নাবি ধসা (Late Blight)",
            "name_en": "Potato Late Blight",
            "crop_bn": "আলু",
            "crop_en": "Potato",
            "pathogen": "Phytophthora infestans (ছত্রাক)",
            "symptoms_bn": "পাতার কিনারায় কালচে জলছাপ দাগ এবং পচন।",
            "symptoms_en": "Dark brown greasy water-soaked lesions.",
            "commercial_medicines": [
                {
                    "brand_name": "Ridomil Gold MZ 68 WG",
                    "generic_name": "Metalaxyl-M 4% + Mancozeb 64%",
                    "company": "Syngenta Bangladesh Ltd.",
                    "dosage_bn": "প্রতি লিটার পানিতে ২ গ্রাম হারে স্প্রে করুন।",
                    "dosage_en": "2g per liter of water.",
                    "approx_price_bdt": 410
                }
            ],
            "organic_remedy_bn": "বোর্দো মিশ্রণ (১%) স্প্রে করুন এবং সেচ সাময়িক বন্ধ রাখুন।",
            "organic_remedy_en": "Spray Bordeaux mixture (1%) and halt irrigation.",
            "phi_days": 10,
            "spray_advice_bn": "কুয়াশাচ্ছন্ন সকালে স্প্রে না করে রোদ উঠলে স্প্রে করুন।"
        }

    # Format commercial medicines with real BD brand, company, dosage, and retail price
    meds = matched.get("commercial_medicines", [])
    med_lines = []
    for m in meds:
        b_name = m.get("brand_name", "")
        comp = m.get("company", "")
        dose = m.get("dosage_bn" if language == "bn" else "dosage_en", "")
        price = m.get("approx_price_bdt")
        badge = f"[{m.get('badge_bn', 'অনুমোদিত')}] " if language == 'bn' else f"[{m.get('badge_en', 'Approved')}] "
        pack = f" ({m.get('pack_size')})" if m.get('pack_size') else ""
        p_str = f" [খুচরা বাজারদর: {price} টাকা{pack}]" if (price and language == "bn") else (f" [Retail: ~৳{price}{pack}]" if price else "")
        med_lines.append(f"• {badge}{b_name} ({comp}):\n  প্রয়োগ মাত্রা: {dose}{p_str}")

    chem_remedy_text = "\n\n".join(med_lines) if med_lines else (
        matched.get("chemical_remedy_bn" if language == "bn" else "chemical_remedy_en", "")
    )

    desc_text = (
        matched.get("symptoms_bn" if language == "bn" else "symptoms_en") or 
        matched.get("description_bn" if language == "bn" else "description_en", "")
    )
    organic_text = (
        matched.get("organic_remedy_bn" if language == "bn" else "organic_remedy_en", "")
    )
    spray_text = (
        matched.get("spray_advice_bn" if language == "bn" else "spray_advice_en", "")
    )

    return {
        "id": matched.get("id"),
        "name": f"{matched.get('name_en')} ({matched.get('name_bn')})" if language != "bn" else f"{matched.get('name_bn')} ({matched.get('name_en')})",
        "cropType": target_crop if target_crop != "Auto-Deduce from Visual Profile" else (f"{matched.get('crop_en')} ({matched.get('crop_bn')})" if language != "bn" else f"{matched.get('crop_bn')} ({matched.get('crop_en')})"),
        "plantPart": organ_name_bn if language == "bn" else f"{part_key.capitalize()} ({organ_name_bn})",
        "pathogen": matched.get("pathogen"),
        "severity": severity,
        "damagePercentage": damage_pct,
        "description": desc_text,
        "root_cause": (f"উচ্চ আর্দ্রতা ({humidity}%) এবং অনুকূল তাপমাত্রার ({temp}°C) কারণে {matched.get('pathogen')} রোগ বিস্তার লাভ করেছে।" if language == "bn" else f"High humidity ({humidity}%) and favorable temperature ({temp}°C) accelerated {matched.get('pathogen')} proliferation."),
        "organicRemedy": organic_text,
        "chemicalRemedy": chem_remedy_text,
        "commercialMedicines": meds,
        "phiDays": matched.get("phi_days", 14),
        "sprayAdvice": spray_text
    }
