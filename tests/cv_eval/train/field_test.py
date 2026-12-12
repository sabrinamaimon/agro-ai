"""
Field test on photos from another source: the PlantDoc test split (field photos from the web,
not from any dataset the model was trained on). Only PlantDoc classes that match one of our
classes are used; the crop is given, as in the app.

Writes tests/cv_eval/data/models/field_test.json (read by export_to_app.py).
Run: venv-ml/bin/python -I tests/cv_eval/train/field_test.py
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

import backend.services.leaf_model as lm  # noqa: E402

# --from <folder> tests another training round, e.g. --from models_v3
MODELS = ROOT / "tests/cv_eval/data" / (sys.argv[sys.argv.index("--from") + 1] if "--from" in sys.argv else "models")
lm.MODEL_FILE, lm.LABELS_FILE = MODELS / "onkur_leaf.onnx", MODELS / "labels.json"
SRC = ROOT / "tests/cv_eval/data/plantdoc_src/test"

# PlantDoc folder -> (crop as the app sends it, our class)
MAP = {
    "Potato leaf early blight": ("Potato", "potato-early-blight"),
    "Potato leaf late blight": ("Potato", "potato-late-blight"),
    "Tomato Early blight leaf": ("Tomato", "tomato-early-blight"),
    "Tomato Septoria leaf spot": ("Tomato", "tomato-septoria-leaf-spot"),
    "Tomato leaf": ("Tomato", "tomato-healthy"),
    "Tomato leaf bacterial spot": ("Tomato", "tomato-bacterial-spot"),
    "Tomato leaf late blight": ("Tomato", "tomato-late-blight"),
    "Tomato leaf yellow virus": ("Tomato", "tomato-leaf-curl"),
    "Tomato mold leaf": ("Tomato", "tomato-leaf-mold"),
    "Corn Gray leaf spot": ("Maize", "maize-gray-leaf-spot"),
    "Corn leaf blight": ("Maize", "maize-leaf-blight"),
    "Corn rust leaf": ("Maize", "maize-common-rust"),
    "Bell_pepper leaf": ("Chilli", "chilli-healthy"),
    "Bell_pepper leaf spot": ("Chilli", "chilli-bacterial-spot"),
}


def main():
    lm._MODEL.load()
    known = set(lm._MODEL.labels["classes"])
    per = defaultdict(lambda: [0, 0])
    for folder, (crop, target) in MAP.items():
        if target not in known or not (SRC / folder).is_dir():
            continue
        for f in sorted((SRC / folder).iterdir()):
            if f.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
                continue
            out = lm.predict(f.read_bytes(), crop)
            if out is None:
                continue
            per[target][0] += out["class_id"] == target
            per[target][1] += 1
    ok = sum(v[0] for v in per.values())
    n = sum(v[1] for v in per.values())
    res = {"source": "PlantDoc test split (field photos, not used in training)", "images": n,
           "acc": round(ok / n, 4) if n else None,
           "per_class": {k: {"acc": round(a / b, 4), "images": b} for k, (a, b) in sorted(per.items())}}
    (MODELS / "field_test.json").write_text(json.dumps(res, indent=1))
    print(json.dumps(res, indent=1))


if __name__ == "__main__":
    main()
