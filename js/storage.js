/**
 * NutriSnap ストレージ管理 (localStorage)
 */
window.NutriSnap = window.NutriSnap || {};

(function (NS) {
  const KEYS = {
    MEALS: 'nutrisnap_meals_v1',
    EXERCISES: 'nutrisnap_exercises_v1',
    WEIGHTS: 'nutrisnap_weights_v1',
    PROFILE: 'nutrisnap_profile_v1',
    SETTINGS: 'nutrisnap_settings_v1',
    FAVORITES: 'nutrisnap_favorites_v1',
    BARCODES: 'nutrisnap_barcodes_v1'
  };

  const DEFAULT_PROFILE = {
    gender: 'female', // 'male' | 'female' | 'other'
    age: 28,
    height: 162, // cm
    weight: 56, // kg
    activity: 'moderate', // 'sedentary' | 'light' | 'moderate' | 'active'
    goal: 'maintain', // 'lose' | 'maintain' | 'gain'
    customTargets: false,
    targets: {
      kcal: 1850,
      p: 95,
      f: 55,
      c: 240,
      fiber: 20
    }
  };

  const DEFAULT_SETTINGS = {
    geminiApiKey: '',
    geminiModel: 'gemini-3.5-flash-lite'
  };

  function getTodayStr(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function safeParse(raw, fallback) {
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function getAllMeals() {
    return safeParse(localStorage.getItem(KEYS.MEALS), []);
  }

  function saveAllMeals(meals) {
    try {
      localStorage.setItem(KEYS.MEALS, JSON.stringify(meals));
      return true;
    } catch (e) {
      // 容量オーバー時は古い食事のサムネイル画像を削除して再保存
      const trimmed = meals.map((m, idx) =>
        idx < meals.length - 10 ? { ...m, image: null } : m
      );
      try {
        localStorage.setItem(KEYS.MEALS, JSON.stringify(trimmed));
        return true;
      } catch (e2) {
        return false;
      }
    }
  }

  function getMealsByDate(dateStr) {
    return getAllMeals()
      .filter((m) => m.date === dateStr)
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  }

  function addMeal(meal) {
    const meals = getAllMeals();
    const newMeal = {
      id: 'meal_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      date: meal.date || getTodayStr(),
      time: meal.time || new Date().toTimeString().slice(0, 5),
      mealType: meal.mealType || NS.Nutrition.guessMealType(),
      name: meal.name,
      kcal: Math.round(Number(meal.kcal) || 0),
      p: Math.round((Number(meal.p) || 0) * 10) / 10,
      f: Math.round((Number(meal.f) || 0) * 10) / 10,
      c: Math.round((Number(meal.c) || 0) * 10) / 10,
      fiber: Math.round((Number(meal.fiber) || 0) * 10) / 10,
      items: meal.items || [],
      comment: meal.comment || '',
      image: meal.image || null,
      source: meal.source || 'manual'
    };
    meals.push(newMeal);
    saveAllMeals(meals);
    return newMeal;
  }

  function updateMeal(id, patch) {
    const meals = getAllMeals();
    const idx = meals.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    meals[idx] = {
      ...meals[idx],
      ...patch,
      kcal: Math.round(Number(patch.kcal !== undefined ? patch.kcal : meals[idx].kcal) || 0),
      p: Math.round((Number(patch.p !== undefined ? patch.p : meals[idx].p) || 0) * 10) / 10,
      f: Math.round((Number(patch.f !== undefined ? patch.f : meals[idx].f) || 0) * 10) / 10,
      c: Math.round((Number(patch.c !== undefined ? patch.c : meals[idx].c) || 0) * 10) / 10,
      fiber: Math.round((Number(patch.fiber !== undefined ? patch.fiber : meals[idx].fiber) || 0) * 10) / 10
    };
    saveAllMeals(meals);
    return meals[idx];
  }

  function deleteMeal(id) {
    const meals = getAllMeals().filter((m) => m.id !== id);
    saveAllMeals(meals);
  }

  // --- 運動・ストレッチ記録 (CRUD) ---
  function getAllExercises() {
    return safeParse(localStorage.getItem(KEYS.EXERCISES), []);
  }

  function saveAllExercises(list) {
    try {
      localStorage.setItem(KEYS.EXERCISES, JSON.stringify(list || []));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getExercisesByDate(dateStr) {
    return getAllExercises()
      .filter((ex) => ex.date === dateStr)
      .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  }

  function addExercise(ex) {
    const list = getAllExercises();
    const newEx = {
      id: 'ex_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      date: ex.date || getTodayStr(),
      time: ex.time || new Date().toTimeString().slice(0, 5),
      name: ex.name || '運動',
      category: ex.category || '運動',
      icon: ex.icon || '🏃',
      minutes: Math.max(0, Math.round(Number(ex.minutes) || 0)),
      mets: Number(ex.mets) || 0,
      kcal: Math.max(0, Math.round(Number(ex.kcal) || 0)),
      memo: ex.memo || '',
      source: ex.source || 'manual'
    };
    list.push(newEx);
    saveAllExercises(list);
    return newEx;
  }

  function upsertDailyStepsExercise(dateStr, ex) {
    const list = getAllExercises();
    const targetDate = dateStr || getTodayStr();
    const idx = list.findIndex((item) => item.date === targetDate && item.source === 'steps-sync');
    if (idx >= 0) {
      list[idx] = {
        ...list[idx],
        time: ex.time || new Date().toTimeString().slice(0, 5),
        name: ex.name,
        minutes: Math.max(1, Math.round(Number(ex.minutes) || 0)),
        kcal: Math.max(0, Math.round(Number(ex.kcal) || 0)),
        memo: ex.memo || '',
        source: 'steps-sync'
      };
      saveAllExercises(list);
      return { record: list[idx], updated: true };
    }
    const created = addExercise({ ...ex, date: targetDate, source: 'steps-sync' });
    return { record: created, updated: false };
  }

  function updateExercise(id, patch) {
    const list = getAllExercises();
    const idx = list.findIndex((ex) => ex.id === id);
    if (idx === -1) return null;
    list[idx] = {
      ...list[idx],
      ...patch,
      minutes: Math.max(0, Math.round(Number(patch.minutes !== undefined ? patch.minutes : list[idx].minutes) || 0)),
      kcal: Math.max(0, Math.round(Number(patch.kcal !== undefined ? patch.kcal : list[idx].kcal) || 0))
    };
    saveAllExercises(list);
    return list[idx];
  }

  function deleteExercise(id) {
    const list = getAllExercises().filter((ex) => ex.id !== id);
    saveAllExercises(list);
  }

  // --- 体重記録 (CRUD) ---
  function getAllWeights() {
    const list = safeParse(localStorage.getItem(KEYS.WEIGHTS), []);
    if (!Array.isArray(list)) return [];
    return list
      .filter((w) => w && w.date && Number.isFinite(Number(w.weight)) && Number(w.weight) > 0)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }

  function saveAllWeights(list) {
    try {
      const sorted = (list || []).slice().sort((a, b) => String(a.date).localeCompare(String(b.date)));
      localStorage.setItem(KEYS.WEIGHTS, JSON.stringify(sorted));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getWeightByDate(dateStr) {
    return getAllWeights().find((w) => w.date === dateStr) || null;
  }

  function upsertWeight(dateStr, entry) {
    const targetDate = dateStr || getTodayStr();
    const weightVal = Math.round(Number(entry && entry.weight) * 10) / 10;
    if (!Number.isFinite(weightVal) || weightVal < 15 || weightVal > 300) {
      throw new Error('体重は 15〜300 kg の範囲で入力してください');
    }
    const rawFat = entry && entry.bodyFat !== '' && entry.bodyFat !== null && entry.bodyFat !== undefined
      ? Math.round(Number(entry.bodyFat) * 10) / 10
      : null;
    const bodyFat = rawFat !== null && Number.isFinite(rawFat) && rawFat >= 2 && rawFat <= 70 ? rawFat : null;
    const memo = typeof (entry && entry.memo) === 'string' ? entry.memo.trim().slice(0, 120) : '';

    const list = getAllWeights();
    const idx = list.findIndex((w) => w.date === targetDate);
    const record = { date: targetDate, weight: weightVal, bodyFat, memo };
    let updated = false;
    if (idx >= 0) {
      list[idx] = record;
      updated = true;
    } else {
      list.push(record);
    }
    saveAllWeights(list);

    // 最新日付の体重記録ならプロフィール体重も同期（METs計算等に反映）
    const latest = getAllWeights().slice(-1)[0];
    if (latest && latest.date === targetDate) {
      const prof = getProfile();
      prof.weight = weightVal;
      saveProfile(prof);
    }

    return { record, updated };
  }

  function deleteWeight(dateStr) {
    const list = getAllWeights().filter((w) => w.date !== dateStr);
    saveAllWeights(list);
  }

  function getProfile() {
    const saved = safeParse(localStorage.getItem(KEYS.PROFILE), null);
    if (!saved) return JSON.parse(JSON.stringify(DEFAULT_PROFILE));
    return {
      ...DEFAULT_PROFILE,
      ...saved,
      targets: { ...DEFAULT_PROFILE.targets, ...(saved.targets || {}) }
    };
  }

  function saveProfile(profile) {
    localStorage.setItem(KEYS.PROFILE, JSON.stringify(profile));
  }

  function getSettings() {
    const saved = safeParse(localStorage.getItem(KEYS.SETTINGS), null);
    const merged = { ...DEFAULT_SETTINGS, ...(saved || {}) };
    // 旧世代の廃止モデルが保存されていた場合は最新の推奨モデルへ自動移行
    if (/^gemini-2\./.test(merged.geminiModel || '')) {
      merged.geminiModel = 'gemini-3.5-flash-lite';
    }
    return merged;
  }

  function saveSettings(settings) {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify({ ...DEFAULT_SETTINGS, ...settings }));
  }

  function getFavorites() {
    return safeParse(localStorage.getItem(KEYS.FAVORITES), []);
  }

  function toggleFavorite(meal) {
    let favs = getFavorites();
    const existingIdx = favs.findIndex((f) => f.name === meal.name);
    if (existingIdx >= 0) {
      favs.splice(existingIdx, 1);
      localStorage.setItem(KEYS.FAVORITES, JSON.stringify(favs));
      return false;
    } else {
      favs.unshift({
        id: 'fav_' + Date.now(),
        name: meal.name,
        kcal: meal.kcal,
        p: meal.p,
        f: meal.f,
        c: meal.c,
        fiber: meal.fiber || 0
      });
      if (favs.length > 20) favs = favs.slice(0, 20);
      localStorage.setItem(KEYS.FAVORITES, JSON.stringify(favs));
      return true;
    }
  }

  function isFavorite(mealName) {
    return getFavorites().some((f) => f.name === mealName);
  }

  // マイバーコード辞書（一度登録したJANコードを学習して次回から即ヒット）
  function getCustomBarcodes() {
    return safeParse(localStorage.getItem(KEYS.BARCODES), {});
  }

  function getCustomBarcode(code) {
    const map = getCustomBarcodes();
    return map[String(code || '').trim()] || null;
  }

  function saveCustomBarcode(code, item) {
    const clean = String(code || '').trim();
    if (!clean) return;
    const map = getCustomBarcodes();
    map[clean] = {
      code: clean,
      name: item.name,
      brand: item.brand || '',
      kcal: Math.round(Number(item.kcal) || 0),
      p: Math.round((Number(item.p) || 0) * 10) / 10,
      f: Math.round((Number(item.f) || 0) * 10) / 10,
      c: Math.round((Number(item.c) || 0) * 10) / 10,
      fiber: Math.round((Number(item.fiber) || 0) * 10) / 10,
      unit: item.unit || '1食',
      savedAt: new Date().toISOString()
    };
    localStorage.setItem(KEYS.BARCODES, JSON.stringify(map));
  }

  function seedSampleData(targetDateStr) {
    const today = targetDateStr || getTodayStr();
    const meals = getAllMeals().filter((m) => m.date !== today);

    const samples = [
      {
        id: 'sample_1_' + Date.now(),
        date: today,
        time: '08:15',
        mealType: 'breakfast',
        name: 'オートミール鮭茶漬け＋ゆで卵＋ブラックコーヒー',
        kcal: 390, p: 28.6, f: 13.7, c: 33.7, fiber: 4.0,
        comment: '朝からたんぱく質と食物繊維がしっかり摂れています！',
        source: 'sample'
      },
      {
        id: 'sample_2_' + Date.now(),
        date: today,
        time: '12:30',
        mealType: 'lunch',
        name: '焼き魚定食（サバ塩焼き・玄米ごはん・味噌汁）',
        kcal: 615, p: 32.5, f: 18.0, c: 78.0, fiber: 4.5,
        comment: '理想的な和定食。残りの夕食と間食で約845kcal楽しめます。',
        source: 'sample'
      }
    ];

    // 過去数日分の履歴も少し入れてグラフを見やすくする
    const pastEntries = [
      { offset: 1, kcal: 1790, p: 92, f: 52, c: 230, fiber: 19, name: '和食中心のバランスごはん（1日合計）' },
      { offset: 2, kcal: 1940, p: 86, f: 64, c: 245, fiber: 16, name: '外食ランチ＆自炊ディナー（1日合計）' },
      { offset: 3, kcal: 1710, p: 98, f: 48, c: 215, fiber: 21, name: '高たんぱくヘルシーデー（1日合計）' },
      { offset: 4, kcal: 1860, p: 90, f: 56, c: 242, fiber: 18, name: '通常メニュー（1日合計）' }
    ];

    const existingDates = new Set(meals.map((m) => m.date));
    pastEntries.forEach((pe, i) => {
      const d = new Date();
      d.setDate(d.getDate() - pe.offset);
      const dStr = getTodayStr(d);
      if (!existingDates.has(dStr)) {
        meals.push({
          id: `sample_past_${i}_${Date.now()}`,
          date: dStr,
          time: '19:00',
          mealType: 'dinner',
          name: pe.name,
          kcal: pe.kcal, p: pe.p, f: pe.f, c: pe.c, fiber: pe.fiber,
          comment: 'サンプル履歴データ',
          source: 'sample'
        });
      }
    });

    saveAllMeals([...meals, ...samples]);

    // 運動サンプルも1件追加して別表示＆合算を体験できるようにする
    const exList = getAllExercises().filter((ex) => ex.date !== today);
    const prof = getProfile();
    const walkKcal =
      NS.Exercise && NS.Exercise.calculateBurnedKcal
        ? NS.Exercise.calculateBurnedKcal(4.3, prof.weight || 56, 25)
        : 105;
    exList.push({
      id: 'sample_ex_1_' + Date.now(),
      date: today,
      time: '18:00',
      name: '早歩き・ウォーキング（時速5.5km）',
      category: '有酸素・歩行',
      icon: '🚶',
      minutes: 25,
      mets: 4.3,
      kcal: walkKcal,
      memo: 'サンプル運動データ（食事とは別に集計され、残り枠に合算されます）'
    });
    saveAllExercises(exList);

    // 体重推移サンプル（未記録の日のみ補完してグラフを体験しやすくする）
    const weights = getAllWeights();
    const existingWeightDates = new Set(weights.map((w) => w.date));
    const baseW = Number(prof.weight) || 56;
    const sampleWeightOffsets = [
      { offset: 6, diff: 0.6 },
      { offset: 5, diff: 0.5 },
      { offset: 4, diff: 0.3 },
      { offset: 3, diff: 0.4 },
      { offset: 2, diff: 0.2 },
      { offset: 1, diff: 0.1 },
      { offset: 0, diff: 0.0 }
    ];
    sampleWeightOffsets.forEach((sw) => {
      const d = new Date(today + 'T00:00:00');
      d.setDate(d.getDate() - sw.offset);
      const dStr = getTodayStr(d);
      if (!existingWeightDates.has(dStr)) {
        weights.push({
          date: dStr,
          weight: Math.round((baseW + sw.diff) * 10) / 10,
          bodyFat: null,
          memo: 'サンプル体重データ'
        });
      }
    });
    saveAllWeights(weights);
  }

  function exportAllData() {
    return JSON.stringify({
      version: 3,
      exportedAt: new Date().toISOString(),
      profile: getProfile(),
      meals: getAllMeals(),
      exercises: getAllExercises(),
      weights: getAllWeights(),
      favorites: getFavorites()
    }, null, 2);
  }

  // --- バックアップインポート時の検証（ホワイトリスト方式） ---
  // 他人が細工したJSONを読み込んでも、表示側でスクリプトが実行されないよう
  // 既知のフィールドだけを型・範囲チェックして取り込む。
  function sanitizeString(value, maxLen) {
    return typeof value === 'string' ? value.slice(0, maxLen) : '';
  }

  function sanitizeNumber(value, min, max, decimals) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    const clamped = Math.min(max, Math.max(min, num));
    const factor = Math.pow(10, decimals || 0);
    return Math.round(clamped * factor) / factor;
  }

  function sanitizeId(value, prefix) {
    // idは属性値に埋め込まれるため、安全な文字だけを許可する
    if (typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value)) return value;
    return prefix + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
  }

  function sanitizeDate(value) {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const d = new Date(value + 'T00:00:00');
      if (!Number.isNaN(d.getTime()) && getTodayStr(d) === value) return value;
    }
    return getTodayStr();
  }

  function sanitizeTime(value) {
    return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : '00:00';
  }

  function sanitizeEnum(value, allowed, fallback) {
    return allowed.includes(value) ? value : fallback;
  }

  function sanitizeImage(value) {
    // サムネイルは data:image/ 形式のみ許可（外部URLや属性注入を遮断）
    if (typeof value !== 'string') return null;
    return /^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : null;
  }

  function sanitizeMealItem(item) {
    if (!item || typeof item !== 'object') return null;
    return {
      name: sanitizeString(item.name, 200),
      kcal: sanitizeNumber(item.kcal, 0, 10000, 0),
      p: sanitizeNumber(item.p, 0, 1000, 1),
      f: sanitizeNumber(item.f, 0, 1000, 1),
      c: sanitizeNumber(item.c, 0, 1000, 1),
      fiber: sanitizeNumber(item.fiber, 0, 1000, 1)
    };
  }

  function sanitizeMeal(meal) {
    if (!meal || typeof meal !== 'object') return null;
    return {
      id: sanitizeId(meal.id, 'meal_'),
      date: sanitizeDate(meal.date),
      time: sanitizeTime(meal.time),
      mealType: sanitizeEnum(meal.mealType, ['breakfast', 'lunch', 'dinner', 'snack'], 'snack'),
      name: sanitizeString(meal.name, 200) || '食事',
      kcal: sanitizeNumber(meal.kcal, 0, 20000, 0),
      p: sanitizeNumber(meal.p, 0, 2000, 1),
      f: sanitizeNumber(meal.f, 0, 2000, 1),
      c: sanitizeNumber(meal.c, 0, 2000, 1),
      fiber: sanitizeNumber(meal.fiber, 0, 2000, 1),
      items: Array.isArray(meal.items)
        ? meal.items.slice(0, 100).map(sanitizeMealItem).filter(Boolean)
        : [],
      comment: sanitizeString(meal.comment, 1000),
      image: sanitizeImage(meal.image),
      source: sanitizeString(meal.source, 50) || 'manual'
    };
  }

  function sanitizeExercise(ex) {
    if (!ex || typeof ex !== 'object') return null;
    return {
      id: sanitizeId(ex.id, 'ex_'),
      date: sanitizeDate(ex.date),
      time: sanitizeTime(ex.time),
      name: sanitizeString(ex.name, 200) || '運動',
      category: sanitizeString(ex.category, 100) || '運動',
      icon: sanitizeString(ex.icon, 10) || '🏃',
      minutes: sanitizeNumber(ex.minutes, 0, 10080, 0),
      mets: sanitizeNumber(ex.mets, 0, 30, 2),
      kcal: sanitizeNumber(ex.kcal, 0, 20000, 0),
      memo: sanitizeString(ex.memo, 1000),
      source: sanitizeString(ex.source, 50) || 'manual'
    };
  }

  function sanitizeWeight(entry) {
    if (!entry || typeof entry !== 'object') return null;
    const rawW = Number(entry.weight);
    if (!Number.isFinite(rawW) || rawW < 15 || rawW > 300) return null;
    const weight = Math.round(rawW * 10) / 10;
    const rawFat =
      entry.bodyFat !== null && entry.bodyFat !== undefined && entry.bodyFat !== ''
        ? sanitizeNumber(entry.bodyFat, 2, 70, 1)
        : null;
    return {
      date: sanitizeDate(entry.date),
      weight,
      bodyFat: rawFat && rawFat >= 2 ? rawFat : null,
      memo: sanitizeString(entry.memo, 120)
    };
  }

  function sanitizeFavorite(fav) {
    if (!fav || typeof fav !== 'object') return null;
    return {
      id: sanitizeId(fav.id, 'fav_'),
      name: sanitizeString(fav.name, 200) || '食事',
      kcal: sanitizeNumber(fav.kcal, 0, 20000, 0),
      p: sanitizeNumber(fav.p, 0, 2000, 1),
      f: sanitizeNumber(fav.f, 0, 2000, 1),
      c: sanitizeNumber(fav.c, 0, 2000, 1),
      fiber: sanitizeNumber(fav.fiber, 0, 2000, 1)
    };
  }

  function sanitizeProfile(profile) {
    if (!profile || typeof profile !== 'object') return null;
    const targets = profile.targets && typeof profile.targets === 'object' ? profile.targets : {};
    return {
      gender: sanitizeEnum(profile.gender, ['male', 'female', 'other'], DEFAULT_PROFILE.gender),
      age: sanitizeNumber(profile.age, 1, 120, 0) || DEFAULT_PROFILE.age,
      height: sanitizeNumber(profile.height, 50, 300, 1) || DEFAULT_PROFILE.height,
      weight: sanitizeNumber(profile.weight, 10, 500, 1) || DEFAULT_PROFILE.weight,
      activity: sanitizeEnum(
        profile.activity,
        ['sedentary', 'light', 'moderate', 'active'],
        DEFAULT_PROFILE.activity
      ),
      goal: sanitizeEnum(profile.goal, ['lose', 'maintain', 'gain'], DEFAULT_PROFILE.goal),
      customTargets: profile.customTargets === true,
      targets: {
        kcal: sanitizeNumber(targets.kcal, 0, 20000, 0) || DEFAULT_PROFILE.targets.kcal,
        p: sanitizeNumber(targets.p, 0, 2000, 1),
        f: sanitizeNumber(targets.f, 0, 2000, 1),
        c: sanitizeNumber(targets.c, 0, 2000, 1),
        fiber: sanitizeNumber(targets.fiber, 0, 2000, 1)
      }
    };
  }

  function importAllData(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') throw new Error('無効なJSON形式です');
    if (Array.isArray(parsed.meals)) {
      saveAllMeals(parsed.meals.map(sanitizeMeal).filter(Boolean));
    }
    if (Array.isArray(parsed.exercises)) {
      saveAllExercises(parsed.exercises.map(sanitizeExercise).filter(Boolean));
    }
    if (Array.isArray(parsed.weights)) {
      const dedup = new Map();
      parsed.weights.map(sanitizeWeight).filter(Boolean).forEach((w) => {
        dedup.set(w.date, w);
      });
      saveAllWeights(Array.from(dedup.values()));
    }
    const profile = sanitizeProfile(parsed.profile);
    if (profile) saveProfile(profile);
    if (Array.isArray(parsed.favorites)) {
      const favorites = parsed.favorites.map(sanitizeFavorite).filter(Boolean);
      localStorage.setItem(KEYS.FAVORITES, JSON.stringify(favorites));
    }
    return true;
  }

  function clearAllData() {
    localStorage.removeItem(KEYS.MEALS);
    localStorage.removeItem(KEYS.EXERCISES);
    localStorage.removeItem(KEYS.WEIGHTS);
    localStorage.removeItem(KEYS.FAVORITES);
  }

  NS.Storage = {
    getTodayStr,
    getAllMeals,
    getMealsByDate,
    addMeal,
    updateMeal,
    deleteMeal,
    getAllExercises,
    getExercisesByDate,
    addExercise,
    upsertDailyStepsExercise,
    updateExercise,
    deleteExercise,
    getAllWeights,
    getWeightByDate,
    upsertWeight,
    deleteWeight,
    getProfile,
    saveProfile,
    getSettings,
    saveSettings,
    getFavorites,
    toggleFavorite,
    isFavorite,
    getCustomBarcodes,
    getCustomBarcode,
    saveCustomBarcode,
    seedSampleData,
    exportAllData,
    importAllData,
    clearAllData
  };
})(window.NutriSnap);
