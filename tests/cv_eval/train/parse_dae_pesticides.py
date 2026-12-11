"""
Parses DAE's "List of Registered Agricultural Pesticides" (Plant Protection Wing, PDF text) into
one record per brand x crop x pest:
  {"common", "brand", "reg", "holder", "crop", "pest", "dose"}
Source PDF: DAE object storage, office-dae/2024/12/7ad5aab9257b4eafbf8e15157f9bef18.pdf (189 pages).

Run: venv-ml/bin/python -I tests/cv_eval/train/parse_dae_pesticides.py <list.pdf> <out.json>
"""
import json
import re
import sys

# Crop names as DAE writes them (longest first so "Bottle gourd" wins over "gourd").
CROPS = sorted({
    "Rice", "Wheat", "Maize", "Potato", "Tomato", "Brinjal", "Eggplant", "Chili", "Chilli", "Cucumber",
    "Cucurbit", "Cucurbits", "Bottle gourd", "Bitter gourd", "Sweet gourd", "Snake gourd", "Ribbed gourd",
    "Ridge gourd", "Teasel gourd", "Pointed gourd", "Ash gourd", "Okra", "Lady's finger", "Ladies finger",
    "Cabbage", "Cauliflower", "Radish", "Mango", "Banana", "Papaya", "Guava", "Jackfruit", "Citrus", "Lemon",
    "Lime", "Orange", "Betel vine", "Betel leaf", "Betelvine", "Lentil", "Mungbean", "Mung bean", "Black gram",
    "Pulse", "Pulses", "Sesame", "Jute", "Tea", "Mustard", "Onion", "Garlic", "Ground nut", "Groundnut",
    "Bean", "Country bean", "Country Bean", "Yard long bean", "Vegetables", "Vegetable", "Litchi", "Jujube",
    "Cotton", "Sugarcane", "Garden pea", "Pea", "Rose", "Watermelon", "Melon", "Coconut", "Pineapple",
    "Tobacco", "Ginger", "Turmeric", "Chickpea", "Grass pea", "Soybean", "Sunflower", "Pumpkin",
    "Pulse & oilseed", "Oilseed",
    # misspellings that occur in the list
    "Sweet guard", "Sweer gourd", "Tomota", "Ladis Finger", "Brinjol", "Chilly", "Cucumbar", "Cucurbite",
}, key=len, reverse=True)
SPELLING = {"sweet guard": "Sweet gourd", "sweer gourd": "Sweet gourd", "tomota": "Tomato", "ladis finger": "Lady's finger",
            "brinjol": "Brinjal", "chilly": "Chili", "cucumbar": "Cucumber", "cucurbite": "Cucurbits"}
CROP_RE = re.compile(r"\b(" + "|".join(re.escape(c) for c in CROPS) + r")\b", re.I)
CROP_LIST_RE = re.compile(r"^((?:(?:" + "|".join(re.escape(c) for c in CROPS) + r")\s*(?:,|&|and|/)?\s*)+)", re.I)
DOSE_RE = re.compile(r"\s(\d[\d.,]*\s*(?:-|–|to)?\s*[\d.,]*\s*(?:gm|g|gg|kg|Kg|ml|mL|L|l|cc|Stroke|tablet|pcs|piece)\b.*)$")
ROW_RE = re.compile(r"^(?:(\d+)\s+(.+?)\s+)?(\d+)\s+(.+?)\s+(AP-\d+)\s+(.*)$")
# a row whose line starts with the end of the previous common name: '(64% + 4%) 30 Ridomil Gold MZ 68WG AP-1075 ...'
TAIL_ROW_RE = re.compile(r"^(.*?[%)A-Za-z])\s+(\d+)\s+(.+?)\s+(AP-\d+)\s+(.*)$")
NOISE = re.compile(r"^(SL Common Name|No of Products|Page \d+ of \d+|$)", re.I)
SECTION = re.compile(r"^(MITICIDE|FUNGICIDE|INSECTICIDES?|HERBICIDE|STORE GRAIN INSECTICIDE PRODUCTS|RODENTICIDE|"
                     r"BIO PESTICIDES|NEMATICIDE|BACTERICIDE|PLANT GROWTH REGULATOR)\s*$", re.I)
FORMULATION = re.compile(r"^(WP|EC|SC|WG|WDG|SL|SG|DF|G|GR|FS|OD|EW|ME|CS|SP|WS|DP|ZC|SE|SG|EC\))$", re.I)


def split_crop_pest(rest: str):
    """'Potato & Tomato Late blight 2 g/L of water' -> (['Potato', 'Tomato'], 'Late blight', '2 g/L of water')."""
    rest = re.sub(r"Page \d+ of \d+.*$", "", rest).strip()
    m = CROP_LIST_RE.match(rest)
    if not m:
        return None
    crop_txt = m.group(1)
    crops = [SPELLING.get(c.strip().lower(), c.strip()) for c in re.split(r",|&|\band\b|/", crop_txt) if c.strip()]
    tail = rest[m.end():].strip()
    d = DOSE_RE.search(" " + tail)
    pest, dose = (tail[:d.start(1) - 1].strip(), d.group(1).strip()) if d else (tail, "")
    return crops, pest, dose


def parse(text: str):
    records, cur, common, section = [], None, "", ""
    for raw in text.split("\n"):
        line = re.sub(r"AP-\s+(\d)", r"AP-\1", " ".join(raw.split()))      # 'AP- 612'
        if SECTION.match(line):
            section = SECTION.match(line).group(1).upper().rstrip("S") if "STORE" not in line.upper() else "STORE GRAIN"
            continue
        if NOISE.match(line):
            continue
        m = ROW_RE.match(line)
        t = None if m else TAIL_ROW_RE.match(line)
        if t:
            tail = t.group(1)
            if re.fullmatch(r"\([\d.%+ ]+\)", tail):
                pass                                   # '(64% + 4%)': strength note, the name is already complete
            elif common.endswith("+") or tail.startswith("("):
                common = f"{common} {tail}"
            else:
                common = tail
            m = ROW_RE.match(f"{t.group(2)} {t.group(3)} {t.group(4)} {t.group(5)}")
        if m:
            brand, reg, rest = m.group(4), m.group(5), m.group(6)
            if FORMULATION.match(brand) and m.group(2):
                brand = f"{m.group(2)} {m.group(3)} {brand}"    # '32 Putamil 72 WP': 72 is the strength, not a row number
            elif m.group(2):
                common = m.group(2)
            cm = CROP_RE.search(rest)
            holder = rest[:cm.start()].strip() if cm else rest
            cur = {"common": common.rstrip(" +"), "brand": brand, "reg": reg, "holder": holder, "section": section}
            if cm:
                cp = split_crop_pest(rest[cm.start():])
                if cp:
                    for crop in cp[0]:
                        records.append({**cur, "crop": crop, "pest": cp[1], "dose": cp[2]})
            continue
        if cur is None:
            continue
        cm = CROP_RE.search(line)
        if cm:
            before = re.split(r"\s\d+\s", " " + line[:cm.start()].strip() + " ")[0].strip()
            if before and common.endswith("+") and "AP-" not in before:
                common = f"{common} {before}"                    # 'Tebuconazole (50%) +' / 'Trifloxystrobin (25%)'
                cur["common"] = common.rstrip(" +")
                for r in records:
                    if r["reg"] == cur["reg"]:
                        r["common"] = cur["common"]
            cp = split_crop_pest(line[cm.start():])
            if cp and cp[1]:
                for crop in cp[0]:
                    records.append({**cur, "common": cur["common"], "crop": crop, "pest": cp[1], "dose": cp[2]})
        elif records and records[-1]["reg"] == cur["reg"] and not DOSE_RE.search(" " + line):
            records[-1]["pest"] = (records[-1]["pest"] + " " + line).strip()   # wrapped pest names
    return records


def main():
    from pypdf import PdfReader
    pdf, out = sys.argv[1], sys.argv[2]
    text = "\n".join(p.extract_text() or "" for p in PdfReader(pdf).pages)
    recs = parse(text)
    json.dump({"source": "DAE Plant Protection Wing, List of Registered Agricultural Pesticides (2024/2026 upload)",
               "records": recs}, open(out, "w"), ensure_ascii=False, indent=0)
    brands = {r["reg"] for r in recs}
    print(f"{len(recs)} brand x crop x pest records, {len(brands)} registered brands -> {out}")


if __name__ == "__main__":
    main()
