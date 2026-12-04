"""Turn one photo per roast class into a dotted coffee bean.

Each bean is sampled with the SAME set of (angle, radius) positions, mapped
into that bean's own outline, so dot i sits at the same relative place in
every bean and the page can morph one roast into another. Every dot takes the
colour of the photo at its position.

Usage (the photos are from the Coffee Bean Dataset, not versioned):
    python scripts/generate-beans.py green.png light.png medium.png dark.png
Output: src/data/beans.json
"""

import json
import math
import sys

import numpy as np
from PIL import Image, ImageFilter

N = 5200
CLASSES = ["Green", "Light", "Medium", "Dark"]


def mask_of(img: np.ndarray) -> np.ndarray:
    """Bean = pixels far from the paper colour (estimated on the border),
    a bit eroded so the contact shadow does not count as bean."""
    border = np.concatenate([img[:8].reshape(-1, 3), img[-8:].reshape(-1, 3), img[:, :8].reshape(-1, 3), img[:, -8:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    f = img.astype(float)
    dist = np.linalg.norm(f - bg, axis=2)
    chroma = f.max(axis=2) - f.min(axis=2)
    lum = f.mean(axis=2)
    # the contact shadow is grey (low chroma) and fairly light; the bean has
    # colour, or is very dark
    m = (dist > 38) & ((chroma > 30) | (lum < 90))
    # keep the biggest blob around the centre: flood from the centre
    h, w = m.shape
    seen = np.zeros_like(m)
    stack = [(h // 2, w // 2)]
    while stack:
        y, x = stack.pop()
        if 0 <= y < h and 0 <= x < w and m[y, x] and not seen[y, x]:
            seen[y, x] = True
            stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    pil = Image.fromarray((seen * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(9))
    return np.array(pil) > 127


def outline_radius(m: np.ndarray, cy: float, cx: float, theta: float) -> float:
    r = 0.0
    while True:
        y = int(round(cy - math.sin(theta) * (r + 1)))
        x = int(round(cx + math.cos(theta) * (r + 1)))
        if not (0 <= y < m.shape[0] and 0 <= x < m.shape[1]) or not m[y, x]:
            return r
        r += 1


def main(paths):
    rng = np.random.default_rng(7)
    # shared sampling positions: stratified angle, sqrt for uniform area, jitter
    u = (np.arange(N) + rng.random(N)) / N
    theta = (np.arange(N) * 2.39996323 + rng.normal(0, 0.05, N)) % (2 * math.pi)  # jittered golden-angle spiral
    rho = np.clip(np.sqrt(u) * 0.97 + rng.normal(0, 0.012, N), 0, 0.97)
    out = {"classes": []}
    for name, path in zip(CLASSES, paths):
        img = np.array(Image.open(path).convert("RGB"))
        m = mask_of(img)
        ys, xs = np.nonzero(m)
        cy, cx = ys.mean(), xs.mean()
        rads = {}
        pts = []
        scale = max(ys.max() - ys.min(), xs.max() - xs.min()) / 2
        blurred = np.array(Image.fromarray(img).filter(ImageFilter.GaussianBlur(0.8))).astype(float)
        for t, r in zip(theta, rho):
            key = round(t, 2)
            if key not in rads:
                rads[key] = outline_radius(m, cy, cx, t)
            R = rads[key]
            x = cx + math.cos(t) * r * R
            y = cy - math.sin(t) * r * R
            c = blurred[int(round(y)), int(round(x))]
            pts.append([round((x - cx) / scale, 4), round(-(y - cy) / scale, 4), int(c[0]), int(c[1]), int(c[2])])
        mean = np.median(img[m], axis=0)
        out["classes"].append({"name": name, "color": "#%02x%02x%02x" % tuple(int(v) for v in mean), "points": pts})
        print(name, "mask px", int(m.sum()), "median colour", out["classes"][-1]["color"])
    with open("src/data/beans.json", "w") as f:
        json.dump(out, f, separators=(",", ":"))


if __name__ == "__main__":
    main(sys.argv[1:5])
