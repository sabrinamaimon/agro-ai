"""Pull the needed class images straight out of a (possibly nested) dataset zip,
resizing each to 384 px in memory, without unpacking the archive to disk.
Writes images to data/prepared/images/<target>/ and a list to
data/prepared/streamed/<dataset>.csv, which prepare.py adds to the manifest.

Run: venv-ml/bin/python -I tests/cv_eval/train/stream_extract.py tea <zip path>
"""
import csv, hashlib, io, sys, zipfile
from pathlib import Path
from PIL import Image, ImageOps
from stream_unzip import stream_unzip

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "data" / "prepared"
SIZE, CAP = 384, 700  # at most CAP photos per class (chosen by filename hash, so the pick is fixed)
Image.MAX_IMAGE_PIXELS = 60_000_000

JOBS = {
    "tea": dict(dataset="tea_bd", crop="tea", inner="TeaLeafDiseaseBD.zip", must=("original",), classes={
        "red rust": "tea-red-rust", "brown blight": "tea-brown-blight", "gray blight": "tea-gray-blight",
        "grey blight": "tea-gray-blight", "helopel": "tea-mosquito-bug", "algal": "tea-algal-leaf-spot",
        "red spider": "tea-red-spider-mite", "red_spider": "tea-red-spider-mite", "healthy": "tea-healthy",
        "red_rust": "tea-red-rust", "brown_blight": "tea-brown-blight", "gray_blight": "tea-gray-blight"}),
    # maize_bd: "Converted raw Images" are the original photos as JPEG ("Corn Leaf Blight" is not split
    # into northern / southern; both get the same fungicides).
    "maize": dict(dataset="maize_bd", crop="maize", inner=None, must=("converted raw images",), classes={
        "corn leaf blight": "maize-leaf-blight", "common rust": "maize-common-rust", "gray leaf spot": "maize-gray-leaf-spot",
        "eyespot": "maize-eyespot", "maize streak": "maize-streak-virus", "bacterial leaf streak": "maize-bacterial-leaf-streak",
        "healthy": "maize-healthy"}),
    # Chapai Nawabganj 2025 field photos: only "Raw Data" (originals), not "Augmented Data".
    "bitter": dict(dataset="chapai_bd", crop=None, inner="Dataset.zip", must=("raw data/",), classes={
        "bitter gourd/anthracnose": "bittergourd-anthracnose", "bitter gourd/downey mildew": "bittergourd-downy-mildew",
        "bitter gourd/healthy": "bittergourd-healthy", "okra/cerospora leaf spot": "okra-cercospora-leaf-spot",
        "okra/healthy": "okra-healthy", "pumpkin/downey mildew": "pumpkin-downy-mildew", "pumpkin/healthy": "pumpkin-healthy",
        "ridge gourd/downey mildew": "ridgegourd-downy-mildew", "ridge gourd/healthy": "ridgegourd-healthy"}),
    "betel": dict(dataset="betel_bd", crop=None, inner="Betel Leaf Dataset.zip", must=("original_dataset/",), classes={
        "healthy_leaf": "betelleaf-healthy", "leaf_rot": "betelleaf-foot-and-leaf-rot", "leaf_spot": "betelleaf-leaf-spot"}),
    # VegHealth14: the plain 224 px folder only (not "_aug", not the macOS "__MACOSX" copies). Bean is left out:
    # its classes are of common bean (Phaseolus), not the country bean grown here.
    "veghealth": dict(dataset="veghealth14", crop=None, inner="Commonly_cultivated_vegetables_224.zip",
                      must=("commonly_cultivated_vegetables_224/",), exclude=("__macosx",), classes={
        "bitter gourd_downy mildew": "bittergourd-downy-mildew", "bitter gourd_healthy": "bittergourd-healthy",
        "bitter gourd_jassid": "bittergourd-jassid", "bitter gourd_leaf spot": "bittergourd-leaf-spot",
        "bottle gourd_anthracnose": "bottlegourd-anthracnose", "bottle gourd_downy mildew": "bottlegourd-downy-mildew",
        "bottle gourd_healthy": "bottlegourd-healthy",
        "cabbage_altenaria spot": "cabbage-alternaria-spot", "cabbage_black rot": "cabbage-black-rot",
        "cabbage_downy mildew": "cabbage-downy-mildew", "cabbage_healthy": "cabbage-healthy",
        "cauliflower_alternaria leaf spot": "cauliflower-alternaria-spot", "cauliflower_downy mildew": "cauliflower-downy-mildew",
        "cauliflower_healthy": "cauliflower-healthy",
        "chilli_bacterial spot": "chilli-bacterial-spot", "chilli_cercospora leaf spot": "chilli-cercospora-leaf-spot",
        "chilli_curl virus": "chilli-leaf-curl-virus", "chilli_healthy": "chilli-healthy",
        "cucumber_anthracnose": "cucumber-anthracnose", "cucumber_bacterial wilt": "cucumber-bacterial-wilt",
        "cucumber_downy mildew": "cucumber-downy-mildew", "cucumber_healthy": "cucumber-healthy",
        "eggplant_healthy": "brinjal-healthy", "eggplant_leaf spot disease": "brinjal-leaf-spot",
        "eggplant_mosaic virus disease": "brinjal-mosaic-virus", "eggplant_white mold disease": "brinjal-white-mold",
        "eggplant_wilt disease": "brinjal-wilt",
        "okra_downy mildew": "okra-downy-mildew", "okra_healthy": "okra-healthy", "okra_leaf curly virus": "okra-leaf-curl",
        "potato_early blight": "potato-early-blight", "potato_healthy": "potato-healthy", "potato_late blight": "potato-late-blight",
        "radish_black leaf spot": "radish-black-leaf-spot", "radish_downey mildew": "radish-downy-mildew",
        "radish_healthy": "radish-healthy",
        "ridge gourd_healthy": "ridgegourd-healthy", "ridge gourd_leaf eating insect": "ridgegourd-leaf-eating-insect",
        "snake gourd_anthracnose": "snakegourd-anthracnose", "snake gourd_healthy": "snakegourd-healthy",
        "snake gourd_yellow": "snakegourd-yellow-mosaic",
        "tomato_bacterial_spot": "tomato-bacterial-spot", "tomato_early_blight": "tomato-early-blight",
        "tomato_healthy": "tomato-healthy", "tomato_late_blight": "tomato-late-blight", "tomato_leaf_mold": "tomato-leaf-mold",
        "tomato_septoria_leaf_spot": "tomato-septoria-leaf-spot", "tomato_tomato_yellow_leaf_curl_virus": "tomato-leaf-curl"}),
    # LLD: lemon leaves from Kushtia and Khulna (all original photos).
    "lemon": dict(dataset="lemon_lld", crop=None, inner="LLD_Lemon Leaf Dataset.zip", must=("lld_lemon leaf dataset/",),
                  exclude=("__macosx",), classes={
        "algal_leaf_spot": "lemon-algal-leaf-spot", "black_spot": "lemon-black-spot", "citrus_canker": "lemon-citrus-canker",
        "citrus_pest": "lemon-pest-damage", "citrus_scab": "lemon-scab", "greening": "lemon-greening",
        "healthy_leaf": "lemon-healthy", "leaf_curl": "lemon-leaf-curl", "yellow_spot": "lemon-yellow-spot"}),
    # BananaLSD: "OriginalSet" only (not "AugmentedSet"); labelled by a plant pathologist.
    "banana": dict(dataset="bananalsd", crop=None, inner=None, must=("originalset/",), exclude=("__macosx",), classes={
        "originalset/cordana": "banana-cordana-leaf-spot", "originalset/healthy": "banana-healthy",
        "originalset/pestalotiopsis": "banana-pestalotiopsis", "originalset/sigatoka": "banana-sigatoka"}),
    # Papaya (Ashulia): "new.zip" holds the 3,626 raw photos (augmented.zip is not used).
    "papaya": dict(dataset="papaya_bd", crop=None, inner=None, must=("new/",), exclude=("__macosx",), classes={
        "new/anthracnose": "papaya-anthracnose", "new/bacterialspot": "papaya-bacterial-spot", "new/curl": "papaya-leaf-curl",
        "new/healthy": "papaya-healthy", "new/mealybug": "papaya-mealybug", "new/mite disease": "papaya-mite",
        "new/mosaic": "papaya-mosaic", "new/ringspot": "papaya-ringspot-virus"}),
    # Jackfruit (Savar, Rajbari): field smartphone photos.
    "jackfruit": dict(dataset="jackfruit_bd", crop=None, inner="Jackfruit_Leaf_Diseases_Compressed_V1.zip",
                      must=("jackfruit_leaf_diseases/",), exclude=("__macosx",), classes={
        "jackfruit_leaf_diseases/blight": "jackfruit-blight", "jackfruit_leaf_diseases/dried": "jackfruit-dried-leaf",
        "jackfruit_leaf_diseases/fungal_spot": "jackfruit-fungal-spot", "jackfruit_leaf_diseases/healthy": "jackfruit-healthy",
        "jackfruit_leaf_diseases/leaf_miner": "jackfruit-leaf-miner", "jackfruit_leaf_diseases/pest_damage": "jackfruit-pest-damage"}),
    # Wheat (Bangladesh fields): "Original Dataset" only, not the augmented or split copies.
    "wheat": dict(dataset="wheat_bd", crop=None, inner="Wheat Disease.zip", must=("original dataset/",), exclude=("__macosx",), classes={
        "original dataset/blackpoint": "wheat-black-point", "original dataset/fusariumfootrot": "wheat-fusarium-foot-rot",
        "original dataset/healthyleaf": "wheat-healthy", "original dataset/leafblight": "wheat-leaf-blight",
        "original dataset/wheatblast": "wheat-blast"}),
}


def target_for(name, job):
    low = name.lower().replace("\\", "/")
    if not low.endswith((".jpg", ".jpeg", ".png")) or not all(m in low for m in job["must"]):
        return None
    if any(x in low for x in job.get("exclude", ())):
        return None
    parts = low.split("/")
    where = "/".join(parts[-3:-1])  # "parent/folder" of the file
    for key, t in job["classes"].items():
        if key in where:
            return t
    return None


def keep(name):
    return int(hashlib.md5(name.encode()).hexdigest(), 16) % 1000 < 1000  # filter later by CAP


def main():
    job = JOBS[sys.argv[1]]
    outer = zipfile.ZipFile(sys.argv[2])
    if job["inner"]:  # zip inside a zip: read the inner one as a stream
        fh = outer.open(next(m for m in outer.namelist() if m.endswith(job["inner"])))
        entries = ((n.decode("utf-8", "replace"), d) for n, _, d in stream_unzip(iter(lambda: fh.read(1 << 20), b"")))
    else:
        entries = ((m.filename, iter([outer.read(m)]) if target_for(m.filename, job) else iter(()))
                   for m in outer.infolist() if not m.is_dir())
    rows, per = [], {}
    for name, data in entries:
        t = target_for(name, job)
        if t is None or ".." in name.split("/"):
            for _ in data:
                pass
            continue
        blob = b"".join(data)
        per.setdefault(t, 0)
        if per[t] >= CAP:
            continue
        try:
            with Image.open(io.BytesIO(blob)) as im:
                im = ImageOps.exif_transpose(im).convert("RGB")
                im.thumbnail((SIZE, SIZE), Image.Resampling.LANCZOS)
                digest = hashlib.sha1(im.tobytes()).hexdigest()[:16]
                dest = OUT / "images" / t
                dest.mkdir(parents=True, exist_ok=True)
                out = dest / f"{job['dataset']}__{digest}.jpg"
                im.save(out, "JPEG", quality=90)
        except Exception as e:
            print("skip", name, type(e).__name__)
            continue
        per[t] += 1
        rows.append(dict(path=str(out.relative_to(OUT)), crop=t.split("-")[0], target=t, dataset=job["dataset"], src=name))
        if len(rows) % 500 == 0:
            print("kept", len(rows), flush=True)
    (OUT / "streamed").mkdir(exist_ok=True)
    with open(OUT / "streamed" / f"{job['dataset']}.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["path", "crop", "target", "dataset", "src"])
        w.writeheader()
        w.writerows(rows)
    print("done", per)


if __name__ == "__main__":
    main()
