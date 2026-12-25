// 별빛 대장간 — 게임 규칙 (DOM 없음).
// 모든 함수는 수치표(balance, public/data/balance.json)와 상태(state)를 받아서 동작합니다.
// 상태를 바꾸는 함수는 원본을 건드리지 않고 { state, result } 로 새 상태를 돌려줍니다.
// 무작위 값은 rng() (0 이상 1 미만) 로 주입받아서 테스트에서 고정할 수 있습니다.

/** 저장 데이터 형식 버전. 형식이 바뀌면 올리고 loadState 에서 옮깁니다. */
export const SAVE_VERSION = 1;

const clone = (o) => JSON.parse(JSON.stringify(o));
const randInt = (rng, [lo, hi]) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = (rng, list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

/** 무기 종류 정의를 찾습니다. */
export function weaponDef(b, type) {
  return b.weapons.find((w) => w.id === type);
}

/** 재료 정의를 찾습니다. */
export function materialDef(b, id) {
  return b.materials.find((m) => m.id === id);
}

/** 새 게임 상태를 만듭니다. */
export function newState(b) {
  const s = {
    v: SAVE_VERSION,
    gold: b.start.gold,
    stars: b.start.stars,
    weapons: [],
    selectedId: null,
    nextId: 1,
    codex: {},
    materials: {},
    items: { luck: 0, ward: 0 },
    stats: { attempts: 0, successes: 0, destroyed: 0, bestLevel: 0, sold: 0, goldEarned: 0, hunts: 0, drops: 0, crafted: 0, wins: 0, tower: 0, rerolls: 0 },
    wins: {},            // 던전마다 이긴 횟수 (다음 던전 열기)
    tower: { best: 0 },  // 무한 던전에서 깬 가장 높은 층
    rebirths: 0,
  };
  for (const t of b.start.weapons) addWeapon(s, t);
  return s;
}

function addWeapon(s, type, level = 0, opts = []) {
  const w = { id: s.nextId++, type, level, fails: 0, opts };
  s.weapons.push(w);
  if (s.selectedId == null) s.selectedId = w.id;
  s.codex[type] = Math.max(s.codex[type] || 0, level);
  return w;
}

/** 저장된 문자열을 상태로 읽습니다. 깨졌거나 형식이 다르면 새 게임을 돌려줍니다. 예전 저장에 없는 칸은 기본값으로 채웁니다. */
export function loadState(b, raw) {
  const fresh = newState(b);
  if (!raw) return fresh;
  try {
    const d = JSON.parse(raw);
    if (!d || d.v !== SAVE_VERSION || !Array.isArray(d.weapons)) return fresh;
    const s = {
      ...fresh,
      ...d,
      stats: { ...fresh.stats, ...(d.stats || {}) },
      codex: { ...(d.codex || {}) },
      materials: { ...(d.materials || {}) },
      items: { ...fresh.items, ...(d.items || {}) },
    };
    delete s.shields; // 초기 버전의 보호막 개수 (지금은 쓰지 않음)
    s.weapons = d.weapons.filter((w) => weaponDef(b, w.type) && Number.isInteger(w.level)
      && w.level >= 0 && w.level <= b.maxLevel);
    for (const w of s.weapons) w.opts = Array.isArray(w.opts) ? w.opts.filter((o) => b.options.kinds.some((k) => k.id === o.id) && o.v > 0) : [];
    if (!s.weapons.some((w) => w.id === s.selectedId)) s.selectedId = s.weapons[0]?.id ?? null;
    if (!d.wins) openByPower(b, s); // 던전 잠금이 없던 때의 기록
    return s;
  } catch {
    return fresh;
  }
}

/** 던전 잠금이 생기기 전의 기록: 가진 무기로 migrateChance% 이상 이길 수 있는 던전까지 열어 줍니다. */
function openByPower(b, s) {
  s.wins = {};
  const h = b.hunt;
  let top = 0;
  h.areas.forEach((a, i) => { if (s.weapons.some((w) => huntChance(b, w, a, s) >= h.unlock.migrateChance)) top = i; });
  for (let i = 0; i < top; i++) s.wins[h.areas[i].id] = h.unlock.wins;
}

/** 선택된 무기 (없으면 null). */
export function selected(s) {
  return s.weapons.find((w) => w.id === s.selectedId) || null;
}

/** 도감 점수: 무기 종류마다 단계 목표(+5/+10/…)에 도달한 개수의 합. */
export function codexPoints(b, s) {
  let p = 0;
  for (const type in s.codex) for (const m of b.codex.milestones) if (s.codex[type] >= m) p++;
  return p;
}

/** 무기에 붙은 옵션 값 (%). 없으면 0. kind: 'atk' | 'crit' | 'gold' | 'star' | 'drop' | 'luck' */
export function optValue(w, kind) {
  return (w?.opts || []).reduce((sum, o) => sum + (o.id === kind ? o.v : 0), 0);
}

/** 환생 배수 { atk, gold } = 1 + 환생 횟수 × 보너스. */
export function rebirthMult(b, s) {
  const n = s?.rebirths || 0;
  return { atk: 1 + n * b.rebirth.atkBonus, gold: 1 + n * b.rebirth.goldBonus };
}

/** 공격력 = 기본 공격력 × (1 + 단계 × atkPerLevel) × (1 + 공격력 옵션) × 환생 배수. s 를 빼면 환생 없이 셉니다. */
export function attack(b, w, s) {
  return Math.round(weaponDef(b, w.type).atk * (1 + b.atkPerLevel * w.level) * (1 + optValue(w, 'atk') / 100) * rebirthMult(b, s).atk);
}

/** 판매가 = sellBase × sellGrowth^단계 × (1 + 도감 점수 × 보너스). */
export function sellPrice(b, s, w) {
  const d = weaponDef(b, w.type);
  return Math.round(d.sellBase * Math.pow(b.sellGrowth, w.level) * (1 + codexPoints(b, s) * b.codex.sellBonusPerPoint));
}

// ---------- 강화 ----------
// opts = { protect: 골드 보호막 켬, ward: 보호 주문서 켬, luck: 행운 부적 켬 }
// (예전 호출처럼 true/false 하나만 넘기면 protect 로 봅니다.)
const norm = (o) => (o && typeof o === 'object' ? o : { protect: !!o });

/** 이번 시도에 쓰이는 파괴 방지 수단: 'ward'(주문서, 우선) | 'shield'(골드) | null. 파괴 가능 단계에서만. */
export function protection(b, s, w, opts) {
  const o = norm(opts);
  const lv = b.levels[w.level];
  if (!lv || w.level >= b.maxLevel || lv.failDestroy <= 0) return null;
  if (o.ward && (s.items?.ward || 0) > 0) return 'ward';
  if (o.protect) return 'shield';
  return null;
}

/** 이번 시도에 행운 부적이 쓰이는지. */
export function luckApplies(b, s, w, opts) {
  return !!(norm(opts).luck && (s.items?.luck || 0) > 0 && w.level < b.maxLevel);
}

/**
 * 강화 비용. 최고 단계면 null.
 * gold = enchantBase × goldMult(단계) + 보호막 비용(골드 보호막일 때 무기 상점가 × shield.costRatio)
 * stars = stars(단계)
 */
export function enchantCost(b, s, w, opts) {
  const lv = b.levels[w.level];
  if (!lv || w.level >= b.maxLevel) return null;
  const d = weaponDef(b, w.type);
  const base = Math.round(d.enchantBase * lv.goldMult);
  const shield = protection(b, s, w, opts) === 'shield' ? Math.round(d.price * b.shield.costRatio) : 0;
  return { gold: base + shield, base, shield, stars: lv.stars };
}

/**
 * 결과별 확률(%)을 계산합니다: { success, keep, down, destroy, bonus }.
 * 성공 확률 = 기본 + 연속 실패 보너스(끈기) + 도감 보너스 + 행운 부적 + 강화 옵션, 최대 100.
 * 실패분은 failDown/failDestroy 비율로 나누고, 보호(주문서·보호막)가 쓰이면 파괴분이 하락으로 옮겨 갑니다.
 */
export function chances(b, s, w, opts) {
  const lv = b.levels[w.level];
  if (!lv || w.level >= b.maxLevel) return null;
  const pity = Math.min(b.pity.max, w.fails * b.pity.perFail);
  const luck = luckApplies(b, s, w, opts) ? b.items.luck.bonus : 0;
  const bonus = pity + codexPoints(b, s) * b.codex.successBonusPerPoint + luck + optValue(w, 'luck');
  const success = Math.min(100, lv.success + bonus);
  const fail = 100 - success;
  let destroy = (fail * lv.failDestroy) / 100;
  let down = (fail * lv.failDown) / 100;
  if (protection(b, s, w, opts)) {
    down += destroy;
    destroy = 0;
  }
  const keep = Math.max(0, fail - destroy - down);
  return { success, keep, down, destroy, bonus };
}

/** 강화할 수 없는 이유 (가능하면 null). */
export function enchantBlocker(b, s, w, opts) {
  if (!w) return '무기 없음';
  const cost = enchantCost(b, s, w, opts);
  if (!cost) return 'MAX';
  if (s.gold < cost.gold) return '골드 부족';
  if (s.stars < cost.stars) return '별조각 부족';
  return null;
}

/**
 * 강화를 한 번 시도합니다.
 * result.outcome: 'success' | 'keep' | 'down' | 'destroy' (실패 시 ok:false, reason)
 */
export function enchant(b, s0, weaponId, opts, rng) {
  const s = clone(s0);
  const w = s.weapons.find((x) => x.id === weaponId);
  const reason = enchantBlocker(b, s, w, opts);
  if (reason) return { state: s0, result: { ok: false, reason } };

  const cost = enchantCost(b, s, w, opts);
  const c = chances(b, s, w, opts);
  const prot = protection(b, s, w, opts);
  const luckUsed = luckApplies(b, s, w, opts);
  s.gold -= cost.gold;
  s.stars -= cost.stars;
  if (prot === 'ward') s.items.ward -= 1;
  if (luckUsed) s.items.luck -= 1;
  s.stats.attempts += 1;

  const from = w.level;
  const roll = rng() * 100;
  let outcome;
  let refund = 0;
  if (roll < c.success) {
    outcome = 'success';
    w.level += 1;
    w.fails = 0;
    s.stats.successes += 1;
    s.stats.bestLevel = Math.max(s.stats.bestLevel, w.level);
    s.codex[w.type] = Math.max(s.codex[w.type] || 0, w.level);
  } else if (roll < c.success + c.destroy) {
    outcome = 'destroy';
    refund = from * b.destroyRefundStarsPerLevel;
    s.stars += refund;
    s.weapons = s.weapons.filter((x) => x.id !== w.id);
    s.selectedId = s.weapons[0]?.id ?? null;
    s.stats.destroyed += 1;
  } else if (roll < c.success + c.destroy + c.down) {
    outcome = 'down';
    w.level -= 1;
    w.fails += 1;
  } else {
    outcome = 'keep';
    w.fails += 1;
  }
  const starter = ensureStarter(b, s);
  return {
    state: s,
    result: {
      ok: true, outcome, from, to: outcome === 'destroy' ? null : w.level, refund,
      shieldUsed: prot === 'shield', wardUsed: prot === 'ward', luckUsed, cost, starter,
    },
  };
}

/** 무기도 없고 가장 싼 무기를 살 돈도 없으면 기본 무기를 하나 줍니다. 줬으면 true. */
export function ensureStarter(b, s) {
  const cheapest = Math.min(...b.weapons.map((w) => w.price));
  if (s.weapons.length === 0 && s.gold < cheapest) {
    addWeapon(s, b.starterWeapon);
    s.selectedId = s.weapons[s.weapons.length - 1].id;
    return true;
  }
  return false;
}

// ---------- 판매·구입 ----------

/** 무기의 판매 잠금을 켜거나 끕니다. 잠긴 무기는 팔 수 없습니다 (강화는 그대로, 부서질 수도 있음). */
export function toggleLock(s0, weaponId) {
  const s = clone(s0);
  const w = s.weapons.find((x) => x.id === weaponId);
  if (w) w.locked = !w.locked;
  return s;
}

/** 무기를 팝니다. 잠긴 무기는 팔리지 않습니다. */
export function sell(b, s0, weaponId) {
  const s = clone(s0);
  const w = s.weapons.find((x) => x.id === weaponId);
  if (!w) return { state: s0, result: { ok: false, reason: '무기 없음' } };
  if (w.locked) return { state: s0, result: { ok: false, reason: '🔒 판매 잠금' } };
  const price = sellPrice(b, s, w);
  s.gold += price;
  s.stats.sold += 1;
  s.stats.goldEarned += price;
  s.weapons = s.weapons.filter((x) => x.id !== w.id);
  if (s.selectedId === w.id) s.selectedId = s.weapons[0]?.id ?? null;
  const starter = ensureStarter(b, s);
  return { state: s, result: { ok: true, price, starter } };
}

// ---------- 무기 옵션 ----------

/** 옵션을 무작위로 뽑습니다. weights = 옵션 0개·1개·2개·3개가 나올 비중. 같은 종류는 겹치지 않습니다. */
export function rollOptions(b, rng, weights = b.options.weights) {
  let roll = rng() * weights.reduce((a, x) => a + x, 0);
  let count = 0;
  while (count < weights.length - 1 && roll >= weights[count]) roll -= weights[count++];
  const left = [...b.options.kinds];
  return Array.from({ length: count }, () => {
    const k = pick(rng, left);
    left.splice(left.indexOf(k), 1);
    return { id: k.id, v: randInt(rng, k.range) };
  });
}

/** 옵션을 다시 뽑는 비용 { gold, stars }. */
export function rerollCost(b, w) {
  return { gold: Math.round(weaponDef(b, w.type).price * b.options.reroll.priceRatio), stars: b.options.reroll.stars };
}

/** 무기의 옵션을 모두 새로 뽑습니다 (적어도 1개). */
export function reroll(b, s0, weaponId, rng) {
  const s = clone(s0);
  const w = s.weapons.find((x) => x.id === weaponId);
  if (!w) return { state: s0, result: { ok: false, reason: '무기 없음' } };
  const cost = rerollCost(b, w);
  if (s.gold < cost.gold) return { state: s0, result: { ok: false, reason: '골드 부족' } };
  if (s.stars < cost.stars) return { state: s0, result: { ok: false, reason: '별조각 부족' } };
  s.gold -= cost.gold;
  s.stars -= cost.stars;
  w.opts = rollOptions(b, rng, b.options.reroll.weights);
  s.stats.rerolls += 1;
  return { state: s, result: { ok: true, opts: w.opts } };
}

/** 상점에서 무기를 삽니다. rng 를 주면 옵션이 붙을 수 있습니다. */
export function buyWeapon(b, s0, type, rng) {
  const d = weaponDef(b, type);
  if (!d) return { state: s0, result: { ok: false, reason: '무기 없음' } };
  if (s0.weapons.length >= b.rackSize) return { state: s0, result: { ok: false, reason: '보관대 가득' } };
  if (s0.gold < d.price) return { state: s0, result: { ok: false, reason: '골드 부족' } };
  const s = clone(s0);
  s.gold -= d.price;
  const w = addWeapon(s, type, 0, rng ? rollOptions(b, rng) : []);
  s.selectedId = w.id;
  return { state: s, result: { ok: true, weapon: w } };
}

// ---------- 공방 (조합) ----------

/** 조합할 수 없는 이유 (가능하면 null). */
export function craftBlocker(b, s, recipe) {
  if (!recipe) return '조합법 없음';
  if (recipe.makes.weapon && s.weapons.length >= b.rackSize) return '보관대 가득';
  for (const [id, n] of Object.entries(recipe.materials)) {
    if ((s.materials[id] || 0) < n) return '재료 부족';
  }
  if (s.gold < recipe.gold) return '골드 부족';
  return null;
}

/** 재료와 골드로 무기나 강화 도우미를 만듭니다. rng 를 주면 무기에 옵션이 붙을 수 있습니다. */
export function craft(b, s0, recipeId, rng) {
  const recipe = b.recipes.find((r) => r.id === recipeId);
  const reason = craftBlocker(b, s0, recipe);
  if (reason) return { state: s0, result: { ok: false, reason } };
  const s = clone(s0);
  s.gold -= recipe.gold;
  for (const [id, n] of Object.entries(recipe.materials)) s.materials[id] -= n;
  s.stats.crafted += 1;
  let weapon = null;
  if (recipe.makes.weapon) {
    weapon = addWeapon(s, recipe.makes.weapon, 0, rng ? rollOptions(b, rng) : []);
    s.selectedId = weapon.id;
  } else {
    s.items[recipe.makes.item] = (s.items[recipe.makes.item] || 0) + 1;
  }
  return { state: s, result: { ok: true, weapon, item: recipe.makes.item || null } };
}

// ---------- 사냥 ----------

/**
 * 무기로 던전(또는 무한 던전 층)을 이길 확률(%).
 * 기본 = (공격력 / 던전 힘) ^ winCurve × winScale, minChance~maxChance 사이.
 * 치명타 옵션이 있으면 그 확률만큼은 공격력 2배로 싸웁니다.
 */
export function huntChance(b, w, area, s) {
  if (!w) return 0;
  const h = b.hunt;
  const ratio = attack(b, w, s) / area.power;
  const at = (r) => Math.max(h.minChance, Math.min(h.maxChance, r ** h.winCurve * h.winScale));
  const crit = optValue(w, 'crit') / 100;
  return at(ratio) * (1 - crit) + at(ratio * 2) * crit;
}

/** 던전이 열려 있는지: 첫 던전이거나, 앞 던전을 unlock.wins 번 이겼을 때. */
export function areaOpen(b, s, areaId) {
  const i = b.hunt.areas.findIndex((a) => a.id === areaId);
  return i === 0 || (i > 0 && (s.wins[b.hunt.areas[i - 1].id] || 0) >= b.hunt.unlock.wins);
}

/** 무한 던전의 id (hunt·autoHunt 에 던전 id 대신 넣음). */
export const ENDLESS = 'endless';

/**
 * 무한 던전의 층 정보. 던전과 같은 모양이라 huntChance 에 그대로 넣을 수 있습니다.
 * 힘 = basePower × growth^(층-1) (보스 층은 × bossPower), 골드 = 힘 × goldPerPower (보스 층은 × bossReward).
 */
export function towerFloor(b, floor) {
  const t = b.tower;
  const boss = floor % t.bossEvery === 0;
  const base = t.basePower * t.growth ** (floor - 1);
  const gold = Math.round(base * t.goldPerPower * (boss ? t.bossReward : 1));
  const stars = (t.stars + Math.floor(floor / t.bossEvery)) * (boss ? t.bossReward : 1);
  const art = b.hunt.areas[Math.floor((floor - 1) / t.bossEvery) % b.hunt.areas.length].id;
  return { id: ENDLESS, floor, boss, art, name: `${floor}층`, power: base * (boss ? t.bossPower : 1),
    gold: [gold, gold], stars: [stars, stars], item: boss ? t.bossItems[(floor / t.bossEvery - 1) % t.bossItems.length] : null,
    materials: [], weapons: [] };
}

/** 오늘 남은 AUTO 사냥 시간(ms). day = 기기 날짜 글자 ('2026-12-26'). 날짜가 다르면 가득 찬 것으로 봅니다. */
export function autoLeft(b, s, day) {
  const total = b.hunt.auto.dailyMinutes * 60000;
  return s.auto?.day === day ? Math.max(0, total - s.auto.usedMs) : total;
}

/** AUTO 사냥 한 번. 남은 시간이 없으면 하지 않습니다. 무기는 골드로 받고, 사냥 간격만큼 시간을 씁니다. */
export function autoHunt(b, s0, areaId, day, rng) {
  const left = autoLeft(b, s0, day);
  if (left <= 0) return { state: s0, result: { ok: false, reason: 'AUTO 00:00' } };
  const r = hunt(b, s0, areaId, rng, { sellWeapons: true });
  if (r.result.ok) r.state.auto = { day, usedMs: b.hunt.auto.dailyMinutes * 60000 - left + b.hunt.cooldownMs };
  return r;
}

/** 마지막으로 이긴 사냥터의 id. 아직 없으면 첫 사냥터, 잠겨 있으면 열린 것 중 마지막. */
export function lastClearArea(b, s) {
  if (areaOpen(b, s, s.lastClear)) return s.lastClear;
  return (s.lastClear ? b.hunt.areas.filter((a) => areaOpen(b, s, a.id)).at(-1) : b.hunt.areas[0]).id;
}

/**
 * 사냥을 한 번 합니다. 이기면 골드와 별조각, 낮은 확률로 재료와 무기를 얻습니다. 져도 잃는 것은 없습니다.
 * result.material = { id, amount } | null
 * result.weapon = { type, level, kept: 보관대에 들어갔는지, gold: 자리가 없어 받은 골드 } | null
 * result.item = 보스 층에서 받은 도우미 id | null, result.opened = 이번 승리로 열린 던전 id | null
 * areaId 가 ENDLESS 면 무한 던전의 다음 층에 도전합니다. 층마다 처음 한 번만 깨고 바로 다음 층으로 갑니다.
 * opts.sellWeapons: 나온 무기를 보관대에 넣지 않고 바로 골드로 받습니다 (AUTO 사냥).
 * rng 를 부르는 순서: 승패 → 골드 → 별조각 → 재료 확률 → (재료 종류 → 개수) → 무기 확률 → (무기 종류 → 보너스 확률 → (보너스 단계) → 보관대에 들어가면 옵션)
 */
export function hunt(b, s0, areaId, rng, opts = {}) {
  const endless = areaId === ENDLESS;
  const area = endless ? towerFloor(b, s0.tower.best + 1) : b.hunt.areas.find((a) => a.id === areaId);
  const w = selected(s0);
  if (!area || !w) return { state: s0, result: { ok: false, reason: '무기 선택' } };
  if (!endless && !areaOpen(b, s0, areaId)) return { state: s0, result: { ok: false, reason: '🔒' } };
  const s = clone(s0);
  s.stats.hunts += 1;
  if (endless) s.stats.tower += 1;
  const chance = huntChance(b, w, area, s);
  const win = rng() * 100 < chance;
  const result = { ok: true, win, chance, area: area.id, name: area.name, gold: 0, stars: 0, material: null, weapon: null, item: null, opened: null };
  if (!win) return { state: s, result };
  s.stats.wins += 1;
  if (endless) {
    s.tower.best = area.floor;
    if (area.item) {
      s.items[area.item] = (s.items[area.item] || 0) + 1;
      result.item = area.item;
    }
  } else {
    s.lastClear = area.id;
    s.wins[area.id] = (s.wins[area.id] || 0) + 1;
    const next = b.hunt.areas[b.hunt.areas.indexOf(area) + 1];
    if (next && s.wins[area.id] === b.hunt.unlock.wins) result.opened = next.id;
  }

  const dr = b.hunt.drops;
  const more = 1 + optValue(w, 'drop') / 100;
  result.gold = Math.round(randInt(rng, area.gold) * rebirthMult(b, s).gold * (1 + optValue(w, 'gold') / 100));
  result.stars = Math.round(randInt(rng, area.stars) * (1 + optValue(w, 'star') / 100));
  s.gold += result.gold;
  s.stars += result.stars;
  s.stats.goldEarned += result.gold;

  if (endless) return { state: s, result };

  if (rng() * 100 < dr.materialChance * more && area.materials.length) {
    const id = pick(rng, area.materials);
    const amount = randInt(rng, dr.materialAmount);
    s.materials[id] = (s.materials[id] || 0) + amount;
    s.stats.drops += 1;
    result.material = { id, amount };
  }
  if (rng() * 100 < dr.weaponChance * more && area.weapons.length) {
    const type = pick(rng, area.weapons);
    const level = rng() * 100 < dr.weaponBonusChance ? 1 + Math.floor(rng() * dr.weaponBonusMax) : 0;
    s.stats.drops += 1;
    if (!opts.sellWeapons && s.weapons.length < b.rackSize) {
      addWeapon(s, type, level, rollOptions(b, rng));
      result.weapon = { type, level, kept: true, gold: 0 };
    } else {
      s.codex[type] = Math.max(s.codex[type] || 0, level);
      const gold = sellPrice(b, s, { type, level });
      s.gold += gold;
      s.stats.goldEarned += gold;
      result.weapon = { type, level, kept: false, gold };
    }
  }
  return { state: s, result };
}

// ---------- 일일 임무 ----------
// 임무는 '오늘 늘어난 기록(stats)'으로 셉니다. s.daily = { day, base: 오늘 시작할 때의 기록, claimed: [받은 임무 id] }

/** 날짜가 바뀌었으면 오늘 임무를 새로 시작한 상태를, 아니면 그대로 돌려줍니다. */
export function rollDaily(b, s, day) {
  if (s.daily?.day === day) return s;
  const base = Object.fromEntries(b.daily.missions.map((m) => [m.stat, s.stats[m.stat] || 0]));
  return { ...s, daily: { day, base, claimed: [] } };
}

/** 오늘 임무 목록: { ...임무, have, done, claimed }. 마지막은 나머지를 모두 받으면 끝나는 '모두 완료'. */
export function dailyList(b, s) {
  const claimed = s.daily?.claimed || [];
  const list = b.daily.missions.map((m) => {
    const have = Math.min(m.goal, Math.max(0, (s.stats[m.stat] || 0) - (s.daily ? s.daily.base[m.stat] || 0 : s.stats[m.stat] || 0)));
    return { ...m, have, done: have >= m.goal, claimed: claimed.includes(m.id) };
  });
  const got = list.filter((m) => m.claimed).length;
  return [...list, { ...b.daily.all, goal: list.length, have: got, done: got >= list.length, claimed: claimed.includes(b.daily.all.id) }];
}

/** 끝낸 임무의 보상(도우미·별조각)을 받습니다. */
export function claimDaily(b, s0, missionId) {
  const m = dailyList(b, s0).find((x) => x.id === missionId);
  if (!m || !m.done || m.claimed) return { state: s0, result: { ok: false, reason: '미완료' } };
  const s = clone(s0);
  s.daily.claimed.push(m.id);
  for (const [id, n] of Object.entries(m.reward)) {
    if (id === 'stars') s.stars += n; else s.items[id] = (s.items[id] || 0) + n;
  }
  return { state: s, result: { ok: true, reward: m.reward } };
}

// ---------- 환생 ----------

/** 환생할 수 있는지: 정해진 무기를 정해진 단계 이상으로 갖고 있을 때. */
export function canRebirth(b, s) {
  return s.weapons.some((w) => w.type === b.rebirth.weapon && w.level >= b.rebirth.level);
}

/**
 * 환생: 골드·별조각·무기·던전 열림은 처음으로, 공격력과 사냥 골드는 영구히 오릅니다.
 * 도감·재료·도우미·무한 던전 층·일일 임무·AUTO 시간·기록은 그대로입니다.
 */
export function rebirth(b, s0) {
  if (!canRebirth(b, s0)) return { state: s0, result: { ok: false, reason: '조건 부족' } };
  const s = clone(s0);
  const fresh = newState(b);
  Object.assign(s, { gold: fresh.gold, stars: fresh.stars, weapons: [], selectedId: null, wins: {}, rebirths: s.rebirths + 1 });
  delete s.lastClear;
  for (const t of b.start.weapons) addWeapon(s, t);
  return { state: s, result: { ok: true, rebirths: s.rebirths } };
}
