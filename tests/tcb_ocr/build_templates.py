"""
Build backend/data/tcb_templates.npz: the digit and row-name pictures tcb_ocr.py matches against.

Source: TCB's scanned retail and wholesale price reports. The digit pictures come from the
10 Dec 2026 retail report, whose values below were read and checked by hand; the row names
come from rows checked by hand in the same and the 7 Dec report.

    venv/bin/python tests/tcb_ocr/build_templates.py            # downloads the 3 reports (~7 MB)
    venv/bin/python tests/tcb_ocr/build_templates.py --check    # also reads Dec 7-10 and prints the prices
"""
import sys
from pathlib import Path

import numpy as np
import requests

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from backend.services import tcb_ocr  # noqa: E402
from backend.services.market_prices import _ca_bundle  # noqa: E402

STORE = "https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-tcb/2026/11/"
REPORTS = {
    "r10": "965b19ae-9cb8-48a4-8d1a-e08c44a70cc5.pdf",   # retail 10 Dec 2026
    "w10": "e9f8f5e8-ca8a-4666-8c9b-81a8f878831e.pdf",   # wholesale 10 Dec 2026
    "r07": "9ec564d6-1fb1-4e87-a664-e8384dcc01e9.pdf",   # retail 7 Dec 2026
    "r09": "69106d81-8bca-4c6a-a29a-3e68de9746c5.pdf",
    "r08": "65a300ef-b4ce-43ad-876e-582b8f8a46d0.pdf",
    "w09": "eb4ae60d-ca3d-4e11-acca-46da0d305be6.pdf",
    "w08": "fe82b378-d3a2-4055-9dc0-368d0338e262.pdf",
    "w07": "fba03d3c-6958-46f0-bd08-b5a8f4d09fea.pdf",
}
CACHE = ROOT / "tests" / "tcb_ocr" / "pdfs"

# 10 Dec retail, page 1: table line -> (today's min, today's max), read by hand
DIGIT_TRUTH = {4: (130, 220), 5: (200, 230), 6: (80, 90), 7: (70, 80), 8: (54, 60), 9: (53, 60), 10: (48, 55),
               12: (48, 50), 13: (60, 70), 14: (65, 70), 15: (85, 90), 17: (190, 196), 20: (207, 207),
               21: (162, 175), 22: (176, 180), 25: (90, 100), 26: (115, 120), 27: (150, 160), 28: (130, 170),
               29: (60, 75), 30: (110, 120), 31: (25, 30), 33: (50, 65), 35: (120, 160), 36: (140, 180),
               37: (320, 380), 38: (380, 450), 39: (320, 350), 40: (300, 350), 41: (100, 150), 42: (120, 180),
               43: (600, 800), 44: (500, 700), 47: (200, 250), 48: (240, 280), 50: (300, 450), 51: (200, 260),
               56: (310, 350), 57: (600, 700)}
# key -> (report, page, table line) of rows checked by hand
NAME_ROWS = {
    "rice": [("r10", 0, 7)], "wheat": [("r10", 0, 13)], "potato": [("r10", 0, 31)], "onion": [("r10", 0, 33)],
    "chilli": [("r10", 1, 8), ("r07", 1, 7), ("r07", 1, 31)], "brinjal": [("r10", 1, 9)],
    "onion_wholesale": [("w10", 0, 4)],
}


def report(name):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f"{name}.pdf"
    if not path.exists():
        path.write_bytes(requests.get(STORE + REPORTS[name], timeout=120, verify=_ca_bundle()).content)
    return path.read_bytes()


def rows(name, page):
    return {r["line"]: r for r in tcb_ocr.table_rows(tcb_ocr.pdf_pages(report(name))[page])}


def main():
    page = rows("r10", 0)
    digits, labels = [], []
    for line, values in DIGIT_TRUTH.items():
        for cell, value in zip(page[line]["cells"][2:4], values):
            nums = tcb_ocr.numbers_in(cell)
            pics = [p for kind, p in nums[0] if kind == "d"] if len(nums) == 1 else []
            if len(pics) != len(str(value)):
                print("skipped line", line, value)
                continue
            digits += pics
            labels += [int(ch) for ch in str(value)]
    keys, pics, ratios = [], [], []
    for key, places in NAME_ROWS.items():
        for rep, pg, line in places:
            pic, ratio = tcb_ocr.name_picture(rows(rep, pg)[line]["cells"][0])
            keys.append(key)
            pics.append(pic.astype(np.uint8))
            ratios.append(ratio)
    np.savez_compressed(tcb_ocr.TEMPLATES, digits=np.array(digits, np.uint8), digit_labels=np.array(labels, np.uint8),
                        name_keys=np.array(keys), name_pics=np.array(pics), name_ratios=np.array(ratios))
    print(f"{len(labels)} digit pictures {np.bincount(labels, minlength=10).tolist()}, {len(keys)} names "
          f"-> {tcb_ocr.TEMPLATES}")
    if "--check" in sys.argv:
        tcb_ocr._templates = None
        retail = ["rice", "wheat", "potato", "onion", "chilli", "brinjal"]
        for day in ("10", "09", "08", "07"):
            print(day, "Dec retail   ", tcb_ocr.read_report(report("r" + day), False, retail))
            print(day, "Dec wholesale", tcb_ocr.read_report(report("w" + day), True, ["onion_wholesale"]))


if __name__ == "__main__":
    main()
