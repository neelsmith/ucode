#!/usr/bin/env python3
"""Regenerate the app icons from src/icons/source.png (dev-only; needs Pillow).

  python3 src/make-icons.py            # magnifying glass inspecting the Unicode tile (default)
  python3 src/make-icons.py --plain    # just the tile, no magnifier

The source logo is a blue "UNi" tile (501x501 at the top) with a "UNICODE" wordmark underneath; the wordmark is
unreadable at icon sizes, so only the tile is used. The magnifier is drawn here (no extra assets): the tile sits
behind a gold-rimmed lens that shows a 1.5x enlargement of the part of the tile under it.

Outputs in src/icons/: icon-1024.png and icon-512.png (square masters, e.g. for a project web site), icon-180.png
(touch icon), icon-32.png (favicon).
build.js inlines icon-32 and icon-180 into ucode.html as data: URIs.
"""
import math
import os
import sys
from PIL import Image, ImageDraw

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icons')
SS = 4            # supersampling factor
N = 512           # master size (design units)
NAVY = (27, 27, 75, 255)
GOLD = (255, 190, 32, 255)


def load_tile():
    src = Image.open(os.path.join(HERE, 'source.png')).convert('RGBA')
    return src.crop((0, 0, src.width, src.width))  # square tile: width x width


def magnifier_icon(tile, out=N):
    s = SS
    canvas = Image.new('RGBA', (N * s, N * s), (0, 0, 0, 0))

    # background tile, upper-left
    t_off, t_size = 6, 400
    tile_big = tile.resize((t_size * s, t_size * s), Image.LANCZOS)
    canvas.alpha_composite(tile_big, (t_off * s, t_off * s))

    cx, cy, r = 292, 262, 128           # lens centre and outer radius of the gold rim
    rim, outline = 22, 6                # rim thickness, navy outline thickness
    r_in = r - rim
    d = ImageDraw.Draw(canvas)

    # handle: lower-right, from the rim out to the corner
    ang = math.radians(45)
    x0, y0 = cx + (r - 6) * math.cos(ang), cy + (r - 6) * math.sin(ang)
    x1, y1 = N - 30, N - 30
    hw = 40
    for width, col in ((hw + 2 * outline, NAVY), (hw, GOLD)):
        d.line([(x0 * s, y0 * s), (x1 * s, y1 * s)], fill=col, width=int(width * s))
        for (px, py) in ((x1, y1),):
            d.ellipse([(px - width / 2) * s, (py - width / 2) * s, (px + width / 2) * s, (py + width / 2) * s], fill=col)

    # rim
    d.ellipse([(cx - r - outline) * s, (cy - r - outline) * s, (cx + r + outline) * s, (cy + r + outline) * s], fill=NAVY)
    d.ellipse([(cx - r) * s, (cy - r) * s, (cx + r) * s, (cy + r) * s], fill=GOLD)

    # lens: magnified view of the tile under the lens centre (1.5x)
    m = 1.5
    big = tile.resize((int(t_size * m * s), int(t_size * m * s)), Image.LANCZOS)
    bx = cx * s - (cx - t_off) * m * s
    by = cy * s - (cy - t_off) * m * s
    layer = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    layer.alpha_composite(big, (int(bx), int(by)))
    glass = Image.new('RGBA', canvas.size, (255, 255, 255, 22))   # faint glass tint
    layer.alpha_composite(glass)
    mask = Image.new('L', canvas.size, 0)
    ImageDraw.Draw(mask).ellipse([(cx - r_in) * s, (cy - r_in) * s, (cx + r_in) * s, (cy + r_in) * s], fill=255)
    canvas.paste(layer, (0, 0), mask)

    d = ImageDraw.Draw(canvas)
    # thin navy ring where glass meets rim
    d.ellipse([(cx - r_in - outline / 2) * s, (cy - r_in - outline / 2) * s, (cx + r_in + outline / 2) * s, (cy + r_in + outline / 2) * s],
              outline=NAVY, width=int(outline * s))
    # sheen: a bright arc in the upper-left of the glass
    sheen = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sheen)
    pad = 20
    box = [(cx - r_in + pad) * s, (cy - r_in + pad) * s, (cx + r_in - pad) * s, (cy + r_in - pad) * s]
    sd.arc(box, start=200, end=255, fill=(255, 255, 255, 170), width=int(8 * s))
    canvas.alpha_composite(sheen)

    return canvas.resize((out, out), Image.LANCZOS)


def main():
    tile = load_tile()
    master = tile.resize((N, N), Image.LANCZOS) if '--plain' in sys.argv else magnifier_icon(tile)
    master.save(os.path.join(HERE, 'icon-512.png'), optimize=True)
    big = tile.resize((1024, 1024), Image.LANCZOS) if '--plain' in sys.argv else magnifier_icon(tile, 1024)
    big.save(os.path.join(HERE, 'icon-1024.png'), optimize=True)
    for size in (180, 32):
        master.resize((size, size), Image.LANCZOS).save(os.path.join(HERE, f'icon-{size}.png'), optimize=True)
    print('wrote icon-1024.png, icon-512.png, icon-180.png, icon-32.png', '(plain)' if '--plain' in sys.argv else '(magnifier)')


if __name__ == '__main__':
    main()
