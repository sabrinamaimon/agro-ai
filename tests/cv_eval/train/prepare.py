"""Step 1: copy every source image, resized to 384 px on its longest side, into
data/prepared/images/<target>/ and write data/prepared/manifest.csv.

Run: venv-ml/bin/python -I tests/cv_eval/train/prepare.py
"""
import csv, hashlib, sys
from pathlib import Path
from PIL import Image, ImageOps

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from sources import SOURCES, MIN_ORIGINALS  # noqa: E402

DATA = HERE.parent / "data"
OUT = DATA / "prepared"
EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
SIZE = 384
Image.MAX_IMAGE_PIXELS = 60_000_000  # refuse decompression bombs


def folders(dataset, pattern):
    raw = DATA / dataset / "raw"
    hits = sorted(raw.glob(pattern)) if "*" in pattern else [raw / pattern]
    for h in hits:
        if not h.is_dir():
            raise SystemExit(f"missing folder: {h}")
    return hits


rows, skipped = [], []
for crop, target, dataset, pats in SOURCES:
    files = [f for p in pats for d in folders(dataset, p) for f in sorted(d.iterdir()) if f.suffix.lower() in EXT]
    if len(files) < MIN_ORIGINALS:
        skipped.append((target, len(files)))
        continue
    dest = OUT / "images" / target
    dest.mkdir(parents=True, exist_ok=True)
    seen = set()
    for f in files:
        try:
            with Image.open(f) as im:
                im = ImageOps.exif_transpose(im).convert("RGB")
                im.thumbnail((SIZE, SIZE), Image.Resampling.LANCZOS)
                buf = im.tobytes()
                digest = hashlib.sha1(buf).hexdigest()[:16]
                if digest in seen:  # exact pixel duplicate inside the class
                    continue
                seen.add(digest)
                out = dest / f"{dataset}__{digest}.jpg"
                if not out.exists():
                    im.save(out, "JPEG", quality=90)
        except Exception as e:  # unreadable file: note it and move on
            print("skip", f.name, type(e).__name__)
            continue
        rows.append(dict(path=str(out.relative_to(OUT)), crop=crop, target=target, dataset=dataset,
                         src=str(f.relative_to(DATA / dataset / "raw"))))
    print(f"{target:32s} {len(seen):5d}")

# Datasets pulled straight from their zip by stream_extract.py
for extra in sorted((OUT / "streamed").glob("*.csv")) if (OUT / "streamed").exists() else []:
    got = list(csv.DictReader(open(extra)))
    rows += got
    print(f"{extra.stem:32s} {len(got):5d} (streamed)")

with open(OUT / "manifest.csv", "w", newline="") as fh:
    w = csv.DictWriter(fh, fieldnames=list(rows[0]))
    w.writeheader()
    w.writerows(rows)
print("total", len(rows), "| left out (too few photos):", skipped)
