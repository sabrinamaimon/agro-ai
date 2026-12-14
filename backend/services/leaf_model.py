"""
ONKUR's own leaf-disease classifier (EfficientNet-B0, trained on Bangladeshi field datasets,
exported to ONNX). Only the classes of the crop the farmer selected can win, so a rice photo is
never called a mango disease, and there is always exactly one answer.

Files (backend/models/):
  onkur_leaf.onnx   the network
  labels.json       class order, crop of each class, input size, normalisation
and backend/data/leaf_classes.json for names, cause type and the medicine-database link.
"""
import json
import logging
import re
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional

import cv2
import numpy as np

from backend.config import DATA_DIR

logger = logging.getLogger(__name__)

MODEL_DIR = Path(__file__).resolve().parents[1] / "models"
MODEL_FILE = MODEL_DIR / "onkur_leaf.onnx"
LABELS_FILE = MODEL_DIR / "labels.json"
CLASSES_FILE = DATA_DIR / "leaf_classes.json"
# The fruit, stem and tuber model (same format; trained by tests/cv_eval/train/train.py --data organ)
ORGAN_MODEL_FILE = MODEL_DIR / "onkur_organ.onnx"
ORGAN_LABELS_FILE = MODEL_DIR / "organ_labels.json"
ORGAN_CLASSES_FILE = DATA_DIR / "organ_classes.json"

# Model crop key -> names the app or a farmer may use for it (English lower-case, Bengali as written).
CROP_ALIASES = {
    "rice": ["rice", "paddy", "dhan", "ধান"],
    "wheat": ["wheat", "gom", "গম"],
    "maize": ["maize", "corn", "bhutta", "ভুট্টা"],
    "potato": ["potato", "alu", "aloo", "আলু"],
    "tomato": ["tomato", "টমেটো"],
    "brinjal": ["brinjal", "eggplant", "begun", "বেগুন"],
    "chilli": ["chilli", "chili", "green chilli", "pepper", "morich", "মরিচ", "কাঁচা মরিচ"],
    "cucumber": ["cucumber", "shosha", "শসা"],
    "bottlegourd": ["bottle gourd", "bottlegourd", "lau", "লাউ"],
    "bittergourd": ["bitter gourd", "bittergourd", "korola", "করলা"],
    "pumpkin": ["pumpkin", "sweet gourd", "kumra", "মিষ্টি কুমড়া", "কুমড়া"],
    "ridgegourd": ["ridge gourd", "ridgegourd", "jhinga", "ঝিঙা", "ঝিঙ্গা"],
    "snakegourd": ["snake gourd", "snakegourd", "chichinga", "চিচিঙ্গা", "চিচিঙা"],
    "okra": ["okra", "ladyfinger", "dherosh", "ঢেঁড়স", "ঢ্যাঁড়শ", "ঢেঁড়শ"],
    "cauliflower": ["cauliflower", "fulkopi", "ফুলকপি"],
    "cabbage": ["cabbage", "badhakopi", "বাঁধাকপি"],
    "radish": ["radish", "mula", "মুলা"],
    "mango": ["mango", "aam", "আম"],
    "banana": ["banana", "kola", "কলা"],
    "papaya": ["papaya", "pepe", "পেঁপে"],
    "guava": ["guava", "peyara", "পেয়ারা"],
    "jackfruit": ["jackfruit", "kathal", "কাঁঠাল"],
    "lemon": ["lemon", "lime", "lebu", "লেবু"],
    "betelleaf": ["betel leaf", "betel", "betelleaf", "paan", "pan", "পান"],
    "lentil": ["lentil", "masur", "মসুর"],
    "mungbean": ["mung bean", "mungbean", "mung", "moong", "মুগ"],
    "sesame": ["sesame", "til", "তিল"],
    "jute": ["jute", "pat", "পাট"],
    "tea": ["tea", "cha", "চা"],
}
_ALIAS_TO_CROP = {a: c for c, names in CROP_ALIASES.items() for a in names}

# Below this the model's first choice is checked against its second by the vision model.
TIE_BREAK_BELOW = 0.60

# Crops whose training photos are weak (few distinct leaves, web pictures or mixed labels):
# the vision model double-checks every answer that is not near-certain.
WEAK_CROP_TIE_BREAK = {"cabbage": 0.90, "brinjal": 0.90, "tomato": 0.90, "bittergourd": 0.90, "maize": 0.90}

# Classes the model is never allowed to answer: their training photos show no visible sign of the
# disease, so a "yes" from the model would be a guess (brinjal white mold: 57 leaves, no mould visible).
DISABLED_CLASSES = {"brinjal-white-mold"}


# The fruit, stem and tuber model learnt from far fewer photos: the vision model checks any answer below this.
ORGAN_TIE_BREAK = 0.85

# The app's plant part -> parts of the fruit, stem and tuber model's classes that fit it.
ORGAN_PARTS = {"fruit": {"fruit", "tuber"}, "stem": {"stem"}, "root": {"tuber", "stem"},
               "auto": {"fruit", "tuber", "stem"}}


def tie_break_below(crop: Optional[str], which: str = "leaf") -> float:
    if which == "organ":
        return ORGAN_TIE_BREAK
    return WEAK_CROP_TIE_BREAK.get(crop or "", TIE_BREAK_BELOW)


class _Model:
    def __init__(self, which: str = "leaf"):
        self.which = which
        self.lock = threading.Lock()
        self.session = None
        self.labels: Dict[str, Any] = {}
        self.info: Dict[str, Dict[str, Any]] = {}
        self.failed = False

    def load(self) -> bool:
        if self.session is not None:
            return True
        if self.failed:
            return False
        with self.lock:
            if self.session is not None:
                return True
            try:
                import onnxruntime as ort
                # file paths read here (not at import) so a test can point them elsewhere first
                model_file, labels_file, classes_file = ((MODEL_FILE, LABELS_FILE, CLASSES_FILE) if self.which == "leaf"
                                                         else (ORGAN_MODEL_FILE, ORGAN_LABELS_FILE, ORGAN_CLASSES_FILE))
                self.labels = json.loads(labels_file.read_text(encoding="utf-8"))
                self.info = json.loads(classes_file.read_text(encoding="utf-8"))["classes"]
                opts = ort.SessionOptions()
                opts.intra_op_num_threads = 2
                self.session = ort.InferenceSession(str(model_file), opts, providers=["CPUExecutionProvider"])
                logger.info("%s model loaded: %d classes", self.which.capitalize(), len(self.labels["classes"]))
                return True
            except Exception as e:
                self.failed = True
                logger.warning("%s model unavailable (%s); using the vision model only.", self.which.capitalize(), e)
                return False


_MODEL = _Model("leaf")
_ORGAN = _Model("organ")


def _pick(which: str) -> _Model:
    return _ORGAN if which == "organ" else _MODEL


def crop_key(crop_text: Optional[str]) -> Optional[str]:
    """'Rice (Paddy) (ধান)', 'ধান (Rice)', 'Green Chilli' -> model crop key, or None if the model has no such crop."""
    if not crop_text:
        return None
    parts = [p.strip().lower() for p in re.split(r"[()/,|]", crop_text) if p.strip()]
    for p in parts:
        if p in _ALIAS_TO_CROP:
            return _ALIAS_TO_CROP[p]
    for p in parts:                      # 'Rice Paddy', 'Bottle Gourd Lau' ...
        for alias in sorted(_ALIAS_TO_CROP, key=len, reverse=True):
            if alias.isascii() and len(alias) > 3 and re.search(rf"\b{re.escape(alias)}\b", p):
                return _ALIAS_TO_CROP[alias]
    return None


def supports(crop_text: Optional[str], which: str = "leaf") -> bool:
    key, m = crop_key(crop_text), _pick(which)
    return bool(key) and m.load() and key in set(m.labels.get("crop_of", {}).values())


def _preprocess(image_bytes: bytes, size: int, mean, std) -> Optional[np.ndarray]:
    img = cv2.imdecode(np.frombuffer(image_bytes, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        return None
    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    h, w = img.shape[:2]
    s = size / min(h, w)                 # shorter side -> size, then centre crop (as in training eval)
    img = cv2.resize(img, (max(size, round(w * s)), max(size, round(h * s))),
                     interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_LINEAR)
    h, w = img.shape[:2]
    top, left = (h - size) // 2, (w - size) // 2
    img = img[top:top + size, left:left + size].astype(np.float32) / 255.0
    img = (img - np.array(mean, np.float32)) / np.array(std, np.float32)
    x = img.transpose(2, 0, 1)[None]
    return np.concatenate([x, x[..., ::-1]], axis=0).copy()   # original + horizontal flip


def predict(image_bytes: bytes, crop_text: Optional[str], top_k: int = 3, which: str = "leaf",
            parts: Optional[set] = None) -> Optional[Dict[str, Any]]:
    """
    Returns {"crop", "class_id", "confidence", "top": [{"id", "confidence", ...info}], "info"} or
    None when the model is missing, the crop is not one it knows, or the image cannot be read.
    """
    key, m = crop_key(crop_text), _pick(which)
    if not key or not image_bytes or not m.load():
        return None
    labels = m.labels
    classes: List[str] = labels["classes"]
    allowed = np.array([labels["crop_of"][c] == key and c not in DISABLED_CLASSES
                        and (parts is None or m.info.get(c, {}).get("part") in parts) for c in classes])
    if not allowed.any():
        return None
    x = _preprocess(image_bytes, labels["size"], labels["mean"], labels["std"])
    if x is None:
        return None
    sess = m.session
    logits = sess.run(None, {sess.get_inputs()[0].name: x})[0].mean(axis=0)
    logits = np.where(allowed, logits, -np.inf)
    p = np.exp(logits - logits[allowed].max())
    p = p / p.sum()
    order = [int(i) for i in np.argsort(-p) if allowed[i]][:top_k]
    top = [{"id": classes[i], "confidence": round(float(p[i]), 4), **m.info.get(classes[i], {})} for i in order]
    return {"crop": key, "class_id": top[0]["id"], "confidence": top[0]["confidence"], "top": top,
            "info": m.info.get(top[0]["id"], {}), "model": which}


def class_info(class_id: str, which: str = "leaf") -> Dict[str, Any]:
    m = _pick(which)
    m.load()
    return m.info.get(class_id, {})


def model_version() -> Dict[str, Any]:
    if not _MODEL.load():
        return {"available": False}
    crops = sorted(set(_MODEL.labels["crop_of"].values()))
    return {"available": True, "arch": _MODEL.labels.get("arch"), "classes": len(_MODEL.labels["classes"]),
            "crops": crops}
