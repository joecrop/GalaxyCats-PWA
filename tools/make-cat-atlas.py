"""Pack the 24-frame helmet-kitten sheets into one WebP atlas (rows follow COLORS order in src/levels/pack-format.ts).

Source sheets (192 px cells, transparent) come from the painted-rig bake; pass the folder holding helm_<color>_sheet.png.
There is no black bake: black is the gray kitten darkened here.
Usage: python3 tools/make-cat-atlas.py <sheet-folder>
Needs Pillow.
"""
import sys
from PIL import Image

COLORS = ['pink', 'blue', 'cyan', 'yellow', 'white', 'red', 'green', 'orange', 'black', 'purple', 'gold']
N, SRC_CELL = 24, 192
CROP = (16, 6, 176, 190)       # content box inside a cell (160 x 184)
OUT_W, OUT_H = 120, 138        # per-frame size in the atlas

def darken(im):
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            lum = .3 * r + .59 * g + .11 * b
            if lum > 225:      # keep eye sparkles and glass highlights
                continue
            px[x, y] = (int(r * .36 + 6), int(g * .38 + 9), int(b * .46 + 18), a)
    return im

folder = sys.argv[1]
atlas = Image.new('RGBA', (OUT_W * N, OUT_H * len(COLORS)), (0, 0, 0, 0))
for row, c in enumerate(COLORS):
    sheet = Image.open(f'{folder}/helm_{"gray" if c == "black" else c}_sheet.png').convert('RGBA')
    for f in range(N):
        cell = sheet.crop((f * SRC_CELL, 0, (f + 1) * SRC_CELL, SRC_CELL)).crop(CROP).resize((OUT_W, OUT_H), Image.LANCZOS)
        if c == 'black':
            cell = darken(cell)
        atlas.paste(cell, (f * OUT_W, row * OUT_H))
atlas.save('public/cats/helm-atlas.webp', quality=88, method=6)
print('atlas', atlas.size)
