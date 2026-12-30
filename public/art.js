// 별빛 대장간 — 그림.
// 그림 파일(public/img/, manifest.json 에 적힌 것. 일부는 OpenVFX CC0: docs/asset-provenance.yaml)이 있으면 그 그림을 쓰고,
// 없으면 코드로 그린 SVG 를 대신 씁니다.

/** 단계에 따른 빛깔 등급: 0~4 없음, 5~9 파랑, 10~14 보라, 15~19 주황, 20 금빛. */
export function glowTier(level) {
  if (level >= 20) return { color: '#ffe27a', name: '전설' };
  if (level >= 15) return { color: '#ff9a3c', name: '영웅' };
  if (level >= 10) return { color: '#b57cff', name: '희귀' };
  if (level >= 5) return { color: '#58b4ff', name: '고급' };
  return { color: null, name: '보통' };
}

// ---------- GPT 그림 파일 ----------
const ART = new Map(); // 'w-twig' → 'img/w-twig.png'

/** img/manifest.json 을 읽어 쓸 수 있는 그림 목록을 만듭니다 (tools/resize-art.ps1 이 만듦). 실패하면 코드 그림만 씁니다. */
export async function loadArt() {
  try {
    const res = await fetch('img/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return;
    const { files } = await res.json();
    for (const f of files || []) ART.set(f.replace(/\.[a-z]+$/i, ''), 'img/' + f);
  } catch { /* 그림 없음 */ }
}

/** 그림 파일 주소 (없으면 null). @param {string} key 예: 'w-twig', 'bg-fog' */
export function artUrl(key) {
  return ART.get(key) || null;
}

function imgOr(key, size, fallback, cls = 'icon-img') {
  const url = artUrl(key);
  return url ? `<img class="${cls}" src="${url}" alt="" width="${size}" height="${size}" draggable="false">` : fallback;
}

// ---------- 무기 ----------
const SHAPES = {
  // 모든 무기는 100×100 칸 안에서 왼쪽 아래 → 오른쪽 위로 비스듬히 놓입니다.
  dagger: (c) => `
    <path d="M58 22 L66 30 L44 58 L38 52 Z" fill="${c}" stroke="#2b1d12" stroke-width="2"/>
    <rect x="31" y="54" width="18" height="6" rx="2" transform="rotate(-45 40 57)" fill="#6b4a2c"/>
    <rect x="24" y="62" width="8" height="16" rx="3" transform="rotate(-45 28 70)" fill="#7a5532"/>`,
  sword: (c) => `
    <path d="M76 14 L84 22 L46 62 L38 54 Z" fill="${c}" stroke="#20252b" stroke-width="2"/>
    <path d="M79 17 L44 56" stroke="#ffffff88" stroke-width="2"/>
    <rect x="28" y="56" width="26" height="7" rx="2" transform="rotate(-45 41 59)" fill="#5b6470"/>
    <rect x="22" y="64" width="9" height="18" rx="3" transform="rotate(-45 26 73)" fill="#3b2c22"/>
    <circle cx="20" cy="80" r="4" fill="#5b6470"/>`,
  axe: (c) => `
    <rect x="46" y="10" width="7" height="80" rx="3" transform="rotate(35 50 50)" fill="#6d4b2e"/>
    <path d="M58 14 C82 12 92 32 80 48 C74 38 66 32 54 30 Z" fill="${c}" stroke="#2a3140" stroke-width="2"/>
    <path d="M62 20 C76 20 82 30 78 40" stroke="#ffffffaa" stroke-width="2" fill="none"/>`,
  staff: (c) => `
    <rect x="47" y="22" width="6" height="72" rx="3" transform="rotate(35 50 58)" fill="#5a3d6b"/>
    <circle cx="68" cy="24" r="13" fill="${c}" stroke="#1d3a44" stroke-width="2"/>
    <circle cx="64" cy="20" r="4" fill="#ffffffcc"/>
    <path d="M58 34 L52 30 M78 34 L82 28 M68 10 L68 4" stroke="${c}" stroke-width="2"/>`,
  spear: (c) => `
    <rect x="47" y="18" width="5" height="80" rx="2" transform="rotate(45 50 58)" fill="#7a4a2a"/>
    <path d="M84 10 L90 16 L76 30 L66 30 L70 20 Z" fill="${c}" stroke="#4a1f0c" stroke-width="2"/>
    <path d="M66 34 L72 28" stroke="#d64a1a" stroke-width="5" stroke-linecap="round"/>`,
  greatsword: (c) => `
    <path d="M80 8 L92 20 L48 66 L34 52 Z" fill="${c}" stroke="#4a3a10" stroke-width="2"/>
    <path d="M86 14 L42 60" stroke="#ffffffaa" stroke-width="3"/>
    <rect x="22" y="56" width="34" height="8" rx="3" transform="rotate(-45 39 60)" fill="#8a6a1e"/>
    <rect x="15" y="66" width="10" height="20" rx="3" transform="rotate(-45 20 76)" fill="#3a2a1a"/>
    <circle cx="13" cy="85" r="5" fill="#d8b040"/>
    <circle cx="60" cy="38" r="3" fill="#fff6c8"/>`,
};

function glowLayer(level) {
  const tier = glowTier(level);
  if (!tier.color) return '';
  const gid = 'g' + Math.random().toString(36).slice(2, 9);
  return `<defs><radialGradient id="${gid}"><stop offset="0" stop-color="${tier.color}" stop-opacity=".75"/>
     <stop offset="1" stop-color="${tier.color}" stop-opacity="0"/></radialGradient></defs>
     <circle cx="50" cy="50" r="48" fill="url(#${gid})"/>`;
}

function sparkleLayer(level) {
  if (level < 10) return '';
  const c = glowTier(level).color;
  return `<g fill="${c}"><path d="M20 22 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z"/>
     <path d="M82 72 l1.5 4 4 1.5 -4 1.5 -1.5 4 -1.5 -4 -4 -1.5 4 -1.5z"/></g>`;
}

/**
 * 무기 그림. GPT 그림(w-<id>)이 있으면 그 위아래에 단계 빛을 입히고, 없으면 코드 그림.
 * @param {{id:string,shape:string,color:string}} def 무기 정의
 * @param {number} level 강화 단계
 * @param {number} size 픽셀 크기
 */
export function weaponSvg(def, level, size = 96, artKey = def.id) {
  const url = artUrl('w-' + artKey) || artUrl('w-' + def.id);
  if (url) {
    return `<span class="art" style="width:${size}px;height:${size}px">`
      + `<svg viewBox="0 0 100 100" aria-hidden="true">${glowLayer(level)}</svg>`
      + `<img src="${url}" alt="" draggable="false">`
      + `<svg viewBox="0 0 100 100" aria-hidden="true">${sparkleLayer(level)}</svg></span>`;
  }
  const draw = SHAPES[def.shape] || SHAPES.sword;
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${glowLayer(level)}${draw(def.color)}${sparkleLayer(level)}</svg>`;
}

// ---------- 재료 · 도우미 ----------

/** 재료 아이콘. @param {{id:string,color:string}} m 재료 정의 */
export function materialSvg(m, size = 16) {
  return imgOr('m-' + m.id, size, `<svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true">
    <path d="M10 1 L18 8 L10 19 L2 8 Z" fill="${m.color}" stroke="#0008" stroke-width="1"/>
    <path d="M2 8 H18 M10 1 L7 8 L10 19 L13 8 Z" fill="none" stroke="#fff6" stroke-width=".8"/></svg>`);
}

/** 강화 도우미 아이콘. @param {'luck'|'ward'} kind */
export function itemSvg(kind, size = 16) {
  if (kind === 'luck') {
    return imgOr('i-luck', size, `<svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true">
      <circle cx="10" cy="10" r="8" fill="#4ade80" stroke="#14532d"/><path d="M10 4 l1.8 4 4.2.4-3.2 2.8 1 4.2L10 13.2 6.2 15.4l1-4.2L4 8.4 8.2 8z" fill="#fff9c4"/></svg>`);
  }
  return imgOr('i-ward', size, `<svg viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true">
    <rect x="3" y="2" width="14" height="16" rx="2" fill="#f5e6c8" stroke="#7a5532"/>
    <path d="M10 5 L14 7 V10 C14 13 12 14.5 10 15.5 C8 14.5 6 13 6 10 V7 Z" fill="#58b4ff" stroke="#1e3a8a" stroke-width=".8"/></svg>`);
}

// ---------- 몬스터 ----------
const MON_COLORS = { meadow: '#f4f1ff', fog: '#b9a3e8', cave: '#5fd0e0', nest: '#9a8f8a', tower: '#3b4fb8',
  canyon: '#c98a6a', nebula: '#c78bff', core: '#fff3b0' };

/**
 * 사냥터에 나올 수 있는 몬스터 그림 이름들. 보스 그림(boss-<id>)이 없으면 일반 몬스터가 대신합니다.
 * @param {string} areaId @param {boolean} [boss] @returns {string[]} 예: ['mon-fog', 'mon-fog-2']
 */
export function monsterKeys(areaId, boss = false) {
  if (boss && ART.has('boss-' + areaId)) return ['boss-' + areaId];
  const more = ['-2', '-3'].map((n) => 'mon-' + areaId + n).filter((k) => ART.has(k));
  return ['mon-' + areaId, ...more];
}

/** 몬스터 그림 (key: monsterKeys 중 하나). 그림 파일이 없으면 동글동글한 코드 그림. */
export function monsterArt(areaId, size = 110, key = 'mon-' + areaId) {
  const c = MON_COLORS[areaId] || '#ccc';
  return imgOr(key, size, `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">
    <ellipse cx="50" cy="92" rx="28" ry="5" fill="#0004"/>
    <path d="M18 70 C14 40 30 18 52 18 C74 18 88 40 82 70 C78 88 24 90 18 70 Z" fill="${c}" stroke="#2a1f4a" stroke-width="3"/>
    <ellipse cx="38" cy="52" rx="6" ry="8" fill="#2a1f4a"/><ellipse cx="62" cy="52" rx="6" ry="8" fill="#2a1f4a"/>
    <circle cx="36" cy="49" r="2.2" fill="#fff"/><circle cx="60" cy="49" r="2.2" fill="#fff"/>
    <path d="M42 68 Q50 74 58 68" stroke="#2a1f4a" stroke-width="3" fill="none" stroke-linecap="round"/>
    <ellipse cx="28" cy="64" rx="5" ry="3" fill="#ff8fb1" opacity=".6"/><ellipse cx="72" cy="64" rx="5" ry="3" fill="#ff8fb1" opacity=".6"/></svg>`, 'mon-img');
}

// ---------- 작은 UI 아이콘 (글자 대신) ----------
const svg = (body, size) => `<svg class="ico" viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true">${body}</svg>`;

/** UI 아이콘. name: atk(공격력) · shield(보호막) · fire(끈기) · book(도감) · lock(잠김) · sell(판매) */
export function icon(name, size = 14) {
  switch (name) {
    case 'atk': return svg('<path d="M15 2 L18 2 L18 5 L8 15 L5 12 Z" fill="#e5e7eb" stroke="#334" stroke-width="1"/><path d="M4 11 L9 16 M3 17 L6 14" stroke="#b98a5a" stroke-width="2.2" stroke-linecap="round"/>', size);
    case 'shield': return svg('<path d="M10 2 L17 5 V10 C17 14.5 13.5 17 10 18.5 C6.5 17 3 14.5 3 10 V5 Z" fill="#58b4ff" stroke="#1e3a8a" stroke-width="1.2"/>', size);
    case 'fire': return svg('<path d="M10 2 C12 6 16 8 15 13 C14 17 11 18 10 18 C7 18 5 16 5 13 C5 10 7 9 8 6 C9 8 10 8 10 2 Z" fill="#fb923c" stroke="#9a3412" stroke-width="1"/>', size);
    case 'book': return svg('<rect x="3" y="3" width="14" height="14" rx="2" fill="#ffd76a" stroke="#8a6a1e"/><path d="M10 6 l1.2 2.6 2.8.3-2.1 1.9.6 2.8L10 12.2 7.5 13.6l.6-2.8L6 8.9l2.8-.3z" fill="#fff"/>', size);
    case 'sell': return svg('<circle cx="10" cy="10" r="8" fill="#ffd76a" stroke="#9a6a10"/><path d="M10 5 V15 M6.5 8.5 L10 5 L13.5 8.5" stroke="#7a4a00" stroke-width="2" fill="none" stroke-linecap="round"/>', size);
    default: return '';
  }
}
