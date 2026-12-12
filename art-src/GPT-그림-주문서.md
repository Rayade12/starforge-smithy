# 별빛 대장간 — GPT 그림 주문서 (23장)

## 하는 방법

1. ChatGPT(또는 코덱스 앱)에서 **새 대화 하나**를 엽니다. 같은 대화에서 계속 만들면 그림 느낌이 비슷하게 맞춰집니다.
2. 맨 처음에 아래 **[공통 스타일]**을 한 번 붙여 넣습니다.
3. 그다음 그림마다 **설명 글**을 하나씩 붙여 넣고, 나온 그림을 **표에 적힌 파일 이름 그대로** 이 폴더(`enchant-game/art-src/`)에 저장합니다.
   - 저장 형식은 PNG입니다. 배경이 투명해야 하는 그림은 표에 "투명"이라고 적어 두었습니다.
   - 배경이 하얗게 나오면 "Make the background transparent and give me the PNG again."이라고 한 번 더 말하면 됩니다.
4. 몇 장만 먼저 만들어도 됩니다. 저장한 만큼 제가 크기를 줄여 게임에 넣고, 없는 그림은 지금의 코드 그림이 그대로 대신합니다.
5. 다 저장하면 Claude에게 "그림 넣었어요"라고 말해 주세요.

> 원작 게임(인챈트 마스터R)의 그림·캐릭터를 따라 하지 않도록, 아래 설명은 모두 새로 만든 디자인입니다.

## [공통 스타일] — 대화 맨 처음에 한 번

```
I'm making art for my own original mobile browser game "Starlight Smithy" (a cozy weapon-enchanting game).
Art style for every image in this conversation: cute cartoon, chunky rounded shapes, thick clean dark-purple outlines,
soft cel shading, bright friendly colors with a slightly magical starlight glow, no text, no letters, no watermark, no UI frames.
Keep this exact style consistent across all images I ask for next.
```

## 사냥터 배경 5장 (가로 1536×1024, 배경 있음)

전투 화면 뒤에 깔립니다. 가운데 아래쪽은 몬스터가 설 자리라 비워 둡니다.

| 파일 이름 | 설명 글 |
|---|---|
| `bg-meadow.png` | `Landscape background 1536x1024: "Fluffy Meadow" — a gentle green meadow with dandelion puffs floating in the air, soft rolling hills, pastel blue sky with small clouds, a few tiny flowers. Leave the lower-center area open and flat as a stage. No characters.` |
| `bg-fog.png` | `Landscape background 1536x1024: "Misty Forest" — a cozy forest with tall rounded trees, soft lavender fog drifting between trunks, glowing little mushrooms on the ground, gentle light rays. Lower-center open ground as a stage. No characters.` |
| `bg-cave.png` | `Landscape background 1536x1024: "Crystal Cave" — a cave interior with big teal and blue crystals glowing from the walls, sparkles in the air, smooth stone floor. Lower-center open floor as a stage. No characters.` |
| `bg-nest.png` | `Landscape background 1536x1024: "Ashen Nest" — a high rocky cliff top at dusk with a giant woven nest edge, warm orange embers floating, grey ash clouds, warm sunset glow. Lower-center open flat rock as a stage. No characters.` |
| `bg-tower.png` | `Landscape background 1536x1024: "Star Tower" — the top floor of a magical observatory tower, deep purple night sky through big arched windows full of stars, golden star symbols on the floor, floating star lights. Lower-center open floor as a stage. No characters.` |

## 몬스터 5마리 (정사각 1024×1024, 투명)

사냥터마다 한 마리씩. 왼쪽을 바라보게 그립니다 (플레이어 무기가 왼쪽에 있음).

| 파일 이름 | 설명 글 |
|---|---|
| `mon-meadow.png` | `Single character, square 1024x1024, transparent background: "Puffball" — a small round fluffy white dandelion-seed creature with two tiny feet, big shiny eyes and a cheeky smile, a few seeds floating off its head. Facing left, full body, centered.` |
| `mon-fog.png` | `Single character, square 1024x1024, transparent background: "Mistcap" — a sleepy mushroom spirit with a wide lavender cap leaking soft mist, small stubby arms, droopy half-closed eyes, mischievous grin. Facing left, full body, centered.` |
| `mon-cave.png` | `Single character, square 1024x1024, transparent background: "Gem Shell" — a chubby little turtle whose shell is made of glowing teal crystals, determined eyebrows, small sturdy legs. Facing left, full body, centered.` |
| `mon-nest.png` | `Single character, square 1024x1024, transparent background: "Cinder Chick" — a fluffy grey owl chick with glowing orange ember tips on its feathers and tail, puffed-up angry-cute face, little sparks around it. Facing left, full body, centered.` |
| `mon-tower.png` | `Single character, square 1024x1024, transparent background: "Star Wisp" — a small round ghost wearing a deep blue wizard cape and pointy hat covered in golden stars, holding a tiny star wand, confident smirk. Facing left, full body, centered.` |

## 무기 6종 (정사각 1024×1024, 투명)

모두 **손잡이 왼쪽 아래 → 날 끝 오른쪽 위** 대각선으로. 강화 단계 빛은 게임이 따로 입히니 무기 자체만 그립니다.

| 파일 이름 | 설명 글 |
|---|---|
| `w-twig.png` | `Single weapon icon, square 1024x1024, transparent background: a small wooden dagger carved from a twig, leather-wrapped handle, one tiny green leaf. Diagonal (handle bottom-left, tip top-right), centered, about 80% of the frame. No glow, no text.` |
| `w-iron.png` | `Single weapon icon, square 1024x1024, transparent background: a sturdy plain iron longsword with a simple crossguard and dark leather grip, slightly chunky cartoon proportions. Diagonal (handle bottom-left, tip top-right), centered, about 80% of the frame. No glow, no text.` |
| `w-moon.png` | `Single weapon icon, square 1024x1024, transparent background: a hand axe with a pale silver crescent-moon shaped blade and a wooden handle wrapped in blue cloth. Diagonal (handle bottom-left, blade top-right), centered, about 80% of the frame. No glow, no text.` |
| `w-crystal.png` | `Single weapon icon, square 1024x1024, transparent background: a magic staff of dark purple wood topped with a big clear cyan crystal orb held by little wooden claws. Diagonal (bottom-left to top-right), centered, about 80% of the frame. No glow, no text.` |
| `w-ember.png` | `Single weapon icon, square 1024x1024, transparent background: a spear with a long wooden shaft and an orange-red leaf-shaped tip that looks like a cooling ember, small red tassel under the tip. Diagonal (bottom-left to top-right), centered, about 80% of the frame. No glow, no text.` |
| `w-comet.png` | `Single weapon icon, square 1024x1024, transparent background: a big golden greatsword with a wide blade, a star-shaped gem in the crossguard, comet-tail engraving along the blade. Diagonal (handle bottom-left, tip top-right), centered, about 80% of the frame. No glow, no text.` |

## 재료 5종 (정사각 1024×1024, 투명)

| 파일 이름 | 설명 글 |
|---|---|
| `m-scrap.png` | `Single item icon, square 1024x1024, transparent background: a small pile of old grey iron scraps, bent nails and a gear, centered, about 70% of the frame.` |
| `m-moondust.png` | `Single item icon, square 1024x1024, transparent background: a small round glass vial filled with shimmering pale-blue moon dust, cork stopper, a crescent moon sticker. Centered, about 70% of the frame.` |
| `m-shard.png` | `Single item icon, square 1024x1024, transparent background: two or three sharp glowing cyan crystal shards, centered, about 70% of the frame.` |
| `m-cinder.png` | `Single item icon, square 1024x1024, transparent background: a glowing orange fire crystal shaped like a rounded flame, tiny sparks, centered, about 70% of the frame.` |
| `m-cometbit.png` | `Single item icon, square 1024x1024, transparent background: a small golden rock fragment with a sparkly star-dust tail like a tiny comet, centered, about 70% of the frame.` |

## 강화 도우미 2종 (정사각 1024×1024, 투명)

| 파일 이름 | 설명 글 |
|---|---|
| `i-luck.png` | `Single item icon, square 1024x1024, transparent background: a lucky charm — a round green jade token with a golden four-leaf clover in the middle, hanging from a red string. Centered, about 70% of the frame.` |
| `i-ward.png` | `Single item icon, square 1024x1024, transparent background: a rolled-open parchment scroll with a glowing blue shield symbol drawn on it, wax seal. Centered, about 70% of the frame.` |
