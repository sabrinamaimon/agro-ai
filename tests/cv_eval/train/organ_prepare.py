"""Fruit, stem and tuber model, step 1: read the original photos straight out of each downloaded
dataset zip, resize them to 384 px and write data/organ/images/<target>/ plus data/organ/manifest.csv.

Only original photos are used (never the datasets' augmented copies). A zip that is not in the
folder given is skipped, so this can run again as more zips arrive.

Run: venv-ml/bin/python -I tests/cv_eval/train/organ_prepare.py ~/Downloads
"""
import csv, hashlib, io, re, sys, zipfile
from pathlib import Path
from PIL import Image, ImageOps

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "data" / "organ"
SIZE = 384
EXT = (".jpg", ".jpeg", ".png", ".bmp", ".webp")
Image.MAX_IMAGE_PIXELS = 60_000_000

# zip file name -> (dataset key, [(folder regex, crop, target)]); the first matching rule wins.
ZIPS = {
    "Potato Disease Dataset-20250303T183921Z-001.zip": ("potatocare", [
        (r"/Healthy Potatoes/", "potato", "potato-tuber-healthy"),
        (r"/Dry Rot/", "potato", "potato-tuber-dry-rot"),
        (r"/Common Scab/", "potato", "potato-tuber-common-scab"),
        (r"/Black Scurf/", "potato", "potato-tuber-black-scurf"),
        (r"/Blackleg/", "potato", "potato-blackleg"),
        (r"/Brown Rot/", "potato", "potato-tuber-brown-rot"),
        (r"/Soft Rot/", "potato", "potato-tuber-soft-rot"),
        (r"/Pink Rot/", "potato", "potato-tuber-pink-rot"),
        (r"/Blackspot Bruising/", "potato", "potato-tuber-bruising"),
    ]),
    # Bogura cold storage: each tuber photographed 10 times (5 sides x 2 backgrounds); organ_split.py keeps
    # each tuber's photos together. "Fully_Rotten" is left out: the cause is not known.
    "potato_desease_dataset.zip": ("potato_bogura", [
        (r"__Healthy/", "potato", "potato-tuber-healthy"),
        (r"__DryRot_", "potato", "potato-tuber-dry-rot"),
        (r"__Scab_", "potato", "potato-tuber-common-scab"),
    ]),
    "Original Images.zip": ("potato_diu", [
        (r"/Healthy Potato/", "potato", "potato-tuber-healthy"),
        (r"/Potato Dry Rot", "potato", "potato-tuber-dry-rot"),
        (r"/Potato Brown Rot", "potato", "potato-tuber-brown-rot"),
        (r"/Potato Soft Rot", "potato", "potato-tuber-soft-rot"),
        (r"/Blackspot Bruising", "potato", "potato-tuber-bruising"),
    ]),
    # TFDD early blight (20 photos) is too few to learn or test.
    "Raw Data.zip": ("tomato_tfdd", [
        (r"/Anthracnose/", "tomato", "tomato-fruit-anthracnose"),
        (r"/Blossom end root/", "tomato", "tomato-fruit-blossom-end-rot"),
        (r"/Cracking/", "tomato", "tomato-fruit-cracking"),
        (r"/Fruitworm/", "tomato", "tomato-fruit-borer"),
        (r"/Healthy/", "tomato", "tomato-fruit-healthy"),
        (r"/Late Blight/", "tomato", "tomato-fruit-late-blight"),
        (r"/Mold/", "tomato", "tomato-fruit-mold"),
    ]),
    "Original Dataset.zip": ("tomato_nku", [
        (r"/Healthy Fruits/", "tomato", "tomato-fruit-healthy"),
        (r"/Target Spot Fruits/", "tomato", "tomato-fruit-target-spot"),
    ]),
    "Orginal_Data.zip": ("rice_nku", [
        (r"/Rice_Stem_Rot_Disease/", "rice", "rice-stem-rot"),
        (r"/Healthy_Stem/", "rice", "rice-stem-healthy"),
        # Left out: "Rice_Ear_Borer" photos are chewed leaf blades, not panicles, and "Healthy_Rice"
        # panicles have no diseased panicle class to be told apart from.
    ]),
    "Original Image.zip": ("brinjal_fruitx", [
        (r"(?i)shoot and fruit borer", "brinjal", "brinjal-fruit-borer"),
        (r"(?i)/healt?h?y", "brinjal", "brinjal-fruit-healthy"),           # folder is spelt "Healty Brinjal"
        (r"(?i)wet rot", "brinjal", "brinjal-fruit-wet-rot"),
        (r"(?i)fruit c[r]?e?a?cking|creaking|cracking", "brinjal", "brinjal-fruit-cracking"),   # "Brinjal Fruit Creaking"
        (r"(?i)phomopsis", "brinjal", "brinjal-fruit-phomopsis"),
    ]),
    "GuavaDiseaseDataset.zip": ("guava_hstu", [
        (r"(?i)anthracnose", "guava", "guava-fruit-anthracnose"),
        (r"(?i)fruit.?fl", "guava", "guava-fruit-fly"),
        (r"(?i)healthy", "guava", "guava-fruit-healthy"),
    ]),
}
# augmented-copy FOLDERS are skipped; a file name may say "aug" in datasets that ship no originals-only folder
SKIP = re.compile(r"(?i)__macosx|/\.|augment[^/]*/")


def main(src: Path):
    OUT.mkdir(parents=True, exist_ok=True)
    man = OUT / "manifest.csv"
    rows = {r["path"]: r for r in csv.DictReader(open(man))} if man.exists() else {}
    for zname, (dataset, rules) in ZIPS.items():
        zp = src / zname
        if not zp.exists():
            continue
        rows = {p: r for p, r in rows.items() if r["dataset"] != dataset}   # redo this dataset cleanly
        seen, n = set(), 0
        with zipfile.ZipFile(zp) as zf:
            for info in zf.infolist():
                name = "/" + info.filename
                if info.is_dir() or not name.lower().endswith(EXT) or SKIP.search(name):
                    continue
                rule = next((r for r in rules if re.search(r[0], name)), None)
                if not rule:
                    continue
                _, crop, target = rule
                try:
                    with Image.open(io.BytesIO(zf.read(info))) as im:
                        im = ImageOps.exif_transpose(im).convert("RGB")
                        im.thumbnail((SIZE, SIZE), Image.Resampling.LANCZOS)
                        digest = hashlib.sha1(im.tobytes()).hexdigest()[:16]
                        if (target, digest) in seen:
                            continue
                        seen.add((target, digest))
                        rel = f"images/{target}/{dataset}__{digest}.jpg"
                        (OUT / rel).parent.mkdir(parents=True, exist_ok=True)
                        im.save(OUT / rel, quality=90)
                except Exception as e:
                    print("skip", info.filename, e)
                    continue
                rows[rel] = {"path": rel, "crop": crop, "target": target, "dataset": dataset, "src": info.filename}
                n += 1
        print(f"{dataset}: {n} photos")
        if n == 0:
            raise SystemExit(f"{zname}: no photo matched; check the folder names (the zip is kept)")
    with open(man, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["path", "crop", "target", "dataset", "src"])
        w.writeheader()
        w.writerows(sorted(rows.values(), key=lambda r: r["path"]))
    from collections import Counter
    for t, c in sorted(Counter(r["target"] for r in rows.values()).items()):
        print(f"  {c:5d}  {t}")


if __name__ == "__main__":
    main(Path(sys.argv[1]).expanduser())
