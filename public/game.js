// 별빛 대장간 — 화면과 입력. 규칙은 logic.js, 수치는 data/balance.json, 그림은 art.js.
// 화면 원칙: 설명 문장 없이 짧은 글자 · 숫자 · 아이콘 · 막대 · 흐림으로 뜻을 전합니다.
import * as L from './logic.js';
import { weaponSvg, glowTier, materialSvg, itemSvg, monsterArt, monsterKeys, icon, artUrl, loadArt } from './art.js';
import { play, unlockSound, setMusic } from './sound.js';
import { initAccount, queueSave } from './account.js';

const SAVE_KEY = 'starforge-save-v1';
const PREF_KEY = 'starforge-prefs';
const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('ko-KR');
const pct = (n) => (Math.round(n * 10) / 10).toString() + '%';
const COIN = '<i class="coin"></i>';
const chip = (html, cls = '') => `<span class="chip ${cls}">${html}</span>`;
const coinChip = (n, cls = '') => chip(`${COIN}${fmt(n)}`, cls);
const starChip = (n, cls = '') => chip(`⭐${fmt(n)}`, cls);
const atkChip = (n) => chip(`${icon('atk', 12)}${fmt(n)}`);

let B; // 수치표
let S; // 상태
let tab = 'rack';
let busy = false;
let huntReadyAt = 0;
let huntMode = 'area'; // 사냥 탭: 'area' 던전 | 'endless' 무한 던전
let arenaArea = null; // 전투 화면과 던전 목록에 띄울 사냥터
let areaObserver = null; // 던전 목록 너비가 바뀌면 카드 높이를 다시 맞춤
let autoTimer = null; // AUTO 사냥이 켜져 있으면 타이머
let wakeLock = null; // AUTO 중 휴대폰 화면이 꺼지지 않게
const huntLog = []; // 최근 사냥 결과 (화면용, 저장 안 함)
let prefs = { muted: false, protect: false, ward: false, luck: false, music: true };
let foe = { key: '', art: '' }; // 지금 서 있는 몬스터: 이기거나 던전을 바꾸면 새로 고름

// ---------- 저장 ----------
// 늘 이 브라우저에 저장하고, 로그인했으면 계정(서버)에도 보냅니다 (account.js).
// t = 마지막 저장 시각: 로그인할 때 브라우저 기록과 계정 기록 중 새것을 가리는 데 씁니다.
function save() {
  S.t = Date.now();
  saveLocal();
  queueSave(S);
}
function saveLocal() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch { /* 저장 불가 — 게임은 계속 */ }
}
function loadSaved() {
  try { return localStorage.getItem(SAVE_KEY); } catch { return null; }
}
function savePrefs() {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch { /* 무시 */ }
}
function loadPrefs() {
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') }; } catch { /* 무시 */ }
}

// ---------- 소리 ----------
let ac;
function tone(freqs, dur = 0.12, type = 'triangle', gap = 0.09, vol = 0.12) {
  if (prefs.muted) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    freqs.forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      const t = ac.currentTime + i * gap;
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + dur);
    });
  } catch { /* 소리 없이 진행 */ }
}
const SFX = {
  hit: () => sound('hit') || tone([180], 0.08, 'square'),
  success: () => sound('success') || tone([523, 659, 784, 1046], 0.16),
  /** 강화 성공: 맑은 종소리가 도미솔도로 올라감. +10 부터는 음악도 함께. */
  bright: (big) => { tone([1047, 1319, 1568, 2093], 0.5, 'sine', 0.08, 0.2); if (big) sound('great'); },
  great: () => sound('great') || SFX.success(),
  keep: () => sound('keep') || tone([330, 300], 0.14),
  down: () => sound('down') || tone([392, 330, 262], 0.16, 'sawtooth'),
  destroy: () => sound('destroy') || tone([200, 140, 90, 60], 0.25, 'sawtooth', 0.12),
  coin: () => sound('coin') || tone([988, 1318], 0.1, 'sine', 0.07),
  slash: () => sound('slash'),
  bow: () => sound('bow'),
  cast: () => tone([660, 990, 1480], 0.14, 'sine', 0.05),
};
/** 소리 파일 재생. 음소거면 조용히 끝(true), 아직 못 불러왔으면 false → 신호음으로 대신. */
function sound(name) { return prefs.muted || play(name); }
/** 배경 음악: 사냥 탭에서만. 보스 층이면 보스 음악. */
function syncMusic() {
  const on = tab === 'hunt' && !prefs.muted && prefs.music && !document.hidden && L.selected(S);
  setMusic(on ? (fightDef().boss ? 'bgm-boss' : 'bgm') : null);
}

// ---------- 공통 ----------
/** 짧은 알림. html 은 아이콘·칩만 (설명 문장 금지). */
function toast(html) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = html;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2300);
}
function sparks(n, color) {
  const box = $('sparks');
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.className = 'spark';
    const a = Math.random() * Math.PI * 2;
    const d = 40 + Math.random() * 60;
    s.style.setProperty('--dx', `${Math.cos(a) * d}px`);
    s.style.setProperty('--dy', `${Math.sin(a) * d - 20}px`);
    if (color) s.style.background = color;
    box.appendChild(s);
    setTimeout(() => s.remove(), 800);
  }
}
const wName = (w) => `<span class="lv">+${w.level}</span> ${L.weaponDef(B, w.type).name}`;
function tierChip(level) {
  const t = glowTier(level);
  return t.color ? chip(t.name, 'tier').replace('class="chip tier"', `class="chip tier" style="background:${t.color}"`) : '';
}

/** 화면 안 확인 창 (브라우저 confirm 은 앱 안 브라우저에서 바로 '아니요'가 됨). */
function askConfirm({ art = '', html, yes = '확인' }) {
  return new Promise((resolve) => {
    const modal = $('modal');
    $('modalArt').innerHTML = art;
    $('modalMsg').innerHTML = html;
    $('modalYes').textContent = yes;
    modal.hidden = false;
    $('modalYes').focus();
    const done = (answer) => {
      modal.hidden = true;
      $('modalYes').onclick = $('modalNo').onclick = modal.onclick = null;
      document.removeEventListener('keydown', onKey);
      resolve(answer);
    };
    const onKey = (e) => { if (e.key === 'Escape') done(false); };
    $('modalYes').onclick = () => done(true);
    $('modalNo').onclick = () => done(false);
    modal.onclick = (e) => { if (e.target === modal) done(false); };
    document.addEventListener('keydown', onKey);
  });
}

/** 무기 옵션 칩. */
const optChips = (w) => (w.opts || []).map((o) => chip(`${B.options.kinds.find((k) => k.id === o.id).name} +${o.v}%`, 'opt')).join('');
/** 보상 칩: { luck: 1, stars: 60 } → 아이콘 ×개수. */
const rewardChips = (r) => Object.entries(r).map(([id, n]) => (id === 'stars' ? starChip(n) : chip(`${itemSvg(id, 16)}×${n}`))).join('');

// ---------- 모루 ----------
function enchantOpts() {
  return { protect: prefs.protect, ward: prefs.ward, luck: prefs.luck };
}

function renderTop() {
  $('gold').textContent = fmt(S.gold);
  $('stars').textContent = fmt(S.stars);
  $('mute').textContent = prefs.muted ? '🔇' : '🔊';
}

function renderToggles(w) {
  const d = w && L.weaponDef(B, w.type);
  const lv = w && B.levels[w.level];
  const canBreak = !!(lv && lv.failDestroy > 0);
  const opts = enchantOpts();
  const prot = w ? L.protection(B, S, w, opts) : null;
  const ward = S.items.ward || 0;
  const luck = S.items.luck || 0;

  const tS = $('tShield');
  tS.innerHTML = `${icon('shield', 16)}${d ? `${COIN}${fmt(Math.round(d.price * B.shield.costRatio))}` : ''}`;
  tS.setAttribute('aria-pressed', String(prefs.protect));
  tS.disabled = !w;
  tS.classList.toggle('idle', prefs.protect && prot !== 'shield');

  const tW = $('tWard');
  tW.innerHTML = `${itemSvg('ward', 18)}×${ward}`;
  tW.setAttribute('aria-pressed', String(prefs.ward && ward > 0));
  tW.disabled = ward === 0;
  tW.classList.toggle('idle', prefs.ward && ward > 0 && prot !== 'ward');

  const tL = $('tLuck');
  tL.innerHTML = `${itemSvg('luck', 18)}×${luck}`;
  tL.setAttribute('aria-pressed', String(prefs.luck && luck > 0));
  tL.disabled = luck === 0;

  // 파괴가 없는 단계에서는 보호 수단이 쓰이지 않음 → 흐리게
  $('toggles').dataset.safe = String(!canBreak);
}

function renderAnvil() {
  const w = L.selected(S);
  const btn = $('enchantBtn');
  const sellBtn = $('sellBtn');
  renderToggles(w);
  if (!w) {
    $('weaponArt').innerHTML = '';
    $('wname').textContent = '—';
    $('wstats').innerHTML = '';
    $('odds').innerHTML = '';
    $('legend').innerHTML = '';
    $('cost').innerHTML = '';
    $('enchantLabel').textContent = '강화';
    btn.disabled = true;
    $('lockBtn').hidden = true;
    $('opts').innerHTML = '';
    sellBtn.innerHTML = `${icon('sell', 18)}판매`;
    sellBtn.disabled = true;
    return;
  }
  const d = L.weaponDef(B, w.type);
  $('weaponArt').innerHTML = weaponSvg(d, w.level, 120);
  $('wname').innerHTML = wName(w);
  $('wstats').innerHTML = tierChip(w.level) + atkChip(L.attack(B, w, S));
  const rc = L.rerollCost(B, w);
  const noRoll = busy || S.gold < rc.gold || S.stars < rc.stars;
  $('opts').innerHTML = `${optChips(w) || chip('옵션 —', 'opt none')}<button class="reroll" id="rerollBtn" ${noRoll ? 'disabled' : ''} title="옵션 다시 뽑기">🎲 ${COIN}${fmt(rc.gold)} ⭐${rc.stars}</button>`;
  sellBtn.innerHTML = `${w.locked ? '🔒' : icon('sell', 18)}<b>${fmt(L.sellPrice(B, S, w))}</b>`;
  sellBtn.disabled = busy || !!w.locked;
  const lock = $('lockBtn');
  lock.hidden = false;
  lock.textContent = w.locked ? '🔒' : '🔓';
  lock.setAttribute('aria-pressed', String(!!w.locked));

  const opts = enchantOpts();
  const c = L.chances(B, S, w, opts);
  if (!c) {
    $('odds').innerHTML = '<i class="o-ok" style="width:100%;background:var(--gold)"></i>';
    $('legend').innerHTML = chip('MAX', 'tier').replace('class="chip tier"', 'class="chip tier" style="background:var(--gold)"');
    $('cost').innerHTML = '';
    $('enchantLabel').textContent = 'MAX';
    btn.disabled = true;
    return;
  }
  const cost = L.enchantCost(B, S, w, opts);
  $('odds').innerHTML = `<i class="o-ok" style="width:${c.success}%"></i><i class="o-keep" style="width:${c.keep}%"></i>`
    + `<i class="o-down" style="width:${c.down}%"></i><i class="o-boom" style="width:${c.destroy}%"></i>`;
  const parts = [`<span style="--c:var(--ok)">성공 ${pct(c.success)}</span>`];
  if (c.keep > 0) parts.push(`<span style="--c:var(--keep)">유지 ${pct(c.keep)}</span>`);
  if (c.down > 0) parts.push(`<span style="--c:var(--down)">하락 ${pct(c.down)}</span>`);
  if (c.destroy > 0) parts.push(`<span style="--c:var(--boom)">파괴 ${pct(c.destroy)}</span>`);
  if (w.fails > 0) parts.push(chip(`${icon('fire', 12)}+${pct(Math.min(B.pity.max, w.fails * B.pity.perFail))}`));
  $('legend').innerHTML = parts.join('');

  const blocker = L.enchantBlocker(B, S, w, opts);
  $('enchantLabel').textContent = `+${w.level + 1} 강화`;
  $('cost').innerHTML = coinChip(cost.gold, S.gold < cost.gold ? 'lack' : '') + starChip(cost.stars, S.stars < cost.stars ? 'lack' : '');
  btn.disabled = !!blocker || busy;
}

// ---------- 탭 ----------
function renderPanel() {
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  const p = $('panel');
  const html = { rack: rackHtml, shop: shopHtml, hunt: huntHtml, craft: craftHtml, quest: questHtml, codex: codexHtml, stats: statsHtml }[tab];
  p.innerHTML = html();
  if (tab === 'hunt') { setupAreaScroll(); renderAuto(); }
  syncMusic();
  renderDot();
}

/** 받을 보상이나 환생이 있으면 임무 탭에 점. */
function renderDot() {
  const on = L.canRebirth(B, S) || L.dailyList(B, S).some((m) => m.done && !m.claimed);
  document.querySelector('[data-tab="quest"]').classList.toggle('dot', on);
}

function rackHtml() {
  const rows = S.weapons.map((w) => {
    const d = L.weaponDef(B, w.type);
    return `<div class="row pick ${w.id === S.selectedId ? 'sel' : ''}" data-pick="${w.id}">
      ${weaponSvg(d, w.level, 44)}
      <div class="info"><div class="t">${wName(w)}</div>
      <div class="chips">${atkChip(L.attack(B, w, S))}${coinChip(L.sellPrice(B, S, w))}${optChips(w)}</div></div>
      <button class="lock" data-lock="${w.id}" aria-pressed="${!!w.locked}" aria-label="판매 잠금" title="판매 잠금">${w.locked ? '🔒' : '🔓'}</button></div>`;
  }).join('');
  const pips = Array.from({ length: B.rackSize }, (_, i) => `<i class="${i < S.weapons.length ? 'on' : ''}"></i>`).join('');
  return `<div class="pips" title="${S.weapons.length}/${B.rackSize}">${pips}</div><div class="list">${rows}</div>`;
}

function shopHtml() {
  const full = S.weapons.length >= B.rackSize;
  const rows = B.weapons.map((d) => {
    const can = S.gold >= d.price && !full;
    return `<div class="row ${can ? '' : 'dim'}">${weaponSvg(d, 0, 44)}
      <div class="info"><div class="t">${d.name}</div><div class="chips">${atkChip(L.attack(B, { type: d.id, level: 0 }, S))}</div></div>
      <button class="buy" data-buy="${d.id}" ${can ? '' : 'disabled'}>${COIN}${fmt(d.price)}</button></div>`;
  }).join('');
  return `<div class="list">${rows}</div>`;
}

// ----- 사냥 (전투 화면) -----
/** 지금 싸울 곳: 고른 던전 또는 무한 던전의 다음 층. */
function fightDef() {
  if (huntMode === 'endless') return L.towerFloor(B, S.tower.best + 1);
  return B.hunt.areas.find((a) => a.id === arenaArea) || B.hunt.areas[0];
}
const fightKey = (a) => a.id + (a.floor || '');

/** 이 싸움에 나올 몬스터 그림. 같은 싸움터에서는 이길 때까지 같은 몬스터. */
function foeArt(area, art) {
  const key = fightKey(area);
  if (foe.key !== key) {
    const keys = monsterKeys(art, area.boss);
    foe = { key, art: keys[Math.floor(Math.random() * keys.length)] };
  }
  return foe.art;
}

/** 공격 모양(balance.json weapons.attack)마다 덧그리는 효과: slash 베는 궤적 · cast 마법 구슬과 폭발. thrust 는 무기만 움직임. */
const ATTACK_FX = {
  slash: '<svg class="swipe" viewBox="0 0 110 130" aria-hidden="true"><path d="M14 4 Q108 34 72 126 Q90 46 14 4 Z"/></svg>',
  cast: '<i class="orb"></i><i class="burst"></i>',
};

function arenaHtml(w, area = fightDef()) {
  const art = area.art || area.id;
  const bg = artUrl('bg-' + art);
  const d = L.weaponDef(B, w.type);
  const style = [bg ? `--bgimg:url('${bg}')` : '', `--shot:${d.color}`].filter(Boolean).join(';');
  let me = `<div class="fx">${weaponSvg(d, w.level, 84)}</div>`;
  if (d.twin) me = d.twin.map((k, i) => `<div class="fx ${'ab'[i]}">${weaponSvg(d, w.level, 84, k)}</div>`).join('');
  if (d.bow) {
    const [x, y0, y1] = d.bow.string;
    me = `<div class="fx bow">${weaponSvg(d, w.level, 84, d.bow.art)}<svg class="string" viewBox="0 0 100 100" aria-hidden="true">
      <polyline id="bowString" points="${x},${y0} ${x},${(y0 + y1) / 2} ${x},${y1}" stroke="#e8fff6" stroke-width="1.2" fill="none"
        style="filter:drop-shadow(0 0 2px ${d.color})"/></svg></div>`;
  }
  const cls = [d.ranged && 'ranged', d.twin && 'twin', d.attack, d.flip && 'flip'].filter(Boolean).join(' ');
  const fx = d.bow ? '<i class="arrow"></i>' : ATTACK_FX[d.attack] || '';
  return `<div class="arena ${cls}" id="arena" data-area="${art}" data-key="${fightKey(area)}" ${style ? `style="${style}"` : ''}>
    ${chip(`${area.boss ? '👑 ' : ''}${area.name}`, 'area-tag big')}
    <div class="side me">${me}</div>
    <div class="side foe"><div class="hpbar"><i id="hp"></i></div><div class="fx">${monsterArt(art, area.boss ? 128 : 104, foeArt(area, art))}</div></div>
    ${fx}<div class="float" id="floatTxt"></div></div>`;
}

function winColor(ch) {
  return ch >= 70 ? 'var(--ok)' : ch >= 35 ? 'var(--down)' : 'var(--boom)';
}

function huntHtml() {
  const w = L.selected(S);
  if (!w) return '<div class="empty">—</div>';
  const mode = (id, name) => `<button data-mode="${id}" class="${huntMode === id ? 'on' : ''}" aria-pressed="${huntMode === id}">${name}</button>`;
  const music = `<button class="music" data-music aria-pressed="${prefs.music}" aria-label="음악" title="음악">🎵</button>`;
  const modes = `<div class="modes">${mode('area', '던전')}${mode('endless', `무한 던전 ${S.tower.best}층`)}${music}</div>`;
  const auto = '<button class="auto" id="autoBtn" data-auto></button>';
  const log = `<div id="huntLog">${logHtml()}</div>`;
  if (huntMode === 'endless') return `${modes}${arenaHtml(w)}${auto}<div id="floorCard">${floorHtml()}</div>${log}`;
  const dr = B.hunt.drops;
  const more = 1 + L.optValue(w, 'drop') / 100;
  const cards = B.hunt.areas.map((a, i) => {
    if (!L.areaOpen(B, S, a.id)) {
      const prev = B.hunt.areas[i - 1];
      const have = S.wins[prev.id] || 0;
      return `<button class="area locked ${a.id === arenaArea ? 'on' : ''}" data-hunt="${a.id}">
        <span class="nm">🔒 ${a.name}</span><span class="pct">${have}/${B.hunt.unlock.wins}</span>
        <span class="winbar"><i style="width:${(have / B.hunt.unlock.wins) * 100}%;background:var(--gold)"></i></span>
        <span class="drops">${chip(`${prev.name} 승리 ${B.hunt.unlock.wins}`)}</span></button>`;
    }
    const ch = L.huntChance(B, w, a, S);
    const mats = a.materials.map((id) => materialSvg(L.materialDef(B, id), 18)).join('');
    const weps = a.weapons.map((t) => weaponSvg(L.weaponDef(B, t), 0, 22)).join('');
    return `<button class="area ${a.id === arenaArea ? 'on' : ''} ${ch < 5 ? 'dim' : ''}" data-hunt="${a.id}">
      <span class="nm">${a.name}</span><span class="pct" style="color:${winColor(ch)}">${pct(ch)}</span>
      <span class="winbar"><i style="width:${ch}%;background:${winColor(ch)}"></i></span>
      <span class="drops">${chip(`${COIN}${goldRange(w, a)}`)}${chip(`⭐${a.stars[0]}~${a.stars[1]}`)}
        <span class="sep"></span>${chip(`${mats} ${pct(dr.materialChance * more)}`)}${chip(`${weps} ${pct(dr.weaponChance * more)}`)}</span></button>`;
  }).join('');
  return `${modes}${arenaHtml(w)}${auto}<div class="area-pick"><div class="areas" id="areas">${cards}</div>
    <div class="area-nav"><button class="icon" id="areaUp" aria-label="이전 던전">▲</button><span id="areaPos"></span><button class="icon" id="areaDown" aria-label="다음 던전">▼</button></div></div>${log}`;
}

/** 사냥 골드 범위 (환생·옵션 반영). */
function goldRange(w, a) {
  const k = L.rebirthMult(B, S).gold * (1 + L.optValue(w, 'gold') / 100);
  const [lo, hi] = a.gold.map((g) => fmt(g * k));
  return lo === hi ? lo : `${lo}~${hi}`;
}

/** 무한 던전: 다음 층 카드. */
function floorHtml() {
  const w = L.selected(S);
  const f = L.towerFloor(B, S.tower.best + 1);
  const ch = L.huntChance(B, w, f, S);
  const left = (B.tower.bossEvery - (f.floor % B.tower.bossEvery)) % B.tower.bossEvery;
  return `<button class="area on ${ch < 5 ? 'dim' : ''}" data-hunt="${L.ENDLESS}">
    <span class="nm">${f.boss ? '👑 ' : ''}${f.name}</span><span class="pct" style="color:${winColor(ch)}">${pct(ch)}</span>
    <span class="winbar"><i style="width:${ch}%;background:${winColor(ch)}"></i></span>
    <span class="drops">${chip(`${COIN}${goldRange(w, f)}`)}${starChip(Math.round(f.stars[0] * (1 + L.optValue(w, 'star') / 100)))}${f.item ? rewardChips({ [f.item]: 1 }) : ''}
      <span class="sep"></span>${chip(`${icon('atk', 12)}${fmt(f.power)}`)}${f.boss ? '' : chip(`👑 ${f.floor + left}층`)}</span></button>`;
}

const logHtml = () => (huntLog.length ? `<ul class="log">${huntLog.map((l) => `<li class="${l.cls}">${l.html}</li>`).join('')}</ul>` : '');

// ----- AUTO 사냥 (하루 한도: balance.json hunt.auto) -----
/** 기기 날짜 '2026-12-26'. */
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** AUTO 버튼의 남은 시간과 켜짐 표시. */
function renderAuto() {
  const btn = $('autoBtn');
  if (!btn) return;
  const left = L.autoLeft(B, S, today());
  const sec = Math.ceil(left / 1000);
  const time = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  btn.textContent = `${autoTimer ? '⏸' : '▶'} AUTO ${time}`;
  btn.setAttribute('aria-pressed', String(!!autoTimer));
  btn.disabled = left <= 0;
  btn.style.setProperty('--left', `${(left / (B.hunt.auto.dailyMinutes * 60000)) * 100}%`);
}

function setAuto(on) {
  clearInterval(autoTimer);
  autoTimer = on ? setInterval(autoTick, 100) : null;
  keepAwake();
  renderAuto();
}

/** 사냥 탭이 보일 때만 때립니다. 다른 탭·확인창·강화 중·화면 꺼짐에는 쉬고, 그동안 시간은 줄지 않습니다. */
function autoTick() {
  if (tab !== 'hunt' || document.hidden || busy || !$('modal').hidden || Date.now() < huntReadyAt) return;
  if (!L.selected(S) || L.autoLeft(B, S, today()) <= 0) return setAuto(false);
  if (huntMode === 'area' && !L.areaOpen(B, S, arenaArea)) return; // 잠긴 던전을 보는 동안은 쉼
  doHunt(huntMode === 'endless' ? L.ENDLESS : arenaArea, true);
  if (L.autoLeft(B, S, today()) <= 0) setAuto(false);
}

/** AUTO 동안 화면 켜 두기 (지원하는 브라우저만). 다른 앱에 다녀오면 풀려서 다시 겁니다. */
async function keepAwake() {
  if (!autoTimer) {
    wakeLock?.release().catch(() => {});
    wakeLock = null;
  } else if (!document.hidden && (!wakeLock || wakeLock.released)) {
    try {
      const lock = await navigator.wakeLock?.request('screen');
      if (autoTimer) wakeLock = lock; else lock?.release().catch(() => {});
    } catch { /* 배터리 절약 등으로 거절: 화면이 꺼지면 AUTO 도 쉼 */ }
  }
}

/** 던전 목록: 카드 한 장만 보이는 스크롤 칸. arenaArea 카드에 맞춰 두고, 스크롤하면 전투 화면도 그 던전으로 바꿉니다. */
function setupAreaScroll() {
  const box = $('areas');
  if (!box) return;
  const areas = B.hunt.areas;
  const step = () => (box.children[1] ? box.children[1].offsetTop - box.children[0].offsetTop : box.clientHeight);
  const fit = () => { // 카드 높이는 화면 너비에 따라 달라서 재어 맞춥니다
    box.style.height = `${box.children[0].offsetHeight}px`;
    box.scrollTop = areas.findIndex((a) => a.id === arenaArea) * step();
  };
  const mark = () => {
    const i = areas.findIndex((a) => a.id === arenaArea);
    $('areaPos').textContent = `${i + 1}/${areas.length}`;
    $('areaUp').disabled = i <= 0;
    $('areaDown').disabled = i >= areas.length - 1;
    [...box.children].forEach((c, k) => { c.classList.toggle('on', k === i); c.tabIndex = k === i ? 0 : -1; });
  };
  const move = (d) => box.scrollBy({ top: d * step(), behavior: 'smooth' });
  $('areaUp').onclick = () => move(-1);
  $('areaDown').onclick = () => move(1);
  fit();
  mark();
  let settle;
  box.addEventListener('scroll', () => {
    if (!box.isConnected) return; // 다시 그려져 사라진 목록에서 늦게 온 신호
    const i = Math.max(0, Math.min(areas.length - 1, Math.round(box.scrollTop / step())));
    if (areas[i].id !== arenaArea) { arenaArea = areas[i].id; mark(); }
    clearTimeout(settle);
    settle = setTimeout(() => { if (box.isConnected) renderArena(); }, 120);
  });
  areaObserver?.disconnect();
  let width = box.clientWidth;
  areaObserver = new ResizeObserver(() => { if (box.clientWidth !== width) { width = box.clientWidth; fit(); } });
  areaObserver.observe(box);
}

/** 전투 화면만 다시 그립니다 (목록의 스크롤은 그대로). 전투 중이면 끝난 뒤에 불립니다. */
function renderArena() {
  const el = $('arena');
  const w = L.selected(S);
  if (!el || !w || Date.now() < huntReadyAt || el.dataset.key === fightKey(fightDef()) && !el.dataset.fought) return;
  if (el.dataset.fought === 'win') foe.key = '';
  el.outerHTML = arenaHtml(w);
  syncMusic();
}

/** 얻은 것들을 아이콘 칩으로. */
function lootChips(r) {
  const out = [coinChip(r.gold), starChip(r.stars)];
  if (r.item) out.push(chip(`${itemSvg(r.item, 16)}×1`));
  if (r.material) out.push(chip(`${materialSvg(L.materialDef(B, r.material.id), 16)}×${r.material.amount}`));
  if (r.weapon) {
    const d = L.weaponDef(B, r.weapon.type);
    out.push(chip(`${weaponSvg(d, r.weapon.level, 20)}+${r.weapon.level}${r.weapon.kept ? '' : ` → ${COIN}${fmt(r.weapon.gold)}`}`, 'big'));
  }
  return out.join('');
}

/** 활 시위: 가운데를 뒤로 당겼다가 (0~250ms) 놓으면 살짝 앞으로 튕긴 뒤 제자리. */
function pullString(bow) {
  const line = $('bowString');
  if (!line) return;
  const [x, y0, y1] = bow.string;
  const start = performance.now();
  const frame = (now) => {
    const t = now - start;
    let off = 0;
    if (t < 250) off = -bow.pull * (1 - (1 - t / 250) ** 2);            // 당김 (점점 느리게)
    else if (t < 270) off = -bow.pull;                                   // 잠깐 멈춤
    else if (t < 330) off = -bow.pull + (bow.pull + 3) * ((t - 270) / 60); // 놓음
    else if (t < 420) off = 3 * (1 - (t - 330) / 90);                    // 떨림이 잦아듦
    line.setAttribute('points', `${x},${y0} ${x + off},${(y0 + y1) / 2} ${x},${y1}`);
    if (t < 420) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** 전투 연출: 무기가 달려들고 (활은 시위를 당겨 화살을 쏘고, 쌍검은 한 자루씩 두 번 베고), 이기면 몬스터가 쓰러지고 지면 반격. */
function playBattle(r) {
  const arena = $('arena');
  if (!arena) return;
  void arena.offsetWidth; // 애니메이션 다시 시작
  arena.classList.add('fight', r.win ? 'win' : 'lose');
  const d = L.weaponDef(B, L.selected(S).type);
  if (d.bow) pullString(d.bow);
  $('hp').style.width = r.win ? '0%' : `${40 + Math.round(Math.random() * 40)}%`;
  const f = $('floatTxt');
  setTimeout(() => {
    f.innerHTML = r.win ? `<div class="chips">${lootChips(r)}</div>` : chip('패배', 'big lack');
    f.classList.add('show');
  }, d.ranged || d.twin ? 850 : 550);
}

function craftHtml() {
  const have = B.materials.map((m) => chip(`${materialSvg(m, 18)}${fmt(S.materials[m.id] || 0)}`)).join('')
    + ['luck', 'ward'].map((k) => chip(`${itemSvg(k, 18)}${fmt(S.items[k] || 0)}`)).join('');
  const rows = B.recipes.map((r) => {
    const isW = !!r.makes.weapon;
    const name = isW ? L.weaponDef(B, r.makes.weapon).name : B.items[r.makes.item].name;
    const art = isW ? weaponSvg(L.weaponDef(B, r.makes.weapon), 0, 44)
      : `<span style="width:44px;display:grid;place-items:center">${itemSvg(r.makes.item, 34)}</span>`;
    const effect = isW ? chip(`${COIN}<s>${fmt(L.weaponDef(B, r.makes.weapon).price)}</s>`)
      : r.makes.item === 'luck' ? chip(`성공 +${B.items.luck.bonus}%`) : chip(`${icon('shield', 12)}파괴 → 하락`);
    const needs = Object.entries(r.materials).map(([id, n]) => {
      const own = S.materials[id] || 0;
      return chip(`${materialSvg(L.materialDef(B, id), 16)}${own}/${n}`, own < n ? 'lack' : '');
    }).join('');
    const blocker = L.craftBlocker(B, S, r);
    return `<div class="row recipe ${blocker ? 'dim' : ''}">${art}<div class="info"><div class="t">${name}</div>
      <div class="chips">${needs}${effect}</div></div>
      <button class="buy" data-craft="${r.id}" ${blocker ? 'disabled' : ''} title="${blocker || ''}">${COIN}${fmt(r.gold)}</button></div>`;
  }).join('');
  return `<div class="chips" style="margin-bottom:10px">${have}</div><div class="list">${rows}</div>`;
}

/** 임무 탭: 일일 임무 + 환생. */
function questHtml() {
  const rows = L.dailyList(B, S).map((m) => `<div class="row ${m.claimed ? 'dim' : ''}">
    <div class="info"><div class="t">${m.name} <small>${m.have}/${m.goal}</small></div>
      <div class="winbar"><i style="width:${(m.have / m.goal) * 100}%;background:var(${m.done ? '--ok' : '--accent'})"></i></div></div>
    <span class="chips">${rewardChips(m.reward)}</span>
    <button class="buy" data-claim="${m.id}" ${m.done && !m.claimed ? '' : 'disabled'}>${m.claimed ? '✓' : '받기'}</button></div>`).join('');
  const rb = B.rebirth;
  const d = L.weaponDef(B, rb.weapon);
  const can = L.canRebirth(B, S);
  const now = L.rebirthMult(B, S);
  const next = L.rebirthMult(B, { rebirths: S.rebirths + 1 });
  const step = (a, b) => (S.rebirths ? `×${a} → ×${b}` : `×${b}`);
  return `<div class="list">${rows}</div>
    <div class="rebirth ${can ? 'can' : ''}"><div class="t">✨ 환생 ${S.rebirths}</div>
      <div class="chips center">${chip(`${icon('atk', 12)}${step(now.atk, next.atk)}`, 'big')}${chip(`${COIN}${step(now.gold, next.gold)}`, 'big')}</div>
      <button class="primary" data-rebirth ${can ? '' : 'disabled'}><span>환생</span><span class="chips">${chip(`${weaponSvg(d, rb.level, 20)}+${rb.level} ${d.name}`)}</span></button></div>`;
}

function codexHtml() {
  const pts = L.codexPoints(B, S);
  const rows = B.weapons.map((d) => {
    const seen = d.id in S.codex;
    const best = S.codex[d.id] || 0;
    const marks = B.codex.milestones.map((m) => `<i class="${best >= m ? 'got' : ''}">+${m}</i>`).join('');
    return `<div class="row ${seen ? '' : 'dim'}">${seen ? weaponSvg(d, best, 44) : '<span style="width:44px;text-align:center;font-size:26px">?</span>'}
      <div class="info"><div class="t">${seen ? d.name : '???'}</div><div class="codex-marks">${marks}</div></div>
      ${seen ? chip(`+${best}`, 'big') : ''}</div>`;
  }).join('');
  return `<div class="list">${rows}</div>
    <div class="summary">${chip(`${icon('book', 14)}${pts}`, 'big')}${chip(`${icon('sell', 12)}+${Math.round(pts * B.codex.sellBonusPerPoint * 100)}%`)}${chip(`성공 +${pct(pts * B.codex.successBonusPerPoint)}`)}</div>`;
}

function statsHtml() {
  const st = S.stats;
  const rate = st.attempts ? (st.successes / st.attempts) * 100 : 0;
  const cell = (v, t) => `<div><b>${v}</b><span>${t}</span></div>`;
  return `<div class="statgrid">${cell('+' + st.bestLevel, '최고 강화')}${cell(fmt(st.attempts), '강화')}
    ${cell(pct(rate), '성공률')}${cell(fmt(st.destroyed), '파괴')}
    ${cell(fmt(st.sold), '판매')}${cell(fmt(st.goldEarned), '번 골드')}
    ${cell(fmt(st.hunts), '사냥')}${cell(fmt(st.drops), '드랍')}${cell(fmt(st.crafted), '조합')}
    ${cell(`${S.tower.best}층`, '무한 던전')}${cell(S.rebirths, '환생')}</div>`;
}

function render() {
  daily();
  renderTop();
  renderAnvil();
  renderPanel();
}

// ---------- 행동 ----------
function resultHtml(r) {
  const used = [r.shieldUsed && icon('shield', 14), r.wardUsed && itemSvg('ward', 16), r.luckUsed && itemSvg('luck', 16)].filter(Boolean).join('');
  const body = {
    success: `성공 +${r.from} → +${r.to}`,
    keep: `유지 +${r.from}`,
    down: `하락 +${r.from} → +${r.to}`,
    destroy: `파괴 ${starChip(r.refund)}`,
  }[r.outcome];
  return body + used;
}

function doEnchant() {
  const w = L.selected(S);
  if (!w || busy) return;
  daily();
  const { state, result } = L.enchant(B, S, w.id, enchantOpts(), Math.random);
  if (!result.ok) { toast(result.reason); return; }
  busy = true;
  renderAnvil();
  const art = $('weaponArt');
  art.className = 'weapon hit';
  // 성공이면 누르는 순간부터 밝은 소리, 실패면 모루 소리 뒤에 결과 소리
  const won = result.outcome === 'success';
  if (won) SFX.bright(result.to >= 10); else SFX.hit();
  sparks(6);
  setTimeout(() => {
    art.className = 'weapon ' + (result.outcome === 'success' ? 'up' : result.outcome === 'destroy' ? 'boom' : 'hit');
    if (!won) SFX[result.outcome]();
    if (result.outcome === 'success') sparks(14 + result.to, glowTier(result.to).color || undefined);
    const res = $('result');
    res.className = 'result ' + result.outcome;
    res.innerHTML = resultHtml(result);
    setTimeout(() => {
      S = state;
      busy = false;
      art.className = 'weapon';
      save();
      render();
      if (result.starter) toast(`${weaponSvg(L.weaponDef(B, B.starterWeapon), 0, 24)} +1`);
    }, result.outcome === 'destroy' ? 650 : 300);
  }, 380);
}

/** 판매 잠금 켜기·끄기 (무기마다). */
function doLock(id) {
  if (busy) return;
  S = L.toggleLock(S, id);
  save();
  render();
}

async function doSell() {
  const w = L.selected(S);
  if (!w || busy || w.locked) return;
  const price = L.sellPrice(B, S, w);
  if (w.level >= 10) {
    busy = true;
    const ok = await askConfirm({
      art: weaponSvg(L.weaponDef(B, w.type), w.level, 72),
      html: `${wName(w)}<br>${coinChip(price, 'big')}`,
      yes: '판매',
    });
    busy = false;
    if (!ok) return;
  }
  const { state, result } = L.sell(B, S, w.id);
  if (!result.ok) return;
  S = state;
  SFX.coin();
  $('result').className = 'result success';
  $('result').innerHTML = `${icon('sell', 16)}${coinChip(result.price)}`;
  save();
  render();
  if (result.starter) toast(`${weaponSvg(L.weaponDef(B, B.starterWeapon), 0, 24)} +1`);
}

function onToggle(key) {
  prefs[key] = !prefs[key];
  savePrefs();
  renderAnvil();
}

/** 사냥 한 번. 던전 목록은 그대로 두고 전투 화면과 기록만 바꿉니다. */
function doHunt(areaId, auto = false) {
  daily();
  const area = areaId === L.ENDLESS ? L.towerFloor(B, S.tower.best + 1) : B.hunt.areas.find((a) => a.id === areaId);
  const { state, result } = auto ? L.autoHunt(B, S, areaId, today(), Math.random) : L.hunt(B, S, areaId, Math.random);
  if (!result.ok) return toast(result.reason);
  S = state;
  if (areaId !== L.ENDLESS) arenaArea = areaId;
  huntReadyAt = Date.now() + B.hunt.cooldownMs;
  logHunt(result);
  save();
  renderTop();
  renderAnvil();
  $('arena').outerHTML = arenaHtml(L.selected(S), area);
  $('arena').dataset.fought = result.win ? 'win' : 'lose';
  $('huntLog').innerHTML = logHtml();
  if (areaId === L.ENDLESS) {
    $('floorCard').innerHTML = floorHtml();
    document.querySelector('[data-mode="endless"]').textContent = `무한 던전 ${S.tower.best}층`;
  } else updateLocked(areaId, result.opened);
  renderAuto();
  renderDot();
  playBattle(result);
  // AUTO 는 계속 울리면 시끄러우므로 무기가 나왔을 때만 소리
  const d = L.weaponDef(B, L.selected(S).type);
  if (!auto) {
    if (d.attack === 'cast') setTimeout(SFX.cast, 230);
    else setTimeout(d.bow ? SFX.bow : SFX.slash, d.bow ? 250 : 130);
    if (d.twin) setTimeout(SFX.slash, 430);
  }
  const late = d.ranged || d.twin ? 850 : 550; // 몬스터가 쓰러지거나 반격할 때
  if (result.weapon) setTimeout(SFX.success, late); else if (!auto) setTimeout(result.win ? SFX.coin : SFX.keep, late);
  setTimeout(() => { if (tab === 'hunt') renderArena(); }, B.hunt.cooldownMs + 20);
}

/** 이긴 횟수가 늘면 바로 다음 던전 카드의 자물쇠를 고칩니다. 열렸으면 목록을 다시 그립니다. */
function updateLocked(areaId, opened) {
  if (opened) {
    toast(`🔓 ${B.hunt.areas.find((a) => a.id === opened).name}`);
    setTimeout(() => { if (tab === 'hunt' && !busy) renderPanel(); }, B.hunt.cooldownMs - 150);
    return;
  }
  const next = B.hunt.areas[B.hunt.areas.findIndex((a) => a.id === areaId) + 1];
  const card = next && document.querySelector(`.area.locked[data-hunt="${next.id}"]`);
  if (!card) return;
  const have = S.wins[areaId] || 0;
  card.querySelector('.pct').textContent = `${have}/${B.hunt.unlock.wins}`;
  card.querySelector('.winbar i').style.width = `${(have / B.hunt.unlock.wins) * 100}%`;
}

/** 날짜가 바뀌었으면 오늘 임무를 새로 시작합니다. */
function daily() { S = L.rollDaily(B, S, today()); }

/** 옵션 다시 뽑기. 옵션이 2개 이상이면 먼저 물어봅니다. */
async function doReroll() {
  const w = L.selected(S);
  if (!w || busy) return;
  if (w.opts.length >= 2) {
    busy = true;
    const ok = await askConfirm({ art: weaponSvg(L.weaponDef(B, w.type), w.level, 72), html: `<span class="chips">${optChips(w)}</span><br>↓<br>🎲`, yes: '다시 뽑기' });
    busy = false;
    if (!ok) return;
  }
  const { state, result } = L.reroll(B, S, w.id, Math.random);
  if (!result.ok) return toast(result.reason);
  S = state;
  SFX[result.opts.length >= 2 ? 'success' : 'coin']();
  save();
  render();
}

async function doRebirth() {
  if (busy || !L.canRebirth(B, S)) return;
  busy = true;
  const next = { rebirths: S.rebirths + 1 };
  const m = L.rebirthMult(B, next);
  const ok = await askConfirm({
    html: `<b>✨ 환생 ${next.rebirths}</b><br><span class="chips center">${chip(`${icon('atk', 12)}×${m.atk}`, 'big')}${chip(`${COIN}×${m.gold}`, 'big')}</span>
      <span class="keep-lose"><b>초기화</b> 골드 · 별조각 · 무기 · 던전<br><b>유지</b> 도감 · 재료 · 부적 · 무한 던전</span>`,
    yes: '환생',
  });
  busy = false;
  if (!ok) return;
  const { state, result } = L.rebirth(B, S);
  if (!result.ok) return toast(result.reason);
  setAuto(false);
  S = state;
  arenaArea = L.lastClearArea(B, S);
  huntLog.length = 0;
  $('result').textContent = '';
  SFX.success();
  save();
  render();
  sparks(30);
}

function onPanelClick(e) {
  const mode = e.target.closest('[data-mode]');
  if (mode) {
    if (huntMode !== mode.dataset.mode) { huntMode = mode.dataset.mode; renderPanel(); }
    return;
  }
  const music = e.target.closest('[data-music]');
  if (music) {
    prefs.music = !prefs.music;
    music.setAttribute('aria-pressed', String(prefs.music));
    savePrefs();
    return syncMusic();
  }
  const claim = e.target.closest('[data-claim]');
  if (claim) {
    if (busy) return;
    const { state, result } = L.claimDaily(B, S, claim.dataset.claim);
    if (!result.ok) return toast(result.reason);
    S = state;
    SFX.coin();
    toast(rewardChips(result.reward));
    save();
    return render();
  }
  if (e.target.closest('[data-rebirth]')) return doRebirth();
  if (e.target.closest('[data-auto]')) return setAuto(!autoTimer);
  const lock = e.target.closest('[data-lock]');
  if (lock) return doLock(Number(lock.dataset.lock));
  const t = e.target.closest('[data-pick],[data-buy],[data-hunt],[data-craft]');
  if (!t || busy) return;
  if (t.dataset.pick) {
    S = { ...S, selectedId: Number(t.dataset.pick) };
    $('result').textContent = '';
    save();
    render();
  } else if (t.dataset.buy) {
    const { state, result } = L.buyWeapon(B, S, t.dataset.buy, Math.random);
    if (!result.ok) return toast(result.reason);
    S = state;
    SFX.coin();
    toast(`${weaponSvg(L.weaponDef(B, t.dataset.buy), 0, 24)} 구입`);
    save();
    render();
  } else if (t.dataset.hunt) {
    if (Date.now() < huntReadyAt) return;
    doHunt(t.dataset.hunt);
  } else if (t.dataset.craft) {
    const { state, result } = L.craft(B, S, t.dataset.craft, Math.random);
    if (!result.ok) return toast(result.reason);
    S = state;
    SFX.success();
    toast(result.weapon ? `${weaponSvg(L.weaponDef(B, result.weapon.type), 0, 24)} 제작` : `${itemSvg(result.item, 20)} +1`);
    save();
    render();
  }
}

/** 사냥 기록 (최근 5개, 아이콘 줄). */
function logHunt(r) {
  const cls = !r.win ? '' : r.weapon ? 'rare' : r.material ? 'win rare' : 'win';
  huntLog.unshift({ cls, html: `${r.name} ${r.win ? lootChips(r) : chip('패배')}` });
  huntLog.length = Math.min(huntLog.length, 5);
}

// ---------- 시작 ----------
async function boot() {
  B = await (await fetch('data/balance.json')).json();
  await loadArt();
  loadPrefs();
  S = L.loadState(B, loadSaved());
  if (L.ensureStarter(B, S)) save();
  arenaArea = L.lastClearArea(B, S);
  $('enchantBtn').addEventListener('click', doEnchant);
  $('sellBtn').addEventListener('click', doSell);
  $('lockBtn').addEventListener('click', () => { const w = L.selected(S); if (w) doLock(w.id); });
  $('opts').addEventListener('click', (e) => { if (e.target.closest('#rerollBtn')) doReroll(); });
  $('tShield').addEventListener('click', () => onToggle('protect'));
  $('tWard').addEventListener('click', () => onToggle('ward'));
  $('tLuck').addEventListener('click', () => onToggle('luck'));
  $('mute').addEventListener('click', () => { prefs.muted = !prefs.muted; savePrefs(); renderTop(); syncMusic(); });
  $('panel').addEventListener('click', onPanelClick);
  document.addEventListener('visibilitychange', () => { keepAwake(); syncMusic(); });
  document.addEventListener('pointerdown', unlockSound, { once: true });
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
    tab = b.dataset.tab;
    if (tab === 'hunt' && Date.now() >= huntReadyAt) arenaArea = L.lastClearArea(B, S);
    renderPanel();
  }));
  $('resetBtn').addEventListener('click', async () => {
    if (!(await askConfirm({ html: '↺ 처음부터', yes: '초기화' }))) return;
    huntLog.length = 0;
    setAuto(false);
    S = { ...L.newState(B), auto: S.auto, daily: { ...S.daily, base: {} } }; // 오늘 쓴 AUTO 시간과 받은 임무는 초기화해도 그대로
    arenaArea = L.lastClearArea(B, S);
    save();
    $('result').textContent = '';
    render();
  });
  render();
  initAccount({
    getState: () => S,
    setState: (saved) => {
      setAuto(false);
      S = L.loadState(B, JSON.stringify(saved));
      L.ensureStarter(B, S);
      arenaArea = L.lastClearArea(B, S);
      saveLocal();
      huntLog.length = 0;
      $('result').textContent = '';
      render();
    },
    fresh: () => L.newState(B),
    toast,
    confirm: askConfirm,
  });
}

boot().catch((err) => {
  console.error(err);
  $('wname').textContent = '⚠ 새로고침';
});
