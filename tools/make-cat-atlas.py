"""Pack the 24-frame helmet-kitten sheets into one WebP atlas (rows follow COLORS order in src/levels/pack-format.ts).

Source sheets (192 px cells, transparent) come from the painted-rig bake; pass the folder holding helm_<color>_sheet.png.
Every colour is a whole-cat recolor (main fur in the colour, patches a lighter tint of it).
Usage: python3 tools/make-cat-atlas.py <sheet-folder>
Needs Pillow.
"""
import sys
from PIL import Image

COLORS = ['pink', 'blue', 'cyan', 'yellow', 'white', 'red', 'green', 'orange', 'black', 'purple', 'gold']
N, SRC_CELL = 24, 192
CROP = (16, 6, 176, 190)       # content box inside a cell (160 x 184)
OUT_W, OUT_H = 120, 138        # per-frame size in the atlas

folder = sys.argv[1]
atlas = Image.new('RGBA', (OUT_W * N, OUT_H * len(COLORS)), (0, 0, 0, 0))
for row, c in enumerate(COLORS):
    sheet = Image.open(f'{folder}/helm_{c}_sheet.png').convert('RGBA')
    for f in range(N):
        cell = sheet.crop((f * SRC_CELL, 0, (f + 1) * SRC_CELL, SRC_CELL)).crop(CROP).resize((OUT_W, OUT_H), Image.LANCZOS)
        atlas.paste(cell, (f * OUT_W, row * OUT_H))
atlas.save('public/cats/helm-atlas.webp', quality=88, method=6)
print('atlas', atlas.size)
