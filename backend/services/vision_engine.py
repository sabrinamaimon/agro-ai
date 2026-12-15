import cv2
import json
import base64
import logging
import numpy as np
from pathlib import Path
from typing import Dict, Any, List, Optional
from backend.services.medicine_prices import with_live_prices, price_label
from backend.services import leaf_model
from backend.config import DATA_DIR, ANNOTATED_DIR, GROQ_API_KEY, GROQ_LLM_MODEL, GROQ_VISION_MODEL
from backend.services.pathology_service import (
    load_pathology_db,
    match_pathologies,
    rank_candidates,
    generic_treatment,
    model_class_entry,
    LABEL_CHECK_NOTE,
    CAUSE_TYPES,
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


LESION_COLOURS = ("dark", "white", "gray", "purple", "rust", "brown", "yellow", "other")


def lesion_features(small_img: np.ndarray, lesion: np.ndarray, tissue: np.ndarray) -> Dict[str, Any]:
    """
    Describes the detected lesions in symptom terms used by the disease dataset: what colour
    they are, whether they are many small spots or a few large patches, elongated streaks,
    spots with a yellow halo, and whether they start at the leaf margin. Used to rank the
    crop's candidate diseases (see pathology_service.rank_candidates).
    """
    les = lesion > 0
    tis = tissue > 0
    n_les, n_tis = int(les.sum()), max(1, int(tis.sum()))
    feats: Dict[str, Any] = {k: 0.0 for k in LESION_COLOURS}
    feats.update(damage=100.0 * n_les / n_tis, n_spots=0, largest_share=0.0, mean_spot_pct=0.0,
                 elongated=0.0, halo=0.0, edge_bias=0.0)
    if n_les == 0:
        return feats

    lab = cv2.cvtColor(cv2.GaussianBlur(small_img, (3, 3), 0), cv2.COLOR_BGR2LAB).astype(np.float32)
    L = lab[..., 0] * (100.0 / 255.0)
    a, b = lab[..., 1] - 128.0, lab[..., 2] - 128.0
    C = np.hypot(a, b)
    ang = np.degrees(np.arctan2(b, a)) % 360.0

    # Colour of each lesion pixel (first matching class wins)
    cls = np.full(L.shape, 7, np.uint8)                                   # other
    rules = [
        (L < 25.0),                                                         # dark / black necrosis
        (C < 12.0) & (L > 70.0),                                            # white powder / mycelium
        (C < 12.0),                                                         # grey centres, buff
        (ang >= 300.0) | (ang < 30.0),                                      # purple / red
        (ang < 78.0) & (L >= 55.0) & (C > 35.0),                            # orange rust
        (ang < 78.0),                                                       # brown / tan
        (ang < 105.0),                                                      # yellow chlorosis
    ]
    for i in range(len(rules) - 1, -1, -1):
        cls[rules[i]] = i
    counts = np.bincount(cls[les], minlength=len(LESION_COLOURS))
    for name, n in zip(LESION_COLOURS, counts):
        feats[name] = float(n) / n_les

    # Spots vs patches, elongation
    n_lbl, labels, stats, _ = cv2.connectedComponentsWithStats(lesion, connectivity=8)
    areas = stats[1:, cv2.CC_STAT_AREA].astype(float)
    if len(areas):
        feats["n_spots"] = int(len(areas))
        feats["largest_share"] = float(areas.max() / areas.sum())
        feats["mean_spot_pct"] = float(100.0 * areas.mean() / n_tis)
        elong_area = 0.0
        for i in np.where(areas >= 30)[0]:
            ys, xs = np.nonzero(labels == i + 1)
            (_, _), (rw, rh), _ = cv2.minAreaRect(np.column_stack([xs, ys]).astype(np.float32))
            if min(rw, rh) > 0 and max(rw, rh) / min(rw, rh) >= 2.5:
                elong_area += areas[i]
        feats["elongated"] = float(elong_area / areas.sum())

    # Yellow halo: dark/brown spot cores whose rim (just inside and outside) is yellow
    k5 = np.ones((5, 5), np.uint8)
    core = cv2.erode(lesion, k5) > 0
    rim = (cv2.dilate(lesion, k5) > 0) & ~core & tis
    if core.any() and rim.any():
        core_brown = float(np.isin(cls[core], (0, 5)).mean())
        rim_yellow = float(((ang[rim] >= 70.0) & (ang[rim] < 105.0) & (C[rim] > 15.0)).mean())
        feats["halo"] = core_brown * rim_yellow

    # Margin start: share of lesion in the outer band of the tissue vs what chance would give
    kb = max(3, int(min(L.shape) * 0.04))
    band = tis & ~(cv2.erode(tissue, np.ones((kb, kb), np.uint8)) > 0)
    if band.any():
        feats["edge_bias"] = float((les & band).sum() / n_les) / max(1e-6, float(band.sum()) / n_tis)

    return {k: (round(v, 3) if isinstance(v, float) else v) for k, v in feats.items()}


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
    if h < 32 or w < 32:
        raise ValueError(f"Image resolution is too small ({w}x{h}). Minimum supported size is 32x32 pixels.")

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    hist = np.bincount(gray.ravel(), minlength=256).astype(np.float64)
    hist /= max(1.0, float(hist.sum()))
    nz = hist[hist > 0]
    entropy = float(-np.sum(nz * np.log2(nz)))
    gray_std = float(gray.std())
    lap_var = float(cv2.Laplacian(gray, cv2.CV_32F).var())
    if entropy < 1.5 or (gray_std < 5.0 and lap_var < 3.0):
        raise ValueError(
            "Uploaded image appears uniform, blank, or too low-detail to be a crop specimen photo. "
            "Please upload a clear close-up photo of an affected leaf, fruit, stem, or root."
        )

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
    try:
        cv2.grabCut(small_img, mask, rect, bgdModel, fgdModel, 2, cv2.GC_INIT_WITH_RECT)
        small_organ_mask = np.where((mask == 1) | (mask == 3), 255, 0).astype('uint8')
    except cv2.error as exc:
        logger.warning("GrabCut skipped (%s); falling back to central organ mask.", exc)
        small_organ_mask = np.zeros(small_img.shape[:2], np.uint8)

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
        "lesion_features": lesion_features(small_img, small_lesion, small_tissue),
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
        "possibleDiseases": [],
        "visibleSymptoms": "",
    }


def _vision_pick_sync(image_bytes: bytes, candidates: List[Dict[str, Any]], target_crop: str,
                      organ_name_bn: str, features: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    data_url = _image_data_url(image_bytes)
    if not data_url:
        return None

    options = "\n".join(f"- {c['id']}: {c.get('name_en')} — {c.get('symptoms_en')}" for c in candidates) or "- (none)"
    prompt = (
        f"You are an expert plant pathologist in Bangladesh. The photo shows the {organ_name_bn} of a "
        f"{target_crop} plant that our lesion detector found damaged "
        f"({(features or {}).get('damage', 0):.0f}% of the visible tissue).\n\n"
        "Step 1 — diagnose it yourself from what you can see (spot shape, colour, rings, halos, "
        "sunken areas, powder, mould, curling, holes, insects). Name the specific disease, pest or "
        "disorder; you are NOT limited to any list.\n"
        "Step 2 — our verified database lists these problems for this crop:\n"
        f"{options}\n"
        "If your diagnosis is the SAME problem as one entry, give that id. If none of them is the "
        "same problem, give \"none\" — do not force a look-alike match (e.g. anthracnose is not "
        "early blight even though both can show rings).\n\n"
        "Reply with JSON only: {\"visible_symptoms\": \"one sentence\", \"diagnosis\": "
        "{\"name_en\": \"English common name incl. crop\", \"name_bn\": \"Bengali common name\", "
        "\"pathogen\": \"scientific name or cause\", \"cause_type\": \"one of "
        + "|".join(CAUSE_TYPES) + "\", \"confidence\": 0..1}, \"matched_id\": \"<id from the list> "
        "or none\"}"
    )
    from groq import Groq
    client = Groq(api_key=GROQ_API_KEY)
    completion = client.chat.completions.create(
        model=GROQ_VISION_MODEL,
        messages=[{"role": "user", "content": [
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": {"url": data_url}},
        ]}],
        response_format={"type": "json_object"},
        temperature=0.0,
        max_completion_tokens=700,   # Groq's free tier refuses requests that may write more than 1000 tokens
    )
    res = json.loads(completion.choices[0].message.content)
    if not isinstance(res, dict):
        return None
    diag = res.get("diagnosis") if isinstance(res.get("diagnosis"), dict) else {}
    try:
        conf = min(1.0, max(0.0, float(diag.get("confidence", 0.0))))
    except (TypeError, ValueError):
        conf = 0.0
    cause = str(diag.get("cause_type") or "unknown").strip().lower()
    diagnosis = {
        "name_en": str(diag.get("name_en") or "").strip()[:120],
        "name_bn": str(diag.get("name_bn") or "").strip()[:120],
        "pathogen": str(diag.get("pathogen") or "").strip()[:120],
        "cause_type": cause if cause in CAUSE_TYPES else "unknown",
        "confidence": conf,
    }
    matched = res.get("matched_id")
    valid = {c["id"] for c in candidates}
    ranked = [{"id": matched, "confidence": conf}] if matched in valid else []
    return {"ranked": ranked, "diagnosis": diagnosis,
            "visible_symptoms": str(res.get("visible_symptoms") or "")[:300]}


async def pick_disease_with_vision(image_bytes: bytes, candidates: List[Dict[str, Any]], target_crop: str,
                                   organ_name_bn: str, features: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """
    Shows the photo to an image-capable Groq model: it names the problem freely, then says
    which verified-dataset entry (if any) is the same problem. Returns
    {"ranked": [{"id", "confidence"}] (empty when nothing in the list matches),
     "diagnosis": {name_en, name_bn, pathogen, cause_type, confidence}, "visible_symptoms"}
    or None when unavailable.
    """
    if not (GROQ_API_KEY and GROQ_VISION_MODEL and image_bytes):
        return None
    try:
        import asyncio
        return await asyncio.to_thread(_vision_pick_sync, image_bytes, candidates, target_crop,
                                       organ_name_bn, features)
    except Exception as e:
        logger.warning(f"Groq vision disease pick failed ({GROQ_VISION_MODEL}): {e}. Using symptom ranking.")
        return None


def _possible_diseases(ranked: List[Dict[str, Any]], choice: Optional[Dict[str, Any]],
                       language: str, top_k: int = 3) -> List[Dict[str, Any]]:
    """Top possible diseases for the UI: the vision model's order when it answered, else the symptom match."""
    by_id = {r["disease"]["id"]: r for r in ranked}
    if choice and choice.get("ranked"):
        first = [(by_id[c["id"]]["disease"], c["confidence"]) for c in choice["ranked"] if c["id"] in by_id]
        rest_share = max(0.0, 1.0 - sum(c for _, c in first))
        total = sum(r["confidence"] for r in ranked if r["disease"]["id"] not in {d["id"] for d, _ in first}) or 1.0
        items = first + [(r["disease"], rest_share * r["confidence"] / total) for r in ranked
                         if r["disease"]["id"] not in {d["id"] for d, _ in first}]
        source = "vision"
    else:
        items = [(r["disease"], r["confidence"]) for r in ranked]
        source = "symptoms"
    out = []
    for d, conf in items[:top_k]:
        name = (f"{d.get('name_bn')} ({d.get('name_en')})" if language == "bn"
                else f"{d.get('name_en')} ({d.get('name_bn')})")
        out.append({"id": d.get("id"), "name": name, "confidence": round(float(conf), 2), "source": source})
    return out


_CAUSE_LABELS = {
    "fungal": ("ছত্রাকজনিত", "fungal"), "bacterial": ("ব্যাকটেরিয়াজনিত", "bacterial"),
    "viral": ("ভাইরাসজনিত", "viral"), "insect": ("পোকামাকড়জনিত", "insect pest"),
    "mite": ("মাকড়জনিত", "mite"), "nutrient": ("পুষ্টির অভাবজনিত", "nutrient deficiency"),
    "physiological": ("শারীরবৃত্তীয় (আবহাওয়া/যত্নজনিত)", "physiological"),
    "injury": ("আঘাতজনিত (রোগ নয়)", "injury (not a disease)"), "unknown": ("অজানা", "unknown"),
}


def _medicine_lines(meds: List[Dict[str, Any]], language: str) -> List[str]:
    lines = []
    for m in with_live_prices(meds):
        badge = f"[{m.get('badge_bn', 'অনুমোদিত')}] " if language == "bn" else f"[{m.get('badge_en', 'Approved')}] "
        p_str = price_label(m, language)
        dose = m.get("dosage_bn" if language == "bn" else "dosage_en", "")
        label = "প্রয়োগ মাত্রা" if language == "bn" else "Dose"
        lines.append(f"• {badge}{m.get('brand_name')} ({m.get('company')}):\n  {label}: {dose}{p_str}")
    return lines


async def build_unlisted_result(choice: Dict[str, Any], target_crop: str, organ_name_bn: str, part_key: str,
                                severity: str, damage_pct: float, temp: float, humidity: float,
                                language: str, from_model: bool = False) -> Dict[str, Any]:
    """
    Result for a problem the vision model recognised that is not in our verified dataset. The
    name comes from the model; treatment is class-level and dataset-backed (generic_treatment),
    never a brand the model made up. Low-confidence answers are shown as unidentified.
    """
    bn = language == "bn"
    dx = choice["diagnosis"]
    sure = bool(dx["name_en"]) and dx["confidence"] >= 0.35
    cause = dx["cause_type"] if sure else "unknown"
    g = generic_treatment(cause, dx["name_en"])
    cause_bn, cause_en = _CAUSE_LABELS.get(g["cause_type"], _CAUSE_LABELS["unknown"])
    # The generic medicines are foliar sprays. A tuber, root or soil-borne problem (common scab,
    # rots in the soil) is not cured by spraying the leaves, so give no spray and say what helps
    text = f"{dx.get('name_en') or ''} {dx.get('pathogen') or ''} {choice.get('visible_symptoms') or ''}".lower()
    if part_key == "root" or any(w in text for w in ("tuber", "root", "rhizome", "bulb", "corm", "soil-borne",
                                                     "soilborne", "streptomyces", "nematode")):
        g = dict(g, medicines=[], phi_days=0,
                 organic_bn="আক্রান্ত কন্দ বা শিকড় বীজ হিসেবে ব্যবহার করবেন না; শোধন করা সুস্থ বীজ লাগান। জমিতে পানি জমতে দেবেন না, আবার কন্দ গঠনের সময় মাটি যেন একেবারে শুকিয়ে না যায়। একই জমিতে বারবার একই ফসল না করে শস্য পর্যায় মেনে চলুন। এটি মাটি বা বীজবাহিত সমস্যা, পাতায় স্প্রে করে সারে না; বীজ ও মাটি শোধনের জন্য উপসহকারী কৃষি কর্মকর্তার পরামর্শ নিন।",
                 organic_en="Do not use affected tubers or roots as seed; plant treated, healthy seed. Avoid waterlogging, but do not let the soil dry out while tubers form. Rotate crops. This is a soil- or seed-borne problem that leaf sprays do not cure; ask your local agriculture officer about seed and soil treatment.")
    care = choice.get("care")      # our model's class says a spray is the wrong answer (organ_classes.json)
    if care:
        g = dict(g, medicines=[], phi_days=0, organic_bn=care[0], organic_en=care[1])

    if sure:
        name_bn = dx["name_bn"] or dx["name_en"]
        name = f"{name_bn} ({dx['name_en']})" if bn else f"{dx['name_en']} ({name_bn})"
    else:
        name = "রোগটি নিশ্চিতভাবে চেনা যায়নি (Unidentified problem)" if bn else "Unidentified problem (রোগটি নিশ্চিতভাবে চেনা যায়নি)"

    if care:
        description = (
            f"অঙ্কুরের নিজস্ব রোগ-শনাক্তকরণ মডেল ছবি দেখে এটি শনাক্ত করেছে; এটি একটি {cause_bn} সমস্যা। এই সমস্যায় রাসায়নিক স্প্রে কাজ করে না বা দরকার নেই, তাই নিচে কী করতে হবে তা দেওয়া হলো।"
            if bn else
            f"ONKUR's own disease model identified this from the photo; it is a {cause_en} problem. A chemical spray does not help here, so what to do is given below."
        )
    elif from_model:
        description = (
            f"অঙ্কুরের নিজস্ব রোগ-শনাক্তকরণ মডেল ছবি দেখে এটি শনাক্ত করেছে; এটি একটি {cause_bn} সমস্যা। এই রোগের জন্য যাচাই করা নির্দিষ্ট ওষুধ এখনো আমাদের তালিকায় যোগ হয়নি, তাই এই ধরনের রোগের সাধারণ পরামর্শ দেওয়া হলো।"
            if bn else
            f"ONKUR's own disease model identified this from the photo; it is a {cause_en} problem. A verified disease-specific medicine is not in our list yet, so guidance for this type of problem is given."
        )
    else:
        description = (
            f"ছবি দেখে এআই-এর মতে এটি একটি {cause_bn} সমস্যা। রোগটি আমাদের যাচাই করা রোগ-তালিকায় নেই, তাই নির্দিষ্ট ওষুধের বদলে সাধারণ পরামর্শ দেওয়া হলো।"
            if bn else
            f"From the photo, the AI judges this to be a {cause_en} problem. It is not in our verified disease list, so general guidance is given instead of a disease-specific medicine."
        )
    if cause in ("fungal", "bacterial"):
        root_cause = (f"বর্তমান আর্দ্রতা ({humidity}%) ও তাপমাত্রা ({temp}°C) {cause_bn} রোগ ছড়ানোর জন্য অনুকূল হতে পারে; পাতা ভেজা থাকলে সংক্রমণ দ্রুত বাড়ে।"
                      if bn else f"Current humidity ({humidity}%) and temperature ({temp}°C) can favour {cause_en} disease; wet foliage speeds up infection.")
    else:
        root_cause = ""

    # Optional prose from the text model; it may not name any chemical (that part stays ours)
    if GROQ_API_KEY and sure:
        try:
            from groq import Groq
            import asyncio
            client = Groq(api_key=GROQ_API_KEY)
            ask = (
                f"Crop: {target_crop}. Organ: {organ_name_bn}. Diagnosis from the photo: {dx['name_en']} "
                f"({dx['pathogen'] or 'cause unknown'}), a {cause_en} problem. Visible: {choice['visible_symptoms'] or 'not described'}. "
                f"Weather: {temp}°C, {humidity}% humidity. Write for a Bangladeshi smallholder farmer in "
                f"{'Bengali' if bn else 'English'}. Reply JSON with keys 'description' (2-3 sentences: what this "
                f"problem is and its typical signs) and 'root_cause' (1-2 sentences: how weather or field "
                f"conditions favour it). Do NOT mention any pesticide, fungicide, chemical or brand name."
            )
            completion = await asyncio.to_thread(
                client.chat.completions.create, model=GROQ_LLM_MODEL,
                messages=[{"role": "user", "content": ask}],
                response_format={"type": "json_object"}, temperature=0.2)
            prose = json.loads(completion.choices[0].message.content)
            if isinstance(prose, dict):
                note = (("এই সমস্যায় রাসায়নিক স্প্রে কাজ করে না বা দরকার নেই, তাই নিচে কী করতে হবে তা দেওয়া হলো।" if bn
                         else "A chemical spray does not help here, so what to do is given below.")
                        if care else
                        ("এই রোগের যাচাই করা নির্দিষ্ট ওষুধ এখনো তালিকায় নেই, তাই নিচে সাধারণ পরামর্শ দেওয়া হলো।" if bn
                         else "A verified disease-specific medicine is not in our list yet, so general guidance is given below.")
                        if from_model else
                        ("এটি আমাদের যাচাই করা রোগ-তালিকায় নেই, তাই নিচে সাধারণ পরামর্শ দেওয়া হলো।" if bn
                         else "It is not in our verified disease list, so general guidance is given below."))
                if prose.get("description"):
                    description = f"{str(prose['description']).strip()} {note}"
                if prose.get("root_cause"):
                    root_cause = str(prose["root_cause"]).strip()
        except Exception as e:
            logger.warning(f"Groq prose for unlisted disease failed: {e}")

    meds = g["medicines"]
    if meds:
        header = ("এই রোগের জন্য নির্দিষ্ট ওষুধ আমাদের তালিকায় নেই। এই ধরনের রোগে সাধারণভাবে ব্যবহৃত, তালিকাভুক্ত ওষুধ:"
                  if bn else "No disease-specific medicine is in our list. Commonly used, listed products for this type of problem:")
        chem = header + "\n\n" + "\n\n".join(_medicine_lines(meds, language))
    elif care:
        chem = ("এই সমস্যায় রাসায়নিক স্প্রে করবেন না; ওপরের পরিচর্যাগুলো মেনে চলুন।"
                if bn else "Do not spray chemicals for this problem; follow the care steps above.")
    else:
        chem = ("অনুমানে কোনো রাসায়নিক স্প্রে করবেন না। সঠিক ওষুধের জন্য উপসহকারী কৃষি কর্মকর্তাকে দেখান।"
                if bn else "Do not spray any chemical on a guess. Ask your local agriculture officer for the right product.")

    crop_display = target_crop if target_crop != "Auto-Deduce from Visual Profile" else ("অজানা ফসল" if bn else "Unknown crop")
    return {
        "id": "unlisted",
        "name": name,
        "cropType": crop_display,
        "plantPart": organ_name_bn if bn else f"{part_key.capitalize()} ({organ_name_bn})",
        "pathogen": dx["pathogen"] if sure else "",
        "severity": severity,
        "damagePercentage": damage_pct,
        "description": description,
        "root_cause": root_cause,
        "organicRemedy": g["organic_bn"] if bn else g["organic_en"],
        "chemicalRemedy": chem,
        "commercialMedicines": meds,
        "phiDays": g["phi_days"],
        "sprayAdvice": g["spray_bn"] if bn else g["spray_en"],
        "possibleDiseases": [],
        "visibleSymptoms": choice["visible_symptoms"],
        "inDatabase": False,
        "causeType": g["cause_type"],
        "careOnly": bool(care),
    }


def _build_uncertain_care_result(
    possible: List[Dict[str, Any]],
    target_crop: str,
    organ_name_bn: str,
    part_key: str,
    severity: str,
    damage_pct: float,
    temp: float,
    humidity: float,
    language: str,
    model_pred: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Safe Responsible-AI result when neither ONKUR's ONNX models (above threshold) nor Groq Vision
    could confirm a diagnosis: shows closest matches and sanitation care only, never guessing chemicals.
    """
    bn = language == "bn"
    crop_display = target_crop if target_crop != "Auto-Deduce from Visual Profile" else ("অজানা ফসল" if bn else "Unknown crop")
    top_names = ", ".join(p["name"] for p in possible[:2] if p.get("name"))
    name = (
        f"নিশ্চিত রোগ শনাক্ত হয়নি — সম্ভাব্য: {possible[0]['name']}"
        if bn and possible
        else ("রোগটি নিশ্চিতভাবে চেনা যায়নি (Unidentified)" if bn
              else f"Uncertain diagnosis — closest: {possible[0]['name']}" if possible
              else "Uncertain diagnosis (নিশ্চিত হওয়া যায়নি)")
    )
    closest_note_bn = f" সবচেয়ে কাছাকাছি সম্ভাব্য লক্ষণ: {top_names}।" if top_names else ""
    closest_note_en = f" Closest possible matches: {top_names}." if top_names else ""
    description = (
        f"ছবিটি থেকে আমাদের রোগ-শনাক্তকরণ মডেল বা ভিশন এআই নিশ্চিতভাবে কোনো একক রোগ আলাদা করতে পারেনি ({damage_pct}% দাগ/ক্ষতি দৃশ্যমান)।{closest_note_bn} অনুমানের ওপর ভিত্তি করে রাসায়নিক কীটনাশক স্প্রে করা নিরাপদ নয়।"
        if bn else
        f"Neither our disease model nor the vision verifier could confirm a single diagnosis with high confidence ({damage_pct}% surface damage observed).{closest_note_en} Guessing a chemical spray is unsafe."
    )
    organic = (
        "আক্রান্ত পাতা বা অংশ সাবধানে আলাদা করে ধ্বংস করুন যাতে রোগ না ছড়ায়। গাছের গোড়ায় পরিমিত সেচ দিন, জমিতে পানি জমতে দেবেন না এবং ভালো আলো-বাতাসের ব্যবস্থা রাখুন। চূড়ান্ত শনাক্তকরণের জন্য আক্রান্ত নমুনা স্থানীয় উপসহকারী কৃষি কর্মকর্তা (SAAO)-কে দেখান।"
        if bn else
        "Carefully remove heavily affected leaves or plant parts to slow spread. Irrigate at the root zone rather than overhead, prevent waterlogging, and maintain airflow. Show a fresh sample to your local agriculture officer (SAAO) before applying any treatment."
    )
    chemical = (
        "রোগ নিশ্চিত না হয়ে অনুমানে কোনো রাসায়নিক ছত্রাকনাশক বা কীটনাশক স্প্রে করবেন না। স্পষ্ট দিনের আলোয় কাছ থেকে আরেকটি ছবি তুলে আবার স্ক্যান করুন অথবা কৃষি কর্মকর্তার পরামর্শ নিন।"
        if bn else
        "Do not spray any fungicide or pesticide on a guess. Retake a clear close-up photo in daylight and scan again, or consult your local agriculture officer."
    )
    spray = (
        "রোগ নিশ্চিত না হওয়া পর্যন্ত স্প্রে স্থগিত রাখুন।"
        if bn else
        "Hold chemical spraying until diagnosis is confirmed."
    )
    root_cause = (
        f"বর্তমান আবহাওয়া ({temp}°C, {humidity}% আর্দ্রতা) ও পাতার দাগ পর্যবেক্ষণ করা হয়েছে, তবে নিশ্চিত রোগ নির্ণয়ের জন্য আরও স্পষ্ট ছবি বা মাঠ-পরীক্ষা প্রয়োজন।"
        if bn else
        f"Current conditions ({temp}°C, {humidity}% humidity) and surface lesions were recorded, but a clearer photo or field inspection is needed for confirmation."
    )
    res = {
        "id": "uncertain",
        "name": name,
        "cropType": crop_display,
        "plantPart": organ_name_bn if bn else f"{part_key.capitalize()} ({organ_name_bn})",
        "pathogen": "",
        "severity": severity,
        "damagePercentage": damage_pct,
        "description": description,
        "root_cause": root_cause,
        "organicRemedy": organic,
        "chemicalRemedy": chemical,
        "commercialMedicines": [],
        "phiDays": 0,
        "sprayAdvice": spray,
        "possibleDiseases": possible,
        "visibleSymptoms": "",
        "inDatabase": False,
        "causeType": "unknown",
        "careOnly": True,
        "diagnosedBy": "symptom-fallback-unsure",
    }
    if model_pred:
        res.update(_model_fields(model_pred))
    return res


def _image_data_url(image_bytes: bytes, max_side: int = 768) -> Optional[str]:
    img = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        return None
    scale = float(max_side) / max(img.shape[:2])
    if scale < 1.0:
        img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 85])
    return ("data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")) if ok else None


def _vision_tiebreak_sync(image_bytes: bytes, options: List[Dict[str, Any]], target_crop: str,
                          organ_name_bn: str) -> Optional[str]:
    """
    Asks the vision model which of the crop's model classes (leaf, fruit, stem or tuber) the photo shows.
    It may also answer "other" (none of these), which returns "other".
    """
    data_url = _image_data_url(image_bytes)
    if not data_url:
        return None
    listing = "\n".join(f"- {o['id']}: {o.get('name_en')}"
                        f"{' [' + o['part'] + ']' if o.get('part') else ' [leaf]'} ({o.get('pathogen') or o.get('cause_type')})"
                        for o in options)
    parts = {o.get("part") or "leaf" for o in options}
    other = ("- other: the photo is not a leaf (for example a fruit, stem or root), or it shows none of these\n"
             if parts == {"leaf"} else "- other: the photo shows a plant part or a problem that is not in this list\n")
    prompt = (
        f"You are an expert plant pathologist in Bangladesh. The photo shows the {organ_name_bn} of a "
        f"{target_crop} plant. Our disease model is unsure. Options (the plant part is in brackets):\n{listing}\n"
        + other +
        "Look at the photo and choose the ONE option it shows. Reply with JSON only: {\"choice\": \"<id>\"}"
    )
    from groq import Groq
    client = Groq(api_key=GROQ_API_KEY)
    completion = client.chat.completions.create(
        model=GROQ_VISION_MODEL,
        messages=[{"role": "user", "content": [
            {"type": "text", "text": prompt},
            {"type": "image_url", "image_url": {"url": data_url}},
        ]}],
        response_format={"type": "json_object"},
        temperature=0.0,
        max_completion_tokens=60,
    )
    res = json.loads(completion.choices[0].message.content)
    pick = res.get("choice") if isinstance(res, dict) else None
    if pick == "other":
        return "other"
    return pick if pick in {o["id"] for o in options} else None


async def run_leaf_model(image_bytes: Optional[bytes], crop_hint: Optional[str], part_key: str,
                         target_crop: str, organ_name_bn: str) -> Optional[Dict[str, Any]]:
    """
    ONKUR's own classifiers: the leaf model for leaf photos, the fruit, stem and tuber model for those
    parts, and both when the part is "auto". When the best answer is below its model's threshold, or
    both models ran (the photo could be either a leaf or another part), the vision model picks among
    their classes or says the photo is none of them. If vision gives no answer (no key, quota used up),
    the best model answer is kept when it is at least leaf_model.TIE_BREAK_BELOW sure. None when not
    applicable.
    """
    if not image_bytes:
        return None
    import asyncio
    runs = []
    if part_key in ("leaf", "auto") and leaf_model.supports(crop_hint):
        runs.append(("leaf", None))
    if part_key in leaf_model.ORGAN_PARTS and leaf_model.supports(crop_hint, "organ"):
        runs.append(("organ", leaf_model.ORGAN_PARTS[part_key]))
    preds = {}
    for which, parts in runs:
        try:
            p = await asyncio.to_thread(leaf_model.predict, image_bytes, crop_hint, 3, which, parts)
        except Exception as e:
            logger.warning(f"{which} model failed: {e}")
            p = None
        if p:
            p["parts"] = parts
            preds[which] = p
    if not preds:
        return None
    pred = max(preds.values(), key=lambda p: p["confidence"])
    pred["decided_by"] = "model"
    if len(preds) > 1 or pred["confidence"] < leaf_model.tie_break_below(pred.get("crop"), pred["model"]):
        # Unsure (often a busy field photo, or another part of the plant): the vision model chooses among
        # ALL of this crop's classes, which on field photos was right far more often than the model's top two
        pick, every = None, []
        if GROQ_API_KEY and GROQ_VISION_MODEL:
            try:
                for which, p in preds.items():
                    full = leaf_model.predict(image_bytes, crop_hint, 100, which, p["parts"]) or {"top": []}
                    every += [dict(o, model=which) for o in full["top"]]
                pick = await asyncio.to_thread(_vision_tiebreak_sync, image_bytes, every, target_crop, organ_name_bn)
            except Exception as e:
                logger.warning(f"Vision tie-break failed: {e}")
        unsure = pred["confidence"] < leaf_model.TIE_BREAK_BELOW
        if pick == "other" or (pick is None and part_key == "auto" and unsure):
            return None            # not a problem our models know: the vision path diagnoses it
        if pick:
            src = next(o for o in every if o["id"] == pick)
            pred = preds[src["model"]]
            pred["decided_by"] = "model+vision"
            if pick not in {o["id"] for o in pred["top"]}:
                pred["top"] = [src] + pred["top"][:2]
            if pick != pred["class_id"]:
                pred["top"] = sorted(pred["top"], key=lambda o: o["id"] != pick)
                pred["class_id"] = pick
                pred["info"] = leaf_model.class_info(pick, src["model"])
    return pred


def _model_possible(pred: Dict[str, Any], language: str) -> List[Dict[str, Any]]:
    out = []
    for t in pred["top"]:
        name = (f"{t.get('name_bn')} ({t.get('name_en')})" if language == "bn"
                else f"{t.get('name_en')} ({t.get('name_bn')})")
        out.append({"id": t["id"], "name": name, "confidence": round(float(t["confidence"]), 2), "source": "model"})
    return out


def _model_fields(pred: Dict[str, Any]) -> Dict[str, Any]:
    # diagnosedBy keeps the "onkur-leaf-model" prefix the app looks for; modelKind says which of our models
    return {"diagnosedBy": "onkur-leaf-model" if pred["decided_by"] == "model" else "onkur-leaf-model+vision",
            "modelKind": pred.get("model", "leaf"),
            "modelClass": pred["class_id"], "modelConfidence": round(float(pred["top"][0]["confidence"]), 3)}


async def diagnose_pathology_with_ai(
    cv_metrics: Dict[str, Any],
    crop_hint: Optional[str] = None,
    weather_data: Optional[Dict[str, Any]] = None,
    union_name: str = "Rangpur Sadar",
    language: str = "bn",
    plant_part: Optional[str] = "auto",
    image_bytes: Optional[bytes] = None,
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

    # Our own leaf model first (crops it was trained on); it decides healthy vs. which disease
    model_pred = await run_leaf_model(image_bytes, crop_hint, part_key, target_crop, organ_name_bn)
    model_top = model_pred["top"][0] if model_pred else None
    model_confirmed = bool(model_pred) and (
        model_pred.get("decided_by") == "model+vision"
        or float(model_pred.get("confidence", 0.0)) >= leaf_model.tie_break_below(
            model_pred.get("crop"), model_pred.get("model", "leaf")
        )
    )
    if model_top and model_confirmed and model_top.get("cause_type") == "healthy":
        res = build_healthy_result(target_crop=target_crop, organ_name_bn=organ_name_bn, part_key=part_key,
                                   damage_pct=damage_pct, temp=temp, humidity=humidity, language=language)
        res.update(_model_fields(model_pred))
        return res
    if model_top and severity == "Healthy":
        severity = "Mild"    # the model sees a problem the colour-based lesion detector missed

    # Healthy organ: never name a disease or prescribe medicine (no LLM call either)
    if severity == "Healthy" and not model_top:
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
        max_results=6 if target_crop == "Auto-Deduce from Visual Profile" else 50,
        visual_traits=color_profile
    )
    if model_top and model_confirmed:
        db_entry = (next((d for d in load_pathology_db() if d.get("id") == model_top.get("db_id")), None)
                    or model_class_entry(model_top["id"], model_top))
        if not db_entry:
            # Recognised by our model; no medicine fits (nutrient / care problems) -> class-level advice
            choice = {"diagnosis": {"name_en": model_top.get("name_en", ""), "name_bn": model_top.get("name_bn", ""),
                                    "pathogen": model_top.get("pathogen", ""),
                                    "cause_type": model_top.get("cause_type", "unknown"), "confidence": 1.0},
                      "visible_symptoms": "",
                      "care": (model_top["care_bn"], model_top["care_en"]) if model_top.get("care_only") else None}
            res = await build_unlisted_result(
                choice, target_crop=target_crop, organ_name_bn=organ_name_bn, part_key=part_key,
                severity=severity, damage_pct=damage_pct, temp=temp, humidity=humidity, language=language,
                from_model=True)
            res.update(_model_fields(model_pred))
            res["id"] = model_top["id"]
            res["possibleDiseases"] = _model_possible(model_pred, language)
            return res
        candidates = [db_entry] + [c for c in candidates if c.get("id") != db_entry["id"]]
        ranked, choice = [], None
    else:
        # Order the crop's diseases by how well the measured lesions match their described symptoms
        ranked = rank_candidates(candidates, cv_metrics.get("lesion_features"), part_key, top_k=len(candidates))
        if ranked:
            candidates = [r["disease"] for r in ranked]
        choice = await pick_disease_with_vision(image_bytes, candidates[:12], target_crop, organ_name_bn,
                                                cv_metrics.get("lesion_features")) if image_bytes else None
    if choice and not choice["ranked"]:
        if choice["diagnosis"]["cause_type"] != "healthy":
            # The AI recognised a problem that is not in our verified dataset: name it, but give
            # only class-level, dataset-backed advice instead of a look-alike disease's medicine
            logger.info("Disease not in dataset: %s (%s) on %s", choice["diagnosis"]["name_en"],
                        choice["diagnosis"]["cause_type"], target_crop)
            return await build_unlisted_result(
                choice, target_crop=target_crop, organ_name_bn=organ_name_bn, part_key=part_key,
                severity=severity, damage_pct=damage_pct, temp=temp, humidity=humidity, language=language)
        choice = None      # the AI saw no disease although the detector did: keep the symptom ranking
    possible = _model_possible(model_pred, language) if model_pred else _possible_diseases(ranked, choice, language)
    if choice:
        picked = next(c for c in candidates if c["id"] == choice["ranked"][0]["id"])
        candidates = [picked] + [c for c in candidates if c is not picked]
    elif not model_confirmed:
        # Neither an ONNX classifier above threshold nor Groq Vision confirmed a disease:
        # return closest matches and safe care guidance instead of guessing chemicals.
        return _build_uncertain_care_result(
            possible=possible,
            target_crop=target_crop,
            organ_name_bn=organ_name_bn,
            part_key=part_key,
            severity=severity,
            damage_pct=damage_pct,
            temp=temp,
            humidity=humidity,
            language=language,
            model_pred=model_pred,
        )
    candidates = candidates[:4]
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
                f"1. The disease has already been identified from the photo: '{candidates[0]['id'] if candidates else 'unknown'}' ({candidates[0]['name_en'] if candidates else 'unknown'}). Write the advisory for THIS disease only; the other entries above are context, do not switch to them.\n"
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
            if candidates:
                # The disease is chosen from the photo (vision model / symptom match), not by
                # this text-only model: keep its prose, never let it swap the disease.
                top = candidates[0]
                res["id"] = top.get("id")
                res["name"] = (f"{top.get('name_bn')} ({top.get('name_en')})" if language == "bn"
                               else f"{top.get('name_en')} ({top.get('name_bn')})")
                res["pathogen"] = top.get("pathogen") or res.get("pathogen")
            res["possibleDiseases"] = possible
            res["visibleSymptoms"] = choice["visible_symptoms"] if choice else ""
            res["inDatabase"] = True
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
                meds_live = with_live_prices(matched_gt.get("commercial_medicines", []))
                res["commercialMedicines"] = meds_live
                if not res.get("phiDays") or res.get("phiDays") == 0:
                    res["phiDays"] = matched_gt.get("phi_days", 14)
                med_lines = []
                for m in meds_live:
                    badge = f"[{m.get('badge_bn', 'অনুমোদিত')}] " if language == 'bn' else f"[{m.get('badge_en', 'Approved')}] "
                    p_str = price_label(m, language)
                    dose = m.get('dosage_bn' if language == 'bn' else 'dosage_en')
                    med_lines.append(f"• {badge}{m.get('brand_name')} ({m.get('company')}):\n  প্রয়োগ মাত্রা: {dose}{p_str}")
                res["chemicalRemedy"] = "\n\n".join(med_lines)
                if matched_gt.get("label_check"):
                    note = (matched_gt.get("label_note") or LABEL_CHECK_NOTE)[0 if language == "bn" else 1]
                    res["chemicalRemedy"] += "\n\n" + note
                    res["labelNote"] = note
                    res["labelCheck"] = True

            if model_pred:
                res.update(_model_fields(model_pred))
            return res
        except Exception as e:
            logger.warning(f"Groq dynamic AI diagnosis error: {e}. Falling back to crop-specific pathology database.")

    # 2. Deterministic Fallback - the best symptom / vision match among the crop's diseases
    matched = candidates[0] if candidates else None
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
    meds = with_live_prices(matched.get("commercial_medicines", []))
    med_lines = []
    for m in meds:
        b_name = m.get("brand_name", "")
        comp = m.get("company", "")
        dose = m.get("dosage_bn" if language == "bn" else "dosage_en", "")
        badge = f"[{m.get('badge_bn', 'অনুমোদিত')}] " if language == 'bn' else f"[{m.get('badge_en', 'Approved')}] "
        p_str = price_label(m, language)
        med_lines.append(f"• {badge}{b_name} ({comp}):\n  প্রয়োগ মাত্রা: {dose}{p_str}")

    if med_lines and matched.get("label_check"):
        med_lines.append((matched.get("label_note") or LABEL_CHECK_NOTE)[0 if language == "bn" else 1])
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

    result = {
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
        "sprayAdvice": spray_text,
        "possibleDiseases": possible,
        "visibleSymptoms": choice["visible_symptoms"] if choice else "",
        "inDatabase": True,
    }
    if model_pred:
        result.update(_model_fields(model_pred))
    return result
