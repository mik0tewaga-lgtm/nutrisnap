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
    if (h < 23 && !types.has('dinner')) return 'dinner';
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
      badge = '余裕あり';
      headline = 'あと1〜2食しっかり食べられます';
      advice = '定食など、主食・主菜・副菜がそろう食事でバランスよく補給しましょう。';
      equivalents.push(
        { icon: '🍱', label: '焼き魚定食', count: `約${(remKcal / 615).toFixed(1)}食分` },
        { icon: '🍙', label: '鮭おにぎり', count: `約${Math.floor(remKcal / 182)}個分` },
        { icon: '🥗', label: 'サラダチキン', count: `約${Math.floor(remKcal / 118)}個分` }
      );
    } else if (remKcal >= 500) {
      level = 'moderate';
      badge = 'あと1食OK';
      headline = 'バランス定食1食分がちょうどよい目安です';
      advice =
        remP >= 25
          ? `たんぱく質があと${Math.round(remP)}g必要です。魚・鶏むね・豆腐などの主菜を中心に選ぶと整います。`
          : remF < 12
          ? '脂質の残りが少なめなので、焼き物・蒸し物や和食中心がおすすめです。'
          : '主食・たんぱく質・野菜を組み合わせた1食にちょうどよい残り枠です。';
      equivalents.push(
        { icon: '🍱', label: 'バランス定食', count: '1食分ぴったり' },
        { icon: '🍙', label: 'おにぎり', count: `約${(remKcal / 182).toFixed(1)}個分` },
        { icon: '🍜', label: 'ざるそば', count: `約${(remKcal / 320).toFixed(1)}人前` }
      );
    } else if (remKcal >= 200) {
      level = 'light';
      badge = '軽食・間食向け';
      headline = '軽めの食事やおかず中心がおすすめです';
      advice =
        remP >= 15
          ? `残り${remKcal}kcalでたんぱく質を補うなら、サラダチキン・ギリシャヨーグルト・ゆで卵・豆腐スープがぴったりです。`
          : '野菜スープ・おにぎり1個・ヨーグルトなどで軽めに整えると目標に収まります。';
      equivalents.push(
        { icon: '🍙', label: '鮭おにぎり', count: `約${(remKcal / 182).toFixed(1)}個分` },
        { icon: '🍗', label: 'サラダチキン', count: `約${(remKcal / 118).toFixed(1)}個分` },
        { icon: '🥚', label: 'ゆで卵', count: `約${Math.floor(remKcal / 76)}個分` }
      );
    } else if (remKcal >= 0) {
      level = 'done';
      badge = 'ほぼ目標どおり';
      headline = remKcal === 0 ? '今日の目標にぴったりです' : `残り ${remKcal} kcal（軽食・飲み物程度）`;
      advice = 'とても良いペースです。小腹が空いたら味噌汁・枝豆・キウイや無糖の飲み物で軽やかに締めましょう。';
      equivalents.push(
        { icon: '🥣', label: 'わかめ味噌汁', count: `${Math.max(1, Math.floor(remKcal / 54))}杯分` },
        { icon: '🥚', label: 'ゆで卵', count: `${Math.floor(remKcal / 76)}個分` },
        { icon: '☕', label: '無糖のお茶・珈琲', count: 'いつでもOK' }
      );
    } else {
      level = 'over';
      const over = Math.abs(remKcal);
      badge = `${over} kcal 超過`;
      headline = '今日は少し多め（明日ゆるく調整すればOK）';
      advice =
        over <= 250
          ? '誤差の範囲内です。気にしすぎず、明日の食事を少し軽めにするだけで十分整います。'
          : '美味しく食べられた日はそれでOK。次の食事は野菜・汁物・低脂質な主菜を中心にして、数日単位で整えましょう。';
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
      advice = `🔥 運動で ${summary.burned.kcal.toLocaleString()} kcal 消費した分を反映済みです。` + advice;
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
   * 次に食べるおすすめメニューのスコアリング選出（時間帯・残り食数に応じた1食予算計算）
   */
  function getNextMealRecommendations(summary, options) {
    const opts = options || {};
    const filterTag = opts.tag || 'すべて';
    const mealsToday = opts.mealsToday || [];
    const prefText = (opts.preference || '').trim().toLowerCase();
    const nextSlot = opts.slotOverride || getNextMealSlot(mealsToday);
    const remKcal = summary.remaining.kcal;
    const remP = summary.remaining.p;
    const remF = summary.remaining.f;
    const remC = summary.remaining.c;
    const remFiber = summary.remaining.fiber;
    const types = new Set(mealsToday.map((m) => m.mealType));
    const hasDinnerLogged = types.has('dinner');

    // 時間帯と残り食数に応じた「次の1食の適正予算」を計算
    let idealKcal;
    let budgetNote = '';
    if (remKcal <= 0) {
      idealKcal = 120;
      budgetNote = '目標オーバー中のため超低カロリー調整';
    } else if (nextSlot === 'snack') {
      if (!hasDinnerLogged) {
        idealKcal = remKcal <= 100 ? remKcal : Math.min(200, Math.max(80, Math.round(remKcal * 0.22)));
        budgetNote = '夕食分のカロリーを残した軽めのおやつ目安';
      } else {
        idealKcal = Math.min(240, remKcal);
        budgetNote = '夕食後の軽め調整目安';
      }
    } else if (nextSlot === 'breakfast') {
      idealKcal = remKcal <= 260 ? remKcal : Math.min(520, Math.max(250, Math.round(remKcal * 0.27)));
      budgetNote = '昼食・夕食の分を残した朝食目安';
    } else if (nextSlot === 'lunch') {
      if (!hasDinnerLogged) {
        idealKcal = remKcal <= 220 ? remKcal : Math.min(680, Math.round(remKcal * 0.45));
        budgetNote = '夕食分(約55%)を残した昼食目安';
      } else {
        idealKcal = remKcal <= 250 ? remKcal : Math.min(720, Math.round(remKcal * 0.9));
        budgetNote = '残り枠に合わせた昼食目安';
      }
    } else {
      // dinner（1日の最後のメイン食事：残り枠をしっかり活用）
      idealKcal = remKcal <= 250 ? remKcal : Math.min(780, Math.round(remKcal * 0.92));
      budgetNote = '1日の残り枠に合わせる夕食目安';
    }

    const slotShare = remKcal > 0 ? Math.min(1, Math.max(0.2, idealKcal / remKcal)) : 0.4;
    const slotP = Math.max(0, remP * slotShare);
    const slotF = remF * slotShare;
    const slotC = remC * slotShare;
    const slotFiber = Math.max(0, remFiber * slotShare);

    const eatenNames = mealsToday.map((m) => (m.name || '').toLowerCase());

    let candidates = NS.RECOMMENDATIONS.slice();
    if (filterTag !== 'すべて') {
      candidates = candidates.filter((item) => item.tag === filterTag);
    }

    const scored = candidates.map((item) => {
      let score = 50;
      const reasons = [];
      const maxAllowed = remKcal > 0 ? Math.min(remKcal, Math.max(idealKcal + 90, Math.round(idealKcal * 1.2))) : 170;
      const fitTolerance = Math.max(120, Math.round(idealKcal * 0.32));

      // 1. カロリー適合度（次の1食の適正予算に近いほど高評価）
      if (remKcal > 0) {
        if (item.kcal <= maxAllowed) {
          const diff = Math.abs(item.kcal - idealKcal);
          score += Math.max(0, 38 - diff * 0.11);
          if (diff <= fitTolerance) {
            reasons.push(
              nextSlot === 'dinner' && remKcal <= 850
                ? `残り${remKcal}kcalにぴったり収まります`
                : `${MEAL_TYPE_LABELS[nextSlot] || '次'}の目安(${idealKcal}kcal)にぴったり`
            );
          }
        } else if (item.kcal <= remKcal) {
          // 1日の残り枠内だが、この1食としてはやや重め（次の食の分を圧迫）
          score -= 18 + (item.kcal - idealKcal) * 0.08;
        } else {
          // 1日の残りカロリーをオーバーする場合は大きく減点
          score -= 50 + (item.kcal - remKcal) * 0.15;
        }
      } else {
        // すでにオーバー時は超低カロリーを優先
        score += Math.max(-40, 32 - item.kcal * 0.16);
        if (item.kcal <= 170) {
          reasons.push('超低カロリーで調整日にぴったり');
        }
      }

      // 2. たんぱく質不足の補完（この1食の配分に対して評価）
      if (slotP >= 18 && item.p >= 22) {
        score += 22;
        reasons.push(`不足しがちなたんぱく質を${item.p}g補給`);
      } else if (slotP >= 10 && item.p >= 10) {
        score += 12;
        if (reasons.length === 0) reasons.push(`たんぱく質${item.p}gをしっかり確保`);
      }

      // 3. 脂質コントロール
      if (slotF <= 10 && item.f <= 10) {
        score += 18;
        reasons.push(`低脂質(${item.f}g)でバランスを整えます`);
      } else if (slotF <= 8 && item.f > 18) {
        score -= 22;
      }

      // 4. 食物繊維の補完
      if (slotFiber >= 4 && item.fiber >= 4.5) {
        score += 12;
        reasons.push(`食物繊維${item.fiber}gで満足感アップ`);
      }

      // 5. 炭水化物コントロール
      if (slotC <= 25 && item.c > 60) {
        score -= 15;
      }

      // 6. 時間帯（朝/昼/夕/間食）との相性
      if (item.mealTypes && item.mealTypes.includes(nextSlot)) {
        score += 16;
      } else if (nextSlot === 'snack') {
        score -= 16;
      }

      // 7. キーワード希望との一致（ローカル検索強化）
      if (prefText) {
        const hay = `${item.name} ${item.tip || ''} ${item.tag || ''}`.toLowerCase();
        const keywords = prefText.split(/[\s　、,・]+/).filter((k) => k.length >= 2);
        if (keywords.some((k) => hay.includes(k))) {
          score += 22;
          reasons.unshift('ご希望条件にマッチ');
        }
      }

      // 8. 今日すでに食べたものと被っていたら減点
      const lowered = item.name.toLowerCase();
      if (eatenNames.some((en) => en && (en.includes(lowered.slice(0, 4)) || lowered.includes(en.slice(0, 4))))) {
        score -= 18;
      }

      const reasonText =
        reasons.length > 0
          ? reasons.slice(0, 2).join('・')
          : `${item.kcal}kcal・P${item.p}gでバランス良く満たされます`;

      const fitsBudget =
        remKcal <= 0
          ? item.kcal <= 170
          : item.kcal <= maxAllowed && Math.abs(item.kcal - idealKcal) <= fitTolerance;

      return {
        ...item,
        mealSlot: nextSlot,
        score,
        matchReason: reasonText,
        fitsBudget
      };
    });

    scored.sort((a, b) => b.score - a.score);

    return {
      nextSlot,
      nextSlotLabel: MEAL_TYPE_LABELS[nextSlot] || '次の食事',
      idealKcal,
      budgetNote,
      items: scored.slice(0, opts.limit || 4)
    };
  }

  /**
   * 残りカロリー・PFCを「昼食＋夕食」に分割しておすすめメニューを選出
   */
  function getSplitMealRecommendations(summary, options) {
    const opts = options || {};
    const filterTag = opts.tag || 'すべて';
    const mealsToday = opts.mealsToday || [];
    const lunchRatio = Math.min(0.7, Math.max(0.3, Number(opts.lunchRatio) || 0.45));
    const dinnerRatio = Math.round((1 - lunchRatio) * 100) / 100;
    const limitPerSlot = opts.limitPerSlot || 2;

    const remKcal = summary.remaining.kcal;
    const remP = summary.remaining.p;
    const remF = summary.remaining.f;
    const remC = summary.remaining.c;
    const remFiber = summary.remaining.fiber;

    const lunchBudgetKcal = remKcal > 0 ? Math.round(remKcal * lunchRatio) : 160;
    const dinnerBudgetKcal = remKcal > 0 ? Math.max(0, remKcal - lunchBudgetKcal) : 160;

    const eatenNames = mealsToday.map((m) => (m.name || '').toLowerCase());
    const hasLunchLogged = mealsToday.some((m) => m.mealType === 'lunch');
    const hasDinnerLogged = mealsToday.some((m) => m.mealType === 'dinner');

    let baseCandidates = NS.RECOMMENDATIONS.slice();
    if (filterTag !== 'すべて') {
      baseCandidates = baseCandidates.filter((item) => item.tag === filterTag);
    }

    function scoreForSlot(candidates, slot, budgetKcal, ratio, excludeIds) {
      const slotP = Math.max(0, remP * ratio);
      const slotF = remF * ratio;
      const slotC = remC * ratio;
      const slotFiber = Math.max(0, remFiber * ratio);
      const slotLabel = slot === 'lunch' ? '昼食' : '夕食';

      const scored = candidates
        .filter((item) => !excludeIds.has(item.id))
        .map((item) => {
          let score = 50;
          const reasons = [];

          if (remKcal > 0) {
            const maxAllowed = Math.max(budgetKcal + 80, Math.round(budgetKcal * 1.15));
            const diff = Math.abs(item.kcal - budgetKcal);
            if (item.kcal <= maxAllowed) {
              score += Math.max(0, 38 - diff * 0.11);
              if (diff <= 110) {
                reasons.push(`${slotLabel}目安(${budgetKcal}kcal)にぴったり`);
              } else if (item.kcal <= budgetKcal) {
                reasons.push(`${slotLabel}枠(${budgetKcal}kcal)に余裕をもって収まります`);
              }
            } else {
              score -= 38 + (item.kcal - budgetKcal) * 0.14;
            }
          } else {
            score += Math.max(-40, 30 - item.kcal * 0.15);
            if (item.kcal <= 180) {
              reasons.push('超低カロリーで調整日にぴったり');
            }
          }

          if (slotP >= 15 && item.p >= 18) {
            score += 20;
            reasons.push(`たんぱく質${item.p}g補給`);
          } else if (slotP >= 8 && item.p >= 10) {
            score += 10;
          }

          if (slotF <= 10 && item.f <= 10) {
            score += 16;
            reasons.push(`低脂質(${item.f}g)`);
          } else if (slotF <= 8 && item.f > 18) {
            score -= 20;
          }

          if (slotFiber >= 4 && item.fiber >= 4) {
            score += 10;
            if (reasons.length < 2) reasons.push(`食物繊維${item.fiber}g`);
          }

          if (slotC <= 25 && item.c > 65) {
            score -= 14;
          }

          if (item.mealTypes && item.mealTypes.includes(slot)) {
            score += 14;
          }

          const lowered = item.name.toLowerCase();
          if (eatenNames.some((en) => en && (en.includes(lowered.slice(0, 4)) || lowered.includes(en.slice(0, 4))))) {
            score -= 18;
          }

          const reasonText =
            reasons.length > 0
              ? reasons.slice(0, 2).join('・')
              : `${item.kcal}kcal・P${item.p}gで${slotLabel}にバランス良好`;

          return {
            ...item,
            mealSlot: slot,
            score,
            matchReason: reasonText,
            fitsBudget: remKcal <= 0 ? item.kcal <= 180 : item.kcal <= Math.max(budgetKcal + 80, Math.round(budgetKcal * 1.15))
          };
        });

      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, limitPerSlot);
    }

    const lunchItems = scoreForSlot(baseCandidates, 'lunch', lunchBudgetKcal, lunchRatio, new Set());
    const usedIds = new Set(lunchItems.map((it) => it.id));
    let dinnerItems = scoreForSlot(baseCandidates, 'dinner', dinnerBudgetKcal, dinnerRatio, usedIds);
    // 絞り込みカテゴリで候補が少ない場合は重複を許容してフォールバック
    if (dinnerItems.length === 0 && baseCandidates.length > 0) {
      dinnerItems = scoreForSlot(baseCandidates, 'dinner', dinnerBudgetKcal, dinnerRatio, new Set());
    }

    let combo = null;
    if (lunchItems.length > 0 && dinnerItems.length > 0) {
      const l = lunchItems[0];
      const d = dinnerItems[0];
      const totalKcal = Math.round(l.kcal + d.kcal);
      combo = {
        lunchName: l.name,
        dinnerName: d.name,
        lunchKcal: l.kcal,
        dinnerKcal: d.kcal,
        kcal: totalKcal,
        p: Math.round((l.p + d.p) * 10) / 10,
        f: Math.round((l.f + d.f) * 10) / 10,
        c: Math.round((l.c + d.c) * 10) / 10,
        fiber: Math.round(((l.fiber || 0) + (d.fiber || 0)) * 10) / 10,
        remainingAfter: Math.round(remKcal - totalKcal)
      };
    }

    return {
      lunchRatio,
      dinnerRatio,
      lunchBudgetKcal,
      dinnerBudgetKcal,
      lunchItems,
      dinnerItems,
      combo,
      hasLunchLogged,
      hasDinnerLogged
    };
  }

  /**
   * その日に食べた食事と運動を分析し、次に食べるものの具体的アドバイスを生成
   */
  function analyzeDayAndAdvise(summary, mealsToday, exercisesToday) {
    const meals = mealsToday || [];
    const nextSlot = getNextMealSlot(meals);
    const nextSlotLabel = MEAL_TYPE_LABELS[nextSlot] || '次の食事';
    const burnedKcal = summary.burned ? summary.burned.kcal : 0;

    if (meals.length === 0) {
      const tags = [{ text: '📝 記録待ち', tone: 'neutral' }];
      if (burnedKcal > 0) {
        tags.push({ text: `🔥 運動 ${burnedKcal}kcal消費`, tone: 'good' });
      }
      return {
        mode: 'local',
        nextSlotLabel,
        tags,
        diagnosis:
          burnedKcal > 0
            ? `今日はすでに運動で ${burnedKcal.toLocaleString()} kcal 消費しています。まだ食事の記録はありません。`
            : 'まだ今日の食事記録がありません。1食目を記録すると、食べた内容に合わせて次のおすすめアドバイスが自動で表示されます。',
        nextEat:
          burnedKcal > 0
            ? '運動後の回復に向けて、まずは「たんぱく質 20g前後＋主食（ごはん・おにぎり・パン等）」をしっかり補給しましょう。'
            : `まずは${nextSlotLabel}で「主食＋たんぱく質（卵・魚・肉・納豆・ヨーグルト等）」を組み合わせると、1日の代謝と満足感が安定します。`,
        caution: ''
      };
    }

    const joinedNames = meals.map((m) => m.name || '').join(' ');
    const hasRamenOrNoodle = /ラーメン|らーめん|二郎|家系|山岡家|つけ麺|まぜそば|油そば|担々麺|カップ麺|カップヌードル|袋麺|焼きそば|うどん|そば|パスタ|スパゲッティ/.test(joinedNames);
    const hasFriedOrHeavy = /唐揚げ|からあげ|ファミチキ|ななチキ|Lチキ|フライドチキン|とんかつ|カツ|天ぷら|かき揚げ|コロッケ|メンチ|フライ|ポテト|ハンバーガー|ビッグマック|マック|ケンタッキー|ピザ|カルビ|スペアリブ|角煮/.test(joinedNames);
    const hasSweetOrSnack = /メロンパン|デニッシュ|クロワッサン|ドーナツ|ケーキ|チョコ|ポテチ|ポテトチップス|アイス|スーパーカップ|パルム|クッキー|スナック|シュークリーム|プリン|エクレア|コーラ|カルピス|ミルクティー|エナジー/.test(joinedNames);
    const hasAlcohol = /ビール|ハイボール|チューハイ|レモンサワー|ワイン|日本酒/.test(joinedNames);
    const hasVegOrFish = /サラダ|野菜|ブロッコリー|ほうれん草|小松菜|トマト|キャベツ|味噌汁|豚汁|スープ|鍋|焼き魚|鮭|サバ|刺身|寿司|豆腐|納豆|枝豆|ひじき|きんぴら|オートミール/.test(joinedNames);

    const remKcal = summary.remaining.kcal;
    const remP = summary.remaining.p;
    const remF = summary.remaining.f;
    const remFiber = summary.remaining.fiber;
    const pctP = summary.pct.p;
    const pctF = summary.pct.f;
    const pctC = summary.pct.c;
    const pctFiber = summary.pct.fiber;

    const tags = [];
    const diagParts = [];
    const nextEatParts = [];
    const cautionParts = [];

    if (remKcal < 0) {
      tags.push({ text: `⚠️ ${Math.abs(remKcal)}kcal超過`, tone: 'danger' });
    } else if (remKcal <= 250) {
      tags.push({ text: `✅ 残り ${remKcal}kcal`, tone: 'good' });
    }

    const highFat = pctF >= 80 || summary.pfcRatio.f >= 35 || remF <= 12;
    if (highFat) {
      tags.push({ text: remF < 0 ? `⚠️ 脂質 ${Math.abs(remF).toFixed(0)}g超過` : `⚠️ 脂質高め (${pctF}%)`, tone: remF < 0 ? 'danger' : 'warn' });
    }
    if (hasRamenOrNoodle) {
      tags.push({ text: '🧂 塩分控えめ推奨', tone: 'warn' });
    }

    const lowProtein = remP >= 22 && pctP < 75;
    if (lowProtein) {
      tags.push({ text: `💪 たんぱく質 残り${Math.round(remP)}g`, tone: 'info' });
    } else if (pctP >= 75 && pctP <= 130) {
      tags.push({ text: '💪 たんぱく質 順調', tone: 'good' });
    }

    const lowFiber = remFiber >= 8 && pctFiber < 60;
    if (lowFiber) {
      tags.push({ text: '🥬 野菜・繊維不足', tone: 'info' });
    }

    const highCarb = pctC >= 85 || summary.pfcRatio.c >= 65;
    if (highCarb && !highFat) {
      tags.push({ text: '🍚 炭水化物やや多め', tone: 'warn' });
    }

    if (burnedKcal > 0) {
      tags.push({ text: `🔥 運動 ${burnedKcal}kcal反映`, tone: 'good' });
    }

    const patternLabels = [];
    if (hasRamenOrNoodle) patternLabels.push('麺類・ラーメン系');
    if (hasFriedOrHeavy) patternLabels.push('揚げ物・こってり系');
    if (hasSweetOrSnack) patternLabels.push('パン・甘いもの/間食');
    if (hasAlcohol) patternLabels.push('お酒');

    if (patternLabels.length > 0) {
      let line = `今日は${patternLabels.slice(0, 2).join('や')}が含まれており、`;
      if (highFat && hasRamenOrNoodle) {
        line += `脂質（目標の${pctF}%）と塩分が高めの傾向です。`;
      } else if (highFat) {
        line += `脂質が目標の${pctF}%まで進んでいます。`;
      } else if (highCarb) {
        line += '炭水化物（糖質）が中心のバランスになっています。';
      } else {
        line += `ここまでの食事は計 ${summary.consumed.kcal.toLocaleString()} kcal です。`;
      }
      diagParts.push(line);
    } else if (hasVegOrFish && !highFat && pctP >= 40) {
      diagParts.push('ここまでは魚・野菜・高たんぱく食材が入った、とても良いバランスです！');
    } else {
      diagParts.push(`ここまで ${meals.length}食（計 ${summary.consumed.kcal.toLocaleString()} kcal）を記録しています。`);
    }

    const lacking = [];
    if (lowProtein) lacking.push(`たんぱく質（残り${Math.round(remP)}g）`);
    if (lowFiber) lacking.push(`食物繊維（残り${Math.round(remFiber)}g）`);
    if (lacking.length > 0) {
      diagParts.push(`一方、${lacking.join('と')}がまだ不足気味です。`);
    }
    if (burnedKcal > 0) {
      diagParts.push(`運動で ${burnedKcal} kcal 消費できているのも素晴らしいです！`);
    }

    if (remKcal <= 0) {
      nextEatParts.push(
        `すでに今日の目標を少し上回っているため、次の${nextSlotLabel}は「温かい味噌汁・わかめスープ・冷奴・枝豆・無糖のお茶」など胃腸に優しい低カロリー食材で軽く整えるのがおすすめです。`
      );
      cautionParts.push('脂質や糖質の多い夜食・間食は控え、明日〜2日かけてゆるく平均を整えましょう。');
    } else if (remKcal <= 250) {
      if (lowProtein) {
        nextEatParts.push(
          `残り ${remKcal} kcal でたんぱく質を補うなら「サラダチキン・ギリシャヨーグルト・ゆで卵・冷奴」など低脂質＆高たんぱくな軽食がぴったりです。`
        );
      } else {
        nextEatParts.push(
          `残り ${remKcal} kcal と目標間近なので、「野菜スープ・味噌汁・おにぎり1個・果物」などで軽やかに締めると綺麗に収まります。`
        );
      }
    } else if (highFat && lowProtein) {
      nextEatParts.push(
        `次の${nextSlotLabel}は「低脂質＋高たんぱく」が最優先！鶏むね肉・ささみ・赤身の刺身（まぐろ等）・焼き鮭・豆腐・納豆を中心に選びましょう。`
      );
    } else if (highFat) {
      nextEatParts.push(
        `次の${nextSlotLabel}は「脂質控えめの和食・蒸し料理」がおすすめ。そば・焼き魚・お茶漬け・野菜スープなどでさっぱり整えましょう。`
      );
    } else if (lowProtein && highCarb) {
      nextEatParts.push(
        `炭水化物が先行しているため、次の${nextSlotLabel}は「主菜（肉・魚・卵・大豆）メイン＋ごはん少なめ」にすると1日のPFCバランスが一気に整います。`
      );
    } else if (lowProtein) {
      nextEatParts.push(
        `次の${nextSlotLabel}はたんぱく質（残り${Math.round(remP)}g）をしっかり補給できる「焼き魚定食・海鮮丼・親子丼・鶏むね料理」などがぴったりです。`
      );
    } else if (lowFiber) {
      nextEatParts.push(
        `次の${nextSlotLabel}は「具だくさん味噌汁・豚汁・サラダ・きのこ・海藻・玄米/もち麦」など食物繊維をプラスするとさらに理想的です。`
      );
    } else {
      nextEatParts.push(
        `とても良いペースです！次の${nextSlotLabel}は残り ${remKcal.toLocaleString()} kcal の範囲で、主食＋主菜＋野菜のそろった定食スタイルがおすすめです。`
      );
    }

    if (remKcal > 0) {
      if (hasRamenOrNoodle && highFat) {
        cautionParts.push('揚げ物・マヨネーズ系・濃い味付けは控えめにし、野菜・海藻と水分で塩分リセットを意識しましょう。');
      } else if (highFat) {
        cautionParts.push('揚げ物・クリーム系・菓子パン・マヨネーズなど脂質の多いメニューは控えめにすると綺麗に収まります。');
      } else if (hasRamenOrNoodle) {
        cautionParts.push('塩分が多めになりやすいため、次は薄味＆野菜や果物を少し添えるとむくみ予防になります。');
      } else if (highCarb) {
        cautionParts.push('麺＋丼の重ね食べや甘い飲み物は控え、おかず中心で満足感を出すのがコツです。');
      } else if (hasAlcohol) {
        cautionParts.push('お酒を飲んだ日は水分をしっかり摂り、おつまみは枝豆・冷奴・焼き鳥（塩）など低脂質にすると翌朝スッキリします。');
      }
    }

    if (tags.length === 0) {
      tags.push({ text: '✨ バランス良好', tone: 'good' });
    }

    return {
      mode: 'local',
      nextSlotLabel,
      tags: tags.slice(0, 4),
      diagnosis: diagParts.join(' '),
      nextEat: nextEatParts.join(' '),
      caution: cautionParts.join(' ')
    };
  }

  /**
   * 3食記録した日の「本日の食事評価（100点スコア・S〜Dランク・総評）」を算出
   * 解放条件: 朝・昼・夕の3食が揃ったとき、または夕食を含む3件以上の食事を記録したとき
   */
  function evaluateDailyMeals(summary, mealsToday, exercisesToday) {
    const meals = Array.isArray(mealsToday) ? mealsToday : [];
    const mealCount = meals.length;
    const slotSet = new Set(meals.map((m) => m.mealType));
    const mainSlots = ['breakfast', 'lunch', 'dinner'].filter((s) => slotSet.has(s)).length;
    const hasThreeMainSlots = mainSlots === 3;
    const hasDinner = slotSet.has('dinner');
    const unlocked = hasThreeMainSlots || (mealCount >= 3 && hasDinner);

    if (!unlocked) {
      return {
        unlocked: false,
        mealCount,
        hasThreeMainSlots,
        remainingMealsToUnlock: Math.max(1, 3 - mainSlots)
      };
    }

    const targets = summary.targets || { kcal: 1850, p: 95, f: 55, c: 240, fiber: 18 };
    const consumed = summary.consumed || { kcal: 0, p: 0, f: 0, c: 0, fiber: 0 };
    const burnedKcal = summary.burned ? summary.burned.kcal : 0;
    const netKcal = summary.netKcal !== undefined ? summary.netKcal : consumed.kcal - burnedKcal;

    // 1. カロリー適正度 (20点)
    const kcalRatio = netKcal / Math.max(1, targets.kcal);
    let kcalScore = 2;
    let kcalStatus = 'warn';
    if (kcalRatio >= 0.9 && kcalRatio <= 1.08) {
      kcalScore = 20;
      kcalStatus = 'great';
    } else if ((kcalRatio >= 0.82 && kcalRatio < 0.9) || (kcalRatio > 1.08 && kcalRatio <= 1.15)) {
      kcalScore = 16;
      kcalStatus = 'good';
    } else if ((kcalRatio >= 0.72 && kcalRatio < 0.82) || (kcalRatio > 1.15 && kcalRatio <= 1.25)) {
      kcalScore = 11;
      kcalStatus = 'fair';
    } else if ((kcalRatio >= 0.6 && kcalRatio < 0.72) || (kcalRatio > 1.25 && kcalRatio <= 1.4)) {
      kcalScore = 6;
      kcalStatus = 'warn';
    }

    // 2. たんぱく質達成度 (20点)
    const pRatio = consumed.p / Math.max(1, targets.p);
    let pScore = 4;
    let pStatus = 'warn';
    if (pRatio >= 0.85 && pRatio <= 1.35) {
      pScore = 20;
      pStatus = 'great';
    } else if ((pRatio >= 0.72 && pRatio < 0.85) || (pRatio > 1.35 && pRatio <= 1.6)) {
      pScore = 15;
      pStatus = 'good';
    } else if ((pRatio >= 0.55 && pRatio < 0.72) || pRatio > 1.6) {
      pScore = 10;
      pStatus = 'fair';
    }

    // 3. 脂質コントロール (20点)
    const fRatio = consumed.f / Math.max(1, targets.f);
    let fScore = 3;
    let fStatus = 'warn';
    if (fRatio >= 0.6 && fRatio <= 1.1) {
      fScore = 20;
      fStatus = 'great';
    } else if ((fRatio >= 0.45 && fRatio < 0.6) || (fRatio > 1.1 && fRatio <= 1.25)) {
      fScore = 15;
      fStatus = 'good';
    } else if (fRatio < 0.45 || (fRatio > 1.25 && fRatio <= 1.45)) {
      fScore = 9;
      fStatus = 'fair';
    }

    // 4. 炭水化物＆食物繊維 (20点 = C10点 + 繊維10点)
    const cRatio = consumed.c / Math.max(1, targets.c);
    let cPart = 2;
    if (cRatio >= 0.75 && cRatio <= 1.15) cPart = 10;
    else if ((cRatio >= 0.6 && cRatio < 0.75) || (cRatio > 1.15 && cRatio <= 1.3)) cPart = 7;
    else if ((cRatio >= 0.45 && cRatio < 0.6) || (cRatio > 1.3 && cRatio <= 1.45)) cPart = 4;

    const fiberRatio = consumed.fiber / Math.max(1, targets.fiber);
    let fiberPart = 2;
    if (fiberRatio >= 0.85) fiberPart = 10;
    else if (fiberRatio >= 0.65) fiberPart = 7;
    else if (fiberRatio >= 0.45) fiberPart = 4;

    const cfScore = cPart + fiberPart;
    const cfStatus = cfScore >= 17 ? 'great' : cfScore >= 13 ? 'good' : cfScore >= 9 ? 'fair' : 'warn';

    // 5. 食事リズム＆バランス (20点)
    const rhythmPart = mainSlots === 3 ? 12 : mainSlots === 2 ? 8 : 4;

    const joinedNames = meals.map((m) => m.name || '').join(' ');
    const hasHealthyFood = /サラダ|野菜|ブロッコリー|ほうれん草|小松菜|トマト|キャベツ|味噌汁|豚汁|スープ|鍋|おでん|焼き魚|鮭|サバ|刺身|寿司|豆腐|納豆|枝豆|ひじき|オートミール|玄米|ヨーグルト|果物/.test(joinedNames);
    const hasHeavyFood = /ラーメン|二郎|家系|唐揚げ|ファミチキ|とんかつ|カツ|天ぷら|ハンバーガー|ピザ|カルビ|ポテチ|ケーキ/.test(joinedNames);

    let qualityPart = 0;
    if (hasHealthyFood) qualityPart += 5;
    if (burnedKcal >= 50) qualityPart += 3;
    else if (!hasHeavyFood) qualityPart += 3;
    const rhythmScore = Math.min(20, rhythmPart + qualityPart);
    const rhythmStatus = rhythmScore >= 17 ? 'great' : rhythmScore >= 13 ? 'good' : rhythmScore >= 9 ? 'fair' : 'warn';

    const score = Math.min(100, Math.max(0, Math.round(kcalScore + pScore + fScore + cfScore + rhythmScore)));

    let rank = 'D';
    let rankLabel = '美味しく楽しんだ1日！明日からゆるくリセット';
    if (score >= 90) {
      rank = 'S';
      rankLabel = '理想のパーフェクトバランス！';
    } else if (score >= 78) {
      rank = 'A';
      rankLabel = 'とても優秀な栄養バランス！';
    } else if (score >= 62) {
      rank = 'B';
      rankLabel = 'まずまず良好！あと一歩で完璧';
    } else if (score >= 45) {
      rank = 'C';
      rankLabel = '惜しいバランス・明日で整えよう';
    }

    // 良かった点（最大3件）
    const goodPoints = [];
    if (kcalScore >= 16) {
      const pctKcal = Math.round(kcalRatio * 100);
      goodPoints.push(`実質カロリーが目標の ${pctKcal}%（${netKcal.toLocaleString()} kcal）と適正範囲に収まりました。`);
    }
    if (pScore >= 15) {
      goodPoints.push(`たんぱく質を ${consumed.p}g（目標の${summary.pct.p}%）しっかり補給できています。`);
    }
    if (fScore >= 15) {
      goodPoints.push(`脂質が ${consumed.f}g（目標${targets.f}g）と上手にコントロールできています。`);
    }
    if (fiberPart >= 7) {
      goodPoints.push(`食物繊維を ${consumed.fiber}g 摂れており、腸内環境や満足感も◎です。`);
    }
    if (hasThreeMainSlots) {
      goodPoints.push('朝・昼・夕の3食リズムが揃っており、血糖値や代謝の面でも理想的です。');
    }
    if (burnedKcal >= 50) {
      goodPoints.push(`運動で ${burnedKcal.toLocaleString()} kcal 消費し、活動量もプラスできています！`);
    }
    if (goodPoints.length === 0) {
      goodPoints.push(`今日しっかり ${mealCount}食 記録を続けられたことが一番の成果です！`);
    }

    // 改善・明日へのヒント（最大2件）
    const improvePoints = [];
    if (summary.remaining.kcal < -150) {
      improvePoints.push(
        `実質カロリーが目標より ${Math.abs(summary.remaining.kcal).toLocaleString()} kcal 多めです。明日は汁物・野菜多めで ${Math.min(250, Math.round(Math.abs(summary.remaining.kcal) / 2))} kcal ほど軽めにすると平均が綺麗に整います。`
      );
    } else if (kcalRatio < 0.78) {
      improvePoints.push(
        `摂取カロリーが目標の ${Math.round(kcalRatio * 100)}% とやや控えめでした。エネルギー不足を防ぐため主食や良質なたんぱく質も適度に摂りましょう。`
      );
    }
    if (fRatio > 1.15) {
      improvePoints.push(
        `脂質が目標より ${Math.max(1, Math.round(consumed.f - targets.f))}g 多めでした。明日は焼き魚・鶏むね・豆腐・和食中心にするとバランスが整います。`
      );
    }
    if (pRatio < 0.8) {
      improvePoints.push(
        `たんぱく質があと ${Math.max(1, Math.round(targets.p - consumed.p))}g 不足気味です。卵・納豆・ヨーグルト・魚を1品足すだけでぐっと理想に近づきます。`
      );
    }
    if (fiberRatio < 0.7) {
      improvePoints.push(
        `食物繊維が ${consumed.fiber}g / ${targets.fiber}g と少なめでした。海藻味噌汁・サラダ・きのこ・もち麦などを取り入れると◎です。`
      );
    }
    if (!hasThreeMainSlots && improvePoints.length < 2) {
      improvePoints.push('朝・昼・夕の3回に分けて食べると、1食あたりの負担が減って栄養バランスがさらに安定します。');
    }

    const summaryText =
      score >= 85
        ? `今日は ${mealCount}食 でカロリー・PFCともに非常に整った素晴らしい1日でした！このペースを無理なく続けていきましょう。`
        : score >= 65
        ? `今日は ${mealCount}食 を記録し、全体的に良いバランスでした。気になったポイントを明日1つだけ意識するとさらに完成度が上がります。`
        : `今日は ${mealCount}食 をしっかり記録できました！栄養バランスは1日単位で完璧を目指さず、明日〜2日かけてゆるく平均を整えれば大丈夫です。`;

    const tomorrowTip =
      improvePoints.length > 0
        ? improvePoints[0]
        : 'この素晴らしい食事バランスを明日もマイペースにキープしましょう！';

    return {
      unlocked: true,
      mode: 'local',
      mealCount,
      hasThreeMainSlots,
      score,
      rank,
      rankLabel,
      summaryText,
      breakdown: [
        { key: 'kcal', label: 'カロリー適正', score: kcalScore, max: 20, status: kcalStatus },
        { key: 'p', label: 'たんぱく質', score: pScore, max: 20, status: pStatus },
        { key: 'f', label: '脂質管理', score: fScore, max: 20, status: fStatus },
        { key: 'cf', label: '炭水化物・繊維', score: cfScore, max: 20, status: cfStatus },
        { key: 'rhythm', label: 'リズム・質', score: rhythmScore, max: 20, status: rhythmStatus }
      ],
      goodPoints: goodPoints.slice(0, 3),
      improvePoints: improvePoints.slice(0, 2),
      tomorrowTip
    };
  }

  NS.Nutrition = {
    MEAL_TYPE_LABELS,
    guessMealType,
    getNextMealSlot,
    calculateRecommendedTargets,
    summarizeDay,
    getRemainingAllowanceGuide,
    getNextMealRecommendations,
    getSplitMealRecommendations,
    analyzeDayAndAdvise,
    evaluateDailyMeals
  };
})(window.NutriSnap);
