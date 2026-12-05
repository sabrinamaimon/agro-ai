"""
Onkur computer-vision evaluation harness.

Run from the repository root:

    python -m tests.cv_eval.run_eval                  # synthetic leaves + bundled samples
    python -m tests.cv_eval.run_eval --set plantdoc   # also a labelled set in tests/cv_eval/data/plantdoc/
    python -m tests.cv_eval.run_eval --use-groq       # let the disease naming call Groq (default: offline fallback)
    python -m tests.cv_eval.run_eval --save           # also write tests/cv_eval/reports/<time>.json

A labelled set is a folder tests/cv_eval/data/<name>/ with a labels.csv:

    image,crop,plant_part,disease_id,mask
    img/001.jpg,Potato (আলু),leaf,potato-late-blight,masks/001.png
    img/002.jpg,Tomato (টমেটো),leaf,healthy,

  * disease_id is an id from backend/data/crop_disease_dataset.json, "healthy", or "unlisted"
    (diseased, but the disease is not in our dataset: counts for missed-disease, not for naming)
  * mask (optional) is a binary image, white = lesion; it enables pixel IoU / precision / recall
  * images in tests/cv_eval/data/ are git-ignored: keep third-party datasets out of the repo

Exit code is 1 when a synthetic check fails, so this can run in CI.
"""
import argparse
import asyncio
import csv
import json
import os
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent

parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
parser.add_argument("--set", action="append", default=[], help="labelled set name under tests/cv_eval/data/")
parser.add_argument("--use-groq", action="store_true", help="allow Groq calls for disease naming")
parser.add_argument("--save", action="store_true", help="write a JSON report to tests/cv_eval/reports/")
args = parser.parse_args()

# Must happen before backend.config is imported (load_dotenv does not override set variables)
if not args.use_groq:
    os.environ["GROQ_API_KEY"] = ""
sys.path.insert(0, str(ROOT))

import cv2  # noqa: E402
import numpy as np  # noqa: E402

import backend.services.vision_engine as ve  # noqa: E402
from backend.config import ANNOTATED_DIR, DATA_DIR  # noqa: E402
from tests.cv_eval.synthetic import CASES, render  # noqa: E402

FIXED_WEATHER = {"temperature": 26.0, "humidity": 80.0, "rainInHours": 12}
DAMAGE_TOLERANCE = 6.0    # percentage points allowed between measured and true damage
TMP_NAME = "cv_eval_tmp.jpg"

# Capture the working-resolution masks that analyze_crop_image computes
_captured = {}
_original_detect = ve.detect_lesion_mask


def _spy(small_img, organ, part_key):
    lesion, tissue = _original_detect(small_img, organ, part_key)
    _captured.update(shape=small_img.shape[:2], lesion=lesion, tissue=tissue)
    return lesion, tissue


ve.detect_lesion_mask = _spy


def analyse(image_bytes, plant_part="leaf"):
    _captured.clear()
    try:
        result = ve.analyze_crop_image(image_bytes, filename=TMP_NAME, plant_part=plant_part)
    finally:
        (ANNOTATED_DIR / f"annotated_{Path(TMP_NAME).stem}.jpg").unlink(missing_ok=True)
    return result, dict(_captured)


def fmt_row(cols, widths):
    return "  ".join(str(c)[:w].ljust(w) for c, w in zip(cols, widths))


# --------------------------------------------------------------------------- synthetic
def run_synthetic(report):
    print("\n=== Synthetic leaves (known lesion area) ===")
    widths = (32, 7, 9, 10, 6)
    print(fmt_row(("case", "truth", "measured", "severity", "check"), widths))
    failures = 0
    for case in CASES:
        image, truth = render(case)
        r, _ = analyse(image)
        measured, severity = r["damagePercentage"], r["severity"]
        if case.healthy:
            ok = severity == "Healthy"
        else:
            ok = severity != "Healthy" and abs(measured - truth) <= DAMAGE_TOLERANCE
        status = "ok" if ok else ("WEAK" if "known-weak" in case.tags else "FAIL")
        failures += status == "FAIL"
        print(fmt_row((case.name, f"{truth:.1f}%", f"{measured:.1f}%", severity, status), widths))
        report["synthetic"].append(dict(case=case.name, truth=round(truth, 1), measured=measured,
                                        severity=severity, status=status))
    return failures


# --------------------------------------------------------------------------- samples
def run_samples(report):
    print("\n=== Bundled sample photos (no ground truth; repeatability check) ===")
    failures = 0
    for path in sorted((DATA_DIR / "samples").glob("*.jpg")):
        data = path.read_bytes()
        a, _ = analyse(data)
        b, _ = analyse(data)
        same = a["damagePercentage"] == b["damagePercentage"]
        failures += not same
        print(f"{path.name:28s} {a['damagePercentage']:5.1f}%  {a['severity']:9s} "
              f"lesions={a['lesion_count']:<3d} repeatable={'yes' if same else 'NO'}")
        report["samples"].append(dict(image=path.name, measured=a["damagePercentage"],
                                      severity=a["severity"], repeatable=same))
    return failures


# --------------------------------------------------------------------------- labelled sets
def mask_scores(gt_path, cap):
    gt = cv2.imread(str(gt_path), cv2.IMREAD_GRAYSCALE)
    if gt is None or not cap:
        return None
    h, w = cap["shape"]
    gt = cv2.resize(gt, (w, h), interpolation=cv2.INTER_NEAREST) > 127
    pred = cap["lesion"] > 0
    tp = int((gt & pred).sum())
    fp = int((~gt & pred).sum())
    fn = int((gt & ~pred).sum())
    return dict(iou=tp / max(1, tp + fp + fn), precision=tp / max(1, tp + fp), recall=tp / max(1, tp + fn))


def run_labelled(name, report):
    folder = HERE / "data" / name
    labels = folder / "labels.csv"
    if not labels.exists():
        print(f"\n[skip] {labels} not found")
        return
    known_ids = {d["id"] for d in ve.load_pathology_db()} | {"healthy", "unlisted"}
    rows = list(csv.DictReader(labels.open(encoding="utf-8")))
    print(f"\n=== Labelled set '{name}' ({len(rows)} images, naming via "
          f"{'Groq' if args.use_groq else 'offline fallback'}) ===")

    out = []
    for row in rows:
        img_path = folder / row["image"]
        if not img_path.exists():
            print(f"  missing image: {row['image']}")
            continue
        truth_id = row["disease_id"].strip()
        if truth_id not in known_ids:
            print(f"  unknown disease_id '{truth_id}' for {row['image']} (not in crop_disease_dataset.json)")
        part = row.get("plant_part") or "leaf"
        image_bytes = img_path.read_bytes()
        try:
            r, cap = analyse(image_bytes, plant_part=part)
        except ValueError as exc:      # undecodable / corrupt image in a third-party set
            print(f"  skipped {row['image']}: {exc}")
            continue
        diag = asyncio.run(ve.diagnose_pathology_with_ai(
            cv_metrics=r, crop_hint=row.get("crop") or None, weather_data=FIXED_WEATHER,
            union_name="Rangpur Sadar", language="en", plant_part=part, image_bytes=image_bytes))
        top3 = [p["id"] for p in diag.get("possibleDiseases", [])]
        rec = dict(image=row["image"], truth=truth_id, predicted=diag.get("id"), top3=top3,
                   damage=r["damagePercentage"], severity=r["severity"])
        if row.get("mask"):
            scores = mask_scores(folder / row["mask"], cap)
            if scores:
                rec.update({k: round(v, 3) for k, v in scores.items()})
        out.append(rec)

    healthy = [o for o in out if o["truth"] == "healthy"]
    diseased = [o for o in out if o["truth"] != "healthy"]
    missed = [o for o in diseased if o["severity"] == "Healthy"]
    false_alarm = [o for o in healthy if o["severity"] != "Healthy"]
    nameable = [o for o in out if o["truth"] != "unlisted"]
    named = [o for o in nameable if o["predicted"] == o["truth"]]
    in_top3 = [o for o in nameable if o["truth"] in o.get("top3", [])]
    # Naming is only meaningful where the photo was seen as diseased
    detected = [o for o in nameable if o["truth"] != "healthy" and o["severity"] != "Healthy"]
    detected_named = [o for o in detected if o["predicted"] == o["truth"]]
    with_mask = [o for o in out if "iou" in o]

    def pct(n, d):
        return f"{100 * n / d:.0f}% ({n}/{d})" if d else "n/a"

    print(f"  diseased called Healthy (missed):  {pct(len(missed), len(diseased))}   <- most important")
    print(f"  healthy called diseased:           {pct(len(false_alarm), len(healthy))}")
    print(f"  disease name correct (top-1):      {pct(len(named), len(nameable))}   (healthy counts as a name)")
    print(f"  listed disease named, top-1:       {pct(len(detected_named), len(detected))}")
    print(f"  listed disease in top-3:           {pct(len([o for o in in_top3 if o in detected]), len(detected))}")
    unlisted = [o for o in out if o["truth"] == "unlisted" and o["severity"] != "Healthy"]
    said_unlisted = [o for o in unlisted if o["predicted"] == "unlisted"]
    wrongly_unlisted = [o for o in detected if o["predicted"] == "unlisted"]
    print(f"  unlisted disease -> 'not in list': {pct(len(said_unlisted), len(unlisted))}   (needs --use-groq)")
    print(f"  listed disease -> 'not in list':   {pct(len(wrongly_unlisted), len(detected))}   (lower is better)")
    if with_mask:
        for k in ("iou", "precision", "recall"):
            print(f"  lesion mask {k:9s} (mean):       {np.mean([o[k] for o in with_mask]):.2f}")
    if missed:
        print("  missed:", ", ".join(o["image"] for o in missed[:10]))
    report["sets"][name] = dict(images=out, missed=len(missed), diseased=len(diseased),
                                false_alarm=len(false_alarm), healthy=len(healthy), named=len(named),
                                nameable=len(nameable), detected=len(detected),
                                detected_named=len(detected_named))


def main():
    report = {"time": time.strftime("%Y-%m-%d %H:%M:%S"), "synthetic": [], "samples": [], "sets": {}}
    failures = run_synthetic(report) + run_samples(report)
    for name in args.set:
        run_labelled(name, report)
    if args.save:
        out_dir = HERE / "reports"
        out_dir.mkdir(exist_ok=True)
        path = out_dir / f"{time.strftime('%Y%m%d-%H%M%S')}.json"
        path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"\nreport: {path.relative_to(ROOT)}")
    print(f"\n{'ALL SYNTHETIC/SAMPLE CHECKS PASSED' if not failures else f'{failures} CHECK(S) FAILED'}")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
