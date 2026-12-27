#!/usr/bin/env node
/**
 * NutriSnap 軽量自動テストスクリプト（外部依存なし・Node.js 標準モジュールのみ）
 * 実行: node tests/run-tests.js
 */
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT_DIR = path.resolve(__dirname, '..');

function createMockLocalStorage() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    }
  };
}

function loadNutriSnapSandbox() {
  const localStorage = createMockLocalStorage();
  const sandbox = {
    console,
    Date,
    Math,
    JSON,
    Set,
    Map,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout,
    clearTimeout,
    localStorage,
    window: null
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  const files = [
    'js/foodDb.js',
    'js/exerciseDb.js',
    'js/nutrition.js',
    'js/storage.js',
    'js/productSearch.js',
    'js/aiService.js',
    'js/customMenus.js'
  ];

  for (const rel of files) {
    const abs = path.join(ROOT_DIR, rel);
    const code = fs.readFileSync(abs, 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }

  return { NS: ctx.window.NutriSnap, localStorage };
}

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ✅ ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  ❌ ${name}`);
    console.error(`     ${err.message}`);
  }
}

console.log('🧪 NutriSnap 自動テスト実行中...\n');

// =========================================================
// 1. foodDb.js 整合性・ルール検証
// =========================================================
console.log('[1] foodDb.js 検証');
const { NS } = loadNutriSnapSandbox();

test('FOOD_DB が 850品以上収録されており、ID重複が0件であること', () => {
  assert.ok(Array.isArray(NS.FOOD_DB), 'FOOD_DB is array');
  assert.ok(NS.FOOD_DB.length >= 850, `Expected >=850 items, got ${NS.FOOD_DB.length}`);

  const seen = new Set();
  const dups = [];
  for (const item of NS.FOOD_DB) {
    if (seen.has(item.id)) dups.push(item.id);
    seen.add(item.id);
  }
  assert.deepEqual(dups, [], `Duplicate food IDs found: ${dups.join(', ')}`);
});

test('FOOD_DB 全品目の必須フィールドと数値妥当性チェック', () => {
  for (const item of NS.FOOD_DB) {
    assert.ok(item.id && typeof item.id === 'string', `Invalid id: ${JSON.stringify(item)}`);
    assert.ok(item.name && typeof item.name === 'string', `Invalid name for ${item.id}`);
    assert.ok(item.category && typeof item.category === 'string', `Invalid category for ${item.id}`);
    assert.ok(item.unit && typeof item.unit === 'string', `Invalid unit for ${item.id}`);
    for (const field of ['kcal', 'p', 'f', 'c']) {
      assert.ok(
        typeof item[field] === 'number' && Number.isFinite(item[field]) && item[field] >= 0,
        `Invalid ${field}=${item[field]} for ${item.id}`
      );
    }
    if (item.fiber !== undefined) {
      assert.ok(
        typeof item.fiber === 'number' && Number.isFinite(item.fiber) && item.fiber >= 0,
        `Invalid fiber=${item.fiber} for ${item.id}`
      );
    }
  }
});

test('ブランド分離ルール（トップバリュとセブンが混在していないこと）', () => {
  for (const item of NS.FOOD_DB) {
    if (item.name.includes('トップバリュ')) {
      assert.notEqual(item.brand, 'セブン', `トップバリュ品 ${item.id} のブランドがセブンになっています`);
    }
    if (item.brand === 'トップバリュ') {
      assert.ok(!/セブン|7プレミアム/.test(item.name), `トップバリュ品 ${item.id} の名前にセブンが含まれています`);
    }
  }
});

test('食品名に操作説明文が混入していないこと', () => {
  const forbidden = /1袋は2倍|具材を自由に選ぶ|タップで追加/;
  for (const item of NS.FOOD_DB) {
    assert.ok(!forbidden.test(item.name), `食品名に操作説明が含まれています: ${item.id} -> ${item.name}`);
  }
});

test('RECOMMENDATIONS のID重複が0件で必須項目が揃っていること', () => {
  assert.ok(Array.isArray(NS.RECOMMENDATIONS) && NS.RECOMMENDATIONS.length >= 20);
  const ids = new Set();
  for (const rec of NS.RECOMMENDATIONS) {
    assert.ok(!ids.has(rec.id), `Duplicate recommendation id: ${rec.id}`);
    ids.add(rec.id);
    assert.ok(rec.name && rec.tag && Number.isFinite(rec.kcal) && rec.kcal > 0);
  }
});

// =========================================================
// 2. exerciseDb.js 検証
// =========================================================
console.log('\n[2] exerciseDb.js 検証');

test('EXERCISE_DB が 60種目以上あり、ID重複が0件であること', () => {
  assert.ok(Array.isArray(NS.EXERCISE_DB) && NS.EXERCISE_DB.length >= 60);
  const seen = new Set();
  for (const ex of NS.EXERCISE_DB) {
    assert.ok(!seen.has(ex.id), `Duplicate exercise id: ${ex.id}`);
    seen.add(ex.id);
    assert.ok(ex.mets > 0 && ex.name && ex.category);
  }
});

test('METs消費カロリーと歩数換算が妥当に計算されること', () => {
  const burned = NS.Exercise.calculateBurnedKcal(4.3, 60, 30);
  assert.ok(burned >= 120 && burned <= 160, `Unexpected burned kcal: ${burned}`);

  const stepsRes = NS.Exercise.calculateStepsBurn(8000, 60, 170);
  assert.ok(stepsRes.distanceKm > 4 && stepsRes.distanceKm < 8);
  assert.ok(stepsRes.minutes > 50 && stepsRes.minutes < 110);
  assert.ok(stepsRes.kcal > 150 && stepsRes.kcal < 400);
});

// =========================================================
// 3. nutrition.js 計算検証
// =========================================================
console.log('\n[3] nutrition.js 計算検証');

test('Mifflin-St Jeor 目標計算（性別・目的・1200kcal下限）', () => {
  const maleMaintain = NS.Nutrition.calculateRecommendedTargets({
    gender: 'male', age: 30, height: 175, weight: 70, activity: 'moderate', goal: 'maintain'
  });
  const maleLose = NS.Nutrition.calculateRecommendedTargets({
    gender: 'male', age: 30, height: 175, weight: 70, activity: 'moderate', goal: 'lose'
  });
  const maleGain = NS.Nutrition.calculateRecommendedTargets({
    gender: 'male', age: 30, height: 175, weight: 70, activity: 'moderate', goal: 'gain'
  });
  assert.ok(maleLose.kcal < maleMaintain.kcal && maleMaintain.kcal < maleGain.kcal);
  assert.equal(maleMaintain.fiber, 21);

  const tinyFemale = NS.Nutrition.calculateRecommendedTargets({
    gender: 'female', age: 60, height: 145, weight: 38, activity: 'sedentary', goal: 'lose'
  });
  assert.ok(tinyFemale.kcal >= 1200, 'Minimum floor 1200kcal enforced');
  assert.equal(tinyFemale.fiber, 18);
});

test('summarizeDay の摂取・運動消費・実質カロリーと残量計算', () => {
  const targets = { kcal: 2000, p: 100, f: 60, c: 250, fiber: 20 };
  const meals = [
    { kcal: 500, p: 25, f: 15, c: 65, fiber: 4 },
    { kcal: 700, p: 30, f: 20, c: 95, fiber: 5 }
  ];
  const exercises = [{ kcal: 200, minutes: 30 }];

  const summary = NS.Nutrition.summarizeDay(meals, targets, exercises);
  assert.equal(summary.consumed.kcal, 1200);
  assert.equal(summary.burned.kcal, 200);
  assert.equal(summary.netKcal, 1000);
  assert.equal(summary.remaining.kcal, 1000);
  assert.equal(summary.remaining.mealOnlyKcal, 800);
  assert.equal(summary.remaining.p, 45);
  assert.equal(summary.isOver, false);

  const overSummary = NS.Nutrition.summarizeDay([{ kcal: 2300, p: 80, f: 90, c: 280, fiber: 10 }], targets, []);
  assert.equal(overSummary.isOver, true);
  assert.equal(overSummary.remaining.kcal, -300);
});

test('getRemainingAllowanceGuide の5段階レベル判定', () => {
  const targets = { kcal: 2000, p: 100, f: 60, c: 250, fiber: 20 };
  const mk = (kcal) => NS.Nutrition.getRemainingAllowanceGuide(NS.Nutrition.summarizeDay([{ kcal, p: 30, f: 20, c: 80, fiber: 5 }], targets, []));

  assert.equal(mk(800).level, 'plenty');
  assert.equal(mk(1300).level, 'moderate');
  assert.equal(mk(1650).level, 'light');
  assert.equal(mk(1900).level, 'done');
  assert.equal(mk(2200).level, 'over');
});

test('getNextMealRecommendations の1食予算とカテゴリフィルタ', () => {
  const targets = { kcal: 2000, p: 100, f: 60, c: 250, fiber: 20 };
  const summary = NS.Nutrition.summarizeDay([{ mealType: 'breakfast', name: 'トースト', kcal: 400, p: 12, f: 10, c: 60, fiber: 2 }], targets, []);
  const rec = NS.Nutrition.getNextMealRecommendations(summary, { slotOverride: 'lunch', tag: 'コンビニ', limit: 3 });

  assert.equal(rec.nextSlot, 'lunch');
  assert.ok(rec.idealKcal > 0 && rec.idealKcal <= 680);
  assert.ok(rec.items.length > 0 && rec.items.length <= 3);
  assert.ok(rec.items.every((it) => it.tag === 'コンビニ'));
});

test('getSplitMealRecommendations の昼・夕配分と重複なし選出', () => {
  const targets = { kcal: 2000, p: 100, f: 60, c: 250, fiber: 20 };
  const summary = NS.Nutrition.summarizeDay([{ mealType: 'breakfast', name: '朝食', kcal: 400, p: 20, f: 10, c: 55, fiber: 4 }], targets, []);
  const split = NS.Nutrition.getSplitMealRecommendations(summary, { lunchRatio: 0.45, limitPerSlot: 2 });

  assert.equal(split.lunchBudgetKcal + split.dinnerBudgetKcal, summary.remaining.kcal);
  assert.equal(split.lunchBudgetKcal, Math.round(1600 * 0.45));
  assert.equal(split.lunchItems.length, 2);
  assert.equal(split.dinnerItems.length, 2);

  const lunchIds = new Set(split.lunchItems.map((i) => i.id));
  for (const d of split.dinnerItems) {
    assert.ok(!lunchIds.has(d.id), `昼と夕のおすすめが重複しています: ${d.id}`);
  }
  assert.ok(split.combo && split.combo.kcal === split.lunchItems[0].kcal + split.dinnerItems[0].kcal);
});

test('analyzeDayAndAdvise の状態判定（ラーメン塩分注意・記録待ち）', () => {
  const targets = { kcal: 1900, p: 95, f: 55, c: 240, fiber: 18 };
  const emptySummary = NS.Nutrition.summarizeDay([], targets, []);
  const emptyAdvice = NS.Nutrition.analyzeDayAndAdvise(emptySummary, [], []);
  assert.ok(emptyAdvice.tags.some((t) => t.text.includes('記録待ち')));

  const ramenMeals = [{ mealType: 'lunch', name: '豚骨ラーメン', kcal: 850, p: 32, f: 48, c: 78, fiber: 2 }];
  const ramenSummary = NS.Nutrition.summarizeDay(ramenMeals, targets, []);
  const ramenAdvice = NS.Nutrition.analyzeDayAndAdvise(ramenSummary, ramenMeals, []);
  assert.ok(ramenAdvice.tags.some((t) => t.text.includes('塩分')));
});

test('evaluateDailyMeals: 2食以下は未解放、3食記録でスコア・ランク・総評が出ること', () => {
  const targets = { kcal: 1900, p: 95, f: 55, c: 240, fiber: 18 };
  const twoMeals = [
    { mealType: 'breakfast', name: 'オートミール鮭茶漬け', kcal: 420, p: 28, f: 12, c: 50, fiber: 5 },
    { mealType: 'lunch', name: '焼き魚定食', kcal: 620, p: 34, f: 18, c: 80, fiber: 6 }
  ];
  const sum2 = NS.Nutrition.summarizeDay(twoMeals, targets, []);
  const eval2 = NS.Nutrition.evaluateDailyMeals(sum2, twoMeals, []);
  assert.equal(eval2.unlocked, false);
  assert.equal(eval2.remainingMealsToUnlock, 1);

  const twoWithSnack = [
    ...twoMeals,
    { mealType: 'snack', name: 'プロテイン', kcal: 150, p: 20, f: 2, c: 12, fiber: 1 }
  ];
  const sumSnack = NS.Nutrition.summarizeDay(twoWithSnack, targets, []);
  assert.equal(NS.Nutrition.evaluateDailyMeals(sumSnack, twoWithSnack, []).unlocked, false, '夕食前の間食ではまだ1日評価を出さない');

  const balancedThree = [
    ...twoMeals,
    { mealType: 'dinner', name: '具だくさん野菜と鶏団子の和風鍋＋ごはん', kcal: 820, p: 36, f: 22, c: 105, fiber: 8 }
  ];
  const sum3 = NS.Nutrition.summarizeDay(balancedThree, targets, [{ kcal: 120, minutes: 20 }]);
  const eval3 = NS.Nutrition.evaluateDailyMeals(sum3, balancedThree, [{ kcal: 120, minutes: 20 }]);
  assert.equal(eval3.unlocked, true);
  assert.equal(eval3.hasThreeMainSlots, true);
  assert.ok(eval3.score >= 85 && eval3.score <= 100, `Expected high score, got ${eval3.score}`);
  assert.ok(['S', 'A'].includes(eval3.rank), `Expected S or A rank, got ${eval3.rank}`);
  assert.equal(eval3.breakdown.length, 5);
  assert.ok(eval3.goodPoints.length > 0);

  const heavyThree = [
    { mealType: 'lunch', name: '二郎系ラーメン', kcal: 1350, p: 42, f: 68, c: 145, fiber: 3 },
    { mealType: 'snack', name: 'ポテトチップス', kcal: 500, p: 4, f: 32, c: 50, fiber: 2 },
    { mealType: 'dinner', name: 'カツカレー', kcal: 1100, p: 30, f: 45, c: 140, fiber: 3 }
  ];
  const sumHeavy = NS.Nutrition.summarizeDay(heavyThree, targets, []);
  const evalHeavy = NS.Nutrition.evaluateDailyMeals(sumHeavy, heavyThree, []);
  assert.equal(evalHeavy.unlocked, true);
  assert.ok(evalHeavy.score < 65, `Expected lower score for heavy day, got ${evalHeavy.score}`);
  assert.ok(evalHeavy.improvePoints.length > 0);
});

// =========================================================
// 4. aiService.js 自然文パーサー & APIキー種別判別
// =========================================================
console.log('\n[4] aiService.js 検証');

test('parseTextLocally: 複数品目＋数量・倍率の合計計算', () => {
  const res = NS.AIService.parseTextLocally('鮭おにぎり2個と味噌汁');
  assert.equal(res.mode, 'local-db');
  assert.equal(res.items.length, 2);
  assert.ok(res.items[0].name.includes('×2'), `Expected ×2 in ${res.items[0].name}`);
  assert.equal(res.kcal, res.items[0].kcal + res.items[1].kcal);

  const half = NS.AIService.parseTextLocally('サラダチキン半分');
  assert.equal(half.mode, 'local-db');
  assert.ok(half.items[0].name.includes('×0.5'));
});

test('parseTextLocally: smartSplitTo が「とんこつ」「トマト」「ポテト」「おにぎり」「にんにく」「うに軍艦」を誤分割しないこと', () => {
  for (const word of ['とんこつラーメン', 'トマト', 'ポテトチップス', '鮭おにぎり', 'うに軍艦', 'おろしにんにく']) {
    const hit = NS.AIService.parseTextLocally(word);
    assert.equal(hit.mode, 'local-db', `${word} should match local-db`);
    assert.equal(hit.items.length, 1, `${word} should not split, got ${hit.items.map((i) => i.name).join(' / ')}`);
  }
});

test('parseTextLocally: 生卵・定番トッピングの単品認識と「〜に〜」分割合算', () => {
  const rawEgg = NS.AIService.parseTextLocally('生卵');
  assert.equal(rawEgg.mode, 'local-db');
  assert.equal(rawEgg.items.length, 1);
  assert.ok(rawEgg.items[0].name.includes('生卵'), `Expected 生卵, got ${rawEgg.items[0].name}`);
  assert.equal(rawEgg.kcal, 76);

  const gyudonEgg = NS.AIService.parseTextLocally('牛丼に生卵');
  assert.equal(gyudonEgg.mode, 'local-db');
  assert.equal(gyudonEgg.items.length, 2, `Expected 2 items for 牛丼に生卵, got ${gyudonEgg.items.map((i) => i.name).join(' / ')}`);
  assert.ok(gyudonEgg.items.some((i) => i.name.includes('牛丼')));
  assert.ok(gyudonEgg.items.some((i) => i.name.includes('生卵')));

  const udonTop = NS.AIService.parseTextLocally('かけうどんに温玉と刻みねぎ');
  assert.equal(udonTop.mode, 'local-db');
  assert.equal(udonTop.items.length, 3, `Expected 3 items, got ${udonTop.items.map((i) => i.name).join(' / ')}`);
  assert.ok(udonTop.items.some((i) => i.name.includes('温泉卵')));
  assert.ok(udonTop.items.some((i) => i.name.includes('刻みねぎ')));

  assert.ok(NS.FOOD_DB.filter((f) => f.brand === 'トッピング').length >= 25, 'Expected >=25 topping items');
});

test('parseTextLocally: パウダー類（難消化性デキストリン・イヌリン・おからパウダー等）の収録と合算', () => {
  const dex = NS.AIService.parseTextLocally('難消化性デキストリン');
  assert.equal(dex.mode, 'local-db');
  assert.ok(dex.items[0].name.includes('難消化性デキストリン'), `Expected 難消化性デキストリン, got ${dex.items[0].name}`);
  assert.ok(dex.fiber >= 4, `Expected fiber >= 4g, got ${dex.fiber}`);

  const combo = NS.AIService.parseTextLocally('味噌汁に難消化性デキストリン');
  assert.equal(combo.mode, 'local-db');
  assert.equal(combo.items.length, 2, `Expected 2 items, got ${combo.items.map((i) => i.name).join(' / ')}`);
  assert.ok(combo.items.some((i) => i.name.includes('味噌汁')));
  assert.ok(combo.items.some((i) => i.name.includes('難消化性デキストリン')));

  assert.ok(NS.FOOD_DB.filter((f) => f.brand === 'パウダー').length >= 20, 'Expected >=20 powder items');
});

test('parseTextLocally: スーパー市販＆公式ゴディバ（GODIVA）商品の収録と認識', () => {
  const godivaItems = NS.FOOD_DB.filter((f) => f.name.includes('ゴディバ'));
  assert.ok(godivaItems.length >= 40, `Expected >=40 GODIVA items, got ${godivaItems.length}`);

  const chou = NS.AIService.parseTextLocally('ゴディバのシュークリーム');
  assert.equal(chou.mode, 'local-db');
  assert.equal(chou.items.length, 1);
  assert.ok(chou.items[0].name.includes('プレミアムショコラシュークリーム'), `Unexpected match: ${chou.items[0].name}`);
  assert.equal(chou.kcal, 241);

  const ice = NS.AIService.parseTextLocally('ゴディバ ダークチョコレート 90ml');
  assert.equal(ice.mode, 'local-db');
  assert.equal(ice.items.length, 1);
  assert.ok(ice.items[0].name.includes('ダークチョコレート'), `Unexpected match: ${ice.items[0].name}`);
  assert.equal(ice.kcal, 201);

  const mp = NS.AIService.parseTextLocally('ゴディバ マスターピース ブリス 3粒');
  assert.equal(mp.mode, 'local-db');
  assert.equal(mp.items.length, 1, `Expected 1 item, got ${mp.items.map((i) => i.name).join(' / ')}`);
  assert.ok(mp.items[0].name.includes('ブリス') && mp.items[0].name.includes('×3'), `Unexpected match: ${mp.items[0].name}`);
  assert.equal(mp.kcal, 120);

  const chocoDrink = NS.AIService.parseTextLocally('ゴディバ ショコリキサー 宇治抹茶');
  assert.equal(chocoDrink.mode, 'local-db');
  assert.equal(chocoDrink.items.length, 1);
  assert.equal(chocoDrink.kcal, 360);

  const langue = NS.AIService.parseTextLocally('ゴディバ ラングドシャ ダーク 2枚');
  assert.equal(langue.mode, 'local-db');
  assert.equal(langue.items.length, 1);
  assert.equal(langue.kcal, 64);

  const carre = NS.AIService.parseTextLocally('ゴディバ カレ 72%ダーク 2枚');
  assert.equal(carre.mode, 'local-db');
  assert.equal(carre.items.length, 1);
  assert.equal(carre.kcal, 56);

  const gcube = NS.AIService.parseTextLocally('ゴディバ Gキューブ ミルク');
  assert.equal(gcube.mode, 'local-db');
  assert.equal(gcube.items.length, 1);
  assert.equal(gcube.kcal, 42);
});

test('parseTextLocally: アーモンド効果・R-1・LG21・PA-3・ヤクルト・乳酸菌飲料の収録と認識', () => {
  assert.ok(NS.FOOD_DB.filter((f) => f.name.includes('アーモンド効果')).length >= 7, 'Expected >=7 Almond Koka items');
  assert.ok(NS.FOOD_DB.filter((f) => /R-1|LG21|PA-3/.test(f.name)).length >= 13, 'Expected >=13 Meiji probio items');
  assert.ok(NS.FOOD_DB.filter((f) => f.name.includes('ヤクルト') || f.name.includes('Yakult')).length >= 10, 'Expected >=10 Yakult items');

  const akUnsweet = NS.AIService.parseTextLocally('アーモンド効果 砂糖不使用');
  assert.equal(akUnsweet.mode, 'local-db');
  assert.equal(akUnsweet.items.length, 1);
  assert.equal(akUnsweet.kcal, 38);
  assert.equal(akUnsweet.fiber, 2.9);

  const r1Low = NS.AIService.parseTextLocally('R-1 低糖');
  assert.equal(r1Low.mode, 'local-db');
  assert.equal(r1Low.items.length, 1);
  assert.equal(r1Low.kcal, 49);

  const ykOff = NS.AIService.parseTextLocally('ヤクルト Y1000 糖質オフ');
  assert.equal(ykOff.mode, 'local-db');
  assert.equal(ykOff.items.length, 1);
  assert.equal(ykOff.kcal, 47);

  const pilkul = NS.AIService.parseTextLocally('ピルクル ミラクルケア');
  assert.equal(pilkul.mode, 'local-db');
  assert.equal(pilkul.items.length, 1);
  assert.equal(pilkul.kcal, 27);

  const meneki = NS.AIService.parseTextLocally('おいしい免疫ケア カロリーオフ');
  assert.equal(meneki.mode, 'local-db');
  assert.equal(meneki.items.length, 1);
  assert.equal(meneki.kcal, 22);
});

test('parseTextLocally: ヌテラ・ピーナッツバター・ジャム・ドレッシング等の収録とパン合算', () => {
  assert.ok(NS.FOOD_DB.length >= 1000, `Expected >=1000 FOOD_DB items, got ${NS.FOOD_DB.length}`);

  const nutella = NS.AIService.parseTextLocally('ヌテラ');
  assert.equal(nutella.mode, 'local-db');
  assert.equal(nutella.items.length, 1);
  assert.equal(nutella.kcal, 81);

  const toastCombo = NS.AIService.parseTextLocally('食パンにヌテラとバター');
  assert.equal(toastCombo.mode, 'local-db');
  assert.ok(toastCombo.items.length >= 2, `Expected >=2 items for 食パンにヌテラとバター, got ${toastCombo.items.map((i) => i.name).join(' / ')}`);
  assert.ok(toastCombo.items.some((i) => i.name.includes('ヌテラ')));

  const saladDress = NS.AIService.parseTextLocally('シーザードレッシング');
  assert.equal(saladDress.mode, 'local-db');
  assert.equal(saladDress.kcal, 58);

  const an = NS.AIService.parseTextLocally('つぶあん');
  assert.equal(an.mode, 'local-db');
  assert.equal(an.kcal, 72);
});

test('parseTextLocally: 焼き魚・刺身（ウマヅラハギ・のどぐろ・メヒカリ・ホヤ等）の大量収録と認識', () => {
  assert.ok(NS.FOOD_DB.length >= 1100, `Expected >=1100 FOOD_DB items, got ${NS.FOOD_DB.length}`);

  const umazura = NS.AIService.parseTextLocally('ウマヅラハギの刺身');
  assert.equal(umazura.mode, 'local-db');
  assert.equal(umazura.items.length, 1);
  assert.equal(umazura.kcal, 52);

  const umazuraKimo = NS.AIService.parseTextLocally('ウマヅラハギ肝醤油');
  assert.equal(umazuraKimo.mode, 'local-db');
  assert.equal(umazuraKimo.kcal, 126);

  const umazuraYaki = NS.AIService.parseTextLocally('ウマヅラハギ塩焼き');
  assert.equal(umazuraYaki.mode, 'local-db');
  assert.equal(umazuraYaki.kcal, 74);

  const nodoguro = NS.AIService.parseTextLocally('のどぐろ塩焼き');
  assert.equal(nodoguro.mode, 'local-db');
  assert.equal(nodoguro.kcal, 214);

  const mehikari = NS.AIService.parseTextLocally('メヒカリ');
  assert.equal(mehikari.mode, 'local-db');
  assert.equal(mehikari.kcal, 126);

  const hoya = NS.AIService.parseTextLocally('ホヤ刺身');
  assert.equal(hoya.mode, 'local-db');
  assert.equal(hoya.kcal, 28);

  const manbo = NS.AIService.parseTextLocally('マンボウ刺身');
  assert.equal(manbo.mode, 'local-db');
  assert.equal(manbo.kcal, 38);
});

test('parseTextLocally: 野菜・果物・スムージー・ジュースの大量収録と認識', () => {
  assert.ok(NS.FOOD_DB.length >= 1200, `Expected >=1200 FOOD_DB items, got ${NS.FOOD_DB.length}`);

  const broc = NS.AIService.parseTextLocally('ブロッコリー');
  assert.equal(broc.mode, 'local-db');
  assert.equal(broc.kcal, 30);

  const kikuimo = NS.AIService.parseTextLocally('菊芋');
  assert.equal(kikuimo.mode, 'local-db');
  assert.equal(kikuimo.kcal, 35);

  const goldKiwi = NS.AIService.parseTextLocally('ゴールドキウイ');
  assert.equal(goldKiwi.mode, 'local-db');
  assert.equal(goldKiwi.kcal, 59);

  const fig = NS.AIService.parseTextLocally('いちじく');
  assert.equal(fig.mode, 'local-db');
  assert.equal(fig.kcal, 46);

  const dragon = NS.AIService.parseTextLocally('ドラゴンフルーツ');
  assert.equal(dragon.mode, 'local-db');
  assert.equal(dragon.kcal, 60);

  const greenSm = NS.AIService.parseTextLocally('グリーンスムージー');
  assert.equal(greenSm.mode, 'local-db');
  assert.ok(greenSm.kcal >= 80 && greenSm.kcal <= 120);

  const bananaSoy = NS.AIService.parseTextLocally('バナナ豆乳スムージー');
  assert.equal(bananaSoy.mode, 'local-db');
  assert.equal(bananaSoy.kcal, 148);

  const kagomeTomato = NS.AIService.parseTextLocally('カゴメ トマトジュース');
  assert.equal(kagomeTomato.mode, 'local-db');
  assert.equal(kagomeTomato.kcal, 42);
});

test('parseTextLocally: 各社塩焼きそば（カップ・チルド・PB・コンビニ）の収録と認識', () => {
  assert.ok(NS.FOOD_DB.length >= 1250, `Expected >=1250 FOOD_DB items, got ${NS.FOOD_DB.length}`);

  const gotsumori = NS.AIService.parseTextLocally('ごつ盛り 塩焼そば');
  assert.equal(gotsumori.mode, 'local-db');
  assert.equal(gotsumori.kcal, 734);

  const oreno = NS.AIService.parseTextLocally('俺の塩');
  assert.equal(oreno.mode, 'local-db');
  assert.equal(oreno.kcal, 507);

  const ippei = NS.AIService.parseTextLocally('一平ちゃん 塩だれ');
  assert.equal(ippei.mode, 'local-db');
  assert.equal(ippei.kcal, 615);

  const peyoung = NS.AIService.parseTextLocally('ペヤング 塩やきそば');
  assert.equal(peyoung.mode, 'local-db');
  assert.equal(peyoung.kcal, 551);

  const sapporo = NS.AIService.parseTextLocally('サッポロ一番 塩カルビ味焼そば');
  assert.equal(sapporo.mode, 'local-db');
  assert.equal(sapporo.kcal, 553);

  const chilled = NS.AIService.parseTextLocally('マルちゃん焼そば 塩');
  assert.equal(chilled.mode, 'local-db');
  assert.equal(chilled.kcal, 271);

  assert.equal(NS.CustomMenus.detectToppingTrayContext('ペヤング 塩やきそば'), 'noodle');
  assert.equal(NS.CustomMenus.detectToppingTrayContext('マルちゃん ごつ盛り 塩焼そば（156g）'), 'noodle');
});

test('parseTextLocally: 未登録料理は標準推定フォールバックを返すこと', () => {
  const unknown = NS.AIService.parseTextLocally('宇宙人スペシャル謎定食XYZ');
  assert.equal(unknown.mode, 'local-estimate');
  assert.equal(unknown.kcal, 380);
});

test('detectApiKeyType: AQ. / AIza / 空 / 不明キーの正確な自動判別', () => {
  assert.equal(NS.AIService.detectApiKeyType('').type, 'empty');
  assert.equal(NS.AIService.detectApiKeyType('AQ.Ab8RN6SampleKey').type, 'vertex-express');
  assert.equal(NS.AIService.detectApiKeyType('AQ.Ab8RN6SampleKey').isTrial90Days, true);
  assert.equal(NS.AIService.detectApiKeyType('AIzaSySampleStudioKey123').type, 'ai-studio');
  assert.equal(NS.AIService.detectApiKeyType('AIzaSySampleStudioKey123').isTrial90Days, false);
  assert.equal(NS.AIService.detectApiKeyType('random-string').type, 'unknown');
});

// =========================================================
// 5. storage.js CRUD・体重記録・サニタイズ検証
// =========================================================
console.log('\n[5] storage.js 検証');

test('食事・運動・体重の保存/取得/削除とプロフィール体重同期', () => {
  const { NS: S } = loadNutriSnapSandbox();
  const meal = S.Storage.addMeal({ date: '2026-12-20', mealType: 'lunch', name: '焼き鮭定食', kcal: 615, p: 32, f: 18, c: 78, fiber: 4 });
  assert.equal(S.Storage.getMealsByDate('2026-12-20').length, 1);
  S.Storage.deleteMeal(meal.id);
  assert.equal(S.Storage.getMealsByDate('2026-12-20').length, 0);

  S.Storage.upsertWeight('2026-12-19', { weight: 57.2, bodyFat: 24.5 });
  S.Storage.upsertWeight('2026-12-20', { weight: 56.8, bodyFat: 24.1 });
  const allW = S.Storage.getAllWeights();
  assert.equal(allW.length, 2);
  assert.equal(allW[1].weight, 56.8);
  assert.equal(S.Storage.getProfile().weight, 56.8, '最新体重がプロフィール体重に同期されること');

  S.Storage.deleteWeight('2026-12-19');
  assert.equal(S.Storage.getAllWeights().length, 1);
});

test('exportAllData / importAllData のラウンドトリップと不正値サニタイズ', () => {
  const { NS: S } = loadNutriSnapSandbox();
  S.Storage.addMeal({ date: '2026-12-21', mealType: 'dinner', name: '寄せ鍋', kcal: 380, p: 30, f: 12, c: 25, fiber: 6 });
  S.Storage.upsertWeight('2026-12-21', { weight: 56.4, bodyFat: 23.8 });
  const json = S.Storage.exportAllData();

  const { NS: S2 } = loadNutriSnapSandbox();
  S2.Storage.importAllData(json);
  assert.equal(S2.Storage.getAllMeals().length, 1);
  assert.equal(S2.Storage.getAllWeights().length, 1);
  assert.equal(S2.Storage.getAllWeights()[0].weight, 56.4);

  // 不正な値を含むJSONのサニタイズ確認
  S2.Storage.importAllData(
    JSON.stringify({
      meals: [{ id: '<script>bad</script>', date: 'invalid-date', kcal: -999, image: 'https://evil.example/x.png', name: 'テスト' }],
      weights: [{ date: '2026-12-21', weight: 55.55, bodyFat: 999 }, { date: '2026-12-22', weight: -10 }]
    })
  );
  const importedMeal = S2.Storage.getAllMeals()[0];
  assert.ok(!importedMeal.id.includes('<script>'), '不正なIDが再生成されること');
  assert.equal(importedMeal.kcal, 0, '負のカロリーが0にクランプされること');
  assert.equal(importedMeal.image, null, '外部画像URLが遮断されること');

  const importedWeights = S2.Storage.getAllWeights();
  assert.equal(importedWeights.length, 1);
  assert.equal(importedWeights[0].weight, 55.6);
  assert.equal(importedWeights[0].bodyFat, 70, '体脂肪率の上限クランプ');
});

test('旧 gemini-2.* モデル設定が gemini-3.5-flash-lite に自動移行されること', () => {
  const { NS: S, localStorage: ls } = loadNutriSnapSandbox();
  ls.setItem('nutrisnap_settings_v1', JSON.stringify({ geminiApiKey: 'AIzaTest', geminiModel: 'gemini-2.5-flash' }));
  assert.equal(S.Storage.getSettings().geminiModel, 'gemini-3.5-flash-lite');
});

// =========================================================
// 6. Service Worker (sw.js) チェック
// =========================================================
console.log('\n[6] sw.js アセット・キャッシュ整合性検証');

test('sw.js の CACHE_NAME 定義と APP_SHELL 内アセットの実在確認', () => {
  const swSrc = fs.readFileSync(path.join(ROOT_DIR, 'sw.js'), 'utf8');
  const cacheMatch = swSrc.match(/const\s+CACHE_NAME\s*=\s*'([^']+)'/);
  assert.ok(cacheMatch && /^nutrisnap-cache-v\d+$/.test(cacheMatch[1]), 'CACHE_NAME matches nutrisnap-cache-vN');

  const shellMatch = swSrc.match(/const\s+APP_SHELL\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(shellMatch, 'APP_SHELL array exists');
  const entries = Array.from(shellMatch[1].matchAll(/'([^']+)'/g)).map((m) => m[1]);
  assert.ok(entries.length >= 10);

  for (const rel of entries) {
    if (rel === './') continue;
    const target = path.join(ROOT_DIR, rel.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(target), `APP_SHELL asset missing: ${rel}`);
  }
});

// =========================================================
// 7. customMenus.js 整合性 & FOOD_DB 完全重複名チェック
// =========================================================
console.log('\n[7] customMenus.js & DB重複検証');

test('FOOD_DB に完全一致する重複食品名が0件であること', () => {
  const seen = new Map();
  const dups = [];
  for (const item of NS.FOOD_DB) {
    const key = item.name.replace(/\s+/g, '').toLowerCase();
    if (seen.has(key)) dups.push(`${seen.get(key)} == ${item.id} (${item.name})`);
    else seen.set(key, item.id);
  }
  assert.deepEqual(dups, [], `Exact duplicate food names found: ${dups.join('; ')}`);
});

test('customMenus.js のトッピングトレーキー整合性と料理別コンテキスト自動判定', () => {
  const cm = NS.CustomMenus;
  assert.ok(cm && Array.isArray(cm.EXTRA_TOPPING_ITEMS) && Array.isArray(cm.TOPPING_TRAY_TABS));

  const seenKeys = new Set();
  for (const it of cm.EXTRA_TOPPING_ITEMS) {
    assert.ok(!seenKeys.has(it.key), `Duplicate topping key: ${it.key}`);
    seenKeys.add(it.key);
  }
  for (const tab of cm.TOPPING_TRAY_TABS) {
    for (const key of cm.getTabKeys(tab)) {
      assert.ok(cm.EXTRA_TOPPING_ITEM_MAP[key], `Missing topping key ${key} in tab ${tab.id}`);
    }
  }

  assert.equal(cm.detectToppingTrayContext('食パン（6枚切り1枚・トースト）'), 'bread');
  assert.equal(cm.detectToppingTrayContext('グリーンスムージー（小松菜・バナナ・りんご 250ml）'), 'drink');
  assert.equal(cm.detectToppingTrayContext('カゴメ トマトジュース 食塩無添加（200ml）'), 'drink');
  assert.equal(cm.detectToppingTrayContext('カゴメ 野菜生活100 ベリーサラダ（200ml）'), 'drink');
  assert.equal(cm.detectToppingTrayContext('ブロッコリー（茹で・100g・約5房）'), 'salad');
  assert.equal(cm.detectToppingTrayContext('プレーンヨーグルト（100g）'), 'yogurt');
  assert.equal(cm.detectToppingTrayContext('カンパチの刺身（6切れ・80g）'), 'all');
  assert.equal(cm.detectToppingTrayContext('ウマヅラハギの刺身・薄造り（1皿・60g）'), 'all');
});

// 結果サマリー
console.log(`\n結果: ${passed} passed, ${failed} failed (合計 ${passed + failed} テスト)`);
if (failed > 0) {
  process.exit(1);
}
