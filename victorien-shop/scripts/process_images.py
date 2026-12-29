#!/usr/bin/env python3
"""
Prepare the photos supplied by Victorien for the web.

- Crops messenger watermarks (Xender) and screenshot letterbox bars.
- Never applies colour filters: the real colours of the photos are kept.
- Exports responsive WebP sizes (480 and 960 px wide, never upscaled: a
  smaller photo keeps its own width under the "-960" name) and one
  JPEG (max 1200 px) used for Open Graph previews (WhatsApp, Facebook...).

Usage (from victorien-shop/):  python3 scripts/process_images.py
Requires Pillow.
"""
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src"
OUT = ROOT / "public" / "assets" / "images"

# name -> (destination folder, crop box (left, top, right, bottom) or None)
IMAGES = {
    # Lifestyle — Scented Candles
    "pink-bubble-candle": ("lifestyle/scented-candles", (0, 50, 895, 1080)),
    # Lifestyle — Resin Creations
    "resin-notebook-pink": ("lifestyle/resin-creations", (0, 50, 1074, 1080)),
    "resin-notebook-purple": ("lifestyle/resin-creations", (0, 64, 932, 1012)),
    "resin-initial-keychain": ("lifestyle/resin-creations", (0, 128, 498, 902)),
    "resin-heart-photo-frame": ("lifestyle/resin-creations", None),
    "resin-geode-wall-clock": ("lifestyle/resin-creations", (0, 50, 842, 1038)),
    "graduation-plaque": ("lifestyle/resin-creations", None),
    # Lifestyle — Home Decor
    "bottle-vases-wood-white": ("lifestyle/home-decor", (0, 21, 720, 764)),
    "ring-vases-orange-black": ("lifestyle/home-decor", (0, 50, 915, 1080)),
    # Agriculture — Fresh Produce
    "okra-harvest": ("agriculture/fresh-produce", None),
    "tomato-basket": ("agriculture/fresh-produce", None),
    # Agriculture — Farm Production
    "tomato-field-rows": ("agriculture/farm-production", None),
    "tomato-field-staking": ("agriculture/farm-production", None),
}

WIDTHS = (480, 960)
# 72 instead of 80: about 20 % lighter on mobile data, no visible change, colours untouched.
WEBP_QUALITY = 72


def main() -> None:
    for name, (folder, box) in IMAGES.items():
        im = Image.open(SRC / f"{name}.jpg")
        im = ImageOps.exif_transpose(im).convert("RGB")
        if box:
            im = im.crop(box)
        dest = OUT / folder
        dest.mkdir(parents=True, exist_ok=True)
        for w in WIDTHS:
            target = im if im.width <= w else im.resize(
                (w, round(im.height * w / im.width)), Image.LANCZOS)
            target.save(dest / f"{name}-{w}.webp", "WEBP", quality=WEBP_QUALITY, method=6)
        og = im if im.width <= 1200 else im.resize(
            (1200, round(im.height * 1200 / im.width)), Image.LANCZOS)
        og.save(dest / f"{name}.jpg", "JPEG", quality=82, optimize=True, progressive=True)
    # Brand logo (square, shown on the home page and in the admin): same sizes, no crop.
    logo = Image.open(SRC / "cv-emvora-logo.jpg").convert("RGB")
    for w in WIDTHS:
        logo.resize((w, w), Image.LANCZOS).save(OUT / "brand" / f"cv-emvora-logo-{w}.webp", "WEBP", quality=WEBP_QUALITY, method=6)
        print(f"{folder}/{name}: {im.width}x{im.height}")


if __name__ == "__main__":
    main()
