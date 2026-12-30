# 별빛 대장간 (무기 강화 게임)

작은 대장간에서 무기를 +20까지 강화하는 브라우저 게임입니다.

- **강화**: 단계가 오를수록 성공 확률은 내려가고 비용은 올라갑니다.
  +0~+4는 실패해도 그대로, +5~+9는 실패하면 한 단계 떨어질 수 있고, +10부터는 **부서질** 수도 있습니다.
- **별빛 보호막**: 켜 두면 +10부터 파괴 대신 한 단계 하락. 시도마다 무기 값의 50%를 더 냅니다.
- **끈기 보너스**: 같은 무기가 연속으로 실패할수록 성공 확률이 올라갑니다 (실패 1번당 +2%, 최대 +20%).
- **판매**: 단계가 높을수록 판매가가 크게 오릅니다 (단계마다 ×1.25). 강화해서 되파는 것만으로는 돈이 불지 않습니다.
- **사냥**: 모루 위 무기의 공격력으로 싸워 골드와 별조각(강화 재료)을 얻습니다. 져도 잃는 것은 없습니다.
  이기면 **20%** 확률로 재료(낡은 쇳조각·달빛 가루·수정 파편·불씨 결정·혜성 조각), **1%** 확률로 상점 무기가 나옵니다
  (가끔 +1~+3, 보관대가 가득 차면 판매가만큼 골드). 사냥터마다 나오는 재료와 무기가 다릅니다.
- **AUTO 사냥**: 보이는 던전을 자동으로 사냥. 하루 60분(`hunt.auto.dailyMinutes`), 사냥 탭이 보일 때만 돌고 쉬는 동안 시간은 줄지 않습니다. 나온 무기는 바로 골드로.
- **던전 잠금**: 앞 던전을 10번 이기면 다음 던전이 열립니다 (`hunt.unlock`). 잠금이 없던 옛 기록은 가진 무기로 이길 만한 던전까지 열린 채로 시작.
- **무한 던전**: 층마다 1.15배씩 강해지고 보상은 층마다 한 번. 10층마다 보스 (보호 주문서·행운 부적). `tower`
- **무기 옵션**: 사거나 만들거나 주운 무기에 0~3개 (공격력·치명타·골드·별조각·드랍·강화). 별조각과 골드로 다시 뽑기. `options`
- **일일 임무**: 강화 20 · 사냥 승리 100 · 무한 던전 10 · 모두 완료. 기기 날짜가 바뀌면 새로 시작. `daily`
- **환생**: 창세의 별검 +7 이상이면 가능. 골드·별조각·무기·던전은 처음으로, 공격력과 사냥 골드는 한 번마다 +50%. `rebirth`
- **성장 속도 기준**: 하루 1시간으로 창세의 별검을 사기까지 약 7시간 (모의 실행 6.8~8.9시간).
- **판매 잠금**: 무기마다 🔓/🔒. 잠긴 무기는 팔 수 없습니다 (강화 실패로 부서지는 것은 막지 않음).
- **공방**: 재료 + 골드로 상점 무기를 싸게 만들거나, 강화 도우미를 만듭니다.
  행운 부적(다음 강화 성공 +10%), 보호 주문서(다음 강화 파괴 → 하락, 보호막 골드 없이).
- **도감**: 무기마다 +5/+10/+15/+20에 처음 닿으면 도감 점수. 점수마다 판매가와 성공 확률이 영구로 오릅니다.
- **빈손 구제**: 무기도 돈도 없으면 나뭇가지 단검을 하나 받습니다.
- 진행 기록은 늘 플레이어 **브라우저(localStorage)** 에 저장됩니다. **허브 아이디(구글)로 로그인**하면 Firebase 에도 저장되어 다른 기기에서 이어집니다.

## 허브 아이디로 저장 (Firebase)

- 게임 모음 허브·원형 점 잇기와 같은 Firebase 프로젝트(`public/firebase-config.js`)를 씁니다. 같은 구글 아이디는 어느 게임에서나 같은 uid.
- 허브에서 열면 주소의 `#hub_login=<구글 토큰>`으로 바로 로그인합니다 (토큰은 주소에서 지움). 아니면 머리줄의 구글(G) 버튼, 또는 로그인 없이 플레이. 로그인은 Firebase 가 브라우저에 기억합니다.
- 기록 칸: Firestore `starforge/{uid}` = `{ save: 게임 상태 JSON 글자, t: 저장 시각, updated }`. 본인만 읽고 쓰는 규칙은 Firebase 콘솔 > Firestore > 규칙에 있어야 합니다.
- 처음 로그인하면 그 브라우저에서 키운 기록이 아이디로 옮겨집니다. 아이디에 기록이 이미 있으면 아이디 기록을 쓰고, 브라우저 기록은 `starforge-save-backup`에 남깁니다.
- 서버(`server.js`)는 지금처럼 파일만 내보냅니다. 실서비스는 Render 정적 사이트(public/).

## 수치 바꾸기

모든 게임 수치는 [`public/data/balance.json`](public/data/balance.json)에 있습니다. 코드를 고칠 필요 없이 이 파일만 바꾸고 새로고침하면 됩니다.

| 값 | 뜻 |
|---|---|
| `levels[n].success` | +n → +(n+1) 성공 확률(%) |
| `levels[n].failDown` / `failDestroy` | 실패했을 때 하락/파괴로 이어질 비율(%) — 나머지는 유지 |
| `levels[n].goldMult` / `stars` | 강화 골드 배수(× 무기의 `enchantBase`) / 별조각 개수 |
| `sellGrowth` | 단계마다 판매가 배수 |
| `pity` | 끈기 보너스 (실패당 %, 최대 %) |
| `shield.costRatio` | 보호막 비용 = 무기 상점가 × 이 값 |
| `hunt.unlock` · `tower` · `rebirth` · `options` · `daily` | 던전 잠금 · 무한 던전 · 환생 · 무기 옵션 · 일일 임무 |
| `codex` | 도감 목표 단계와 점수당 보너스 |
| `weapons` | 무기 6종 (가격, 판매 기준가, 강화 기준가, 공격력) |
| `hunt.areas` | 사냥터 5곳 (힘, 보상 범위, 나오는 재료·무기) |
| `hunt.drops` | 재료·무기 드랍 확률, 개수, 무기 보너스 단계 |
| `materials` / `items` / `recipes` | 재료 5종, 강화 도우미 2종, 공방 조합법 |

> 수치를 바꾼 뒤에는 `npm test`로 규칙 테스트가 통과하는지 확인하세요.

## 그림 넣기 (GPT 그림)

1. [`art-src/GPT-그림-주문서.md`](art-src/GPT-그림-주문서.md)의 설명 글로 ChatGPT에서 그림을 만들고, 적힌 파일 이름 그대로 `art-src/`에 저장합니다.
2. 크기 줄이기 (게임용 `public/img/`와 `manifest.json`을 만듭니다):
   ```
   powershell -ExecutionPolicy Bypass -File tools\resize-art.ps1
   ```
3. 새로고침. 없는 그림은 코드로 그린 그림이 대신 나옵니다.

### OpenVFX 그림·소리 (CC0)

추가 몬스터(`mon-<사냥터>-2`, `-3`) · 보스(`boss-<사냥터>`) · 배경(`bg-`) · 재료(`m-`) · 부적(`i-`) · 소리(`public/snd/`)는
[OpenVFX](https://openvfx.ai/assets)에서 받았습니다. 파일마다의 출처: [`docs/asset-provenance.yaml`](docs/asset-provenance.yaml).
다시 만들기: `python -I tools/import-openvfx.py <원본 폴더>`

`art-src/`는 큰 원본이라 GitHub에 올리지 않아도 됩니다 (`public/img/`만 있으면 됩니다).

## 내 PC에서 실행

Node 18 이상이 필요합니다. 설치할 패키지는 없습니다.

```
npm start
```

브라우저에서 http://localhost:3400 을 엽니다. 테스트는 `npm test` 입니다.

## Render에 올리기 (단계별)

이 폴더(`enchant-game`)만 따로 새 GitHub 저장소로 올려서, Render의 **새** 웹 서비스로 만듭니다.
이미 돌아가는 냥냥 선반·영웅의 시작 서비스와는 완전히 따로라서 서로 영향이 없습니다.

1. **GitHub에 새 저장소 만들기**
   - https://github.com/new → 이름 예: `starforge-smithy` → Public 또는 Private → **Create repository**.
2. **파일 올리기**
   - 새 저장소 화면에서 **uploading an existing file** 을 누릅니다.
   - `enchant-game` 폴더 **안의 내용**(폴더 자체가 아니라 그 안의 `server.js`, `package.json`, `render.yaml`, `README.md`, `.gitignore`, `public/`, `tests/`, `docs/`)을 끌어다 놓고 **Commit changes**.
   - 확인: 저장소 첫 화면에 `package.json` 과 `render.yaml` 이 바로 보여야 합니다.
3. **Render에서 서비스 만들기** (둘 중 하나)
   - **A. 블루프린트(추천)**: https://dashboard.render.com → **New → Blueprint** → 방금 만든 저장소 선택 → `render.yaml` 을 읽어 `starforge-smithy` 서비스를 보여 주면 **Apply**.
   - **B. 직접 만들기**: **New → Web Service** → 저장소 선택 → Runtime `Node`, Build Command `npm install`, Start Command `npm start`, Instance Type **Free** → **Create Web Service**.
   - 넣어야 할 환경 변수나 비밀 값은 **없습니다**.
4. **배포 확인**
   - 로그에 `별빛 대장간: http://localhost:10000` 같은 줄이 나오고 상태가 **Live** 가 되면 성공입니다.
   - 주소는 `https://starforge-smithy.onrender.com` 처럼 나옵니다 (이름이 이미 쓰이고 있으면 뒤에 글자가 붙습니다).
   - `https://주소/healthz` 를 열어 `ok` 가 나오면 서버가 살아 있는 것입니다.
5. **고칠 때**
   - GitHub 저장소에 바뀐 파일을 다시 올리면 Render가 알아서 다시 배포합니다.

참고:
- 무료 요금제는 15분 동안 접속이 없으면 잠들고, 다음 접속 때 깨어나느라 30초~1분 걸립니다.
- 기록은 각 플레이어의 브라우저에 저장되므로, 다시 배포해도 플레이어 기록은 지워지지 않습니다.
  대신 브라우저를 바꾸거나 사이트 데이터를 지우면 기록이 사라집니다.
- 저장 형식을 바꿔야 할 때는 `public/logic.js`의 `SAVE_VERSION` 과 `loadState` 를 함께 고쳐서 이전 기록을 옮겨 주세요.

## 파일

| 파일 | 내용 |
|---|---|
| `server.js` | 의존성 없는 정적 파일 서버 (`PORT` 환경 변수, `/healthz`) |
| `public/index.html`, `style.css` | 화면 |
| `public/game.js` | 화면 그리기, 입력, 소리, 저장 |
| `public/logic.js` | 게임 규칙 (DOM 없음, 테스트 대상) |
| `public/sound.js` | 효과음과 배경 음악 |
| `public/art.js` | 무기 그림 (코드로 그리는 SVG) |
| `public/data/balance.json` | 게임 수치 |
| `tests/logic.test.js` | 규칙 테스트 (`npm test`) |
| `docs/research-and-differences.md` | 참고한 옛 게임 조사 요약과 우리 게임과의 차이 |
