"""
Read prices from TCB's scanned PDF price reports (no text layer, Bengali digits).

TCB prints every daily report from the same template and font, so no general OCR is needed:
  1. take the JPEG page images out of the PDF;
  2. straighten the page and find the table's ruling lines (OpenCV);
  3. find our rows by comparing each row's name cell with a stored picture of that name;
  4. cut each number into digit shapes and match them against stored pictures of the ten
     Bengali digits, cut from a report whose values were checked by hand.

Anything uncertain is dropped rather than guessed: a digit that matches no stored digit well, a
row whose two copies on the page disagree, or a min/max that does not make sense. The pictures
live in backend/data/tcb_templates.npz (built by tests/tcb_ocr/build_templates.py).
"""
import logging
import re
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np

logger = logging.getLogger(__name__)

TEMPLATES = Path(__file__).resolve().parents[1] / "data" / "tcb_templates.npz"
GLYPH = 24                 # digit pictures are GLYPH x GLYPH
NAME_W, NAME_H = 240, 30   # name pictures
NAME_MIN_SCORE = 0.9       # how alike a row name must be to a stored name
DIGIT_MAX_DIST = 0.18      # share of differing pixels allowed for a digit

_templates = None


# ---------- page and table ----------

def pdf_pages(data: bytes) -> List[np.ndarray]:
    """Grey page images from a scanned PDF (each page is one embedded JPEG)."""
    pages = []
    for raw in re.findall(rb"/Filter\s*/DCTDecode.*?stream\r?\n(.*?)endstream", data, flags=re.S):
        start, end = raw.find(b"\xff\xd8"), raw.rfind(b"\xff\xd9")
        if start < 0 or end < 0:
            continue
        img = cv2.imdecode(np.frombuffer(raw[start:end + 2], np.uint8), cv2.IMREAD_GRAYSCALE)
        if img is not None and img.shape[0] > 1000:
            pages.append(img)
    return pages


def _binarize(g: np.ndarray) -> np.ndarray:
    return cv2.adaptiveThreshold(g, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 31, 15)


def _skew(b: np.ndarray) -> float:
    w = b.shape[1]
    hl = cv2.morphologyEx(b, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (w // 25, 1)))
    found = cv2.HoughLinesP(hl, 1, np.pi / 1800, 200, minLineLength=w // 6, maxLineGap=20)
    if found is None:
        return 0.0
    angles = [np.degrees(np.arctan2(y2 - y1, x2 - x1)) for x1, y1, x2, y2 in found.reshape(-1, 4) if x2 != x1]
    angles = [a for a in angles if abs(a) < 5]
    return float(np.median(angles)) if angles else 0.0


def _runs(profile: np.ndarray, minimum: float) -> List[int]:
    out: List[List[int]] = []
    for i in np.where(profile > minimum)[0]:
        if out and i - out[-1][-1] <= 4:
            out[-1].append(int(i))
        else:
            out.append([int(i)])
    return [int(np.mean(o)) for o in out]


def table_rows(page: np.ndarray) -> List[Dict]:
    """Rows of every ruled table on the page: {'y': (top, bottom), 'cells': [binary cell images]}."""
    m = cv2.getRotationMatrix2D((page.shape[1] / 2, page.shape[0] / 2), _skew(_binarize(page)), 1.0)
    g = cv2.warpAffine(page, m, (page.shape[1], page.shape[0]), flags=cv2.INTER_LINEAR, borderValue=255)
    b = _binarize(g)
    h, w = b.shape
    hl = cv2.morphologyEx(b, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (w // 25, 1)))
    vl = cv2.morphologyEx(b, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_RECT, (1, 40)))
    ys = _runs((hl > 0).sum(axis=1), w // 8)
    # remove the ruling lines so a digit touching a line is not joined to it
    ruling = cv2.dilate(cv2.bitwise_or(hl, vl), cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3)))
    clean = cv2.bitwise_and(b, cv2.bitwise_not(ruling))
    rows = []
    for line, (y0, y1) in enumerate(zip(ys, ys[1:])):
        if not 25 <= y1 - y0 <= 120:
            continue
        band = cv2.dilate(b[y0:y1 + 1], cv2.getStructuringElement(cv2.MORPH_RECT, (3, 1)))
        xs = _runs((band > 0).sum(axis=0), (y1 - y0) * 0.9 - 1)   # only lines crossing the whole row
        if len(xs) < 3:
            continue
        cells = [clean[y0 + 3:y1 - 2, xs[k] + 4:xs[k + 1] - 3] for k in range(len(xs) - 1)]
        rows.append({"line": line, "y": (y0, y1), "cells": cells})
    return rows


# ---------- names ----------

def name_picture(cell: np.ndarray) -> Tuple[Optional[np.ndarray], float]:
    ys, xs = np.where(cell > 0)
    if len(xs) < 30:
        return None, 0.0
    m = cell[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    return (cv2.resize(m, (NAME_W, NAME_H), interpolation=cv2.INTER_AREA) > 80).astype(np.float32), m.shape[1] / m.shape[0]


def name_score(a: Tuple[Optional[np.ndarray], float], b: Tuple[np.ndarray, float]) -> float:
    (ia, ra), (ib, rb) = a, b
    if ia is None or abs(ra - rb) / rb > 0.18:      # a different length of name
        return 0.0
    ka, kb = cv2.GaussianBlur(ia, (5, 5), 0), cv2.GaussianBlur(ib, (5, 5), 0)
    return float((ka * kb).sum() / np.sqrt((ka * ka).sum() * (kb * kb).sum()))


# ---------- digits ----------

def _norm(m: np.ndarray) -> np.ndarray:
    h, w = m.shape
    s = max(h, w)
    pad = np.zeros((s, s), np.uint8)
    pad[(s - h) // 2:(s - h) // 2 + h, (s - w) // 2:(s - w) // 2 + w] = m
    return (cv2.resize(pad, (GLYPH, GLYPH), interpolation=cv2.INTER_AREA) > 80).astype(np.float32)


def glyphs(cell: np.ndarray) -> List[Tuple[str, Optional[np.ndarray]]]:
    """A number's shapes, left to right: ('d', picture) for a digit, '.' or ',' for small marks."""
    if cell.size == 0:
        return []
    n, lab, st, _ = cv2.connectedComponentsWithStats(cell, 8)
    comps = sorted(((st[i], i) for i in range(1, n) if st[i][4] >= 8), key=lambda c: int(c[0][0]))
    if not comps:
        return []
    tallest = max(s[3] for s, _ in comps)
    groups: List[Dict] = []
    for s, i in comps:                      # parts overlapping left-right belong to one digit
        x, y, w, h, _a = s
        if groups and x < groups[-1]["x1"] - 2 and h > 0.3 * tallest:
            g = groups[-1]
            g["ids"].append(i)
            g["x1"], g["y0"], g["y1"] = max(g["x1"], x + w), min(g["y0"], y), max(g["y1"], y + h)
        else:
            groups.append({"ids": [i], "x0": x, "x1": x + w, "y0": y, "y1": y + h})
    out: List[Tuple[str, Optional[np.ndarray]]] = []
    for g in groups:
        h, w = g["y1"] - g["y0"], g["x1"] - g["x0"]
        if h < 0.45 * tallest:
            out.append(("." if w < 0.5 * tallest and g["y0"] > cell.shape[0] * 0.5 else ",", None))
            continue
        m = np.isin(lab[g["y0"]:g["y1"], g["x0"]:g["x1"]], g["ids"]).astype(np.uint8) * 255
        out.append(("d", _norm(m)))
    return out


def numbers_in(cell: np.ndarray) -> List[List[Tuple[str, Optional[np.ndarray]]]]:
    """A cell may hold two numbers (min and max) with a gap between them: split at wide gaps."""
    if cell.size == 0 or cell.shape[1] < 8:
        return []
    n, _lab, st, _ = cv2.connectedComponentsWithStats(cell, 8)
    keep = [i for i in range(1, n) if st[i][4] >= 8]
    if not keep:
        return []
    tallest = max(st[i][3] for i in keep)
    spans = sorted((st[i][0], st[i][0] + st[i][2]) for i in keep)
    parts = [list(spans[0])]
    for a, b in spans[1:]:
        if a - parts[-1][1] > 1.2 * tallest:
            parts.append([a, b])
        else:
            parts[-1][1] = max(parts[-1][1], b)
    return [glyphs(cell[:, max(0, a - 2):b + 2]) for a, b in parts]


def _load():
    global _templates
    if _templates is None:
        d = np.load(TEMPLATES, allow_pickle=False)
        names: Dict[str, List[Tuple[np.ndarray, float]]] = {}
        for key, pic, ratio in zip(d["name_keys"], d["name_pics"], d["name_ratios"]):
            names.setdefault(str(key), []).append((pic.astype(np.float32), float(ratio)))
        _templates = (d["digits"].astype(np.float32).reshape(len(d["digit_labels"]), -1), d["digit_labels"], names)
    return _templates


def read_number(gl: List[Tuple[str, Optional[np.ndarray]]]) -> Optional[float]:
    digits, labels, _ = _load()
    text = ""
    for kind, pic in gl:
        if kind == ",":
            continue
        if kind == ".":
            text += "."
            continue
        dist = np.abs(digits - pic.reshape(1, -1)).mean(axis=1)
        best = int(np.argmin(dist))
        if dist[best] > DIGIT_MAX_DIST:          # looks like no digit we know: do not guess
            return None
        text += str(int(labels[best]))
    try:
        return float(text) if text else None
    except ValueError:
        return None


# ---------- report ----------

def read_report(data: bytes, wholesale: bool, keys: List[str]) -> Dict[str, Tuple[float, float]]:
    """Today's (min, max) for each wanted key found in a TCB PDF report.

    Retail tables are name | unit | min | max ...; wholesale tables are name | min max | ...
    A name can appear twice on a page (main table and 'changed prices' table): both copies
    must agree, otherwise the item is left out.
    """
    _, _, names = _load()
    wanted = {k: names[k] for k in keys if k in names}
    reads: Dict[str, List[Tuple[float, float]]] = {}
    for page in pdf_pages(data):
        for row in table_rows(page):
            pic = name_picture(row["cells"][0])
            for key, pics in wanted.items():
                if max(name_score(pic, t) for t in pics) < NAME_MIN_SCORE:
                    continue
                first = 1 if wholesale else 2
                nums = [read_number(gl) for c in row["cells"][first:first + 2] for gl in numbers_in(c)][:2]
                if len(nums) == 2 and None not in nums and 0 < nums[0] <= nums[1] <= nums[0] * 4:
                    reads.setdefault(key, []).append((nums[0], nums[1]))
    out = {}
    for key, values in reads.items():
        if len(set(values)) == 1:
            out[key] = values[0]
        else:
            logger.info("TCB PDF: copies of %s disagree %s, skipped", key, values)
    return out
