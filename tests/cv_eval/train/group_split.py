"""Step 2: find copies of the same photo (augmented: flipped, rotated, recoloured,
cropped) and keep each family together, then split families into
train / val / test so the test set only holds photos the model never saw.

How: a pretrained network turns each image into a feature vector, averaged over
the 8 flips/rotations so a rotated copy gets nearly the same vector. Images whose
vectors are very close (cosine >= THRESH) inside one class become one family (leader clustering).

Run: venv-ml/bin/python -I tests/cv_eval/train/group_split.py [--thresh 0.93]
"""
import argparse, csv, random
from collections import defaultdict
from pathlib import Path

import numpy as np
import timm
import torch
from PIL import Image

HERE = Path(__file__).resolve().parent
PREP = HERE.parent / "data" / "prepared"
ap = argparse.ArgumentParser()
ap.add_argument("--thresh", type=float, default=0.91)
ap.add_argument("--seed", type=int, default=7)
args = ap.parse_args()

rows = list(csv.DictReader(open(PREP / "manifest.csv")))
emb_file = PREP / "embeddings_by_path.npz"  # cached per image, so only new images are embedded
dev = "mps" if torch.backends.mps.is_available() else "cpu"
cache = dict(np.load(emb_file)) if emb_file.exists() else {}
todo = [r for r in rows if r["path"] not in cache]
if todo:
    m = timm.create_model("efficientnet_b0.ra_in1k", pretrained=True, num_classes=0).eval().to(dev)
    cfg = timm.data.resolve_data_config({}, model=m)
    tf = timm.data.create_transform(**{**cfg, "input_size": (3, 224, 224), "crop_pct": 1.0})
    with torch.no_grad():
        for i in range(0, len(todo), 64):
            batch = todo[i:i + 64]
            x = torch.stack([tf(Image.open(PREP / r["path"]).convert("RGB")) for r in batch]).to(dev)
            f = 0
            for k in range(4):
                xr = torch.rot90(x, k, (2, 3))
                f = f + m(xr) + m(torch.flip(xr, (3,)))
            f = torch.nn.functional.normalize(f, dim=1).cpu().numpy().astype(np.float32)
            for r, v in zip(batch, f):
                cache[r["path"]] = v
            if i % 2048 == 0:
                print("embedded", i, "of", len(todo), flush=True)
    np.savez(emb_file, **cache)
E = np.stack([cache[r["path"]] for r in rows])

by_target = defaultdict(list)
for i, r in enumerate(rows):
    by_target[r["target"]].append(i)

group_of = {}
print(f"{'target':32s} imgs families biggest")
for t, idx in by_target.items():
    # Leader clustering: an image joins the closest existing family leader if it is
    # at least THRESH similar, else it starts a new family. Unlike linking every
    # close pair, this cannot chain a whole class into one family.
    leaders, members_of = [], []
    for i in idx:
        if leaders:
            s = E[leaders] @ E[i]
            j = int(s.argmax())
            if s[j] >= args.thresh:
                members_of[j].append(i)
                continue
        leaders.append(i)
        members_of.append([i])
    fams = dict(enumerate(members_of))
    for n, members in enumerate(fams.values()):
        for i in members:
            group_of[i] = f"{t}#{n}"
    print(f"{t:32s} {len(idx):5d} {len(fams):6d} {max(map(len, fams.values())):6d}")

# Split families 70/15/15 inside every class.
rng = random.Random(args.seed)
split = {}
for t, idx in by_target.items():
    fams = sorted({group_of[i] for i in idx})
    rng.shuffle(fams)
    n = len(fams)
    n_test, n_val = max(1, round(n * 0.15)), max(1, round(n * 0.15))
    for k, g in enumerate(fams):
        split[g] = "test" if k < n_test else "val" if k < n_test + n_val else "train"

with open(PREP / "splits.csv", "w", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0]) + ["family", "split"])
    w.writeheader()
    for i, r in enumerate(rows):
        w.writerow({**r, "family": group_of[i], "split": split[group_of[i]]})
cnt = defaultdict(int)
for i in range(len(rows)):
    cnt[split[group_of[i]]] += 1
print("images per split:", dict(cnt), "| threshold", args.thresh)
