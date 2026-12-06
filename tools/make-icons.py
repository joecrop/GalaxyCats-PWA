"""Generates the PWA icons into public/. Run: python3 tools/make-icons.py <sheet folder> (needs Pillow)."""
import math, os
from PIL import Image, ImageDraw, ImageFilter

import sys
OUT = os.path.join(os.path.dirname(__file__), '..', 'public')
# Usage: python3 tools/make-icons.py <folder with helm_pink_sheet.png>
CAT = Image.open(os.path.join(sys.argv[1], 'helm_pink_sheet.png')).convert('RGBA').crop((0, 0, 192, 192))

def draw_icon(size, safe):
    """`safe` = fraction of the canvas the artwork may occupy (maskable icons need ~0.62)."""
    S = size * 2  # supersample
    img = Image.new('RGB', (S, S))
    px = img.load()
    for y in range(S):
        for x in range(S):
            d = math.hypot(x - S * 0.5, y - S * 0.42) / (S * 0.75)
            t = min(1, d)
            px[x, y] = (int(46 - 34 * t), int(26 - 18 * t), int(94 - 62 * t))
    d = ImageDraw.Draw(img, 'RGBA')
    # stars
    import random
    rnd = random.Random(7)
    for _ in range(40):
        x, y, r = rnd.random() * S, rnd.random() * S, rnd.random() * S * 0.006 + 1
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, int(120 + rnd.random() * 120)))
    cx, cy = S / 2, S * 0.52
    R = S * safe * 0.5
    # galaxy swirl behind the cat
    for i, a in enumerate([0.55, 0.38, 0.24]):
        rr = R * (1.25 - i * 0.18)
        d.arc([cx - rr, cy - rr, cx + rr, cy + rr], 20 + i * 70, 250 + i * 70, fill=(140, 120, 255, int(255 * a)), width=int(S * 0.018))
    # helmet kitten (frame 0 of the painted sheet), with a soft glow behind it
    cat = CAT.crop((16, 6, 176, 190))
    h = int(S * safe * 1.12)
    cat = cat.resize((int(h * cat.width / cat.height), h), Image.LANCZOS)
    glow = Image.new('RGBA', img.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([cx - R * 0.95, cy - R * 0.95, cx + R * 0.95, cy + R * 0.95], fill=(150, 130, 255, 110))
    img = Image.alpha_composite(img.convert('RGBA'), glow.filter(ImageFilter.GaussianBlur(S * 0.05)))
    img.alpha_composite(cat, (int(cx - cat.width / 2), int(cy - cat.height / 2)))
    img = img.convert('RGB')
    return img.resize((size, size), Image.LANCZOS)

for name, size, safe in [('icon-192.png', 192, 0.72), ('icon-512.png', 512, 0.72), ('icon-maskable-512.png', 512, 0.56), ('apple-touch-icon.png', 180, 0.7)]:
    draw_icon(size, safe).save(os.path.join(OUT, name))
    print('wrote', name)

# Favicon from the same art.
draw_icon(64, 0.74).save(os.path.join(OUT, 'favicon.png'))
