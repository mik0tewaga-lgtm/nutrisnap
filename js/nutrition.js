/**
 * NutriSnap 栄養計算 & おすすめ提案エンジン
 */
window.NutriSnap = window.NutriSnap || {};

(function (NS) {
  const ACTIVITY_MULTIPLIERS = {
    sedentary: 1.2,   // デスクワーク中心・運動少なめ
    light: 1.375,     // 軽い運動（週1〜2回）
    moderate: 1.55,   // 適度な運動（週3〜5回）
    active: 1.725     // 激しい運動・立ち仕事
  };

  const GOAL_OFFSETS = {
    lose: -350,       // ゆるやか減量
    maintain: 0,      // 健康維持
    gain: 280         // 筋力アップ・増量
  };

  const MEAL_TYPE_LABELS = {
    breakfast: '朝食',
    lunch: '昼食',
    dinner: '夕食',
    snack: '間食'
  };

  function guessMealType(dateObj) {
    const h = (dateObj || new Date()).getHours();
    if (h >= 5 && h < 10) return 'breakfast';
    if (h >= 10 && h < 15) return 'lunch';
    if (h >= 15 && h < 17) return 'snack';
    if (h >= 17 && h < 22) return 'dinner';
    return 'snack';
  }

  function getNextMealSlot(mealsToday) {
    const h = new Date().getHours();
    const types = new Set((mealsToday || []).map((m) => m.mealType));
    if (h < 10 && !types.has('breakfast')) return 'breakfast';
    if (h < 15 && !types.has('lunch')) return 'lunch';
    if (h >= 14 && h < 17 && types.has('lunch') && !types.has('snack')) return 'snack';
    if (h < 22 && !types.has('dinner')) return 'dinner';
    return 'snack';
  }

  /**
   * Mifflin-St Jeor 式で推奨カロリーとPFCを計算
   */
  function calculateRecommendedTargets(profile) {
    const weight = Math.max(30, Number(profile.weight) || 60);
    const height = Math.max(120, Number(profile.height) || 165);
    const age = Math.max(12, Number(profile.age) || 30);

    let bmr;
    if (profile.gender === 'male') {
      bmr = 10 * weight + 6.25 * height - 5 * age + 5;
    } else if (profile.gender === 'female') {
      bmr = 10 * weight + 6.25 * height - 5 * age - 161;
    } else {
      bmr = 10 * weight + 6.25 * height - 5 * age - 78;
    }

    const mult = ACTIVITY_MULTIPLIERS[profile.activity] || 1.375;
    const tdee = bmr * mult;
    const offset = GOAL_OFFSETS[profile.goal] || 0;
    const kcal = Math.max(1200, Math.round((tdee + offset) / 10) * 10);

    // 目的別の理想PFCバランス
    let pRatio = 0.22;
    let fRatio = 0.25;
    if (profile.goal === 'lose') {
      pRatio = 0.26;
      fRatio = 0.23;
    } else if (profile.goal === 'gain') {
      pRatio = 0.25;
      fRatio = 0.25;
    }
    const cRatio = 1 - pRatio - fRatio;

    const p = Math.round((kcal * pRatio) / 4);
    const f = Math.round((kcal * fRatio) / 9);
    const c = Math.round((kcal * cRatio) / 4);
    const fiber = profile.gender === 'male' ? 21 : 18;

    return { kcal, p, f, c, fiber, bmr: Math.round(bmr), tdee: Math.round(tdee) };
  }

  /**
   * 1日の食事＆運動サマリー計算（食事別集計・運動消費別集計・合算実質カロリー）
   */
  function summarizeDay(meals, targets, exercises) {
    const consumed = (meals || []).reduce(
      (acc, m) => {
        acc.kcal += Number(m.kcal) || 0;
        acc.p += Number(m.p) || 0;
        acc.f += Number(m.f) || 0;
        acc.c += Number(m.c) || 0;
        acc.fiber += Number(m.fiber) || 0;
        return acc;
      },
      { kcal: 0, p: 0, f: 0, c: 0, fiber: 0 }
    );

    consumed.kcal = Math.round(consumed.kcal);
    consumed.p = Math.round(consumed.p * 10) / 10;
    consumed.f = Math.round(consumed.f * 10) / 10;
    consumed.c = Math.round(consumed.c * 10) / 10;
    consumed.fiber = Math.round(consumed.fiber * 10) / 10;

    const burned = (exercises || []).reduce(
      (acc, ex) => {
        acc.kcal += Number(ex.kcal) || 0;
        acc.minutes += Number(ex.minutes) || 0;
        acc.count += 1;
        return acc;
      },
      { kcal: 0, minutes: 0, count: 0 }
    );
    burned.kcal = Math.round(burned.kcal);
    burned.minutes = Math.round(burned.minutes);

    // 合算（実質カロリー = 食事摂取 - 運動消費）
    const netKcal = consumed.kcal - burned.kcal;

    const remaining = {
      kcal: Math.round(targets.kcal - netKcal),
      mealOnlyKcal: Math.round(targets.kcal - consumed.kcal),
      p: Math.round((targets.p - consumed.p) * 10) / 10,
      f: Math.round((targets.f - consumed.f) * 10) / 10,
      c: Math.round((targets.c - consumed.c) * 10) / 10,
      fiber: Math.round((targets.fiber - consumed.fiber) * 10) / 10
    };

    const pct = {
      kcal: targets.kcal > 0 ? Math.round((Math.max(0, netKcal) / targets.kcal) * 100) : 0,
      mealKcal: targets.kcal > 0 ? Math.round((consumed.kcal / targets.kcal) * 100) : 0,
      p: targets.p > 0 ? Math.round((consumed.p / targets.p) * 100) : 0,
      f: targets.f > 0 ? Math.round((consumed.f / targets.f) * 100) : 0,
      c: targets.c > 0 ? Math.round((consumed.c / targets.c) * 100) : 0,
      fiber: targets.fiber > 0 ? Math.round((consumed.fiber / targets.fiber) * 100) : 0
    };

    const totalMacroKcal = consumed.p * 4 + consumed.f * 9 + consumed.c * 4;
    const pfcRatio =
      totalMacroKcal > 0
        ? {
            p: Math.round(((consumed.p * 4) / totalMacroKcal) * 100),
            f: Math.round(((consumed.f * 9) / totalMacroKcal) * 100),
            c: Math.round(((consumed.c * 4) / totalMacroKcal) * 100)
          }
        : { p: 0, f: 0, c: 0 };

    return {
      consumed,
      burned,
      netKcal,
      targets,
      remaining,
      pct,
      pfcRatio,
      isOver: remaining.kcal < 0,
      mealCount: (meals || []).length
    };
  }

  /**
   * 「あとどれくらい食べられるか」の直感ガイド生成
   */
  function getRemainingAllowanceGuide(summary) {
    const remKcal = summary.remaining.kcal;
    const remP = summary.remaining.p;
    const remF = summary.remaining.f;

    let level = 'plenty'; // plenty | moderate | light | done | over
    let badge = '';
    let headline = '';
    let advice = '';
    const equivalents = [];

    if (remKcal >= 900) {
      level = 'plenty';
      badge = 'まだ余裕たっぷり';
      headline = 'しっかり1〜2食分食べられます';
      advice = '定食や主食＋主菜＋副菜のそろった食事でバランスよくエネルギーを補給しましょう。';
      equivalents.push(
        { icon: '🍱', label: '焼き魚定食', count: `約${(remKcal / 615).toFixed(1)}食分` },
        { icon: '🍙', label: '鮭おにぎり', count: `約${Math.floor(remKcal / 182)}個分` },
        { icon: '🥗', label: 'サラダチキン', count: `約${Math.floor(remKcal / 118)}個分` }
      );
    } else if (remKcal >= 500) {
      level = 'moderate';
      badge = 'あとしっかり1食OK';
      headline = 'バランス定食1食分がぴったり';
      advice =
        remP >= 25
          ? `たんぱく質があと${Math.round(remP)}g必要です。魚・鶏むね・豆腐など主菜を中心に選ぶと完璧です。`
          : remF < 12
          ? '脂質の残りが少なめなので、焼き物・蒸し物・和食中心がおすすめです。'
          : '主食とたんぱく質・野菜を組み合わせた1食にちょうど良い残り枠です。';
      equivalents.push(
        { icon: '🍱', label: 'バランス定食', count: '1食分ぴったり' },
        { icon: '🍙', label: 'おにぎり', count: `約${(remKcal / 182).toFixed(1)}個分` },
        { icon: '🍜', label: 'ざるそば', count: `約${(remKcal / 320).toFixed(1)}人前` }
      );
    } else if (remKcal >= 200) {
      level = 'light';
      badge = '軽めの1食・間食向け';
      headline = 'ヘルシーな軽食やおかず中心が◎';
      advice =
        remP >= 15
          ? `残り${remKcal}kcalでたんぱく質を補うなら、サラダチキン・ギリシャヨーグルト・ゆで卵・豆腐スープが最強です。`
          : '野菜スープ・おにぎり1個・ヨーグルトなど軽めに整えると今日の目標にぴったり収まります。';
      equivalents.push(
        { icon: '🍙', label: '鮭おにぎり', count: `約${(remKcal / 182).toFixed(1)}個分` },
        { icon: '🍗', label: 'サラダチキン', count: `約${(remKcal / 118).toFixed(1)}個分` },
        { icon: '🥚', label: 'ゆで卵', count: `約${Math.floor(remKcal / 76)}個分` }
      );
    } else if (remKcal >= 0) {
      level = 'done';
      badge = '今日の目標にほぼ到達！';
      headline = remKcal === 0 ? '目標カロリーぴったりです！' : `あと ${remKcal} kcal（軽食・飲み物程度）`;
      advice = '素晴らしいコントロールです！お腹が空いたら温かい味噌汁・ハーブティー・枝豆・キウイなどで軽やかに締めましょう。';
      equivalents.push(
        { icon: '🥣', label: 'わかめ味噌汁', count: `${Math.max(1, Math.floor(remKcal / 54))}杯分` },
        { icon: '🥚', label: 'ゆで卵', count: `${Math.floor(remKcal / 76)}個分` },
        { icon: '☕', label: '無糖のお茶・珈琲', count: 'いつでもOK' }
      );
    } else {
      level = 'over';
      const over = Math.abs(remKcal);
      badge = `${over} kcal オーバー`;
      headline = '今日は少し多め（明日でゆるく調整OK）';
      advice =
        over <= 250
          ? '誤差の範囲内です！気にしすぎず、水分をしっかり摂って明日の朝食を少し軽めにすれば大丈夫です。'
          : '美味しく食べられた日はそれでOK！次の食事は野菜・汁物・低脂質たんぱく質中心にして、2〜3日単位で平均を整えましょう。';
      equivalents.push(
        { icon: '🚶', label: 'ウォーキング換算', count: `約${Math.round(over / 4)}分` },
        { icon: '🍵', label: '今のおすすめ', count: '温かいお茶・水' },
        { icon: '📅', label: '明日の調整目安', count: `-${Math.min(250, Math.round(over / 2))}kcal` }
      );
    }

    // 一番不足している栄養素を特定
    const deficits = [
      { key: 'p', label: 'たんぱく質', rem: summary.remaining.p, pct: summary.pct.p, unit: 'g' },
      { key: 'fiber', label: '食物繊維', rem: summary.remaining.fiber, pct: summary.pct.fiber, unit: 'g' },
      { key: 'c', label: '炭水化物', rem: summary.remaining.c, pct: summary.pct.c, unit: 'g' },
      { key: 'f', label: '脂質', rem: summary.remaining.f, pct: summary.pct.f, unit: 'g' }
    ].sort((a, b) => a.pct - b.pct);

    if (summary.burned && summary.burned.kcal > 0) {
      advice = `🔥 運動・ストレッチで -${summary.burned.kcal.toLocaleString()}kcal 消費したぶんを合算済みです！ ` + advice;
    }

    return {
      level,
      badge,
      headline,
      advice,
      equivalents,
      topDeficit: deficits[0]
    };
  }

  /**
   * 次に食べるおすすめメニューのスコアリング選出
   */
  function getNextMealRecommendations(summary, options) {
    const opts = options || {};
    const filterTag = opts.tag || 'すべて';
    const mealsToday = opts.mealsToday || [];
    const nextSlot = getNextMealSlot(mealsToday);
    const remKcal = summary.remaining.kcal;
    const remP = summary.remaining.p;
    const remF = summary.remaining.f;
    const remC = summary.remaining.c;
    const remFiber = summary.remaining.fiber;

    // 次の1食に理想的なカロリー予算
    let idealKcal;
    if (remKcal <= 0) {
      idealKcal = 120;
    } else if (remKcal <= 250) {
      idealKcal = remKcal;
    } else if (remKcal <= 650) {
      idealKcal = Math.round(remKcal * 0.9);
    } else if (remKcal <= 1100) {
      idealKcal = Math.round(remKcal * 0.58);
    } else {
      idealKcal = 580;
    }

    const eatenNames = mealsToday.map((m) => (m.name || '').toLowerCase());

    let candidates = NS.RECOMMENDATIONS.slice();
    if (filterTag !== 'すべて') {
      candidates = candidates.filter((item) => item.tag === filterTag);
    }

    const scored = candidates.map((item) => {
      let score = 50;
      const reasons = [];

      // 1. カロリー適合度
      if (remKcal > 0) {
        if (item.kcal <= remKcal) {
          const diff = Math.abs(item.kcal - idealKcal);
          score += Math.max(0, 35 - diff * 0.08);
          if (item.kcal <= remKcal && diff <= 120) {
            reasons.push(`残り${remKcal}kcalにぴったり収まります`);
          }
        } else {
          // 残りカロリーをオーバーする場合は大きく減点
          score -= 45 + (item.kcal - remKcal) * 0.15;
        }
      } else {
        // すでにオーバー時は超低カロリーを優先
        score += Math.max(-40, 30 - item.kcal * 0.15);
        if (item.kcal <= 170) {
          reasons.push('超低カロリーで調整日にぴったり');
        }
      }

      // 2. たんぱく質不足の補完
      if (remP >= 20 && item.p >= 22) {
        score += 22;
        reasons.push(`不足しがちなたんぱく質を${item.p}g補給`);
      } else if (remP >= 10 && item.p >= 10) {
        score += 12;
        if (reasons.length === 0) reasons.push(`たんぱく質${item.p}gをしっかり確保`);
      }

      // 3. 脂質コントロール
      if (remF <= 12 && item.f <= 10) {
        score += 18;
        reasons.push(`低脂質(${item.f}g)でバランスを整えます`);
      } else if (remF <= 10 && item.f > 18) {
        score -= 22;
      }

      // 4. 食物繊維の補完
      if (remFiber >= 8 && item.fiber >= 4.5) {
        score += 12;
        reasons.push(`食物繊維${item.fiber}gで満足感アップ`);
      }

      // 5. 炭水化物コントロール
      if (remC <= 30 && item.c > 60) {
        score -= 15;
      }

      // 6. 時間帯（朝/昼/夕/間食）との相性
      if (item.mealTypes && item.mealTypes.includes(nextSlot)) {
        score += 12;
      }

      // 7. 今日すでに食べたものと被っていたら減点
      const lowered = item.name.toLowerCase();
      if (eatenNames.some((en) => en && (en.includes(lowered.slice(0, 4)) || lowered.includes(en.slice(0, 4))))) {
        score -= 18;
      }

      const reasonText =
        reasons.length > 0
          ? reasons.slice(0, 2).join('・')
          : `${item.kcal}kcal・P${item.p}gでバランス良く満たされます`;

      return {
        ...item,
        score,
        matchReason: reasonText,
        fitsBudget: remKcal <= 0 ? item.kcal <= 170 : item.kcal <= remKcal
      };
    });

    scored.sort((a, b) => b.score - a.score);

    return {
      nextSlot,
      nextSlotLabel: MEAL_TYPE_LABELS[nextSlot] || '次の食事',
      idealKcal,
      items: scored.slice(0, opts.limit || 4)
    };
  }

  NS.Nutrition = {
    MEAL_TYPE_LABELS,
    guessMealType,
    getNextMealSlot,
    calculateRecommendedTargets,
    summarizeDay,
    getRemainingAllowanceGuide,
    getNextMealRecommendations
  };
})(window.NutriSnap);
