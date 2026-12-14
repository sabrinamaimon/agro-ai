"""
Frozen DINOv2 (ViT-S/14) features for every photo, for a quick test of whether a foundation-model
backbone holds up better on field photos than our fine-tuned EfficientNet-B0.

Feature = [CLS token, mean of patch tokens] (768 values), averaged over the photo and its mirror.
Writes tests/cv_eval/data/dino/<set>.npz with feats, paths, targets, crops.
Sets: main (prepared/splits.csv, all splits), pd_test and pd_train (PlantDoc, mapped classes only).

Run: venv-ml/bin/python -I tests/cv_eval/train/dino_features.py [main|pd_test|pd_train ...]
"""
import csv
import sys
from pathlib import Path

import numpy as np
import timm
import torch
from PIL import Image

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / "tests/cv_eval/data"
OUT = DATA / "dino"
ARCH = "vit_small_patch14_dinov2.lvd142m"
SIZE = 224
MEAN = np.array([0.485, 0.456, 0.406], np.float32)
STD = np.array([0.229, 0.224, 0.225], np.float32)

# PlantDoc folder -> (crop, class); same mapping as field_test.py
PD_MAP_TRAIN = {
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


def load(path: Path) -> np.ndarray:
    img = Image.open(path).convert("RGB")
    w, h = img.size
    s = SIZE / min(w, h)
    img = img.resize((max(SIZE, round(w * s)), max(SIZE, round(h * s))), Image.BICUBIC)
    w, h = img.size
    l, t = (w - SIZE) // 2, (h - SIZE) // 2
    a = (np.asarray(img.crop((l, t, l + SIZE, t + SIZE)), np.float32) / 255.0 - MEAN) / STD
    return a.transpose(2, 0, 1)


def rows_for(name: str):
    if name == "main":
        with open(DATA / "prepared/splits.csv") as f:
            for r in csv.DictReader(f):
                yield DATA / "prepared" / r["path"], r["target"], r["crop"], r["split"]
        return
    src = DATA / ("plantdoc_src/test" if name == "pd_test" else "plantdoc_train_src/repo/train")
    for folder, (crop, target) in PD_MAP_TRAIN.items():
        d = src / folder
        if not d.is_dir():
            continue
        for f in sorted(d.iterdir()):
            if f.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}:
                yield f, target, crop.lower(), name


@torch.no_grad()
def extract(name: str, model, device):
    rows = list(rows_for(name))
    feats, keep = [], []
    batch, meta = [], []

    def flush():
        x = torch.from_numpy(np.stack(batch)).to(device)
        x = torch.cat([x, torch.flip(x, dims=[3])])
        tok = model.forward_features(x)                     # (2B, 1+N, 384)
        f = torch.cat([tok[:, 0], tok[:, 1:].mean(1)], dim=1)
        f = (f[: len(batch)] + f[len(batch):]) / 2
        feats.append(f.float().cpu().numpy())
        keep.extend(meta)
        batch.clear(); meta.clear()

    for i, (p, target, crop, split) in enumerate(rows):
        try:
            batch.append(load(p))
        except Exception as e:
            print("skip", p, e)
            continue
        meta.append((str(p.relative_to(DATA)), target, crop, split))
        if len(batch) == 64:
            flush()
        if i % 6400 == 0:
            print(name, i, "/", len(rows), flush=True)
    if batch:
        flush()
    OUT.mkdir(exist_ok=True)
    m = np.array(keep)
    np.savez_compressed(OUT / f"{name}.npz", feats=np.concatenate(feats), paths=m[:, 0], targets=m[:, 1],
                        crops=m[:, 2], splits=m[:, 3])
    print(name, "done", len(keep))


def main():
    device = "mps" if torch.backends.mps.is_available() else "cpu"
    model = timm.create_model(ARCH, pretrained=True, num_classes=0, img_size=SIZE).eval().to(device)
    for name in sys.argv[1:] or ["pd_test", "pd_train", "main"]:
        extract(name, model, device)


if __name__ == "__main__":
    main()
