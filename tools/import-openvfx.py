"""OpenVFX(CC0) 원본을 게임 크기로 줄여 public/img, public/snd 에 넣고 manifest 와 출처 기록을 고칩니다.
사용: python -I tools/import-openvfx.py <원본 폴더>
원본 폴더: list.txt (한 줄에 "이름 사이트경로") 와 이름.확장자 파일들. ffmpeg, Pillow 필요."""
import json, subprocess, sys
from pathlib import Path
from PIL import Image

src = Path(sys.argv[1])
pub = Path(__file__).resolve().parent.parent / 'public'
img, snd = pub / 'img', pub / 'snd'
snd.mkdir(exist_ok=True)


def trim(im, size, pad, foot):
    """투명 여백을 잘라 정사각형 아래쪽 가운데에 놓습니다 (발이 바닥에 닿게). 원본보다 크게 늘리지 않습니다."""
    im = im.convert('RGBA')
    im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())
    side = round(max(im.size) * (1 + 2 * pad))
    box = Image.new('RGBA', (side, side))
    box.paste(im, ((side - im.width) // 2, side - im.height - round(side * pad) if foot else (side - im.height) // 2))
    return box.resize((min(size, side),) * 2, Image.LANCZOS)


rows = [l.split() for l in (src / 'list.txt').read_text(encoding='utf-8').splitlines() if l.strip()]
notes = ['# OpenVFX (https://openvfx.ai/assets) 에서 받은 파일. 라이선스: CC0 1.0 Public Domain.',
         '# 받은 날 2026-12-30. 크기만 줄이고 여백을 다듬음 (tools/import-openvfx.py).', 'files:']
for name, path in rows:
    f = src / f"{name}.{path.rsplit('.', 1)[1]}"
    if f.suffix == '.png':
        im = Image.open(f)
        out = img / f'{name}.webp'
        if name.startswith('bg-'):
            im = im.convert('RGB')
            im.resize((1000, round(1000 * im.height / im.width)), Image.LANCZOS).save(out, quality=80, method=6)
        else:
            size, pad = (96, .02) if name[:2] in ('m-', 'i-') else (320, .03)
            trim(im, size, pad, foot=size == 320).save(out, quality=88, method=6)
    else:
        out = snd / f'{name}.mp3'
        # iPhone 은 음악 크기를 코드로 못 줄이므로 파일에서 줄여 둡니다
        rate = ['-af', 'volume=0.3', '-ac', '2', '-b:a', '80k'] if name.startswith('bgm') else ['-ac', '1', '-b:a', '80k']
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(f), *rate, '-map_metadata', '-1', str(out)], check=True)
    notes.append(f'  - {{file: {out.relative_to(pub).as_posix()}, source: "https://openvfx.ai/assets/files/{path}"}}')

files = sorted(p.name for p in img.iterdir() if p.suffix in ('.png', '.webp'))
(img / 'manifest.json').write_text(json.dumps({'files': files}), encoding='utf-8')
(pub.parent / 'docs' / 'asset-provenance.yaml').write_text('\n'.join(notes) + '\n', encoding='utf-8')
print(len(rows), 'files')
