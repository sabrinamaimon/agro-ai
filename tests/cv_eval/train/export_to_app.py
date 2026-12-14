"""
Puts a trained leaf model into the app:
  tests/cv_eval/data/models/onkur_leaf.onnx, labels.json -> backend/models/
  test_report.json (+ field_test.json with --with-field-test) -> backend/data/leaf_model_report.json
The report is what the accuracy page shows: held-out test accuracy per crop and per class,
with names, and how many photos each figure rests on.

With --organ, the fruit, stem and tuber model instead (models_organ -> onkur_organ.onnx,
organ_labels.json; organ_classes.json; report -> organ_model_report.json).

Run: venv-ml/bin/python -I tests/cv_eval/train/export_to_app.py [--organ]
"""
import csv
import json
import shutil
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
import sys as _sys
# --from <folder> exports another training round, e.g. --from models_v3
ORGAN = "--organ" in _sys.argv
MODELS = ROOT / "tests/cv_eval/data" / (_sys.argv[_sys.argv.index("--from") + 1] if "--from" in _sys.argv
                                        else "models_organ" if ORGAN else "models")
SPLITS = ROOT / "tests/cv_eval/data" / ("organ" if ORGAN else "prepared") / "splits.csv"
APP_MODELS = ROOT / "backend/models"
KIND = "organ" if ORGAN else "leaf"
REPORT = ROOT / f"backend/data/{KIND}_model_report.json"
APP_ONNX, APP_LABELS = ("onkur_organ.onnx", "organ_labels.json") if ORGAN else ("onkur_leaf.onnx", "labels.json")


def main():
    rep = json.loads((MODELS / "test_report.json").read_text())
    labels = json.loads((MODELS / "labels.json").read_text())
    info = json.loads((ROOT / f"backend/data/{KIND}_classes.json").read_text(encoding="utf-8"))["classes"]
    missing = [c for c in labels["classes"] if c not in info]
    if missing:
        raise SystemExit(f"{KIND}_classes.json has no entry for {missing}: run build_{KIND}_classes.py first")

    rows = list(csv.DictReader(open(SPLITS, encoding="utf-8")))
    split_n = Counter(r["split"] for r in rows)

    per_class = {}
    crop_tot = defaultdict(lambda: [0.0, 0, 0])   # correct, images, classes
    for c, v in rep["per_class"].items():
        i = info[c]
        per_class[c] = {"acc": round(v["acc"], 4), "test_images": v["test_images"], "crop": i["crop"],
                        **({"part": i["part"]} if ORGAN else {}),
                        "name_bn": i["name_bn"], "name_en": i["name_en"], "cause_type": i["cause_type"],
                        "confused_with": {k: n for k, n in v["confused_with"].items()}}
        t = crop_tot[i["crop"]]
        t[0] += v["acc"] * v["test_images"]
        t[1] += v["test_images"]
        t[2] += 1
    per_crop = {}
    for crop, (ok, n, k) in sorted(crop_tot.items()):
        any_cls = next(i for i in info.values() if i["crop"] == crop)
        per_crop[crop] = {"acc": round(ok / n, 4), "test_images": n, "classes": k,
                          "crop_bn": any_cls["crop_bn"], "crop_en": any_cls["crop_en"]}

    out = {
        "arch": rep["arch"], "input_size": rep["size"],
        "test_overall": round(rep["test_overall"], 4), "test_balanced": round(rep["test_balanced"], 4),
        "images": {"train": split_n["train"], "val": split_n["val"], "test": split_n["test"]},
        "classes": len(labels["classes"]),
        "problems": sum(1 for c in labels["classes"] if info[c]["cause_type"] != "healthy"),
        "crops": len(per_crop),
        "per_crop": per_crop, "per_class": per_class,
    }
    field = MODELS / "field_test.json"
    import sys
    if "--with-field-test" not in sys.argv:
        field = MODELS / "__not_shown__"      # the PlantDoc check stays an internal number
    if field.exists():
        out["field_test"] = json.loads(field.read_text())

    APP_MODELS.mkdir(exist_ok=True)
    shutil.copy2(MODELS / "onkur_leaf.onnx", APP_MODELS / APP_ONNX)
    shutil.copy2(MODELS / "labels.json", APP_MODELS / APP_LABELS)
    REPORT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"model + labels -> {APP_MODELS}; report -> {REPORT}")
    print(f"test {out['test_overall']:.1%} overall, {out['test_balanced']:.1%} balanced; "
          f"{out['crops']} crops, {out['problems']} problems")


if __name__ == "__main__":
    main()
