# Cuts the user's row of 6 weapons (one picture, dark background, name plates under each) into
# public/img/w-<id>.png: 256x256, transparent, turned to the game's diagonal (handle bottom-left, tip top-right).
# The background is a smooth dark gradient: it is estimated by blurring the picture with the weapons masked out,
# and each pixel's alpha is how far it stands from that background (so glows stay soft, see-through halos).
# usage: python -I tools/cut-weapons.py <picture> <out-dir> <preview.png> [set]
#   set 'a' (default): weapons6.webp, six even columns with name plates.
#   set 'b': weapons6-b.webp, uneven spacing: each weapon has its own boxes (x0, y0, x1, y1), unioned.
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

src, out_dir, preview = sys.argv[1:4]
SET = sys.argv[4] if len(sys.argv) > 4 else 'a'
SETS = {
    'a': dict(top=20, bottom=668, sparkle=(1190, 600, 1250, 668), weapons=[
        (wid, [(i * 224, 0, (i + 1) * 224, 756)], True) for i, wid in enumerate(['twig', 'iron', 'moon', 'crystal', 'ember', 'comet'])]),
    'b': dict(top=30, bottom=740, sparkle=(1203, 603, 1252, 662), weapons=[
        ('meteor',  [(30, 100, 272, 690)], True),
        ('aurora',  [(272, 50, 458, 730)], 180),   # bow: belly toward the monster, string behind, so the arrow flies right
        ('scythe',  [(462, 40, 850, 248), (462, 248, 636, 730)], True, (8, 34)),   # dark violet shaft: lower thresholds
        ('eclipse', [(636, 250, 898, 700)], False),   # already a crossed pair: kept as drawn
        ('nova',    [(880, 30, 1118, 460), (880, 460, 1080, 730)], True),
        ('genesis', [(1128, 40, 1315, 470), (1088, 470, 1315, 720)], True)]),
}[SET]
TOP, BOTTOM = SETS['top'], SETS['bottom']
FULL, SOFT = 70, 22              # colour distance from the background: >= FULL opaque, <= SOFT clear
im = np.asarray(Image.open(src).convert('RGB')).astype(float)
H, W, _ = im.shape
# background: the picture with bright/colourful pixels pushed out, then blurred wide
lum = im.mean(2); sat = im.max(2) - im.min(2)
fg0 = (lum > 70) | (sat > 45)
fg0 = nd.binary_dilation(fg0, iterations=25)
bg = im.copy()
w = (~fg0).astype(float)
for c in range(3):
    num = nd.gaussian_filter(im[..., c] * w, 40); den = nd.gaussian_filter(w, 40) + 1e-6
    bg[..., c] = num / den
d = np.sqrt(((im - bg) ** 2).sum(2))
# un-mix the background from the edge colours so halos do not carry the dark navy; clear the generator's sparkle mark
os.makedirs(out_dir, exist_ok=True)
pv = Image.new('RGBA', (256 * 6, 256), (26, 20, 52, 255))
files = []
def cut_alpha(soft, full):
    a = np.clip((d - soft) / (full - soft), 0, 1)
    a3 = np.maximum(a[..., None], 1e-3)
    out = np.dstack([np.clip((im - bg * (1 - a3)) / a3, 0, 255), a * 255]).astype(np.uint8)
    out[:TOP] = 0; out[BOTTOM:] = 0
    x0, y0, x1, y1 = SETS['sparkle']; out[y0:y1, x0:x1, 3] = 0
    return out
rgba_default = cut_alpha(SOFT, FULL)
for i, (wid, boxes, turn, *th) in enumerate(SETS['weapons']):
    rgba = cut_alpha(*th[0]) if th else rgba_default
    keep = np.zeros((H, W), bool)
    for x0, y0, x1, y1 in boxes: keep[y0:y1, x0:x1] = True
    px = rgba.copy(); px[~keep, 3] = 0
    bx0, by0 = min(b[0] for b in boxes), min(b[1] for b in boxes)
    bx1, by1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
    cell = Image.fromarray(px[by0:by1, bx0:bx1])
    a = np.asarray(cell)[..., 3]
    # keep the weapon and its own glow: its solid pieces and what lies near them
    solid = a > 200; lab, n = nd.label(solid); sz = nd.sum(solid, lab, range(1, n + 1))
    main = np.isin(lab, [k + 1 for k, z in enumerate(sz) if z >= 300])  # blade, shaft, grip: all the solid parts
    near = nd.binary_dilation(main, iterations=30)
    px = np.asarray(cell).copy(); px[..., 3] = np.where(near, px[..., 3], 0)
    cell = Image.fromarray(px)
    cell = cell.crop(cell.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())
    # turn: True = 45 degrees clockwise (tip up -> tip top-right); a number = that many degrees clockwise
    if turn: cell = cell.rotate(-45 if turn is True else -turn, resample=Image.BICUBIC, expand=True)
    cell = cell.crop(cell.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())
    s = 240 / max(cell.size)
    cell = cell.resize((max(1, round(cell.width * s)), max(1, round(cell.height * s))), Image.LANCZOS)
    tile = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
    tile.alpha_composite(cell, ((256 - cell.width) // 2, (256 - cell.height) // 2))
    name = f'w-{wid}.png'; tile.save(os.path.join(out_dir, name)); files.append(name)
    pv.alpha_composite(tile, (i * 256, 0))
pv.convert('RGB').save(preview)
print('saved', files)
