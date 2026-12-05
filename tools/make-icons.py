"""Generates the PWA icons into public/. Run: python3 tools/make-icons.py (needs Pillow)."""
import math, os
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', 'public')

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
    pink, dark = (245, 143, 189), (110, 50, 90)
    # ears
    for sx in (-1, 1):
        d.polygon([(cx + sx * R * 0.85, cy - R * 0.1), (cx + sx * R * 0.72, cy - R * 1.12), (cx + sx * R * 0.12, cy - R * 0.72)], fill=pink, outline=dark)
        d.polygon([(cx + sx * R * 0.72, cy - R * 0.28), (cx + sx * R * 0.66, cy - R * 0.85), (cx + sx * R * 0.30, cy - R * 0.62)], fill=(255, 200, 224))
    d.ellipse([cx - R, cy - R * 0.88, cx + R, cy + R * 0.88], fill=pink, outline=dark, width=int(S * 0.012))
    for sx in (-1, 1):
        ex, ey = cx + sx * R * 0.38, cy - R * 0.05
        d.ellipse([ex - R * 0.13, ey - R * 0.2, ex + R * 0.13, ey + R * 0.2], fill=(22, 22, 30))
        d.ellipse([ex - R * 0.04 + R * 0.04, ey - R * 0.12, ex + R * 0.04 + R * 0.04, ey - R * 0.04], fill=(255, 255, 255))
    d.polygon([(cx - R * 0.1, cy + R * 0.2), (cx + R * 0.1, cy + R * 0.2), (cx, cy + R * 0.32)], fill=dark)
    d.line([(cx, cy + R * 0.32), (cx, cy + R * 0.4)], fill=dark, width=int(S * 0.008))
    # whiskers
    for sx in (-1, 1):
        for k, dy in enumerate((-0.05, 0.08)):
            d.line([(cx + sx * R * 0.55, cy + R * (0.2 + dy)), (cx + sx * R * 1.18, cy + R * (0.12 + dy * 3 - 0.1 + k * 0.1))], fill=(255, 255, 255, 190), width=int(S * 0.006))
    return img.resize((size, size), Image.LANCZOS)

for name, size, safe in [('icon-192.png', 192, 0.72), ('icon-512.png', 512, 0.72), ('icon-maskable-512.png', 512, 0.56), ('apple-touch-icon.png', 180, 0.7)]:
    draw_icon(size, safe).save(os.path.join(OUT, name))
    print('wrote', name)

# Favicon from the same art.
draw_icon(64, 0.74).save(os.path.join(OUT, 'favicon.png'))
