// 별빛 대장간 — 소리 파일 (public/snd/, OpenVFX CC0: docs/asset-provenance.yaml).
// 짧은 효과음은 Web Audio 로 겹쳐 울리고, 배경 음악은 <audio> 로 이어 듣습니다.

// 파일마다 다른 크기를 맞추는 배율
const VOLUME = { hit: 0.5, success: 0.5, great: 0.5, keep: 0.4, down: 0.45, destroy: 0.55, coin: 0.4, slash: 0.35, bow: 0.45 };
const MUSIC_VOLUME = 0.75; // 파일 자체를 작게 만들어 둠 (tools/import-openvfx.py)

const bytes = Object.fromEntries(Object.keys(VOLUME).map((n) => [n,
  fetch(`snd/${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)]));
const buffers = {};
let ctx = null;
let music = null; // { name, el }

/** 첫 터치 때 부릅니다 (브라우저는 손이 닿기 전에는 소리를 막음). 효과음을 풀어 둡니다. */
export async function unlockSound() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    await Promise.all(Object.entries(bytes).map(async ([n, p]) => {
      const b = await p;
      if (b) buffers[n] = await ctx.decodeAudioData(b);
    }));
  } catch { /* 소리 없이 진행 */ }
}

/** 효과음 한 번. @param {string} name @returns {boolean} 울렸으면 true */
export function play(name) {
  if (!ctx || !buffers[name]) return false;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  src.buffer = buffers[name];
  gain.gain.value = VOLUME[name];
  src.connect(gain).connect(ctx.destination);
  src.start();
  return true;
}

/** 배경 음악 바꾸기. @param {string|null} name 'bgm' | 'bgm-boss' | null(멈춤) */
export function setMusic(name) {
  if (music?.name !== name) {
    music?.el.pause();
    music = null;
    if (!name) return;
    const el = new Audio(`snd/${name}.mp3`);
    el.loop = true;
    el.volume = MUSIC_VOLUME;
    music = { name, el };
  }
  if (music?.el.paused) music.el.play().catch(() => {}); // 막히면 다음 화면 바뀜 때 다시 시도
}
