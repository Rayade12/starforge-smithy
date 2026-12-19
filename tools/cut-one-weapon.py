# Cuts ONE weapon drawn alone on a dark gradient background into a 256x256 transparent tile,
# turned clockwise by <deg> (45 = tip up -> the game's diagonal, tip top-right).
# Same background method as cut-weapons.py: estimate the smooth background, alpha = distance from it.
# usage: python -I tools/cut-one-weapon.py <picture> <out.png> <deg> [sparkle x0,y0,x1,y1] [soft,full]
#   soft,full: lower them for dark weapons (default 22,70)
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

src, out, deg = sys.argv[1], sys.argv[2], float(sys.argv[3])
sparkle = [int(v) for v in sys.argv[4].split(',')] if len(sys.argv) > 4 else None
SOFT, FULL = [int(v) for v in sys.argv[5].split(',')] if len(sys.argv) > 5 else (22, 70)
im = np.asarray(Image.open(src).convert('RGB')).astype(float)
lum = im.mean(2); sat = im.max(2) - im.min(2)
fg0 = nd.binary_dilation((lum > 70) | (sat > 45), iterations=25)
w = (~fg0).astype(float)
bg = np.dstack([nd.gaussian_filter(im[..., c] * w, 40) / (nd.gaussian_filter(w, 40) + 1e-6) for c in range(3)])
d = np.sqrt(((im - bg) ** 2).sum(2))
a = np.clip((d - SOFT) / (FULL - SOFT), 0, 1)
a3 = np.maximum(a[..., None], 1e-3)
px = np.dstack([np.clip((im - bg * (1 - a3)) / a3, 0, 255), a * 255]).astype(np.uint8)
if sparkle:
    x0, y0, x1, y1 = sparkle; px[y0:y1, x0:x1, 3] = 0
solid = px[..., 3] > 200; lab, n = nd.label(solid); sz = nd.sum(solid, lab, range(1, n + 1))
near = nd.binary_dilation(np.isin(lab, [k + 1 for k, z in enumerate(sz) if z >= 300]), iterations=30)
px[..., 3] = np.where(near, px[..., 3], 0)
c = Image.fromarray(px)
c = c.crop(c.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())
if deg: c = c.rotate(-deg, resample=Image.BICUBIC, expand=True)
c = c.crop(c.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())
s = 240 / max(c.size)
c = c.resize((max(1, round(c.width * s)), max(1, round(c.height * s))), Image.LANCZOS)
t = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
t.alpha_composite(c, ((256 - c.width) // 2, (256 - c.height) // 2))
t.save(out)
print('saved', out)
