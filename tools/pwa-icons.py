# tools/pwa-icons.py
"""Rasterize the existing Ringfall II favicon mark inside the maskable safe area.

Development-only utility: Python 3 and Pillow. No source artwork is modified.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / "public" / "icons"
ROOT.mkdir(parents=True, exist_ok=True)
MARK = (((10, 5), (15, 5), (13, 27), (8, 27)),
        ((19, 5), (24, 5), (22, 27), (17, 27)))


def render(size, name):
    scale = size * 4 / 64
    canvas = Image.new("RGB", (size * 4, size * 4), "#ff633e")
    draw = ImageDraw.Draw(canvas)
    for polygon in MARK:
        draw.polygon([((8 + x * 1.5) * scale, (8 + y * 1.5) * scale)
                      for x, y in polygon], fill="#191918")
    canvas.resize((size, size), Image.Resampling.LANCZOS).save(ROOT / name)


for size, filename in ((192, "ringfall-192.png"), (512, "ringfall-512.png"),
                       (512, "ringfall-maskable-512.png"), (180, "apple-touch-icon.png")):
    render(size, filename)
