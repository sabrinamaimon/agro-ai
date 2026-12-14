"""
Cross-dataset check for the fruit, stem and tuber model: train on every potato dataset but one and
test on ALL photos of the one left out (another place, camera and background), for the classes the
other datasets also have. Writes tests/cv_eval/data/organ_xd_<dataset>/ (splits.csv; images linked).

Run: venv-ml/bin/python -I tests/cv_eval/train/organ_crossdata.py potato_bogura
     venv-ml/bin/python -u -I tests/cv_eval/train/train.py --data organ_xd_potato_bogura --out models_xd_potato_bogura ...
"""
import csv, os, sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
held = sys.argv[1]
rows = [r for r in csv.DictReader(open(DATA / "organ" / "splits.csv")) if r["crop"] == "potato"]
others = {r["target"] for r in rows if r["dataset"] != held}
out = DATA / f"organ_xd_{held}"
out.mkdir(exist_ok=True)
if not (out / "images").exists():
    os.symlink(DATA / "organ" / "images", out / "images")
keep = []
for r in rows:
    if r["dataset"] == held:
        if r["target"] in others:
            keep.append({**r, "split": "test"})           # all of it, never seen
    elif r["split"] != "test":
        keep.append(r)                                    # train / val from the other datasets
with open(out / "splits.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0]))
    w.writeheader()
    w.writerows(keep)
from collections import Counter
print(held, "held out:", dict(Counter(r["target"] for r in keep if r["split"] == "test")))
print("train/val from the rest:", dict(Counter(r["split"] for r in keep if r["split"] != "test")))
