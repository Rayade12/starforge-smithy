# Cuts the user's row of 6 weapons (one picture, dark background, name plates under each) into
# public/img/w-<id>.png: 256x256, transparent, turned to the game's diagonal (handle bottom-left, tip top-right).
# The background is a smooth dark gradient: it is estimated by blurring the picture with the weapons masked out,
# and each pixel's alpha is how far it stands from that background (so glows stay soft, see-through halos).
# usage: python -I tools/cut-weapons.py <weapons6.webp> <out-dir> <preview.png>
import sys, os, json
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

src, out_dir, preview = sys.argv[1:4]
IDS = ['twig', 'iron', 'moon', 'crystal', 'ember', 'comet']
TOP, BOTTOM = 20, 668            # rows with weapons (the name plates start below)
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
alpha = np.clip((d - SOFT) / (FULL - SOFT), 0, 1)
# un-mix the background from the edge colours so halos do not carry the dark navy
a3 = np.maximum(alpha[..., None], 1e-3)
rgb = np.clip((im - bg * (1 - a3)) / a3, 0, 255)
rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)
rgba[:TOP] = 0; rgba[BOTTOM:] = 0
# the generator's sparkle mark at the bottom right corner of the last column
rgba[600:668, 1190:1250, 3] = 0
os.makedirs(out_dir, exist_ok=True)
cw = W // 6
pv = Image.new('RGBA', (256 * 6, 256), (26, 20, 52, 255))
files = []
for i, wid in enumerate(IDS):
    cell = Image.fromarray(rgba[:, i * cw:(i + 1) * cw])
    a = np.asarray(cell)[..., 3]
    # keep the weapon and its own glow: its solid pieces and what lies near them
    solid = a > 200; lab, n = nd.label(solid); sz = nd.sum(solid, lab, range(1, n + 1))
    main = np.isin(lab, [k + 1 for k, z in enumerate(sz) if z >= 300])  # blade, shaft, grip: all the solid parts
    near = nd.binary_dilation(main, iterations=30)
    px = np.asarray(cell).copy(); px[..., 3] = np.where(near, px[..., 3], 0)
    cell = Image.fromarray(px)
    cell = cell.crop(cell.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())
    cell = cell.rotate(-45, resample=Image.BICUBIC, expand=True)   # tip up -> tip top-right
    cell = cell.crop(cell.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())
    s = 240 / max(cell.size)
    cell = cell.resize((max(1, round(cell.width * s)), max(1, round(cell.height * s))), Image.LANCZOS)
    tile = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
    tile.alpha_composite(cell, ((256 - cell.width) // 2, (256 - cell.height) // 2))
    name = f'w-{wid}.png'; tile.save(os.path.join(out_dir, name)); files.append(name)
    pv.alpha_composite(tile, (i * 256, 0))
pv.convert('RGB').save(preview)
print('saved', files)
