// 별빛 대장간 규칙 테스트: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../public/logic.js';

const B = JSON.parse(readFileSync(new URL('../public/data/balance.json', import.meta.url), 'utf8'));
const fixed = (v) => () => v; // rng 를 고정값으로
const withWeapon = (level, extra = {}) => {
  const s = L.newState(B);
  s.weapons[0].level = level;
  Object.assign(s, { gold: 1e9, stars: 1e6 }, extra);
  return s;
};

test('수치표: 단계 수와 확률 범위가 맞다', () => {
  assert.equal(B.levels.length, B.maxLevel);
  for (const lv of B.levels) {
    assert.ok(lv.success > 0 && lv.success <= 100);
    assert.ok(lv.failDown + lv.failDestroy <= 100);
  }
  assert.ok(B.weapons.some((w) => w.id === B.starterWeapon));
});

test('확률의 합은 언제나 100', () => {
  for (let lv = 0; lv < B.maxLevel; lv++) {
    for (const protect of [false, true]) {
      const s = withWeapon(lv, {});
      const c = L.chances(B, s, s.weapons[0], protect);
      assert.ok(Math.abs(c.success + c.keep + c.down + c.destroy - 100) < 1e-9, `+${lv}`);
    }
  }
});

test('성공하면 단계가 오르고 비용이 빠진다', () => {
  const s = withWeapon(3);
  const cost = L.enchantCost(B, s, s.weapons[0]);
  const { state, result } = L.enchant(B, s, s.weapons[0].id, false, fixed(0));
  assert.equal(result.outcome, 'success');
  assert.equal(state.weapons[0].level, 4);
  assert.equal(state.gold, s.gold - cost.gold);
  assert.equal(state.stars, s.stars - cost.stars);
  assert.equal(state.codex[s.weapons[0].type], 4);
  assert.equal(s.weapons[0].level, 3, '원본 상태는 그대로');
});

test('+15 실패: 보호막 없으면 파괴되고 별조각을 돌려받는다', () => {
  const s = withWeapon(15);
  const c = L.chances(B, s, s.weapons[0], false);
  const roll = (c.success + c.destroy / 2) / 100; // 파괴 구간 한가운데
  const { state, result } = L.enchant(B, s, s.weapons[0].id, false, fixed(roll));
  assert.equal(result.outcome, 'destroy');
  assert.equal(result.refund, 15 * B.destroyRefundStarsPerLevel);
  assert.equal(state.stats.destroyed, 1);
  assert.equal(state.weapons.length, 0, '골드가 많으면 기본 무기를 주지 않는다');
});

test('보호막: 파괴가 하락으로 바뀌고 무기 값 비례 비용을 더 낸다', () => {
  const s = withWeapon(15);
  const w = s.weapons[0];
  const c = L.chances(B, s, w, true);
  assert.equal(c.destroy, 0);
  const cost = L.enchantCost(B, s, w, true);
  assert.equal(cost.shield, Math.round(L.weaponDef(B, w.type).price * B.shield.costRatio));
  const roll = (c.success + 0.01) / 100;
  const { state, result } = L.enchant(B, s, w.id, true, fixed(roll));
  assert.equal(result.outcome, 'down');
  assert.equal(result.shieldUsed, true);
  assert.equal(state.gold, s.gold - cost.base - cost.shield);
  assert.equal(state.weapons[0].level, 14);
});

test('보호막은 파괴가 없는 단계에서는 비용이 들지 않는다', () => {
  const s = withWeapon(6);
  const cost = L.enchantCost(B, s, s.weapons[0], true);
  assert.equal(cost.shield, 0);
  const { result } = L.enchant(B, s, s.weapons[0].id, true, fixed(0.999));
  assert.equal(result.shieldUsed, false);
});

test('끈기: 연속 실패마다 성공 확률이 오르고, 상한이 있다', () => {
  const s = withWeapon(12);
  const base = L.chances(B, s, s.weapons[0], false).success;
  s.weapons[0].fails = 3;
  assert.equal(L.chances(B, s, s.weapons[0], false).success, base + 3 * B.pity.perFail);
  s.weapons[0].fails = 999;
  assert.equal(L.chances(B, s, s.weapons[0], false).success, base + B.pity.max);
});

test('돈이 모자라면 강화되지 않는다', () => {
  const s = withWeapon(0, { gold: 0 });
  const { state, result } = L.enchant(B, s, s.weapons[0].id, false, fixed(0));
  assert.equal(result.ok, false);
  assert.equal(state, s);
});

test('최고 단계에서는 강화할 수 없다', () => {
  const s = withWeapon(B.maxLevel);
  assert.equal(L.enchantCost(B, s, s.weapons[0]), null);
  assert.equal(L.enchant(B, s, s.weapons[0].id, false, fixed(0)).result.ok, false);
});

test('판매가는 단계마다 sellGrowth 배, 도감 점수만큼 오른다', () => {
  const s = withWeapon(0);
  const w = s.weapons[0];
  const p0 = L.sellPrice(B, s, w);
  w.level = 2;
  assert.equal(L.sellPrice(B, s, w), Math.round(L.weaponDef(B, w.type).sellBase * B.sellGrowth ** 2));
  s.codex[w.type] = 10; // 2점
  assert.equal(L.codexPoints(B, s), 2);
  assert.ok(L.sellPrice(B, s, w) > p0);
});

test('마지막 무기를 팔고 돈이 없으면 기본 무기를 준다', () => {
  // 나뭇가지 단검(+0) 판매가 15 < 가장 싼 무기 30 → 기본 무기를 받는다
  const broke = withWeapon(0, { gold: 0 });
  const r1 = L.sell(B, broke, broke.weapons[0].id);
  assert.equal(r1.result.starter, true);
  assert.equal(r1.state.weapons[0].type, B.starterWeapon);
  // 판 뒤에 살 돈이 있으면 주지 않는다
  const rich = withWeapon(0, { gold: 100 });
  const r2 = L.sell(B, rich, rich.weapons[0].id);
  assert.equal(r2.result.starter, false);
  assert.equal(r2.state.weapons.length, 0);
});

test('상점: 보관대가 가득 차면 살 수 없다', () => {
  let s = withWeapon(0);
  for (let i = 1; i < B.rackSize; i++) s = L.buyWeapon(B, s, 'twig').state;
  assert.equal(s.weapons.length, B.rackSize);
  assert.equal(L.buyWeapon(B, s, 'twig').result.ok, false);
});

test('사냥: 이기면 보상, 지면 아무것도 잃지 않는다', () => {
  const s = withWeapon(0, { gold: 0, stars: 0 });
  const win = L.hunt(B, s, 'meadow', fixed(0));
  assert.equal(win.result.win, true);
  assert.equal(win.state.gold, B.hunt.areas[0].gold[0]);
  const lose = L.hunt(B, s, 'tower', fixed(0.99));
  assert.equal(lose.result.win, false);
  assert.equal(lose.state.gold, 0);
  assert.equal(lose.state.weapons.length, 1);
});

test('저장 불러오기: 깨진 값이면 새 게임, 정상 값은 그대로', () => {
  assert.deepEqual(L.loadState(B, '{broken'), L.newState(B));
  const s = withWeapon(7);
  const back = L.loadState(B, JSON.stringify(s));
  assert.equal(back.weapons[0].level, 7);
  assert.equal(back.gold, s.gold);
});

// ---------- 사냥 드랍 · 공방 · 강화 도우미 ----------
const seq = (...vals) => { let i = 0; return () => vals[Math.min(i++, vals.length - 1)]; };

test('사냥에서 이기면 낮은 확률로 재료를 얻는다', () => {
  const s = withWeapon(0, { gold: 0, stars: 0 });
  // 승패 0(승) → 골드 0 → 별 0 → 재료 확률 0(통과) → 종류 0 → 개수 0 → 무기 확률 0.99(실패)
  const { state, result } = L.hunt(B, s, 'meadow', seq(0, 0, 0, 0, 0, 0, 0.99));
  assert.deepEqual(result.material, { id: 'scrap', amount: B.hunt.drops.materialAmount[0] });
  assert.equal(state.materials.scrap, B.hunt.drops.materialAmount[0]);
  assert.equal(result.weapon, null);
});

test('사냥에서 재료 확률을 넘기면 재료가 나오지 않는다', () => {
  const s = withWeapon(0);
  const { result } = L.hunt(B, s, 'meadow', seq(0, 0, 0, 0.99, 0.99));
  assert.equal(result.material, null);
  assert.equal(result.weapon, null);
});

test('사냥에서 무기가 나오면 보관대에 들어가고 도감에 등록된다', () => {
  const s = withWeapon(0);
  // 승 → 골드 → 별 → 재료 실패 → 무기 통과 → 종류(두 번째: iron) → 보너스 통과 → 보너스 단계 최대
  const { state, result } = L.hunt(B, s, 'meadow', seq(0, 0, 0, 0.99, 0, 0.99, 0, 0.99));
  assert.deepEqual(result.weapon, { type: 'iron', level: B.hunt.drops.weaponBonusMax, kept: true, gold: 0 });
  assert.equal(state.weapons.length, 2);
  assert.equal(state.codex.iron, B.hunt.drops.weaponBonusMax);
  assert.equal(state.selectedId, s.selectedId, '쓰던 무기는 모루에 그대로');
});

test('보관대가 가득 차면 나온 무기는 판매가만큼 골드로 받는다', () => {
  let s = withWeapon(0);
  for (let i = 1; i < B.rackSize; i++) s = L.buyWeapon(B, s, 'twig').state;
  s.selectedId = s.weapons[0].id;
  const before = s.gold;
  const { state, result } = L.hunt(B, s, 'meadow', seq(0, 0, 0, 0.99, 0, 0, 0.99));
  assert.equal(result.weapon.kept, false);
  assert.equal(result.weapon.gold, L.sellPrice(B, s, { type: 'twig', level: 0 }));
  assert.equal(state.weapons.length, B.rackSize);
  assert.equal(state.gold, before + B.hunt.areas[0].gold[0] + result.weapon.gold);
});

test('공방: 재료와 골드로 무기를 만든다', () => {
  const s = withWeapon(0, { gold: 1000, materials: { scrap: 7 } });
  const r = B.recipes.find((x) => x.id === 'r-iron');
  const { state, result } = L.craft(B, s, 'r-iron');
  assert.equal(result.ok, true);
  assert.equal(state.weapons.at(-1).type, 'iron');
  assert.equal(state.selectedId, state.weapons.at(-1).id);
  assert.equal(state.materials.scrap, 7 - r.materials.scrap);
  assert.equal(state.gold, 1000 - r.gold);
});

test('공방: 재료가 모자라면 만들 수 없다', () => {
  const s = withWeapon(0, { materials: { scrap: 1 } });
  const { state, result } = L.craft(B, s, 'r-iron');
  assert.equal(result.ok, false);
  assert.equal(result.reason, '재료 부족');
  assert.equal(state, s);
});

test('공방: 강화 도우미를 만들면 개수가 는다', () => {
  const s = withWeapon(0, { materials: { scrap: 4, moondust: 2 } });
  const { state } = L.craft(B, s, 'r-luck');
  assert.equal(state.items.luck, 1);
  assert.equal(state.materials.scrap, 0);
});

test('행운 부적: 성공 확률 +bonus, 시도마다 1개 소모', () => {
  const s = withWeapon(3, { items: { luck: 2, ward: 0 } });
  const w = s.weapons[0];
  const base = L.chances(B, s, w, {}).success;
  assert.equal(L.chances(B, s, w, { luck: true }).success, Math.min(100, base + B.items.luck.bonus));
  const { state, result } = L.enchant(B, s, w.id, { luck: true }, fixed(0.999));
  assert.equal(result.luckUsed, true);
  assert.equal(state.items.luck, 1);
});

test('보호 주문서: 골드 없이 파괴를 막고 보호막보다 먼저 쓰인다', () => {
  const s = withWeapon(15, { items: { luck: 0, ward: 1 } });
  const w = s.weapons[0];
  const opts = { ward: true, protect: true };
  const cost = L.enchantCost(B, s, w, opts);
  assert.equal(cost.shield, 0, '주문서가 있으면 보호막 골드를 내지 않는다');
  const c = L.chances(B, s, w, opts);
  assert.equal(c.destroy, 0);
  const { state, result } = L.enchant(B, s, w.id, opts, fixed((c.success + 0.01) / 100));
  assert.equal(result.outcome, 'down');
  assert.equal(result.wardUsed, true);
  assert.equal(state.items.ward, 0);
  assert.equal(state.gold, s.gold - cost.base);
});

test('보호 주문서는 파괴가 없는 단계에서는 소모되지 않는다', () => {
  const s = withWeapon(4, { items: { luck: 0, ward: 1 } });
  const { state } = L.enchant(B, s, s.weapons[0].id, { ward: true }, fixed(0.999));
  assert.equal(state.items.ward, 1);
});

test('예전 저장(재료·도우미 칸 없음)도 불러온다', () => {
  const old = { ...withWeapon(10), shields: 3 };
  delete old.materials;
  delete old.items;
  const s = L.loadState(B, JSON.stringify(old));
  assert.deepEqual(s.materials, {});
  assert.deepEqual(s.items, { luck: 0, ward: 0 });
  assert.equal('shields' in s, false);
  assert.equal(s.weapons[0].level, 10);
});

test('수치표: 사냥터의 재료·무기와 조합법이 모두 정의돼 있다', () => {
  for (const a of B.hunt.areas) {
    for (const m of a.materials) assert.ok(L.materialDef(B, m), m);
    for (const t of a.weapons) assert.ok(L.weaponDef(B, t), t);
  }
  for (const r of B.recipes) {
    for (const m of Object.keys(r.materials)) assert.ok(L.materialDef(B, m), m);
    assert.ok(r.makes.weapon ? L.weaponDef(B, r.makes.weapon) : B.items[r.makes.item], r.id);
  }
});

test('마지막으로 이긴 사냥터를 기억하고, 지면 바뀌지 않는다', () => {
  const s = L.newState(B);
  assert.equal(L.lastClearArea(B, s), B.hunt.areas[0].id);
  const win = L.hunt(B, s, 'fog', () => 0).state;
  assert.equal(L.lastClearArea(B, win), 'fog');
  const lose = L.hunt(B, win, 'tower', () => 0.99).state;
  assert.equal(L.lastClearArea(B, L.loadState(B, JSON.stringify(lose))), 'fog');
});

test('AUTO 사냥: 하루 한도만큼만 하고, 다음 날 다시 찬다', () => {
  const total = B.hunt.auto.dailyMinutes * 60000;
  let s = L.newState(B);
  assert.equal(L.autoLeft(B, s, 'd1'), total);
  s = L.autoHunt(B, s, 'meadow', 'd1', () => 0.99).state;
  assert.equal(L.autoLeft(B, s, 'd1'), total - B.hunt.cooldownMs);
  let n = 1;
  for (;;) {
    const r = L.autoHunt(B, s, 'meadow', 'd1', () => 0.99);
    if (!r.result.ok) break;
    s = r.state;
    n++;
  }
  assert.equal(n, Math.ceil(total / B.hunt.cooldownMs));
  assert.equal(L.autoLeft(B, L.loadState(B, JSON.stringify(s)), 'd1'), 0);
  assert.equal(L.autoLeft(B, s, 'd2'), total);
});

test('AUTO 사냥에서 나온 무기는 보관대가 비어 있어도 골드로 받는다', () => {
  const s = L.newState(B);
  const { state, result } = L.autoHunt(B, s, 'meadow', 'd1', () => 0);
  assert.equal(result.weapon.kept, false);
  assert.equal(state.weapons.length, s.weapons.length);
  assert.equal(state.gold, s.gold + result.gold + result.weapon.gold);
});

test('판매 잠금: 잠긴 무기는 안 팔리고, 저장과 강화 뒤에도 잠금이 남고, 풀면 팔린다', () => {
  const s = L.newState(B);
  s.gold = 1e6; s.stars = 1e3;
  const id = s.weapons[0].id;
  let locked = L.loadState(B, JSON.stringify(L.toggleLock(s, id)));
  assert.equal(L.sell(B, locked, id).result.ok, false);
  locked = L.enchant(B, locked, id, {}, () => 0).state;
  assert.equal(L.sell(B, locked, id).result.ok, false);
  assert.equal(locked.weapons.length, 1);
  assert.equal(L.sell(B, L.toggleLock(locked, id), id).result.ok, true);
});
