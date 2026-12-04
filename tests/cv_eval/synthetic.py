"""
Synthetic leaf photos with a known lesion area, for checking the damage-% measurement.

Each leaf has the things that fooled the old detector on healthy tissue: veins, a lighting
gradient (shadow on one side), sensor noise and JPEG compression, on soil / white / grass
backdrops. Diseased leaves add spots of a known area: brown necrosis with a yellow halo,
large blight patches, white powdery patches or yellow chlorosis.
"""
from dataclasses import dataclass, field
from typing import List, Tuple

import cv2
import numpy as np

HEALTHY_GREEN = (45, 140, 55)          # BGR
VEIN_COLOUR = (90, 185, 120)
DARK_BROWN = (30, 55, 95)
YELLOW_HALO = (40, 170, 190)
POWDER_WHITE = (215, 225, 225)
CHLOROSIS_YELLOW = (50, 200, 215)


@dataclass
class SyntheticCase:
    name: str
    seed: int
    noise: float = 10.0          # std-dev of sensor noise on the leaf
    light: float = 0.3           # strength of the left-to-right shadow
    backdrop: str = "soil"       # soil | white | grass
    lesion_frac: float = 0.0     # fraction of leaf area to cover with lesions
    kind: str = "brown"          # brown | blight | powdery | yellow
    size: Tuple[int, int] = (500, 500)
    tags: List[str] = field(default_factory=list)

    @property
    def healthy(self) -> bool:
        return self.lesion_frac == 0.0


def _backdrop(rng, h, w, kind):
    if kind == "white":
        return np.full((h, w, 3), 230, np.float32)
    if kind == "grass":     # out-of-focus green bokeh
        img = np.full((h, w, 3), (40, 110, 60), np.float32)
        return img + cv2.GaussianBlur(rng.normal(0, 40, (h, w, 3)).astype(np.float32), (0, 0), 15)
    img = np.full((h, w, 3), (60, 90, 120), np.float32)     # brownish soil
    return img + rng.normal(0, 18, (h, w, 3))


def render(case: SyntheticCase, angle: float = 20.0) -> Tuple[bytes, float]:
    """Returns (jpeg bytes, true lesion % of leaf area)."""
    rng = np.random.default_rng(case.seed)
    h, w = case.size
    img = _backdrop(rng, h, w, case.backdrop)

    leaf = np.zeros((h, w), np.uint8)
    centre = (w // 2, h // 2)
    cv2.ellipse(leaf, centre, (int(w * .38), int(h * .24)), angle, 0, 360, 255, -1)
    tissue = np.zeros((h, w, 3), np.float32)
    tissue[:] = HEALTHY_GREEN

    # Veins: midrib plus lateral veins, lighter yellow-green
    veins = np.zeros((h, w), np.uint8)
    c = np.array(centre)
    t = np.deg2rad(angle)
    d = np.array([np.cos(t), np.sin(t)])
    cv2.line(veins, tuple((c - d * w * .38).astype(int)), tuple((c + d * w * .38).astype(int)), 255, 4)
    for k in np.linspace(-.3, .3, 7):
        start = (c + d * w * k).astype(int)
        for sign in (-1, 1):
            t2 = t + sign * np.deg2rad(50)
            end = (start + np.array([np.cos(t2), np.sin(t2)]) * w * .18).astype(int)
            cv2.line(veins, tuple(start), tuple(end), 255, 2)
    vb = cv2.GaussianBlur(veins, (5, 5), 0).astype(np.float32)[..., None] / 255
    tissue = tissue * (1 - .6 * vb) + np.array(VEIN_COLOUR, np.float32) * .6 * vb

    tissue *= np.linspace(1 - case.light, 1 + case.light * .4, w)[None, :, None]
    tissue += rng.normal(0, case.noise, tissue.shape)

    truth = np.zeros((h, w), np.uint8)
    if case.lesion_frac > 0:
        target = case.lesion_frac * (leaf > 0).sum()
        for _ in range(2000):
            if (truth > 0).sum() >= target:
                break
            r = int(rng.integers(30, 70)) if case.kind == "blight" else int(rng.integers(6, 28))
            x, y = int(rng.integers(0, w)), int(rng.integers(0, h))
            if leaf[y, x]:
                cv2.circle(truth, (x, y), r, 255, -1)
        truth &= leaf
        spots = truth > 0
        if case.kind in ("brown", "blight"):
            halo = (cv2.dilate(truth, np.ones((7, 7), np.uint8)) > 0) & ~spots & (leaf > 0)
            tissue[halo] = tissue[halo] * .5 + np.array(YELLOW_HALO) * .5
            tissue[spots] = np.array(DARK_BROWN, np.float32) + rng.normal(0, 8, (spots.sum(), 3))
            truth[halo] = 255          # the halo is damaged tissue too
        elif case.kind == "powdery":
            tissue[spots] = tissue[spots] * .3 + np.array(POWDER_WHITE) * .7
        elif case.kind == "yellow":
            tissue[spots] = tissue[spots] * .3 + np.array(CHLOROSIS_YELLOW) * .7

    img[leaf > 0] = tissue[leaf > 0]
    ok, buf = cv2.imencode(".jpg", np.clip(img, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 75])
    truth_pct = 100.0 * (truth > 0).sum() / max(1, (leaf > 0).sum())
    return buf.tobytes(), truth_pct


CASES: List[SyntheticCase] = [
    SyntheticCase("healthy, white paper", 0, noise=4, light=.10, backdrop="white"),
    SyntheticCase("healthy, soil", 1, noise=8, light=.25),
    SyntheticCase("healthy, soil, noisy", 2, noise=12, light=.30),
    SyntheticCase("healthy, grass bokeh", 3, noise=15, light=.35, backdrop="grass"),
    SyntheticCase("healthy, very noisy + shadow", 4, noise=20, light=.40),
    SyntheticCase("healthy, close-up on grass", 301, noise=12, light=.30, backdrop="grass"),
    SyntheticCase("brown spots ~2%", 100, light=.25, lesion_frac=.02, kind="brown"),
    SyntheticCase("brown spots ~8%", 101, light=.25, lesion_frac=.08, kind="brown"),
    SyntheticCase("brown spots ~20%", 102, light=.25, lesion_frac=.20, kind="brown"),
    SyntheticCase("blight ~40%", 103, light=.25, lesion_frac=.40, kind="blight"),
    SyntheticCase("blight ~60%", 104, light=.25, lesion_frac=.60, kind="blight"),
    SyntheticCase("powdery ~10%", 105, light=.25, lesion_frac=.10, kind="powdery"),
    SyntheticCase("powdery ~30%", 106, light=.25, lesion_frac=.30, kind="powdery"),
    SyntheticCase("yellow chlorosis ~15%", 107, light=.25, lesion_frac=.15, kind="yellow"),
    SyntheticCase("brown ~15% on grass bokeh", 300, light=.25, lesion_frac=.15, kind="brown",
                  backdrop="grass", tags=["known-weak"]),
]
