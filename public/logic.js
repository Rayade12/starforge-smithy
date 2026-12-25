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
    stats: { attempts: 0, successes: 0, destroyed: 0, bestLevel: 0, sold: 0, goldEarned: 0, hunts: 0, drops: 0, crafted: 0 },
  };
  for (const t of b.start.weapons) addWeapon(s, t);
  return s;
}

function addWeapon(s, type, level = 0) {
  const w = { id: s.nextId++, type, level, fails: 0 };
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
    if (!s.weapons.some((w) => w.id === s.selectedId)) s.selectedId = s.weapons[0]?.id ?? null;
    return s;
  } catch {
    return fresh;
  }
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

/** 공격력 = 기본 공격력 × (1 + 단계 × atkPerLevel). */
export function attack(b, w) {
  return Math.round(weaponDef(b, w.type).atk * (1 + b.atkPerLevel * w.level));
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
 * 성공 확률 = 기본 + 연속 실패 보너스(끈기) + 도감 보너스 + 행운 부적, 최대 100.
 * 실패분은 failDown/failDestroy 비율로 나누고, 보호(주문서·보호막)가 쓰이면 파괴분이 하락으로 옮겨 갑니다.
 */
export function chances(b, s, w, opts) {
  const lv = b.levels[w.level];
  if (!lv || w.level >= b.maxLevel) return null;
  const pity = Math.min(b.pity.max, w.fails * b.pity.perFail);
  const luck = luckApplies(b, s, w, opts) ? b.items.luck.bonus : 0;
  const bonus = pity + codexPoints(b, s) * b.codex.successBonusPerPoint + luck;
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

/** 상점에서 무기를 삽니다. */
export function buyWeapon(b, s0, type) {
  const d = weaponDef(b, type);
  if (!d) return { state: s0, result: { ok: false, reason: '무기 없음' } };
  if (s0.weapons.length >= b.rackSize) return { state: s0, result: { ok: false, reason: '보관대 가득' } };
  if (s0.gold < d.price) return { state: s0, result: { ok: false, reason: '골드 부족' } };
  const s = clone(s0);
  s.gold -= d.price;
  const w = addWeapon(s, type);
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

/** 재료와 골드로 무기나 강화 도우미를 만듭니다. */
export function craft(b, s0, recipeId) {
  const recipe = b.recipes.find((r) => r.id === recipeId);
  const reason = craftBlocker(b, s0, recipe);
  if (reason) return { state: s0, result: { ok: false, reason } };
  const s = clone(s0);
  s.gold -= recipe.gold;
  for (const [id, n] of Object.entries(recipe.materials)) s.materials[id] -= n;
  s.stats.crafted += 1;
  let weapon = null;
  if (recipe.makes.weapon) {
    weapon = addWeapon(s, recipe.makes.weapon);
    s.selectedId = weapon.id;
  } else {
    s.items[recipe.makes.item] = (s.items[recipe.makes.item] || 0) + 1;
  }
  return { state: s, result: { ok: true, weapon, item: recipe.makes.item || null } };
}

// ---------- 사냥 ----------

/** 선택한 무기로 지역을 사냥할 때 이길 확률(%). */
export function huntChance(b, w, area) {
  if (!w) return 0;
  const h = b.hunt;
  return Math.max(h.minChance, Math.min(h.maxChance, (attack(b, w) / area.power) * h.winScale));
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

/** 마지막으로 이긴 사냥터의 id. 아직 없으면 첫 사냥터. */
export function lastClearArea(b, s) {
  return (b.hunt.areas.find((a) => a.id === s.lastClear) || b.hunt.areas[0]).id;
}

/**
 * 사냥을 한 번 합니다. 이기면 골드와 별조각, 낮은 확률로 재료와 무기를 얻습니다. 져도 잃는 것은 없습니다.
 * result.material = { id, amount } | null
 * result.weapon = { type, level, kept: 보관대에 들어갔는지, gold: 자리가 없어 받은 골드 } | null
 * opts.sellWeapons: 나온 무기를 보관대에 넣지 않고 바로 골드로 받습니다 (AUTO 사냥).
 * rng 를 부르는 순서: 승패 → 골드 → 별조각 → 재료 확률 → (재료 종류 → 개수) → 무기 확률 → (무기 종류 → 보너스 확률 → (보너스 단계))
 */
export function hunt(b, s0, areaId, rng, opts = {}) {
  const area = b.hunt.areas.find((a) => a.id === areaId);
  const w = selected(s0);
  if (!area || !w) return { state: s0, result: { ok: false, reason: '무기 선택' } };
  const s = clone(s0);
  s.stats.hunts += 1;
  const chance = huntChance(b, w, area);
  const win = rng() * 100 < chance;
  const result = { ok: true, win, chance, area: area.id, gold: 0, stars: 0, material: null, weapon: null };
  if (!win) return { state: s, result };
  s.lastClear = area.id;

  const dr = b.hunt.drops;
  result.gold = randInt(rng, area.gold);
  result.stars = randInt(rng, area.stars);
  s.gold += result.gold;
  s.stars += result.stars;
  s.stats.goldEarned += result.gold;

  if (rng() * 100 < dr.materialChance && area.materials.length) {
    const id = pick(rng, area.materials);
    const amount = randInt(rng, dr.materialAmount);
    s.materials[id] = (s.materials[id] || 0) + amount;
    s.stats.drops += 1;
    result.material = { id, amount };
  }
  if (rng() * 100 < dr.weaponChance && area.weapons.length) {
    const type = pick(rng, area.weapons);
    const level = rng() * 100 < dr.weaponBonusChance ? 1 + Math.floor(rng() * dr.weaponBonusMax) : 0;
    s.stats.drops += 1;
    if (!opts.sellWeapons && s.weapons.length < b.rackSize) {
      addWeapon(s, type, level);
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
