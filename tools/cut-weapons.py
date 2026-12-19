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
        ('genesis', [(1128, 40, 1315, 470), (1088, 470, 1315, 720)], True)],
        # the bow's string (x0..x1 columns, rows y0..y1, picture coords) is painted out into w-aurora-bare.png:
        # the game draws its own string so it can be pulled. The string ends are printed in tile pixels.
        unstring={'aurora': (409, 416, 95, 686, (412.5, 81), (412.5, 699))}),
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
    px = px[by0:by1, bx0:bx1].copy()
    a = px[..., 3]
    # keep the weapon and its own glow: its solid pieces and what lies near them
    solid = a > 200; lab, n = nd.label(solid); sz = nd.sum(solid, lab, range(1, n + 1))
    main = np.isin(lab, [k + 1 for k, z in enumerate(sz) if z >= 300])  # blade, shaft, grip: all the solid parts
    near = nd.binary_dilation(main, iterations=30)
    px[..., 3] = np.where(near, px[..., 3], 0)
    layers = [('', px)]
    ends = None
    if wid in SETS.get('unstring', {}):
        x0, x1, y0, y1, top_end, bottom_end = SETS['unstring'][wid]
        bare = px.copy().astype(float)
        l, r = x0 - 1 - bx0, x1 + 1 - bx0
        for x in range(x0 - bx0, x1 - bx0 + 1):   # each painted-out column blends its two outside neighbours
            f = (x - l) / (r - l)
            bare[y0 - by0:y1 - by0, x] = (1 - f) * bare[y0 - by0:y1 - by0, l] + f * bare[y0 - by0:y1 - by0, r]
        layers.append(('-bare', bare.astype(np.uint8)))
        ends = [(e[0] - bx0, e[1] - by0) for e in (top_end, bottom_end)]
    full = Image.fromarray(px)
    box1 = full.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
    # turn: True = 45 degrees clockwise (tip up -> tip top-right); a number = that many degrees clockwise
    deg = 0 if not turn else (-45 if turn is True else -turn)
    def place(arr, box2=None):
        c = Image.fromarray(arr).crop(box1)
        if deg: c = c.rotate(deg, resample=Image.BICUBIC, expand=True)
        box2 = box2 or c.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
        c = c.crop(box2)
        sc = 240 / max(c.size)
        c = c.resize((max(1, round(c.width * sc)), max(1, round(c.height * sc))), Image.LANCZOS)
        t = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
        t.alpha_composite(c, ((256 - c.width) // 2, (256 - c.height) // 2))
        return t, box2
    tile, box2 = place(px)
    for suffix, arr in layers:
        t = tile if not suffix else place(arr, box2)[0]
        name = f'w-{wid}{suffix}.png'; t.save(os.path.join(out_dir, name)); files.append(name)
    if ends:   # where the string ends land in the 256 tile: put a dot at each and follow it through place()
        for e in ends:
            dot = np.zeros_like(px); yy, xx = np.mgrid[0:px.shape[0], 0:px.shape[1]]
            dot[((xx - e[0]) ** 2 + (yy - e[1]) ** 2) < 16] = 255
            m = np.asarray(place(dot, box2)[0])[..., 3].astype(float)
            ys, xs = np.nonzero(m > 0)
            print(wid, 'string end in tile:', round(float((xs * m[ys, xs]).sum() / m[ys, xs].sum()), 1), round(float((ys * m[ys, xs]).sum() / m[ys, xs].sum()), 1))
    pv.alpha_composite(tile, (i * 256, 0))
pv.convert('RGB').save(preview)
print('saved', files)
