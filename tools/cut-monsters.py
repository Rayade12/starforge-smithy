# Cuts the user's 4x2 sheet of 8 monsters on a flat bright-green background into
# public/img/mon-<area id>.png: 384x384, transparent, in the order of the hunt areas.
# Green key: how much green stands above red and blue. Edges are de-spilled (green pulled down to the
# brighter of red/blue) so no green fringe is left; the inside of a creature keeps its own colours
# (the crystal turtle is greenish, far less than the key).
# usage: python -I tools/cut-monsters.py <sheet> <out-dir> <preview.png>
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd

src, out_dir, preview = sys.argv[1:4]
IDS = ['meadow', 'fog', 'cave', 'nest', 'tower', 'canyon', 'nebula', 'core']
# green above max(red, blue): >= clear is background, <= solid is creature; despill pulls green down wherever it
# stands more than `spill` above red/blue. The crystal turtle (cave) is green itself: gentler settings there.
KEY = {'default': (130, 35, 12), 'cave': (130, 75, 70)}   # (clear, solid, spill)
im = np.asarray(Image.open(src).convert('RGB')).astype(float)
H, W, _ = im.shape
def key(px, clear, solid, spill):
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    gd = g - np.maximum(r, b)
    alpha = np.clip((clear - gd) / (clear - solid), 0, 1)
    out = px.copy()
    out[..., 1] = np.where((gd > spill) | (alpha < 1), np.minimum(g, np.maximum(r, b) + spill), g)
    return np.dstack([out, alpha * 255]).clip(0, 255).astype(np.uint8)
os.makedirs(out_dir, exist_ok=True)
cw, ch = W // 4, H // 2
pv = Image.new('RGBA', (384 * 4, 384 * 2), (40, 30, 70, 255))
for i, mid in enumerate(IDS):
    x0, y0 = (i % 4) * cw, (i // 4) * ch
    px = key(im[y0:y0 + ch, x0:x0 + cw], *KEY.get(mid, KEY['default']))
    a = px[..., 3]
    # keep the creature and the sparkles/embers close to it; drop specks of key noise
    solid = a > 200; lab, n = nd.label(solid); sz = nd.sum(solid, lab, range(1, n + 1))
    main = np.isin(lab, [k + 1 for k, z in enumerate(sz) if z >= 400])
    near = nd.binary_dilation(main, iterations=45)
    px[..., 3] = np.where(near, a, 0)
    cell = Image.fromarray(px)
    cell = cell.crop(cell.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
    s = 360 / max(cell.size)
    cell = cell.resize((max(1, round(cell.width * s)), max(1, round(cell.height * s))), Image.LANCZOS)
    tile = Image.new('RGBA', (384, 384), (0, 0, 0, 0))
    tile.alpha_composite(cell, ((384 - cell.width) // 2, 384 - 12 - cell.height))   # stand on the ground
    tile.save(os.path.join(out_dir, f'mon-{mid}.png'))
    pv.alpha_composite(tile, ((i % 4) * 384, (i // 4) * 384))
pv.convert('RGB').save(preview)
print('saved', [f'mon-{m}.png' for m in IDS])
