/**
 * NutriSnap メインアプリケーションコントローラ
 */
(function (NS) {
  const RING_CIRCUMFERENCE = 2 * Math.PI * 74; // r=74

  const state = {
    selectedDate: NS.Storage.getTodayStr(),
    logMode: 'meal',
    inputTab: 'photo',
    exSubTab: 'preset',
    recFilter: 'すべて',
    recMode: 'single',
    recLunchRatio: 0.45,
    brandFilter: 'すべて',
    onlineResults: [],
    pendingBarcode: null,
    customAiRec: null,
    customAiEval: null,
    currentPhotoDataUrl: null,
    currentPhotoFileName: '',
    draftBase: null,
    draftBaseName: '',
    draftMult: 1,
    ramenCustom: {
      noodle: 'normal',
      soup: 'full',
      toppings: [],
      jiro: { grams: 300, yasai: 'normal', abura: 'normal', garlic: 'none', buta: 'normal' }
    },
    riceCustom: {
      size: 'normal',
      adds: []
    },
    odenCustomActive: false,
    odenCounts: {},
    nabeCustomActive: false,
    nabeSoup: 'yose',
    nabeCounts: {},
    nabeShime: 'none',
    yakinikuCustomActive: false,
    yakinikuCounts: {},
    sushiCustomActive: false,
    sushiCounts: {},
    sushiShari: 'normal',
    extraToppings: {},
    extraToppingTab: 'bread',
    extraToppingContext: 'all',
    draftBaseItems: [],
    draftItems: [],
    draftSource: 'manual',
    draftComment: '',
    draftFromTray: false,
    batchTray: [],
    exerciseCategory: 'すべて',
    selectedExercise: null,
    editingExerciseId: null,
    exScreenshotDataUrl: null,
    editingMealId: null,
    weightRange: '14',
    mobileTab: 'home'
  };

  // DOM 参照ヘルパー
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message, type) {
    const container = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type || ''}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      el.style.transition = 'all 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, 3000);
  }

  function formatDateDisplay(dateStr) {
    const todayStr = NS.Storage.getTodayStr();
    const d = new Date(dateStr + 'T00:00:00');
    const days = ['日', '月', '火', '水', '木', '金', '土'];
    const md = `${d.getMonth() + 1}/${d.getDate()} (${days[d.getDay()]})`;
    if (dateStr === todayStr) return `今日・${md}`;

    const yest = new Date();
    yest.setDate(yest.getDate() - 1);
    if (dateStr === NS.Storage.getTodayStr(yest)) return `昨日・${md}`;
    return `${d.getFullYear()}/${md}`;
  }

  function shiftDate(dateStr, deltaDays) {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + deltaDays);
    return NS.Storage.getTodayStr(d);
  }

  /**
   * アップロード画像をクライアント側でリサイズ＆圧縮（最大幅 720px JPEG）
   */
  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('画像ファイルを開けませんでした'));
        img.onload = () => {
          const maxDim = 720;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /**
   * デモサンプル用のビジュアルカード画像をCanvasで生成
   */
  function createSampleCardImage(sample) {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 300;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 480, 300);
    grad.addColorStop(0, '#ecfdf5');
    grad.addColorStop(1, '#d1fae5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 480, 300);

    // プレート円
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(240, 130, 82, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 料理絵文字
    ctx.font = '76px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sample.emoji, 240, 135);

    // キャプション
    ctx.fillStyle = '#065f46';
    ctx.font = 'bold 22px "Noto Sans JP", sans-serif';
    ctx.fillText(sample.label, 240, 245);
    ctx.fillStyle = '#047857';
    ctx.font = '14px "Noto Sans JP", sans-serif';
    ctx.fillText('サンプル食事写真（デモ解析用）', 240, 274);

    return canvas.toDataURL('image/jpeg', 0.85);
  }

  // =========================================================
  // 全体レンダリング
  // =========================================================
  function renderAll() {
    const profile = NS.Storage.getProfile();
    const settings = NS.Storage.getSettings();
    const meals = NS.Storage.getMealsByDate(state.selectedDate);
    const exercises = NS.Storage.getExercisesByDate(state.selectedDate);
    const summary = NS.Nutrition.summarizeDay(meals, profile.targets, exercises);

    renderHeader(settings);
    renderDashboard(summary);
    renderDailyEvaluation(summary, meals, exercises, settings);
    renderTimeline(meals);
    renderExerciseTimeline(exercises);
    renderRecommendations(summary, meals, exercises);
    renderWeeklyChart(profile.targets.kcal);
    renderWeightSection(profile);
    renderFavorites();
    renderExerciseQuickList($('exerciseSearchInput') ? $('exerciseSearchInput').value : '');
  }

  function renderHeader(settings) {
    $('dateDisplayLabel').textContent = formatDateDisplay(state.selectedDate);
    $('datePicker').value = state.selectedDate;

    const isToday = state.selectedDate === NS.Storage.getTodayStr();
    $('btnToday').classList.toggle('hidden', isToday);

    const hasKey = Boolean(settings.geminiApiKey && settings.geminiApiKey.trim());
    const pill = $('btnAiSettings');
    pill.classList.toggle('ai-active', hasKey);
    pill.classList.toggle('demo', !hasKey);
    $('aiModeLabel').textContent = hasKey ? 'Gemini AI 有効' : 'デモモード (AI設定)';
  }

  function renderDashboard(summary) {
    // 1. カロリーリング（運動消費を合算した実質カロリー基準）
    const circle = $('calorieRingCircle');
    circle.style.strokeDasharray = RING_CIRCUMFERENCE.toFixed(1);
    const effectiveUsed = Math.max(0, summary.netKcal);
    const clampedRatio = Math.min(1, Math.max(0, effectiveUsed / Math.max(1, summary.targets.kcal)));
    const offset = RING_CIRCUMFERENCE * (1 - clampedRatio);
    circle.style.strokeDashoffset = offset.toFixed(1);

    circle.classList.remove('warn', 'over');
    if (summary.isOver) {
      circle.classList.add('over');
    } else if (summary.pct.kcal >= 88) {
      circle.classList.add('warn');
    }

    const hasBurn = summary.burned && summary.burned.kcal > 0;
    const valEl = $('ringRemainingValue');
    if (summary.isOver) {
      $('ringCaption').textContent = '目標オーバー';
      valEl.textContent = `+${Math.abs(summary.remaining.kcal).toLocaleString()}`;
      valEl.classList.add('over');
    } else {
      $('ringCaption').textContent = '残りカロリー';
      valEl.textContent = summary.remaining.kcal.toLocaleString();
      valEl.classList.remove('over');
    }

    $('ringConsumedSub').textContent = hasBurn
      ? `実質 ${summary.netKcal.toLocaleString()} / ${summary.targets.kcal.toLocaleString()}`
      : `${summary.consumed.kcal.toLocaleString()} / ${summary.targets.kcal.toLocaleString()} kcal`;

    // 1b. 食事（別表示）・運動（別表示）・合算（実質）バー更新
    if ($('balMealKcal')) {
      $('balMealKcal').textContent = `${summary.consumed.kcal.toLocaleString()} kcal`;
      $('balMealSub').textContent =
        summary.remaining.mealOnlyKcal >= 0
          ? `食事だけで 残り ${summary.remaining.mealOnlyKcal.toLocaleString()} kcal`
          : `食事だけで ${Math.abs(summary.remaining.mealOnlyKcal).toLocaleString()} kcal 超過`;
    }
    if ($('balExerciseKcal')) {
      const bKcal = summary.burned ? summary.burned.kcal : 0;
      const bMin = summary.burned ? summary.burned.minutes : 0;
      const bCnt = summary.burned ? summary.burned.count : 0;
      $('balExerciseKcal').textContent = `-${bKcal.toLocaleString()} kcal`;
      $('balExerciseSub').textContent = bCnt > 0 ? `${bMin}分・${bCnt}件` : 'まだ記録がありません';
    }
    if ($('balNetKcal')) {
      const netEl = $('balNetKcal');
      netEl.textContent = `${summary.netKcal.toLocaleString()} kcal`;
      netEl.classList.toggle('over', summary.isOver);
      $('balNetSub').textContent = summary.isOver
        ? `目標を ${Math.abs(summary.remaining.kcal).toLocaleString()} kcal 超過`
        : `目標まで あと ${summary.remaining.kcal.toLocaleString()} kcal`;
    }

    // 2. PFC 比率バッジ
    $('pfcRatioBadge').textContent = `P ${summary.pfcRatio.p}%・F ${summary.pfcRatio.f}%・C ${summary.pfcRatio.c}%`;

    // 3. マクロゲージ
    const macroDefs = [
      { key: 'p', label: 'たんぱく質 (P)', color: 'var(--p-color)' },
      { key: 'f', label: '脂質 (F)', color: 'var(--f-color)' },
      { key: 'c', label: '炭水化物 (C)', color: 'var(--c-color)' },
      { key: 'fiber', label: '食物繊維', color: 'var(--fiber-color)' }
    ];

    $('macroBarsContainer').innerHTML = macroDefs
      .map((m) => {
        const val = summary.consumed[m.key];
        const target = summary.targets[m.key];
        const rem = summary.remaining[m.key];
        const widthPct = Math.min(100, Math.max(0, Math.round((val / Math.max(1, target)) * 100)));
        const isOver = rem < 0;
        const remText = isOver
          ? `${Math.abs(rem).toFixed(1)}g 超過`
          : `残り ${rem.toFixed(1)}g`;

        return `
          <div class="macro-item">
            <div class="macro-top-row">
              <span class="macro-name">
                <span class="macro-dot" style="background:${m.color}"></span>
                ${m.label}
              </span>
              <span class="macro-nums"><strong>${val}g</strong> / ${target}g</span>
            </div>
            <div class="macro-bar-track">
              <div class="macro-bar-fill" style="width:${widthPct}%; background:${isOver ? 'var(--danger)' : m.color}"></div>
            </div>
            <span class="macro-rem ${isOver ? 'over' : ''}">${remText}</span>
          </div>
        `;
      })
      .join('');

    // 4. あとどれくらい食べられる？直感ガイド
    const guide = NS.Nutrition.getRemainingAllowanceGuide(summary);
    const guideEl = $('allowanceGuide');
    guideEl.className = `allowance-guide level-${guide.level}`;
    guideEl.innerHTML = `
      <div class="allowance-text-col">
        <div class="allowance-badge-line">
          <span class="allowance-badge">${escapeHtml(guide.badge)}</span>
          <span class="allowance-headline">${escapeHtml(guide.headline)}</span>
        </div>
        <p class="allowance-advice">${escapeHtml(guide.advice)}</p>
      </div>
      <div class="allowance-equivs">
        ${guide.equivalents
          .map(
            (eq) => `
          <div class="equiv-chip">
            <span class="equiv-icon">${eq.icon}</span>
            <div>
              <span class="equiv-label">${escapeHtml(eq.label)}</span>
              <span class="equiv-count">${escapeHtml(eq.count)}</span>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  function getDailyEvalKey(summary, meals) {
    const ids = (meals || []).map((m) => m.id).join(',');
    return `${state.selectedDate}|${(meals || []).length}|${summary.netKcal}|${summary.consumed.p}|${summary.consumed.f}|${summary.consumed.c}|${ids}`;
  }

  function renderDailyEvaluation(summary, meals, exercises, settings) {
    const cardEl = $('dailyEvalCard');
    if (!cardEl || !NS.Nutrition || !NS.Nutrition.evaluateDailyMeals) return;

    const localEval = NS.Nutrition.evaluateDailyMeals(summary, meals, exercises);
    if (!localEval || !localEval.unlocked) {
      cardEl.classList.add('hidden');
      cardEl.innerHTML = '';
      return;
    }

    const evalKey = getDailyEvalKey(summary, meals);
    const activeEval =
      state.customAiEval && state.customAiEval.key === evalKey
        ? state.customAiEval.result
        : localEval;
    const isAi = activeEval.mode === 'gemini';
    const hasAiKey = Boolean(settings && settings.geminiApiKey && settings.geminiApiKey.trim());
    const datePrefix =
      state.selectedDate === NS.Storage.getTodayStr()
        ? '本日'
        : `${Number(state.selectedDate.slice(5, 7))}/${Number(state.selectedDate.slice(8, 10))}`;
    const slotNote = activeEval.hasThreeMainSlots
      ? `朝・昼・夕そろって ${activeEval.mealCount}食記録`
      : `${activeEval.mealCount}食記録達成`;

    cardEl.className = `daily-eval-card rank-${activeEval.rank.toLowerCase()}${isAi ? ' ai-mode' : ''}`;
    cardEl.innerHTML = `
      <div class="daily-eval-top">
        <div class="daily-eval-score-group">
          <div class="daily-eval-rank-badge rank-${activeEval.rank.toLowerCase()}" aria-label="評価ランク ${activeEval.rank}">
            <span class="rank-letter">${escapeHtml(activeEval.rank)}</span>
            <span class="rank-caption">RANK</span>
          </div>
          <div class="daily-eval-heading">
            <div class="daily-eval-kicker-row">
              <span class="daily-eval-kicker">${isAi ? '✨ Gemini AI 総評' : `🏆 ${datePrefix}の食事評価`}</span>
              <span class="daily-eval-pill">${escapeHtml(slotNote)}</span>
            </div>
            <div class="daily-eval-title-row">
              <strong class="daily-eval-score">${activeEval.score}<small>/100点</small></strong>
              <span class="daily-eval-rank-label">${escapeHtml(activeEval.rankLabel)}</span>
            </div>
          </div>
        </div>
        <button type="button" class="daily-eval-ai-btn" id="btnAiDailyEval" title="${hasAiKey ? '今日食べたメニューをGemini AIで詳しく講評' : 'AI設定にGemini APIキーを入れるとメニュー別の詳細講評が使えます'}">
          ${isAi ? '✨ AI再講評' : '✨ AIで詳しく講評'}
        </button>
      </div>

      <p class="daily-eval-summary">${escapeHtml(activeEval.summaryText)}</p>

      <div class="daily-eval-breakdown">
        ${(activeEval.breakdown || [])
          .map((b) => {
            const pct = Math.min(100, Math.max(0, Math.round((b.score / Math.max(1, b.max)) * 100)));
            return `
              <div class="eval-metric">
                <div class="eval-metric-top">
                  <span>${escapeHtml(b.label)}</span>
                  <strong>${b.score}/${b.max}</strong>
                </div>
                <div class="eval-metric-track">
                  <div class="eval-metric-fill status-${b.status}" style="width:${pct}%"></div>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>

      <div class="daily-eval-points-grid">
        <div class="eval-point-box good">
          <span class="eval-point-title">👍 良かったポイント</span>
          <ul>
            ${(activeEval.goodPoints || []).map((pt) => `<li>${escapeHtml(pt)}</li>`).join('')}
          </ul>
        </div>
        <div class="eval-point-box tip">
          <span class="eval-point-title">💡 明日へのワンポイント</span>
          <ul>
            ${(activeEval.improvePoints && activeEval.improvePoints.length > 0
              ? activeEval.improvePoints
              : [activeEval.tomorrowTip]
            )
              .filter(Boolean)
              .map((pt) => `<li>${escapeHtml(pt)}</li>`)
              .join('')}
          </ul>
        </div>
      </div>
    `;
  }

  function isDailyEvalUnlockedForMeals(meals) {
    const list = Array.isArray(meals) ? meals : [];
    const slotSet = new Set(list.map((m) => m.mealType));
    const hasThreeMainSlots = slotSet.has('breakfast') && slotSet.has('lunch') && slotSet.has('dinner');
    return hasThreeMainSlots || (list.length >= 3 && slotSet.has('dinner'));
  }

  function maybeNotifyDailyEvalUnlocked(wasUnlockedBefore) {
    if (wasUnlockedBefore) return;
    const meals = NS.Storage.getMealsByDate(state.selectedDate);
    if (!isDailyEvalUnlockedForMeals(meals)) return;
    const profile = NS.Storage.getProfile();
    const exercises = NS.Storage.getExercisesByDate(state.selectedDate);
    const summary = NS.Nutrition.summarizeDay(meals, profile.targets, exercises);
    const ev = NS.Nutrition.evaluateDailyMeals(summary, meals, exercises);
    if (ev && ev.unlocked) {
      showToast(`🏆 3食記録達成！本日の食事評価（${ev.rank}ランク・${ev.score}点）が出ました！`, 'success');
      const cardEl = $('dailyEvalCard');
      if (cardEl) {
        cardEl.classList.add('eval-just-unlocked');
        setTimeout(() => cardEl.classList.remove('eval-just-unlocked'), 1200);
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }

  function renderTimeline(meals) {
    const mealTotalKcal = (meals || []).reduce((s, m) => s + (Number(m.kcal) || 0), 0);
    $('timelineSubtitle').textContent =
      meals.length > 0
        ? `${meals.length}件・合計 ${Math.round(mealTotalKcal).toLocaleString()} kcal`
        : 'まだ記録がありません';
    const listEl = $('mealTimelineList');

    if (meals.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">🍽️</div>
          <strong>まだ食事の記録がありません</strong>
          <p>上のフォームから写真を撮るか、食べたものを入力してみましょう。<br>すぐに体験したい場合は右上の「サンプルデータで試す」も使えます。</p>
        </div>
      `;
      return;
    }

    const mealTypeIcons = {
      breakfast: '🌅',
      lunch: '☀️',
      dinner: '🌙',
      snack: '☕'
    };

    listEl.innerHTML = meals
      .map((meal) => {
        const typeLabel = NS.Nutrition.MEAL_TYPE_LABELS[meal.mealType] || '食事';
        const fav = NS.Storage.isFavorite(meal.name);
        const thumbHtml = meal.image
          ? `<img class="meal-thumb" src="${escapeHtml(meal.image)}" alt="${escapeHtml(meal.name)}" />`
          : `<div class="meal-thumb-placeholder">${mealTypeIcons[meal.mealType] || '🍽️'}</div>`;

        return `
          <article class="meal-card" data-meal-id="${escapeHtml(meal.id)}">
            ${thumbHtml}
            <div class="meal-body">
              <div class="meal-meta-row">
                <span class="meal-type-tag ${escapeHtml(meal.mealType)}">${typeLabel}</span>
                <span class="meal-time">${escapeHtml(meal.time || '')}</span>
              </div>
              <h3 class="meal-title">${escapeHtml(meal.name)}</h3>
              <div class="meal-macros-row">
                <span class="meal-kcal-strong">${Number(meal.kcal) || 0} kcal</span>
                <span>P: ${Number(meal.p) || 0}g</span>
                <span>F: ${Number(meal.f) || 0}g</span>
                <span>C: ${Number(meal.c) || 0}g</span>
                <span>繊維: ${Number(meal.fiber) || 0}g</span>
              </div>
              ${meal.comment ? `<p class="meal-comment">${escapeHtml(meal.comment)}</p>` : ''}
            </div>
            <div class="meal-actions">
              <button type="button" class="meal-action-btn ${fav ? 'fav-active' : ''}" data-action="fav" data-id="${escapeHtml(meal.id)}" title="お気に入り登録">${fav ? '★' : '☆'}</button>
              <button type="button" class="meal-action-btn" data-action="edit" data-id="${escapeHtml(meal.id)}" title="編集">✎</button>
              <button type="button" class="meal-action-btn delete" data-action="delete" data-id="${escapeHtml(meal.id)}" title="削除">🗑</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderExerciseTimeline(exercises) {
    const subEl = $('exerciseTimelineSubtitle');
    const listEl = $('exerciseTimelineList');
    if (!listEl) return;

    const totalKcal = (exercises || []).reduce((s, e) => s + (Number(e.kcal) || 0), 0);
    const totalMin = (exercises || []).reduce((s, e) => s + (Number(e.minutes) || 0), 0);
    if (subEl) {
      subEl.textContent =
        exercises.length > 0
          ? `${exercises.length}件・${totalMin}分・消費 ${Math.round(totalKcal).toLocaleString()} kcal`
          : 'まだ記録がありません';
    }

    if (!exercises || exercises.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state" style="padding: 18px 12px;">
          <div class="empty-icon" style="font-size: 1.7rem;">🏃</div>
          <strong>運動・ストレッチの記録はまだありません</strong>
          <p>ウォーキングやストレッチ、筋トレを記録すると消費カロリーが別集計され、1日の残りカロリーにも合算されます。</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = exercises
      .map(
        (ex) => `
      <article class="exercise-card" data-ex-id="${escapeHtml(ex.id)}">
        <div class="exercise-thumb-icon">${escapeHtml(ex.icon || '🏃')}</div>
        <div class="meal-body">
          <div class="meal-meta-row">
            <span class="exercise-type-tag">${escapeHtml(ex.category || '運動')}</span>
            <span class="meal-time">${escapeHtml(ex.time || '')}</span>
          </div>
          <h3 class="meal-title">${escapeHtml(ex.name)}</h3>
          <div class="meal-macros-row">
            <span class="exercise-kcal-strong">-${Math.round(ex.kcal).toLocaleString()} kcal</span>
            <span>時間: ${Number(ex.minutes) || 0}分</span>
            ${ex.mets ? `<span>METs: ${Number(ex.mets) || 0}</span>` : ''}
          </div>
          ${ex.memo ? `<p class="meal-comment">${escapeHtml(ex.memo)}</p>` : ''}
        </div>
        <div class="meal-actions">
          <button type="button" class="meal-action-btn" data-ex-action="edit" data-ex-id="${escapeHtml(ex.id)}" title="編集">✎</button>
          <button type="button" class="meal-action-btn delete" data-ex-action="delete" data-ex-id="${escapeHtml(ex.id)}" title="削除">🗑</button>
        </div>
      </article>
    `
      )
      .join('');
  }

  function renderExerciseQuickList(query) {
    const listEl = $('exerciseQuickList');
    if (!listEl || !NS.EXERCISE_DB) return;

    const rawQ = (query || '').trim();
    const norm = NS.ProductSearch && NS.ProductSearch.normalizeSearchText
      ? NS.ProductSearch.normalizeSearchText
      : (s) => String(s || '').toLowerCase();
    const nq = norm(rawQ);
    const cat = state.exerciseCategory || 'すべて';
    const profile = NS.Storage.getProfile();
    const weight = Number(profile.weight) || 56;

    let pool = NS.EXERCISE_DB;
    if (cat !== 'すべて') {
      pool = pool.filter((e) => e.category === cat);
    }
    const filtered = nq
      ? pool.filter(
          (e) =>
            norm(e.name).includes(nq) ||
            norm(e.category).includes(nq) ||
            (e.aliases || []).some((a) => norm(a).includes(nq))
        )
      : pool;

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty-search-box"><p>「${escapeHtml(rawQ)}」に一致する運動がありません。下のフォームに自由入力して記録できます。</p></div>`;
      return;
    }

    const selId = state.selectedExercise ? state.selectedExercise.id : null;
    listEl.innerHTML = filtered
      .map((ex) => {
        const kcal30 = NS.Exercise.calculateBurnedKcal(ex.mets, weight, 30);
        return `
          <button type="button" class="exercise-quick-item ${selId === ex.id ? 'selected' : ''}" data-exercise-id="${ex.id}">
            <span class="ex-q-icon">${ex.icon}</span>
            <div class="ex-q-body">
              <span class="ex-q-name">${escapeHtml(ex.name)}</span>
              <span class="ex-q-meta">30分で約 <strong>${kcal30} kcal</strong> ・ METs ${ex.mets}</span>
            </div>
          </button>
        `;
      })
      .join('');
  }

  function recalcExerciseKcal() {
    if (!state.selectedExercise) return;
    const profile = NS.Storage.getProfile();
    const weight = Number(profile.weight) || 56;
    const minutes = Number($('exMinutes').value) || 0;
    const kcal = NS.Exercise.calculateBurnedKcal(state.selectedExercise.mets, weight, minutes);
    $('exKcal').value = kcal;
    $('exCalcNote').textContent = `体重 ${weight}kg・${minutes}分で自動計算（約 ${kcal} kcal／直接編集もOK）`;
  }

  function selectExercisePreset(ex) {
    state.selectedExercise = ex;
    state.editingExerciseId = null;
    $('exName').value = ex.name;
    if (!$('exMinutes').value || Number($('exMinutes').value) <= 0) {
      $('exMinutes').value = 30;
    }
    if (!$('exTime').value) {
      $('exTime').value = new Date().toTimeString().slice(0, 5);
    }
    $('exFormTitle').textContent = '運動・ストレッチを記録';
    $('btnSaveExerciseLabel').textContent = '🔥 この運動を記録する';
    recalcExerciseKcal();
    renderExerciseQuickList($('exerciseSearchInput') ? $('exerciseSearchInput').value : '');
    $('exerciseForm').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function resetExerciseForm() {
    state.selectedExercise = null;
    state.editingExerciseId = null;
    $('exName').value = '';
    $('exMinutes').value = 30;
    $('exKcal').value = 0;
    $('exMemo').value = '';
    $('exTime').value = new Date().toTimeString().slice(0, 5);
    $('exFormTitle').textContent = '運動・ストレッチを記録';
    $('btnSaveExerciseLabel').textContent = '🔥 この運動を記録する';
    $('exCalcNote').textContent = '上のリストから運動を選ぶと、目標設定の体重と時間から自動計算されます（スマートウォッチ等の数値も直接入力できます）';
    document.querySelectorAll('.ex-dur-chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.exMin === '30');
    });
    renderExerciseQuickList($('exerciseSearchInput') ? $('exerciseSearchInput').value : '');
  }

  function jumpToMealLogger() {
    if (window.innerWidth <= 640) setMobileTab('log');
    switchLogMode('meal');
    const sec = $('sectionLog');
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function jumpToExerciseLogger(subTab) {
    if (window.innerWidth <= 640) setMobileTab('log');
    switchLogMode('exercise', subTab || 'preset');
    const sec = $('sectionLog');
    if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function buildRecCardHtml(item, idx, slotOverride) {
    const slotLabel = slotOverride ? NS.Nutrition.MEAL_TYPE_LABELS[slotOverride] : '';
    const btnLabel = slotLabel ? `＋ ${slotLabel}に記録` : '＋ これを記録';
    const slotAttr = slotOverride ? ` data-rec-slot="${slotOverride}"` : '';
    return `
      <div class="rec-item">
        <div class="rec-top">
          <div class="rec-icon">${item.icon || '🍽️'}</div>
          <div class="rec-info">
            <div class="rec-title-row">
              <span class="rec-tag">${escapeHtml(item.tag)}</span>
              ${item.fitsBudget ? '<span class="rec-fit-tag">目安枠にぴったり</span>' : ''}
            </div>
            <h3 class="rec-name">${escapeHtml(item.name)}</h3>
            <p class="rec-reason">💡 ${escapeHtml(item.matchReason)}</p>
            ${item.tip ? `<p class="rec-tip">${escapeHtml(item.tip)}</p>` : ''}
          </div>
        </div>
        <div class="rec-footer">
          <div class="rec-nutrients">
            <strong>${item.kcal} kcal</strong>
            <span>P:${item.p}g</span>
            <span>F:${item.f}g</span>
            <span>C:${item.c}g</span>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" data-rec-idx="${idx}"${slotAttr}>${btnLabel}</button>
        </div>
      </div>
    `;
  }

  function renderRecommendations(summary, meals, exercises) {
    const isSplitMode = state.recMode === 'split';

    // モード切替UI・配分バーの表示同期
    document.querySelectorAll('.rec-mode-btn').forEach((btn) => {
      const active = btn.dataset.recMode === state.recMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const splitBarEl = $('recSplitBar');
    if (splitBarEl) {
      splitBarEl.classList.toggle('hidden', !isSplitMode);
    }
    document.querySelectorAll('.split-ratio-pill').forEach((btn) => {
      btn.classList.toggle('active', Math.abs(Number(btn.dataset.lunchRatio) - state.recLunchRatio) < 0.01);
    });

    // 今日の食事分析＆アドバイスを描画
    const exList = exercises || NS.Storage.getExercisesByDate(state.selectedDate);
    const localAnalysis = NS.Nutrition.analyzeDayAndAdvise(summary, meals, exList);
    const analysisBox = $('dailyAnalysisBox');
    if (analysisBox && localAnalysis) {
      const isAi = Boolean(state.customAiRec && state.customAiRec.mode === 'gemini' && state.customAiRec.analysis);
      analysisBox.classList.toggle('ai-mode', isAi);
      $('analysisBoxTitle').textContent = isAi
        ? '✨ Gemini AI 食事分析＆アドバイス'
        : '🩺 今日の食事分析＆アドバイス';

      $('analysisTags').innerHTML = (localAnalysis.tags || [])
        .map((t) => `<span class="analysis-tag ${escapeHtml(t.tone || 'neutral')}">${escapeHtml(t.text)}</span>`)
        .join('');

      const diagText = isAi ? state.customAiRec.analysis : localAnalysis.diagnosis;
      const nextText = isAi && state.customAiRec.nextEat ? state.customAiRec.nextEat : localAnalysis.nextEat;
      const cautionText = isAi ? (state.customAiRec.caution || '') : localAnalysis.caution;

      $('analysisBody').innerHTML = `
        <div class="analysis-row">
          <strong>📊 今日の傾向</strong>
          <span>${escapeHtml(diagText)}</span>
        </div>
        <div class="analysis-row next-eat">
          <strong>🍽 ${isSplitMode ? '昼食・夕食のおすすめ方針' : `次の${escapeHtml(localAnalysis.nextSlotLabel)}のおすすめ方針`}</strong>
          <span>${escapeHtml(nextText)}</span>
        </div>
        ${
          cautionText
            ? `<div class="analysis-row caution">
                <strong>💡 控えめ・食べ方のコツ</strong>
                <span>${escapeHtml(cautionText)}</span>
              </div>`
            : ''
        }
      `;
    }

    const bannerEl = $('aiRecBanner');
    const listEl = $('recommendList');

    // === モードA: 昼食＋夕食に分割提案 ===
    if (isSplitMode) {
      const splitResult =
        state.customAiRec && state.customAiRec.split
          ? state.customAiRec
          : NS.Nutrition.getSplitMealRecommendations(summary, {
              tag: state.recFilter,
              mealsToday: meals,
              lunchRatio: state.recLunchRatio,
              limitPerSlot: 2
            });

      const lunchPct = Math.round((splitResult.lunchRatio || state.recLunchRatio) * 100);
      const dinnerPct = 100 - lunchPct;
      $('nextSlotBadge').textContent = '昼・夕 分割提案';
      $('recommendSubtitle').textContent =
        summary.remaining.kcal > 0
          ? `残り ${summary.remaining.kcal.toLocaleString()} kcal を昼 ${lunchPct}%・夕 ${dinnerPct}% に配分`
          : '目標オーバー中のため、昼・夕とも軽め調整メニューを提案';

      const budgetEl = $('recSplitBudget');
      if (budgetEl) {
        if (summary.remaining.kcal > 0) {
          const loggedNote = splitResult.hasLunchLogged
            ? '<span class="split-logged-note">※昼食は記録済みですが、比較用として表示しています</span>'
            : '';
          budgetEl.innerHTML = `
            <div class="split-budget-chips">
              <span class="split-chip lunch">🌞 昼の目安 <strong>約 ${splitResult.lunchBudgetKcal.toLocaleString()} kcal</strong></span>
              <span class="split-plus">＋</span>
              <span class="split-chip dinner">🌙 夕の目安 <strong>約 ${splitResult.dinnerBudgetKcal.toLocaleString()} kcal</strong></span>
            </div>
            ${loggedNote}
          `;
        } else {
          budgetEl.innerHTML = `<div class="split-budget-chips"><span class="split-chip warn">目標超過中：昼・夕とも低カロリーの調整メニューを厳選</span></div>`;
        }
      }

      if (state.customAiRec && state.customAiRec.split && state.customAiRec.advice) {
        bannerEl.textContent = (state.customAiRec.mode === 'gemini' ? '✨ Gemini AI 昼・夕プラン: ' : '💡 昼・夕分割提案: ') + state.customAiRec.advice;
        bannerEl.classList.remove('hidden');
      } else {
        bannerEl.classList.add('hidden');
      }

      const lunchItems = splitResult.lunchItems || [];
      const dinnerItems = splitResult.dinnerItems || [];
      const flatDisplayed = [];

      if (lunchItems.length === 0 && dinnerItems.length === 0) {
        listEl.innerHTML = `<div class="empty-state"><p>該当するおすすめ候補がありません。別のカテゴリをお試しください。</p></div>`;
        state.displayedRecs = [];
        return;
      }

      let comboHtml = '';
      if (splitResult.combo) {
        const c = splitResult.combo;
        const diffText =
          c.remainingAfter >= 0
            ? `（1日の残り枠あと ${c.remainingAfter.toLocaleString()} kcal）`
            : `（残り枠より ${Math.abs(c.remainingAfter).toLocaleString()} kcal 超過）`;
        comboHtml = `
          <div class="rec-combo-summary">
            <div class="rec-combo-title">✨ おすすめ組み合わせ例（昼1位＋夕1位）</div>
            <div class="rec-combo-metrics">
              <strong>合計 ${c.kcal.toLocaleString()} kcal</strong>
              <span>P:${c.p}g / F:${c.f}g / C:${c.c}g</span>
            </div>
            <div class="rec-combo-sub">昼 ${c.lunchKcal} kcal ＋ 夕 ${c.dinnerKcal} kcal ${diffText}</div>
          </div>
        `;
      }

      const lunchCardsHtml = lunchItems
        .map((item) => {
          const idx = flatDisplayed.length;
          flatDisplayed.push(item);
          return buildRecCardHtml(item, idx, 'lunch');
        })
        .join('');

      const dinnerCardsHtml = dinnerItems
        .map((item) => {
          const idx = flatDisplayed.length;
          flatDisplayed.push(item);
          return buildRecCardHtml(item, idx, 'dinner');
        })
        .join('');

      listEl.innerHTML = `
        ${comboHtml}
        <div class="rec-slot-section">
          <div class="rec-slot-heading lunch">
            <span>🌞 昼食のおすすめ</span>
            <span class="rec-slot-budget-tag">目安 約 ${splitResult.lunchBudgetKcal.toLocaleString()} kcal</span>
          </div>
          <div class="rec-slot-cards">${lunchCardsHtml}</div>
        </div>
        <div class="rec-slot-section">
          <div class="rec-slot-heading dinner">
            <span>🌙 夕食のおすすめ</span>
            <span class="rec-slot-budget-tag">目安 約 ${splitResult.dinnerBudgetKcal.toLocaleString()} kcal</span>
          </div>
          <div class="rec-slot-cards">${dinnerCardsHtml}</div>
        </div>
      `;

      state.displayedRecs = flatDisplayed;
      return;
    }

    // === モードB: 次の1食おすすめ ===
    const recResult = NS.Nutrition.getNextMealRecommendations(summary, {
      tag: state.recFilter,
      mealsToday: meals,
      limit: 4
    });

    $('nextSlotBadge').textContent = `次：${recResult.nextSlotLabel}向け`;
    $('recommendSubtitle').textContent =
      summary.remaining.kcal > 0
        ? `残り ${summary.remaining.kcal.toLocaleString()} kcal（${recResult.nextSlotLabel}目安：約 ${recResult.idealKcal.toLocaleString()} kcal）`
        : 'カロリー調整向けのヘルシーメニューを厳選';

    let itemsToDisplay = recResult.items;

    if (state.customAiRec && !state.customAiRec.split && state.customAiRec.items && state.customAiRec.items.length > 0) {
      bannerEl.textContent = (state.customAiRec.mode === 'gemini' ? '✨ Gemini AIまとめ: ' : '💡 条件マッチ提案: ') + state.customAiRec.advice;
      bannerEl.classList.remove('hidden');
      itemsToDisplay = state.customAiRec.items;
    } else {
      bannerEl.classList.add('hidden');
    }

    if (itemsToDisplay.length === 0) {
      listEl.innerHTML = `<div class="empty-state"><p>該当するおすすめ候補がありません。別のカテゴリをお試しください。</p></div>`;
      state.displayedRecs = [];
      return;
    }

    listEl.innerHTML = itemsToDisplay
      .map((item, idx) => buildRecCardHtml(item, idx, recResult.nextSlot))
      .join('');

    // 記録ボタンの参照用に現在表示中のリストを保持
    state.displayedRecs = itemsToDisplay;
  }

  function renderWeeklyChart(targetKcal) {
    const allMeals = NS.Storage.getAllMeals();
    const allExercises = NS.Storage.getAllExercises();
    const daysData = [];
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = NS.Storage.getTodayStr(d);
      const mealKcal = allMeals
        .filter((m) => m.date === dateStr)
        .reduce((sum, m) => sum + (Number(m.kcal) || 0), 0);
      const burnedKcal = allExercises
        .filter((ex) => ex.date === dateStr)
        .reduce((sum, ex) => sum + (Number(ex.kcal) || 0), 0);
      const netKcal = Math.round(mealKcal - burnedKcal);
      daysData.push({
        dateStr,
        label: i === 0 ? '今日' : `${d.getDate()}(${weekdays[d.getDay()]})`,
        mealKcal: Math.round(mealKcal),
        burnedKcal: Math.round(burnedKcal),
        kcal: Math.max(0, netKcal),
        hasActivity: mealKcal > 0 || burnedKcal > 0
      });
    }

    const activeDays = daysData.filter((d) => d.hasActivity);
    const avgKcal = activeDays.length
      ? Math.round(activeDays.reduce((s, d) => s + d.kcal, 0) / activeDays.length)
      : 0;
    $('weeklyAvgLabel').textContent = activeDays.length
      ? `平均 ${avgKcal.toLocaleString()} kcal / 日（目標 ${targetKcal.toLocaleString()} kcal）`
      : '過去7日間の記録がここに表示されます';

    const maxVal = Math.max(0, ...daysData.map((d) => d.kcal));
    const maxScale = Math.max(targetKcal * 1.15, maxVal * 1.06, 1500);
    const toPct = (val) => Math.round((val / maxScale) * 10000) / 100;
    const targetBottomPct = toPct(targetKcal);

    const barsHtml = daysData
      .map((d) => {
        const hPct = d.kcal > 0 ? Math.max(2, toPct(d.kcal)) : 0;
        const isOver = d.kcal > targetKcal * 1.03;
        const isSelected = d.dateStr === state.selectedDate;
        const tip = d.burnedKcal > 0
          ? `${d.dateStr}: 食事 ${d.mealKcal} − 運動 ${d.burnedKcal} ＝ 実質 ${d.kcal} kcal`
          : `${d.dateStr}: ${d.kcal} kcal`;
        const valStyle = d.kcal > 0 ? ` style="bottom: calc(${hPct}% + 5px);"` : '';
        const barStyle = d.kcal > 0 ? ` style="height: ${hPct}%;"` : ' style="height: 4px;"';
        return `
          <div class="chart-col ${isSelected ? 'selected' : ''}" data-chart-date="${d.dateStr}" title="${tip}">
            ${d.kcal > 0 ? `<span class="chart-val"${valStyle}>${d.kcal}</span>` : ''}
            <div class="chart-bar ${d.kcal > 0 ? 'has-val' : ''} ${isOver ? 'over' : ''} ${isSelected ? 'selected' : ''}"${barStyle}></div>
          </div>
        `;
      })
      .join('');

    const daysHtml = daysData
      .map((d) => {
        const isSelected = d.dateStr === state.selectedDate;
        return `<button type="button" class="chart-day ${isSelected ? 'selected' : ''}" data-chart-date="${d.dateStr}">${d.label}</button>`;
      })
      .join('');

    $('weeklyChart').innerHTML = `
      <div class="chart-plot-area">
        ${
          targetKcal > 0
            ? `<div class="chart-target-line" style="bottom: ${targetBottomPct}%;">
                 <span class="chart-target-label">目標 ${targetKcal}</span>
               </div>`
            : ''
        }
        <div class="chart-bars-row">${barsHtml}</div>
      </div>
      <div class="chart-days-row">${daysHtml}</div>
    `;
  }

  function renderWeightSection(profile) {
    const chartEl = $('weightChart');
    const summaryEl = $('weightSummaryLabel');
    const recentEl = $('weightRecentList');
    const dateLabelEl = $('weightDateInputLabel');
    const weightInput = $('weightInput');
    const bodyFatInput = $('bodyFatInput');
    const delBtn = $('btnDeleteWeight');
    if (!chartEl) return;

    const allWeights = NS.Storage.getAllWeights();
    const todayEntry = allWeights.find((w) => w.date === state.selectedDate) || null;
    const latestEntry = allWeights.length > 0 ? allWeights[allWeights.length - 1] : null;
    const prevEntry = allWeights.length > 1 ? allWeights[allWeights.length - 2] : null;

    // 選択日のラベルとフォーム初期値同期
    if (dateLabelEl) {
      const shortDate = state.selectedDate === NS.Storage.getTodayStr()
        ? '今日'
        : `${Number(state.selectedDate.slice(5, 7))}/${Number(state.selectedDate.slice(8, 10))}`;
      dateLabelEl.textContent = `${shortDate}の体重 (kg)`;
    }
    if (weightInput && document.activeElement !== weightInput) {
      weightInput.value = todayEntry ? todayEntry.weight : '';
      weightInput.placeholder = `例: ${(latestEntry ? latestEntry.weight : profile.weight || 56).toFixed(1)}`;
    }
    if (bodyFatInput && document.activeElement !== bodyFatInput) {
      bodyFatInput.value = todayEntry && todayEntry.bodyFat !== null ? todayEntry.bodyFat : '';
    }
    if (delBtn) {
      delBtn.classList.toggle('hidden', !todayEntry);
    }

    // 期間ピルのアクティブ状態更新
    document.querySelectorAll('[data-weight-range]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.weightRange === String(state.weightRange || '14'));
    });

    // サマリー（最新体重・前回比・BMI）
    if (summaryEl) {
      if (latestEntry) {
        const heightM = (Number(profile.height) || 162) / 100;
        const bmi = heightM > 0 ? (latestEntry.weight / (heightM * heightM)).toFixed(1) : '--';
        let diffText = '';
        if (prevEntry) {
          const diff = Math.round((latestEntry.weight - prevEntry.weight) * 10) / 10;
          const sign = diff > 0 ? '+' : '';
          diffText = `・前回比 ${sign}${diff.toFixed(1)} kg`;
        }
        const fatText = latestEntry.bodyFat !== null ? `・体脂肪 ${latestEntry.bodyFat}%` : '';
        summaryEl.textContent = `最新 ${latestEntry.weight.toFixed(1)} kg${diffText}${fatText}（BMI ${bmi}）`;
      } else {
        summaryEl.textContent = `体重を記録すると推移グラフとBMIが表示されます（現在設定: ${profile.weight || 56} kg）`;
      }
    }

    // 期間フィルタ適用
    let filtered = allWeights;
    const range = String(state.weightRange || '14');
    if (range !== 'all') {
      const days = Number(range) || 14;
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - (days - 1));
      const cutoffStr = NS.Storage.getTodayStr(cutoff);
      filtered = allWeights.filter((w) => w.date >= cutoffStr);
    }

    if (filtered.length === 0) {
      chartEl.innerHTML = `
        <div class="weight-empty">
          まだこの期間の体重記録がありません。上の欄から体重を入力して「記録する」を押すと折れ線グラフが描かれます。
        </div>
      `;
      if (recentEl) recentEl.innerHTML = '';
      return;
    }

    // SVG折れ線グラフ描画
    const W = 380;
    const H = 158;
    const padL = 42;
    const padR = 16;
    const padT = 18;
    const padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const vals = filtered.map((w) => w.weight);
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const span = Math.max(1.0, rawMax - rawMin);
    const minVal = Math.floor((rawMin - span * 0.25) * 2) / 2;
    const maxVal = Math.ceil((rawMax + span * 0.25) * 2) / 2;
    const ySpan = Math.max(0.5, maxVal - minVal);

    const xAt = (idx) => {
      if (filtered.length === 1) return padL + plotW / 2;
      return padL + (idx / (filtered.length - 1)) * plotW;
    };
    const yAt = (val) => padT + plotH - ((val - minVal) / ySpan) * plotH;

    const points = filtered.map((w, idx) => ({
      ...w,
      x: xAt(idx),
      y: yAt(w.weight),
      shortLabel: `${Number(w.date.slice(5, 7))}/${Number(w.date.slice(8, 10))}`
    }));

    const linePath = points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
    const areaPath =
      points.length > 1
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
        : '';

    // 水平グリッド3本（最小・中間・最大）
    const midVal = (minVal + maxVal) / 2;
    const yTicks = [maxVal, midVal, minVal];
    const gridHtml = yTicks
      .map((val) => {
        const y = yAt(val).toFixed(1);
        return `
          <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="weight-grid-line" />
          <text x="${padL - 6}" y="${(Number(y) + 3.5).toFixed(1)}" text-anchor="end" class="weight-axis-label">${val.toFixed(1)}</text>
        `;
      })
      .join('');

    // X軸ラベル（間引き表示で重なり防止）
    const maxXLabels = 5;
    const step = Math.max(1, Math.ceil((points.length - 1) / (maxXLabels - 1)));
    const xLabelsHtml = points
      .map((pt, idx) => {
        const show = idx === 0 || idx === points.length - 1 || idx % step === 0;
        if (!show) return '';
        return `<text x="${pt.x.toFixed(1)}" y="${H - 6}" text-anchor="middle" class="weight-axis-label">${pt.shortLabel}</text>`;
      })
      .join('');

    const dotsHtml = points
      .map((pt, idx) => {
        const isSelected = pt.date === state.selectedDate;
        const isLast = idx === points.length - 1;
        const fatTip = pt.bodyFat !== null ? ` / 体脂肪 ${pt.bodyFat}%` : '';
        return `
          <g class="weight-point-group" data-weight-date="${pt.date}" style="cursor:pointer;">
            <title>${pt.date}: ${pt.weight.toFixed(1)} kg${fatTip}</title>
            <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="10" fill="transparent" />
            <circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${isSelected ? 5.2 : 3.8}" class="weight-dot ${isSelected ? 'selected' : ''}" />
            ${isSelected || isLast ? `<text x="${pt.x.toFixed(1)}" y="${(pt.y - 9).toFixed(1)}" text-anchor="middle" class="weight-val-tag">${pt.weight.toFixed(1)}</text>` : ''}
          </g>
        `;
      })
      .join('');

    chartEl.innerHTML = `
      <svg class="weight-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="体重推移グラフ">
        <defs>
          <linearGradient id="weightAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#10b981" stop-opacity="0.26" />
            <stop offset="100%" stop-color="#10b981" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        ${gridHtml}
        ${areaPath ? `<path d="${areaPath}" fill="url(#weightAreaGrad)" />` : ''}
        ${points.length > 1 ? `<path d="${linePath}" fill="none" class="weight-line" />` : ''}
        ${xLabelsHtml}
        ${dotsHtml}
      </svg>
    `;

    // 直近5件のクイックチップ
    if (recentEl) {
      const recent = allWeights.slice(-5).reverse();
      recentEl.innerHTML = recent
        .map((entry) => {
          const idxAll = allWeights.findIndex((w) => w.date === entry.date);
          const prev = idxAll > 0 ? allWeights[idxAll - 1] : null;
          let deltaBadge = '';
          if (prev) {
            const d = Math.round((entry.weight - prev.weight) * 10) / 10;
            const cls = d < 0 ? 'down' : d > 0 ? 'up' : 'flat';
            deltaBadge = `<span class="weight-delta ${cls}">${d > 0 ? '+' : ''}${d.toFixed(1)}</span>`;
          }
          const isSel = entry.date === state.selectedDate;
          const md = `${Number(entry.date.slice(5, 7))}/${Number(entry.date.slice(8, 10))}`;
          return `
            <button type="button" class="weight-recent-chip ${isSel ? 'selected' : ''}" data-weight-date="${entry.date}">
              <span class="weight-chip-date">${md}</span>
              <strong>${entry.weight.toFixed(1)}kg</strong>
              ${entry.bodyFat !== null ? `<span class="weight-chip-fat">${entry.bodyFat}%</span>` : ''}
              ${deltaBadge}
            </button>
          `;
        })
        .join('');
    }
  }

  function renderQuickFoodList(query) {
    const rawQ = (query || '').trim();
    const norm = NS.ProductSearch && NS.ProductSearch.normalizeSearchText
      ? NS.ProductSearch.normalizeSearchText
      : (s) => String(s || '').toLowerCase();
    const tokens = rawQ
      .split(/[\s　]+/)
      .map((t) => norm(t))
      .filter(Boolean);
    const brand = state.brandFilter || 'すべて';

    const matchesTokens = (f) => {
      if (tokens.length === 0) return true;
      const haystack = [
        norm(f.name),
        norm(f.brand || ''),
        norm(f.category),
        ...(f.aliases || []).map((a) => norm(a))
      ];
      return tokens.every((tk) => haystack.some((h) => h.includes(tk)));
    };

    const rankHits = (items) => {
      if (tokens.length === 0) return items;
      const fullNq = norm(rawQ);
      return items.slice().sort((a, b) => {
        const na = norm(a.name);
        const nb = norm(b.name);
        const scoreA = (na.startsWith(fullNq) ? 4 : 0) + (na.includes(fullNq) ? 2 : 0);
        const scoreB = (nb.startsWith(fullNq) ? 4 : 0) + (nb.includes(fullNq) ? 2 : 0);
        return scoreB - scoreA;
      });
    };

    let pool = NS.FOOD_DB;
    if (brand !== 'すべて') {
      const nb = norm(brand);
      pool = pool.filter(
        (f) =>
          f.brand === brand ||
          (f.aliases || []).some((a) => norm(a).includes(nb)) ||
          norm(f.name).includes(nb)
      );
    }

    let filtered = tokens.length > 0
      ? rankHits(pool.filter(matchesTokens))
      : brand !== 'すべて'
      ? pool.slice(0, 180)
      : pool.slice(0, 18);

    // カテゴリ絞り込み中に0件だった場合、自動で全食品から横断検索して表示
    let usedGlobalFallback = false;
    if (filtered.length === 0 && tokens.length > 0 && brand !== 'すべて') {
      const globalHits = rankHits(NS.FOOD_DB.filter(matchesTokens));
      if (globalHits.length > 0) {
        filtered = globalHits;
        usedGlobalFallback = true;
      }
    }

    const listEl = $('quickFoodList');
    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="empty-search-box">
          <p>「<strong>${escapeHtml(rawQ)}</strong>」は内蔵リストにありませんでした。</p>
          <div class="empty-search-actions">
            <button type="button" class="btn btn-accent btn-sm" id="btnInlineOnlineSearch">🌐 ネット・AIで「${escapeHtml(rawQ)}」を検索</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btnInlineManualEntry">📝 この名前で直接入力</button>
          </div>
        </div>
      `;
      return;
    }

    const trayCountMap = {};
    state.batchTray.forEach((it) => {
      if (it.trayKey) trayCountMap[it.trayKey] = (trayCountMap[it.trayKey] || 0) + it.qty;
    });

    const fallbackBanner = usedGlobalFallback
      ? `<div class="search-fallback-banner">「${escapeHtml(brand)}」に該当がないため、すべての食品・食材から ${filtered.length}件 表示中</div>`
      : '';

    listEl.innerHTML =
      fallbackBanner +
      filtered
        .slice(0, 180)
        .map((f) => {
          const inQty = trayCountMap[f.id] || 0;
          return `
      <div class="quick-food-row ${inQty > 0 ? 'in-tray' : ''}">
        <button type="button" class="quick-food-item" data-food-id="${f.id}">
          <span class="qf-name">${escapeHtml(f.name)}</span>
          <span class="qf-meta">${f.kcal} kcal ・ P:${f.p}g F:${f.f}g C:${f.c}g (${escapeHtml(f.unit)})</span>
        </button>
        <button type="button" class="qf-add-btn ${inQty > 0 ? 'added' : ''}" data-tray-add-id="${f.id}" title="まとめてトレイに追加">${inQty > 0 ? `✓${inQty}` : '＋'}</button>
      </div>
    `;
        })
        .join('');
  }

  // =========================================================
  // 複数品目まとめてトレイ制御
  // =========================================================
  function addToBatchTray(item) {
    const key = item.trayKey || `custom:${item.name}:${Math.round(item.kcal)}`;
    const existing = state.batchTray.find((it) => it.trayKey === key);
    if (existing) {
      existing.qty += item.qty || 1;
    } else {
      state.batchTray.push({
        trayKey: key,
        name: item.name,
        kcal: Number(item.kcal) || 0,
        p: Number(item.p) || 0,
        f: Number(item.f) || 0,
        c: Number(item.c) || 0,
        fiber: Number(item.fiber) || 0,
        unit: item.unit || '',
        qty: item.qty || 1
      });
    }
    renderBatchTray();
    renderQuickFoodList($('foodSearchInput').value);
    showToast(`「${item.name}」をまとめてトレイに追加しました`, 'success');
  }

  function updateBatchTrayQty(index, delta) {
    const item = state.batchTray[index];
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) {
      state.batchTray.splice(index, 1);
    }
    renderBatchTray();
    renderQuickFoodList($('foodSearchInput').value);
  }

  function clearBatchTray() {
    state.batchTray = [];
    renderBatchTray();
    renderQuickFoodList($('foodSearchInput').value);
  }

  function renderBatchTray() {
    const box = $('batchTrayBox');
    if (!box) return;

    const totalCount = state.batchTray.reduce((s, it) => s + it.qty, 0);
    if (state.batchTray.length === 0) {
      box.classList.add('hidden');
      $('btnAnalyzeText').textContent = 'まとめて計算';
      return;
    }

    const totals = state.batchTray.reduce(
      (acc, it) => {
        acc.kcal += it.kcal * it.qty;
        acc.p += it.p * it.qty;
        acc.f += it.f * it.qty;
        acc.c += it.c * it.qty;
        acc.fiber += it.fiber * it.qty;
        return acc;
      },
      { kcal: 0, p: 0, f: 0, c: 0, fiber: 0 }
    );

    const r1 = (n) => Math.round(n * 10) / 10;
    $('batchTrayTitle').textContent = `🍽 まとめてトレイ（${totalCount}品）`;
    $('batchTrayKcal').textContent = `${Math.round(totals.kcal).toLocaleString()} kcal`;
    $('batchTrayMacros').textContent = `合計 P:${r1(totals.p)}g ・ F:${r1(totals.f)}g ・ C:${r1(totals.c)}g`;
    $('btnCalcBatchTray').textContent = `この${totalCount}品をまとめて計算`;
    $('btnAnalyzeText').textContent = `まとめて計算（トレイ${totalCount}品含む）`;

    $('batchTrayList').innerHTML = state.batchTray
      .map(
        (it, idx) => `
      <div class="batch-tray-item">
        <div class="tray-item-info">
          <span class="tray-item-name">${escapeHtml(it.name)}</span>
          <span class="tray-item-kcal">${Math.round(it.kcal * it.qty)} kcal (P:${r1(it.p * it.qty)}g F:${r1(it.f * it.qty)}g C:${r1(it.c * it.qty)}g)</span>
        </div>
        <div class="tray-qty-ctrl">
          <button type="button" class="tray-qty-btn" data-tray-dec="${idx}" title="1つ減らす">－</button>
          <span class="tray-qty-val">${it.qty}</span>
          <button type="button" class="tray-qty-btn" data-tray-inc="${idx}" title="1つ増やす">＋</button>
          <button type="button" class="tray-qty-btn del" data-tray-del="${idx}" title="削除">✕</button>
        </div>
      </div>
    `
      )
      .join('');

    box.classList.remove('hidden');
  }

  function calculateBatchTray(extraResult) {
    const r1 = (n) => Math.round(n * 10) / 10;
    const combinedItems = state.batchTray.map((it) => ({
      name: it.qty > 1 ? `${it.name} ×${it.qty}` : it.name,
      kcal: Math.round(it.kcal * it.qty),
      p: r1(it.p * it.qty),
      f: r1(it.f * it.qty),
      c: r1(it.c * it.qty),
      fiber: r1(it.fiber * it.qty)
    }));

    if (extraResult) {
      if (extraResult.items && extraResult.items.length > 0) {
        extraResult.items.forEach((it) => {
          combinedItems.push({
            name: it.name,
            kcal: Math.round(Number(it.kcal) || 0),
            p: r1(Number(it.p) || 0),
            f: r1(Number(it.f) || 0),
            c: r1(Number(it.c) || 0),
            fiber: r1(Number(it.fiber) || 0)
          });
        });
      } else {
        combinedItems.push({
          name: extraResult.name,
          kcal: Math.round(Number(extraResult.kcal) || 0),
          p: r1(Number(extraResult.p) || 0),
          f: r1(Number(extraResult.f) || 0),
          c: r1(Number(extraResult.c) || 0),
          fiber: r1(Number(extraResult.fiber) || 0)
        });
      }
    }

    if (combinedItems.length === 0) {
      showToast('まとめてトレイに品目がありません', 'error');
      return;
    }

    const totals = combinedItems.reduce(
      (acc, it) => {
        acc.kcal += it.kcal;
        acc.p += it.p;
        acc.f += it.f;
        acc.c += it.c;
        acc.fiber += it.fiber;
        return acc;
      },
      { kcal: 0, p: 0, f: 0, c: 0, fiber: 0 }
    );

    const summaryName =
      combinedItems.length === 1
        ? combinedItems[0].name
        : combinedItems.map((i) => i.name.split('（')[0]).join('＋');

    openDraft(
      {
        name: summaryName,
        kcal: Math.round(totals.kcal),
        p: r1(totals.p),
        f: r1(totals.f),
        c: r1(totals.c),
        fiber: r1(totals.fiber),
        items: combinedItems,
        comment: `${combinedItems.length}品目をまとめて合計計算しました！このまま1食として記録できます。`,
        mode: extraResult && extraResult.mode === 'gemini' ? 'gemini' : 'local-db'
      },
      { fromTray: true }
    );
  }

  function renderOnlineFoodResults(items, query, hasAiKey) {
    const box = $('onlineResultsBox');
    const listEl = $('onlineFoodList');
    state.onlineResults = items || [];

    $('onlineResultsTitle').textContent = `🌐 「${query}」の検索結果（${state.onlineResults.length}件）`;
    box.classList.remove('hidden');

    if (state.onlineResults.length === 0) {
      listEl.innerHTML = `
        <div style="font-size:0.8rem; color:var(--text-secondary); padding:6px; line-height:1.6;">
          オンライン市販品データベースに該当商品が見つかりませんでした。<br>
          ${
            hasAiKey
              ? '商品名を少し変えて再検索するか、下のボタンから直接入力できます。'
              : '💡 右上の <strong>「デモモード (AI設定)」</strong> に無料の Gemini API キーを入れると、コンビニ新作やマイナーな市販パンも AI で検索できるようになります！'
          }
          <div style="margin-top:8px;">
            <button type="button" class="btn btn-secondary btn-sm" data-quick-manual="${escapeHtml(query)}">📝 「${escapeHtml(query)}」を直接入力で記録</button>
          </div>
        </div>
      `;
      return;
    }

    listEl.innerHTML = state.onlineResults
      .map((item, idx) => {
        const isAi = item.source === 'gemini-product';
        const thumb = item.image
          ? `<img class="online-food-thumb" src="${escapeHtml(item.image)}" alt="" loading="lazy" />`
          : `<div class="online-food-thumb-fallback">${isAi ? '✨' : '🛒'}</div>`;
        return `
          <div class="online-food-row">
            <button type="button" class="online-food-item" data-online-idx="${idx}">
              ${thumb}
              <div class="online-food-info">
                <span class="qf-name">${escapeHtml(item.name)}</span>
                <span class="qf-meta"><strong>${item.kcal} kcal</strong> (${escapeHtml(item.unit)}) ・ P:${item.p}g F:${item.f}g C:${item.c}g</span>
              </div>
            </button>
            <button type="button" class="online-tray-add-btn" data-online-tray-idx="${idx}" title="まとめてトレイに追加">＋</button>
          </div>
        `;
      })
      .join('');
  }

  function renderDemoSampleChips() {
    $('demoSampleChips').innerHTML = NS.DEMO_PHOTO_SAMPLES.map(
      (s, i) => `
      <button type="button" class="sample-chip" data-demo-sample="${i}">
        <span>${s.emoji}</span>
        <span>${escapeHtml(s.label)}</span>
      </button>
    `
    ).join('');
  }

  function renderFavorites() {
    const favs = NS.Storage.getFavorites();
    const sec = $('favoritesSection');
    if (favs.length === 0) {
      sec.classList.add('hidden');
      return;
    }
    sec.classList.remove('hidden');
    $('favoriteChips').innerHTML = favs
      .map(
        (f, i) => `
      <button type="button" class="sample-chip" data-fav-idx="${i}">
        <span>★</span>
        <span>${escapeHtml(f.name)} (${Number(f.kcal) || 0}kcal)</span>
      </button>
    `
      )
      .join('');
  }

  // ラーメン専用カスタム調整の栄養差分マスター
  const RAMEN_NOODLE_DELTAS = {
    less: { label: '麺少なめ', kcal: -110, p: -3.5, f: -0.5, c: -23.0, fiber: -0.8 },
    normal: { label: '', kcal: 0, p: 0, f: 0, c: 0, fiber: 0 },
    medium: { label: '中盛', kcal: 170, p: 5.5, f: 0.8, c: 35.0, fiber: 1.2 },
    large: { label: '大盛', kcal: 340, p: 11.0, f: 1.6, c: 70.0, fiber: 2.4 }
  };

  const RAMEN_SOUP_DELTAS = {
    full: { label: '', kcal: 0, p: 0, f: 0, c: 0 },
    half: { label: 'スープ半分残し', kcal: -180, p: -3.0, f: -15.0, c: -5.0 },
    mostly: { label: 'スープほぼ残し', kcal: -300, p: -5.0, f: -25.0, c: -8.0 }
  };

  const RAMEN_TOPPING_DELTAS = {
    ajitama: { label: '味玉', kcal: 82, p: 6.5, f: 5.3, c: 1.8, fiber: 0 },
    chashu: { label: 'チャーシュー増し', kcal: 165, p: 10.5, f: 13.0, c: 1.2, fiber: 0 },
    nori: { label: 'のり5枚', kcal: 28, p: 6.0, f: 0.5, c: 6.5, fiber: 5.4 },
    spinach: { label: 'ほうれん草', kcal: 12, p: 1.3, f: 0.2, c: 1.8, fiber: 1.4 },
    seabura: { label: '背脂マシ', kcal: 215, p: 1.5, f: 23.0, c: 0, fiber: 0 },
    kaedama: { label: '替玉', kcal: 225, p: 7.5, f: 1.0, c: 46.0, fiber: 1.5 },
    halfrice: { label: '半ライス', kcal: 156, p: 2.5, f: 0.3, c: 37.1, fiber: 0.3 }
  };

  // 二郎系コール差分マスター
  const JIRO_YASAI_DELTAS = {
    less: { label: 'ヤサイ少なめ', kcal: -30, p: -2.0, f: -0.2, c: -4.5, fiber: -2.2 },
    normal: { label: '', kcal: 0, p: 0, f: 0, c: 0, fiber: 0 },
    mashi: { label: 'ヤサイマシ', kcal: 55, p: 3.8, f: 0.4, c: 9.5, fiber: 4.5 },
    mashimashi: { label: 'ヤサイマシマシ', kcal: 110, p: 7.5, f: 0.8, c: 19.0, fiber: 9.0 }
  };

  const JIRO_ABURA_DELTAS = {
    less: { label: 'アブラ少なめ', kcal: -140, p: -1.0, f: -15.0, c: 0, fiber: 0 },
    normal: { label: '', kcal: 0, p: 0, f: 0, c: 0, fiber: 0 },
    mashi: { label: 'アブラマシ', kcal: 215, p: 1.5, f: 23.0, c: 0, fiber: 0 },
    mashimashi: { label: 'アブラマシマシ', kcal: 430, p: 3.0, f: 46.0, c: 0, fiber: 0 }
  };

  const JIRO_GARLIC_DELTAS = {
    none: { label: '', kcal: 0, p: 0, f: 0, c: 0, fiber: 0 },
    normal: { label: 'ニンニク', kcal: 15, p: 0.6, f: 0.1, c: 3.0, fiber: 0.6 },
    mashi: { label: 'ニンニクマシ', kcal: 30, p: 1.2, f: 0.2, c: 6.0, fiber: 1.2 },
    mashimashi: { label: 'ニンニクマシマシ', kcal: 55, p: 2.2, f: 0.3, c: 11.0, fiber: 2.2 }
  };

  const JIRO_BUTA_DELTAS = {
    minus1: { label: '豚1枚', kcal: -180, p: -14.0, f: -13.5, c: -1.0, fiber: 0 },
    normal: { label: '', kcal: 0, p: 0, f: 0, c: 0, fiber: 0 },
    plus1: { label: '豚＋1枚', kcal: 180, p: 14.0, f: 13.5, c: 1.0, fiber: 0 },
    plus2: { label: '豚マシ(+2枚)', kcal: 360, p: 28.0, f: 27.0, c: 2.0, fiber: 0 }
  };

  // ごはん・丼・カレー・定食専用カスタム調整マスター
  const RICE_SIZE_DELTAS = {
    small: { label: 'ごはん小盛', kcal: -78, p: -1.3, f: -0.2, c: -18.5, fiber: -0.2 },
    normal: { label: '', kcal: 0, p: 0, f: 0, c: 0, fiber: 0 },
    large: { label: 'ごはん大盛', kcal: 109, p: 1.8, f: 0.2, c: 26.0, fiber: 0.2 },
    xlarge: { label: 'ごはん特盛', kcal: 234, p: 3.8, f: 0.5, c: 55.7, fiber: 0.5 }
  };

  const RICE_ADD_DELTAS = {
    egg: { label: '生卵・温玉', kcal: 76, p: 6.4, f: 5.2, c: 0.2, fiber: 0 },
    cheese: { label: 'チーズ', kcal: 85, p: 5.5, f: 6.8, c: 0.5, fiber: 0 },
    miso: { label: '味噌汁', kcal: 54, p: 3.6, f: 1.6, c: 6.2, fiber: 1.4 },
    salad: { label: 'ミニサラダ', kcal: 68, p: 1.8, f: 4.0, c: 6.5, fiber: 2.6 },
    natto: { label: '納豆', kcal: 102, p: 8.3, f: 4.8, c: 7.4, fiber: 3.4 }
  };

  function isRiceBowlOrSetMeal(name) {
    if (!name) return false;
    if (/冷凍|ワントレー|ガッツリ飯|よくばり|パックごはん|レトルト|おにぎり|おむすび/.test(name)) return false;
    return /白ごはん|玄米ごはん|牛丼|豚丼|親子丼|かつ丼|海鮮丼|鉄火丼|天丼|中華丼|うな丼|うな重|チャーシュー丼|天津飯|ビビンバ|タコライス|ガパオライス|カレーライス|ポークカレー|カツカレー|ハヤシライス|オムライス|定食|のり弁当|幕の内弁当|卵かけごはん|納豆ごはん/.test(name);
  }

  function resetRiceCustomUi() {
    state.riceCustom = { size: 'normal', adds: [] };
    document.querySelectorAll('[data-rice-size]').forEach((b) => {
      b.classList.toggle('active', b.dataset.riceSize === 'normal');
    });
    document.querySelectorAll('[data-rice-add]').forEach((b) => {
      b.classList.remove('active');
    });
  }

  // おでん具材カスタム選択マスター（22品）
  const ODEN_GROUPS = [
    {
      label: '野菜・低カロリー',
      items: [
        { key: 'daikon', name: '大根', kcal: 12, p: 0.4, f: 0.1, c: 2.7, fiber: 1.1 },
        { key: 'tamago', name: '玉子', kcal: 78, p: 6.4, f: 5.2, c: 0.4, fiber: 0.0 },
        { key: 'konnyaku', name: 'こんにゃく', kcal: 7, p: 0.1, f: 0.0, c: 2.4, fiber: 2.2 },
        { key: 'shirataki', name: '白滝', kcal: 6, p: 0.1, f: 0.0, c: 2.0, fiber: 1.9 },
        { key: 'konbu', name: '結び昆布', kcal: 5, p: 0.3, f: 0.1, c: 1.5, fiber: 1.0 },
        { key: 'yakidofu', name: '焼き豆腐', kcal: 58, p: 5.4, f: 3.6, c: 1.1, fiber: 0.3 },
        { key: 'potato', name: 'じゃがいも', kcal: 75, p: 1.7, f: 0.1, c: 17.5, fiber: 1.5 }
      ]
    },
    {
      label: '練り物・揚げ物',
      items: [
        { key: 'chikuwa', name: 'ちくわ', kcal: 45, p: 4.6, f: 0.7, c: 5.1, fiber: 0.0 },
        { key: 'hanpen', name: 'はんぺん', kcal: 46, p: 4.9, f: 0.5, c: 5.6, fiber: 0.0 },
        { key: 'atsuage', name: '厚揚げ', kcal: 128, p: 9.2, f: 9.6, c: 1.2, fiber: 0.2 },
        { key: 'ganmo', name: 'がんもどき', kcal: 125, p: 8.0, f: 9.5, c: 2.8, fiber: 0.6 },
        { key: 'satsumaage', name: 'さつま揚げ', kcal: 88, p: 6.2, f: 3.2, c: 8.5, fiber: 0.2 },
        { key: 'gobomaki', name: 'ごぼう巻', kcal: 65, p: 4.8, f: 2.2, c: 6.8, fiber: 0.8 },
        { key: 'tsumire', name: 'いわしつみれ', kcal: 75, p: 6.5, f: 3.8, c: 3.8, fiber: 0.1 },
        { key: 'chikuwabu', name: 'ちくわぶ', kcal: 98, p: 2.8, f: 0.3, c: 21.0, fiber: 0.8 }
      ]
    },
    {
      label: 'もち・肉・つゆ',
      items: [
        { key: 'mochikinchaku', name: 'もち巾着', kcal: 128, p: 3.8, f: 4.5, c: 18.2, fiber: 0.5 },
        { key: 'gyusuji', name: '牛すじ串', kcal: 62, p: 8.2, f: 2.8, c: 0.5, fiber: 0.0 },
        { key: 'wienermaki', name: 'ウインナー巻', kcal: 112, p: 5.8, f: 6.8, c: 7.2, fiber: 0.1 },
        { key: 'tsukune', name: '鶏つくね串', kcal: 95, p: 7.8, f: 5.2, c: 4.5, fiber: 0.2 },
        { key: 'rollcabbage', name: 'ロールキャベツ', kcal: 88, p: 5.2, f: 4.2, c: 7.8, fiber: 1.4 },
        { key: 'frank', name: 'フランク', kcal: 135, p: 6.2, f: 10.8, c: 3.2, fiber: 0.0 },
        { key: 'tsuyu', name: 'つゆ(1杯)', kcal: 20, p: 1.2, f: 0.1, c: 3.5, fiber: 0.0 }
      ]
    }
  ];

  const ODEN_ITEM_MAP = {};
  ODEN_GROUPS.forEach((g) => {
    g.items.forEach((it) => {
      ODEN_ITEM_MAP[it.key] = it;
    });
  });

  function isOdenCustomMealName(name) {
    return /^おでん（定番5品盛り）|^おでん盛り合わせ/.test(name || '') || (name || '').trim() === 'おでん';
  }

  function setOdenPreset(type) {
    state.odenCounts = {};
    if (type === 'classic5') {
      state.odenCounts = { daikon: 1, tamago: 1, konnyaku: 1, chikuwa: 1, atsuage: 1, tsuyu: 1 };
    }
    renderOdenCustomUi();
  }

  function renderOdenCustomUi() {
    const wrap = $('odenGroupsWrap');
    const summaryEl = $('odenSelectedSummary');
    if (!wrap) return;

    wrap.innerHTML = ODEN_GROUPS.map(
      (g) => `
      <div class="ramen-custom-group oden-group">
        <span class="oden-group-label">${escapeHtml(g.label)}</span>
        <div class="ramen-chip-row">
          ${g.items
            .map((it) => {
              const cnt = Number(state.odenCounts[it.key]) || 0;
              return `
                <div class="oden-chip-wrap ${cnt > 0 ? 'active' : ''}">
                  <button type="button" class="oden-chip-add" data-oden-add="${it.key}" title="タップで追加 (${it.kcal}kcal)">
                    <span>${escapeHtml(it.name)}</span>
                    <span class="oden-chip-kcal">${it.kcal}</span>
                    ${cnt > 0 ? `<span class="oden-chip-count">×${cnt}</span>` : ''}
                  </button>
                  ${cnt > 0 ? `<button type="button" class="oden-chip-dec" data-oden-dec="${it.key}" aria-label="${escapeHtml(it.name)}を1つ減らす">－</button>` : ''}
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `
    ).join('');

    if (summaryEl) {
      const picked = [];
      let totalPieces = 0;
      let totalKcal = 0;
      ODEN_GROUPS.forEach((g) => {
        g.items.forEach((it) => {
          const cnt = Number(state.odenCounts[it.key]) || 0;
          if (cnt > 0) {
            picked.push(cnt > 1 ? `${it.name}×${cnt}` : it.name);
            totalPieces += cnt;
            totalKcal += it.kcal * cnt;
          }
        });
      });
      summaryEl.textContent =
        picked.length > 0
          ? `選択中(${totalPieces}品)：${picked.join('・')} ＝ ${totalKcal} kcal`
          : '具材が未選択です（下の具材をタップして追加してください）';
    }
  }

  // =========================================================
  // 鍋料理カスタムマスター
  // =========================================================
  const NABE_SOUPS = [
    { key: 'yose', name: '寄せ鍋だし', kcal: 35, p: 2.2, f: 0.4, c: 5.5, fiber: 0.2 },
    { key: 'mizutaki', name: '水炊き・昆布だし', kcal: 15, p: 1.0, f: 0.1, c: 2.5, fiber: 0.1 },
    { key: 'kimchi', name: 'キムチチゲ', kcal: 75, p: 3.5, f: 2.8, c: 9.2, fiber: 1.2 },
    { key: 'tonyu', name: 'ごま豆乳', kcal: 115, p: 5.2, f: 6.8, c: 8.5, fiber: 0.8 },
    { key: 'motsu', name: 'もつ鍋スープ', kcal: 85, p: 3.8, f: 3.5, c: 9.5, fiber: 0.4 },
    { key: 'sukiyaki', name: 'すき焼き割り下', kcal: 110, p: 2.5, f: 0.2, c: 24.5, fiber: 0.2 }
  ];

  const NABE_GROUPS = [
    {
      label: '肉・魚介（1人前目安）',
      items: [
        { key: 'pork_belly', name: '豚バラ(50g)', kcal: 195, p: 7.2, f: 17.5, c: 0.1, fiber: 0.0 },
        { key: 'pork_loin', name: '豚ロース(50g)', kcal: 124, p: 9.7, f: 9.6, c: 0.1, fiber: 0.0 },
        { key: 'chicken_thigh', name: '鶏もも(60g)', kcal: 118, p: 10.2, f: 8.4, c: 0.0, fiber: 0.0 },
        { key: 'tsukune', name: '鶏つくね(3個)', kcal: 115, p: 9.5, f: 5.8, c: 5.6, fiber: 0.3 },
        { key: 'beef_belly', name: '牛バラ(50g)', kcal: 185, p: 7.2, f: 16.5, c: 0.2, fiber: 0.0 },
        { key: 'motsu_meat', name: '牛もつ(60g)', kcal: 175, p: 7.5, f: 15.8, c: 0.0, fiber: 0.0 },
        { key: 'cod_fish', name: 'タラ・白身魚', kcal: 48, p: 10.6, f: 0.2, c: 0.1, fiber: 0.0 },
        { key: 'seafood', name: 'えび・牡蠣', kcal: 55, p: 9.2, f: 1.0, c: 1.8, fiber: 0.0 }
      ]
    },
    {
      label: '野菜・豆腐・追加具材',
      items: [
        { key: 'veg_leaf', name: '白菜・キャベツ', kcal: 25, p: 1.4, f: 0.2, c: 5.2, fiber: 2.2 },
        { key: 'mushroom', name: '長ねぎ・きのこ', kcal: 20, p: 1.5, f: 0.2, c: 4.5, fiber: 2.4 },
        { key: 'tofu', name: '豆腐(1/4丁)', kcal: 52, p: 4.9, f: 3.1, c: 1.5, fiber: 0.3 },
        { key: 'aburaage', name: '厚揚げ・油揚げ', kcal: 75, p: 5.2, f: 5.6, c: 0.8, fiber: 0.2 },
        { key: 'harusame', name: '春雨・マロニー', kcal: 65, p: 0.1, f: 0.0, c: 16.2, fiber: 0.4 },
        { key: 'gyoza', name: '水餃子(3個)', kcal: 125, p: 4.8, f: 4.5, c: 16.0, fiber: 0.8 },
        { key: 'egg', name: '生卵(1個)', kcal: 76, p: 6.4, f: 5.2, c: 0.2, fiber: 0.0 }
      ]
    }
  ];

  const NABE_SHIMES = [
    { key: 'none', name: '〆なし', kcal: 0, p: 0, f: 0, c: 0, fiber: 0 },
    { key: 'zosui', name: '雑炊(ごはん+卵)', kcal: 295, p: 10.2, f: 5.8, c: 49.5, fiber: 0.5 },
    { key: 'udon_half', name: 'うどん半玉', kcal: 125, p: 3.2, f: 0.5, c: 26.5, fiber: 1.0 },
    { key: 'udon_full', name: 'うどん1玉', kcal: 250, p: 6.4, f: 1.0, c: 53.0, fiber: 2.0 },
    { key: 'ramen', name: '〆ラーメン', kcal: 265, p: 8.2, f: 2.2, c: 52.0, fiber: 1.8 },
    { key: 'mochi', name: '切り餅(1個)', kcal: 118, p: 2.0, f: 0.3, c: 25.4, fiber: 0.3 }
  ];

  function isNabeCustomMealName(name) {
    if (!name) return false;
    if (/アルミ鍋|鍋焼きうどん|鍋焼うどん|カップ|冷凍/.test(name)) return false;
    return /寄せ鍋|キムチ鍋|もつ鍋|ちゃんこ鍋|水炊き|豆乳鍋|すき焼き|豚しゃぶ|しゃぶしゃぶ/.test(name);
  }

  function setNabePreset(type) {
    state.nabeCounts = {};
    state.nabeShime = 'none';
    if (type === 'yose') {
      state.nabeSoup = 'yose';
      state.nabeCounts = { chicken_thigh: 1, cod_fish: 1, veg_leaf: 1, mushroom: 1, tofu: 1 };
    } else if (type === 'kimchi') {
      state.nabeSoup = 'kimchi';
      state.nabeCounts = { pork_belly: 1, veg_leaf: 1, mushroom: 1, tofu: 1 };
    } else if (type === 'motsu') {
      state.nabeSoup = 'motsu';
      state.nabeCounts = { motsu_meat: 1, veg_leaf: 1, mushroom: 1, tofu: 1 };
    } else if (type === 'sukiyaki') {
      state.nabeSoup = 'sukiyaki';
      state.nabeCounts = { beef_belly: 1, veg_leaf: 1, mushroom: 1, tofu: 1, egg: 1 };
    } else if (type === 'shabu') {
      state.nabeSoup = 'mizutaki';
      state.nabeCounts = { pork_loin: 2, veg_leaf: 1, mushroom: 1, tofu: 1 };
    } else {
      state.nabeSoup = 'yose';
    }
    renderNabeCustomUi();
  }

  function renderNabeCustomUi() {
    const wrap = $('nabeGroupsWrap');
    const summaryEl = $('nabeSelectedSummary');
    if (!wrap) return;

    const soupHtml = `
      <div class="ramen-custom-group oden-group">
        <span class="nabe-group-label">スープ・だし</span>
        <div class="ramen-chip-row">
          ${NABE_SOUPS.map(
            (s) => `
            <button type="button" class="custom-select-chip nabe-select-chip ${state.nabeSoup === s.key ? 'active' : ''}" data-nabe-soup="${s.key}">
              ${escapeHtml(s.name)} <span class="oden-chip-kcal">${s.kcal}</span>
            </button>
          `
          ).join('')}
        </div>
      </div>
    `;

    const itemsHtml = NABE_GROUPS.map(
      (g) => `
      <div class="ramen-custom-group oden-group">
        <span class="nabe-group-label">${escapeHtml(g.label)}</span>
        <div class="ramen-chip-row">
          ${g.items
            .map((it) => {
              const cnt = Number(state.nabeCounts[it.key]) || 0;
              return `
                <div class="nabe-chip-wrap ${cnt > 0 ? 'active' : ''}">
                  <button type="button" class="nabe-chip-add" data-nabe-add="${it.key}" title="タップで追加 (${it.kcal}kcal)">
                    <span>${escapeHtml(it.name)}</span>
                    <span class="oden-chip-kcal">${it.kcal}</span>
                    ${cnt > 0 ? `<span class="oden-chip-count">×${cnt}</span>` : ''}
                  </button>
                  ${cnt > 0 ? `<button type="button" class="oden-chip-dec" data-nabe-dec="${it.key}" aria-label="${escapeHtml(it.name)}を1つ減らす">－</button>` : ''}
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `
    ).join('');

    const shimeHtml = `
      <div class="ramen-custom-group oden-group">
        <span class="nabe-group-label">〆（しめ）</span>
        <div class="ramen-chip-row">
          ${NABE_SHIMES.map(
            (sh) => `
            <button type="button" class="custom-select-chip nabe-select-chip ${state.nabeShime === sh.key ? 'active' : ''}" data-nabe-shime="${sh.key}">
              ${escapeHtml(sh.name)}${sh.kcal > 0 ? ` <span class="oden-chip-kcal">+${sh.kcal}</span>` : ''}
            </button>
          `
          ).join('')}
        </div>
      </div>
    `;

    wrap.innerHTML = soupHtml + itemsHtml + shimeHtml;

    if (summaryEl) {
      const soupObj = NABE_SOUPS.find((s) => s.key === state.nabeSoup) || NABE_SOUPS[0];
      const shimeObj = NABE_SHIMES.find((s) => s.key === state.nabeShime) || NABE_SHIMES[0];
      const picked = [];
      let totalKcal = soupObj.kcal + shimeObj.kcal;
      NABE_GROUPS.forEach((g) => {
        g.items.forEach((it) => {
          const cnt = Number(state.nabeCounts[it.key]) || 0;
          if (cnt > 0) {
            picked.push(cnt > 1 ? `${it.name.split('(')[0]}×${cnt}` : it.name.split('(')[0]);
            totalKcal += it.kcal * cnt;
          }
        });
      });
      const shimeLabel = shimeObj.key !== 'none' ? ` ＋ ${shimeObj.name}` : '';
      summaryEl.textContent =
        picked.length > 0
          ? `${soupObj.name}：${picked.join('・')}${shimeLabel} ＝ ${totalKcal} kcal`
          : `${soupObj.name}（下の具材をタップして追加してください）`;
    }
  }

  // =========================================================
  // 焼肉カスタムマスター
  // =========================================================
  const YAKINIKU_GROUPS = [
    {
      label: 'お肉（1人前・約60〜80g目安）',
      items: [
        { key: 'gyutan', name: '牛タン塩', kcal: 185, p: 11.2, f: 15.2, c: 0.4, fiber: 0.0 },
        { key: 'kalbi', name: '牛カルビ', kcal: 295, p: 9.6, f: 27.5, c: 0.6, fiber: 0.0 },
        { key: 'jokalbi', name: '上カルビ', kcal: 345, p: 8.8, f: 33.0, c: 0.5, fiber: 0.0 },
        { key: 'rosu', name: '牛ロース(赤身)', kcal: 165, p: 14.8, f: 11.2, c: 0.4, fiber: 0.0 },
        { key: 'harami', name: '牛ハラミ', kcal: 225, p: 11.8, f: 18.8, c: 0.5, fiber: 0.0 },
        { key: 'horumon', name: '牛ホルモン', kcal: 240, p: 8.5, f: 22.0, c: 0.2, fiber: 0.0 },
        { key: 'liver', name: '牛レバー', kcal: 88, p: 13.0, f: 2.5, c: 2.5, fiber: 0.0 },
        { key: 'tontoro', name: '豚トロ', kcal: 275, p: 8.5, f: 26.0, c: 0.2, fiber: 0.0 },
        { key: 'butakalbi', name: '豚カルビ', kcal: 255, p: 9.2, f: 23.5, c: 0.2, fiber: 0.0 },
        { key: 'chicken', name: '鶏もも', kcal: 145, p: 12.6, f: 10.2, c: 0.0, fiber: 0.0 },
        { key: 'seseri', name: 'せせり・軟骨', kcal: 125, p: 13.2, f: 7.8, c: 0.0, fiber: 0.0 },
        { key: 'wiener', name: 'ウインナー(3本)', kcal: 165, p: 6.5, f: 14.5, c: 1.5, fiber: 0.0 }
      ]
    },
    {
      label: 'ごはん・サイド・たれ',
      items: [
        { key: 'rice_m', name: 'ライス並', kcal: 250, p: 4.0, f: 0.5, c: 55.7, fiber: 0.5 },
        { key: 'rice_l', name: 'ライス大', kcal: 360, p: 5.8, f: 0.7, c: 80.2, fiber: 0.7 },
        { key: 'bibimbap', name: 'ビビンバ', kcal: 485, p: 14.5, f: 14.2, c: 73.5, fiber: 3.8 },
        { key: 'reimen_half', name: '冷麺(ハーフ)', kcal: 235, p: 7.5, f: 1.8, c: 46.5, fiber: 1.5 },
        { key: 'sanchu', name: 'サンチュ・サラダ', kcal: 48, p: 1.5, f: 2.8, c: 4.5, fiber: 2.0 },
        { key: 'kimchi', name: 'キムチ盛り', kcal: 38, p: 1.8, f: 0.4, c: 6.8, fiber: 2.2 },
        { key: 'wakame_soup', name: 'わかめスープ', kcal: 35, p: 2.0, f: 1.2, c: 3.8, fiber: 1.2 },
        { key: 'tare', name: '焼肉のたれ', kcal: 35, p: 1.0, f: 0.4, c: 7.0, fiber: 0.1 }
      ]
    }
  ];

  function isYakinikuCustomMealName(name) {
    if (!name) return false;
    if (/たれ|タレ|弁当|定食|丼|おにぎり|パン|冷凍/.test(name)) return false;
    return /^焼肉（定番盛り合わせ）|^焼肉盛り合わせ/.test(name) || name.trim() === '焼肉';
  }

  function setYakinikuPreset(type) {
    state.yakinikuCounts = {};
    if (type === 'classic') {
      state.yakinikuCounts = { gyutan: 1, kalbi: 1, harami: 1, sanchu: 1, kimchi: 1, tare: 1 };
    } else if (type === 'lean') {
      state.yakinikuCounts = { gyutan: 1, rosu: 1, chicken: 1, sanchu: 1, kimchi: 1, wakame_soup: 1 };
    }
    renderYakinikuCustomUi();
  }

  function renderYakinikuCustomUi() {
    const wrap = $('yakinikuGroupsWrap');
    const summaryEl = $('yakinikuSelectedSummary');
    if (!wrap) return;

    wrap.innerHTML = YAKINIKU_GROUPS.map(
      (g) => `
      <div class="ramen-custom-group oden-group">
        <span class="yakiniku-group-label">${escapeHtml(g.label)}</span>
        <div class="ramen-chip-row">
          ${g.items
            .map((it) => {
              const cnt = Number(state.yakinikuCounts[it.key]) || 0;
              return `
                <div class="yakiniku-chip-wrap ${cnt > 0 ? 'active' : ''}">
                  <button type="button" class="yakiniku-chip-add" data-yakiniku-add="${it.key}" title="タップで追加 (${it.kcal}kcal)">
                    <span>${escapeHtml(it.name)}</span>
                    <span class="oden-chip-kcal">${it.kcal}</span>
                    ${cnt > 0 ? `<span class="oden-chip-count">×${cnt}</span>` : ''}
                  </button>
                  ${cnt > 0 ? `<button type="button" class="oden-chip-dec" data-yakiniku-dec="${it.key}" aria-label="${escapeHtml(it.name)}を1つ減らす">－</button>` : ''}
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `
    ).join('');

    if (summaryEl) {
      const picked = [];
      let totalCount = 0;
      let totalKcal = 0;
      YAKINIKU_GROUPS.forEach((g) => {
        g.items.forEach((it) => {
          const cnt = Number(state.yakinikuCounts[it.key]) || 0;
          if (cnt > 0) {
            picked.push(cnt > 1 ? `${it.name}×${cnt}` : it.name);
            totalCount += cnt;
            totalKcal += it.kcal * cnt;
          }
        });
      });
      summaryEl.textContent =
        picked.length > 0
          ? `選択中(${totalCount}品)：${picked.join('・')} ＝ ${totalKcal} kcal`
          : '部位が未選択です（下の部位・サイドをタップして追加してください）';
    }
  }

  // =========================================================
  // 回転寿司 皿数カウンターマスター
  // =========================================================
  const SUSHI_GROUPS = [
    {
      label: 'まぐろ・サーモン系',
      items: [
        { key: 'maguro', name: 'まぐろ赤身', kcal: 84, p: 6.8, f: 0.5, c: 13.0, fiber: 0.2, isSushi: true, pieces: 2 },
        { key: 'chutoro', name: '中とろ(1貫)', kcal: 68, p: 3.4, f: 3.2, c: 6.5, fiber: 0.1, isSushi: true, pieces: 1 },
        { key: 'otoro', name: '大とろ(1貫)', kcal: 92, p: 3.0, f: 6.0, c: 6.5, fiber: 0.1, isSushi: true, pieces: 1 },
        { key: 'negitoro', name: 'ねぎまぐろ軍艦', kcal: 128, p: 5.4, f: 5.6, c: 13.8, fiber: 0.4, isSushi: true, pieces: 2 },
        { key: 'salmon', name: 'サーモン', kcal: 124, p: 6.2, f: 5.0, c: 13.0, fiber: 0.2, isSushi: true, pieces: 2 },
        { key: 'onion_salmon', name: 'オニオンサーモン', kcal: 152, p: 6.2, f: 8.2, c: 13.6, fiber: 0.4, isSushi: true, pieces: 2 },
        { key: 'cheese_salmon', name: '炙りチーズサーモン', kcal: 168, p: 7.4, f: 9.4, c: 13.6, fiber: 0.2, isSushi: true, pieces: 2 }
      ]
    },
    {
      label: '白身・光り物・えび・貝・軍艦',
      items: [
        { key: 'hamachi', name: 'はまち/ぶり', kcal: 138, p: 6.4, f: 6.5, c: 13.0, fiber: 0.2, isSushi: true, pieces: 2 },
        { key: 'tai', name: '真鯛/白身', kcal: 86, p: 5.8, f: 1.2, c: 13.0, fiber: 0.2, isSushi: true, pieces: 2 },
        { key: 'engawa', name: 'えんがわ', kcal: 136, p: 4.5, f: 7.2, c: 13.0, fiber: 0.2, isSushi: true, pieces: 2 },
        { key: 'aji', name: 'あじ/いわし', kcal: 96, p: 5.8, f: 2.2, c: 13.2, fiber: 0.2, isSushi: true, pieces: 2 },
        { key: 'shimesaba', name: 'しめさば', kcal: 122, p: 5.6, f: 4.8, c: 13.8, fiber: 0.2, isSushi: true, pieces: 2 },
        { key: 'ebi', name: 'えび/甘えび', kcal: 82, p: 5.8, f: 0.4, c: 13.4, fiber: 0.2, isSushi: true, pieces: 2 },
        { key: 'ebi_avo', name: 'えびアボカド', kcal: 154, p: 5.8, f: 8.4, c: 14.2, fiber: 1.0, isSushi: true, pieces: 2 },
        { key: 'hotate', name: 'ほたて/貝', kcal: 82, p: 5.4, f: 0.5, c: 13.6, fiber: 0.2, isSushi: true, pieces: 2 },
        { key: 'ika', name: 'いか', kcal: 84, p: 5.4, f: 0.5, c: 13.6, fiber: 0.2, isSushi: true, pieces: 2 },
        { key: 'tako', name: 'たこ', kcal: 78, p: 5.2, f: 0.4, c: 13.2, fiber: 0.2, isSushi: true, pieces: 2 },
        { key: 'ikura', name: 'いくら軍艦', kcal: 116, p: 7.4, f: 3.4, c: 13.8, fiber: 0.5, isSushi: true, pieces: 2 },
        { key: 'unagi', name: 'うなぎ/穴子', kcal: 132, p: 5.4, f: 5.2, c: 15.8, fiber: 0.2, isSushi: true, pieces: 2 }
      ]
    },
    {
      label: '玉子・巻物・サイド',
      items: [
        { key: 'tamago', name: '玉子', kcal: 112, p: 4.4, f: 3.0, c: 16.6, fiber: 0.2, isSushi: true, pieces: 2 },
        { key: 'tekka', name: '鉄火巻き', kcal: 142, p: 7.6, f: 0.8, c: 25.2, fiber: 0.8, isSushi: true, pieces: 2 },
        { key: 'natto_maki', name: '納豆巻き', kcal: 148, p: 5.4, f: 2.4, c: 26.5, fiber: 2.0, isSushi: true, pieces: 2 },
        { key: 'kappa', name: 'かっぱ巻き', kcal: 118, p: 2.5, f: 0.5, c: 25.4, fiber: 1.0, isSushi: true, pieces: 2 },
        { key: 'inari', name: 'いなり', kcal: 218, p: 6.2, f: 5.4, c: 36.2, fiber: 0.8, isSushi: true, pieces: 2 },
        { key: 'chawanmushi', name: '茶碗蒸し', kcal: 105, p: 8.5, f: 4.8, c: 6.4, fiber: 0.4, isSushi: false, pieces: 0 },
        { key: 'aosa_miso', name: 'あおさ味噌汁', kcal: 35, p: 2.6, f: 1.0, c: 4.0, fiber: 1.2, isSushi: false, pieces: 0 },
        { key: 'kake_udon', name: 'かけうどん', kcal: 260, p: 7.2, f: 1.2, c: 54.0, fiber: 1.8, isSushi: false, pieces: 0 },
        { key: 'potato', name: 'ポテト', kcal: 280, p: 3.5, f: 14.5, c: 34.0, fiber: 2.4, isSushi: false, pieces: 0 }
      ]
    }
  ];

  function isSushiCounterMealName(name) {
    return /^回転寿司（定番6皿盛り）|^回転寿司（/.test(name || '') || (name || '').trim() === '回転寿司';
  }

  function getSushiItemAdjusted(it) {
    if (state.sushiShari === 'half' && it.isSushi) {
      const factor = (it.pieces || 2) / 2;
      return {
        kcal: Math.max(20, Math.round(it.kcal - 35 * factor)),
        p: Math.max(0.5, Math.round((it.p - 0.6 * factor) * 10) / 10),
        f: it.f,
        c: Math.max(1.0, Math.round((it.c - 7.8 * factor) * 10) / 10),
        fiber: it.fiber
      };
    }
    return { kcal: it.kcal, p: it.p, f: it.f, c: it.c, fiber: it.fiber };
  }

  function setSushiPreset(type) {
    state.sushiCounts = {};
    if (type === 'classic6') {
      state.sushiCounts = { maguro: 1, salmon: 1, hamachi: 1, ebi: 1, negitoro: 1, tamago: 1 };
    } else if (type === 'lean5') {
      state.sushiCounts = { maguro: 1, tai: 1, ebi: 1, ika: 1, hotate: 1, chawanmushi: 1 };
    }
    renderSushiCustomUi();
  }

  function renderSushiCustomUi() {
    const wrap = $('sushiGroupsWrap');
    const summaryEl = $('sushiSelectedSummary');
    if (!wrap) return;

    document.querySelectorAll('[data-sushi-shari]').forEach((b) => {
      b.classList.toggle('active', b.dataset.sushiShari === state.sushiShari);
    });

    wrap.innerHTML = SUSHI_GROUPS.map(
      (g) => `
      <div class="ramen-custom-group oden-group">
        <span class="sushi-group-label">${escapeHtml(g.label)}</span>
        <div class="ramen-chip-row">
          ${g.items
            .map((it) => {
              const cnt = Number(state.sushiCounts[it.key]) || 0;
              const adj = getSushiItemAdjusted(it);
              return `
                <div class="sushi-chip-wrap ${cnt > 0 ? 'active' : ''}">
                  <button type="button" class="sushi-chip-add" data-sushi-add="${it.key}" title="タップで+1皿 (${adj.kcal}kcal)">
                    <span>${escapeHtml(it.name)}</span>
                    <span class="oden-chip-kcal">${adj.kcal}</span>
                    ${cnt > 0 ? `<span class="oden-chip-count">×${cnt}</span>` : ''}
                  </button>
                  ${cnt > 0 ? `<button type="button" class="oden-chip-dec" data-sushi-dec="${it.key}" aria-label="${escapeHtml(it.name)}を1皿減らす">－</button>` : ''}
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `
    ).join('');

    if (summaryEl) {
      const picked = [];
      let totalPlates = 0;
      let sideCount = 0;
      let totalKcal = 0;
      SUSHI_GROUPS.forEach((g) => {
        g.items.forEach((it) => {
          const cnt = Number(state.sushiCounts[it.key]) || 0;
          if (cnt > 0) {
            const adj = getSushiItemAdjusted(it);
            picked.push(cnt > 1 ? `${it.name}×${cnt}` : it.name);
            if (it.isSushi) totalPlates += cnt;
            else sideCount += cnt;
            totalKcal += adj.kcal * cnt;
          }
        });
      });
      const shariNote = state.sushiShari === 'half' ? '・シャリハーフ' : '';
      const countText = sideCount > 0 ? `${totalPlates}皿＋サイド${sideCount}品` : `${totalPlates}皿`;
      summaryEl.textContent =
        picked.length > 0
          ? `合計 ${countText}${shariNote}：${picked.join('・')} ＝ ${totalKcal} kcal`
          : 'お皿が未選択です（食べたネタをタップして皿数をカウントしてください）';
    }
  }

  function isJiroMealName(name) {
    return /二郎|インスパイア|小ラーメン|ミニ・麺半分/.test(name || '');
  }

  function isRamenMealName(name, brand) {
    if (brand === 'ラーメン') {
      // 替玉・トッピング単品・チャーハン単体は除外し、麺本体のみ対象
      return !/替玉|和え玉|トッピング|大盛り追加|チャーハン|チャーシュー丼/.test(name || '');
    }
    return /ラーメン|らーめん|中華そば|つけ麺|つけめん|まぜそば|油そば|タンメン|担々麺|ちゃんぽん|肉そば|煮干しそば|広東麺|酸辣湯麺|サンマーメン|もやしそば|麻婆麺|二郎|家系|山岡家|一蘭|天下一品|一風堂|来来亭|魁力屋|蒙古タンメン|北極|神座|ずんどう屋|AFURI|花月嵐|町田商店|ラーメンショップ/.test(name || '') &&
      !/替玉|和え玉|トッピング|大盛り追加|チャーハン|チャーシュー丼|カップ麺|袋麺|カップヌードル|ベビースター/.test(name || '');
  }

  function resetRamenCustomUi() {
    state.ramenCustom = {
      noodle: 'normal',
      soup: 'full',
      toppings: [],
      jiro: { grams: 300, yasai: 'normal', abura: 'normal', garlic: 'none', buta: 'normal' }
    };
    document.querySelectorAll('[data-ramen-noodle]').forEach((b) => {
      b.classList.toggle('active', b.dataset.ramenNoodle === 'normal');
    });
    document.querySelectorAll('[data-ramen-soup]').forEach((b) => {
      b.classList.toggle('active', b.dataset.ramenSoup === 'full');
    });
    document.querySelectorAll('[data-ramen-top]').forEach((b) => {
      b.classList.remove('active');
    });
    document.querySelectorAll('[data-jiro-grams]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.jiroGrams) === 300);
    });
    document.querySelectorAll('[data-jiro-yasai]').forEach((b) => {
      b.classList.toggle('active', b.dataset.jiroYasai === 'normal');
    });
    document.querySelectorAll('[data-jiro-abura]').forEach((b) => {
      b.classList.toggle('active', b.dataset.jiroAbura === 'normal');
    });
    document.querySelectorAll('[data-jiro-garlic]').forEach((b) => {
      b.classList.toggle('active', b.dataset.jiroGarlic === 'none');
    });
    document.querySelectorAll('[data-jiro-buta]').forEach((b) => {
      b.classList.toggle('active', b.dataset.jiroButa === 'normal');
    });
  }

  // =========================================================
  // 全食事共通・自動切替: スマートトッピングトレー
  // =========================================================
  const EXTRA_TOPPING_ITEMS = [
    // パン・スプレッド・甘味
    { key: 'nutella', name: 'ヌテラ15g', kcal: 81, p: 0.9, f: 4.6, c: 9.1, fiber: 0.5 },
    { key: 'choco_spread', name: 'チョコスプレッド15g', kcal: 82, p: 0.7, f: 5.0, c: 8.6, fiber: 0.4 },
    { key: 'butter', name: '追いバター5g', kcal: 35, p: 0.0, f: 4.1, c: 0.0, fiber: 0.0 },
    { key: 'butter_10', name: 'バター10g', kcal: 70, p: 0.1, f: 8.1, c: 0.0, fiber: 0.0 },
    { key: 'margarine_5', name: 'マーガリン5g', kcal: 35, p: 0.0, f: 4.1, c: 0.0, fiber: 0.0 },
    { key: 'strawberry_jam', name: 'いちごジャム20g', kcal: 50, p: 0.1, f: 0.0, c: 12.6, fiber: 0.2 },
    { key: 'blueberry_jam', name: 'ブルーベリージャム20g', kcal: 50, p: 0.1, f: 0.0, c: 12.5, fiber: 0.3 },
    { key: 'jam_half', name: '低カロリージャム20g', kcal: 15, p: 0.1, f: 0.0, c: 8.2, fiber: 0.2 },
    { key: 'peanut_butter', name: 'ピーナッツバター15g', kcal: 96, p: 3.8, f: 7.8, c: 2.7, fiber: 0.9 },
    { key: 'honey', name: 'はちみつ21g', kcal: 69, p: 0.1, f: 0.0, c: 17.2, fiber: 0.0 },
    { key: 'cream_cheese', name: 'クリームチーズ18g', kcal: 56, p: 1.4, f: 5.5, c: 0.4, fiber: 0.0 },
    { key: 'tsubuan', name: 'つぶあん30g', kcal: 72, p: 1.8, f: 0.2, c: 16.4, fiber: 1.8 },
    { key: 'maple_syrup', name: 'メープルシロップ20g', kcal: 52, p: 0.0, f: 0.0, c: 13.4, fiber: 0.0 },
    { key: 'condensed_milk', name: '練乳20g', kcal: 63, p: 1.5, f: 1.7, c: 11.2, fiber: 0.0 },
    { key: 'whipped_cream', name: 'ホイップクリーム15g', kcal: 51, p: 0.3, f: 4.7, c: 1.9, fiber: 0.0 },
    { key: 'choco_sauce', name: 'チョコソース10g', kcal: 37, p: 0.5, f: 2.7, c: 3.1, fiber: 0.3 },
    { key: 'cinnamon', name: 'シナモン1g', kcal: 4, p: 0.0, f: 0.0, c: 0.8, fiber: 0.5 },
    { key: 'banana_half', name: 'バナナ半分(45g)', kcal: 39, p: 0.5, f: 0.1, c: 10.1, fiber: 0.5 },
    { key: 'sugar_tsp2', name: '砂糖小さじ2(6g)', kcal: 23, p: 0.0, f: 0.0, c: 6.0, fiber: 0.0 },
    { key: 'lakanto', name: 'ラカント12g', kcal: 0, p: 0.0, f: 0.0, c: 12.0, fiber: 0.0 },

    // 卵・チーズ・たんぱく質・パン惣菜
    { key: 'raw_egg', name: '生卵', kcal: 76, p: 6.4, f: 5.2, c: 0.2, fiber: 0.0 },
    { key: 'egg_yolk', name: '卵黄', kcal: 58, p: 2.8, f: 5.3, c: 0.1, fiber: 0.0 },
    { key: 'onsen_egg', name: '温泉卵', kcal: 76, p: 6.4, f: 5.2, c: 0.2, fiber: 0.0 },
    { key: 'fried_egg', name: '目玉焼き', kcal: 112, p: 6.4, f: 9.1, c: 0.2, fiber: 0.0 },
    { key: 'ajitama', name: '味玉', kcal: 82, p: 6.5, f: 5.3, c: 1.8, fiber: 0.0 },
    { key: 'egg_white', name: '卵白', kcal: 16, p: 3.6, f: 0.0, c: 0.2, fiber: 0.0 },
    { key: 'cheese', name: 'とろけるチーズ', kcal: 64, p: 4.3, f: 5.1, c: 0.3, fiber: 0.0 },
    { key: 'parmesan', name: '粉チーズ6g', kcal: 29, p: 2.6, f: 1.9, c: 0.1, fiber: 0.0 },
    { key: 'ham', name: 'ロースハム1枚', kcal: 24, p: 2.5, f: 1.5, c: 0.2, fiber: 0.0 },
    { key: 'bacon', name: 'ベーコン2枚', kcal: 118, p: 3.9, f: 11.2, c: 0.1, fiber: 0.0 },
    { key: 'tuna_mayo', name: 'ツナマヨ20g', kcal: 54, p: 3.0, f: 4.5, c: 0.3, fiber: 0.0 },
    { key: 'avocado', name: 'アボカド1/4個', kcal: 62, p: 0.7, f: 6.1, c: 2.7, fiber: 1.9 },
    { key: 'natto', name: '納豆', kcal: 102, p: 8.3, f: 4.8, c: 7.4, fiber: 3.4 },
    { key: 'chashu', name: 'チャーシュー1枚', kcal: 56, p: 4.8, f: 3.9, c: 0.4, fiber: 0.0 },

    // ドレッシング・オイル・ナッツ・サラダ
    { key: 'goma_dress', name: '焙煎ごまドレ15g', kcal: 62, p: 0.4, f: 5.5, c: 2.4, fiber: 0.2 },
    { key: 'caesar_dress', name: 'シーザードレ15g', kcal: 58, p: 0.4, f: 5.4, c: 1.9, fiber: 0.0 },
    { key: 'french_dress', name: 'フレンチドレ15g', kcal: 52, p: 0.1, f: 5.2, c: 1.3, fiber: 0.0 },
    { key: 'nonoil_dress', name: 'ノンオイルドレ15g', kcal: 12, p: 0.5, f: 0.0, c: 2.3, fiber: 0.1 },
    { key: 'olive_oil', name: 'オリーブオイル12g', kcal: 108, p: 0.0, f: 12.0, c: 0.0, fiber: 0.0 },
    { key: 'mayo', name: 'マヨ大さじ1', kcal: 80, p: 0.2, f: 8.6, c: 0.4, fiber: 0.0 },
    { key: 'crouton', name: 'クルトン10g', kcal: 48, p: 1.1, f: 1.6, c: 7.4, fiber: 0.3 },
    { key: 'mixed_nuts_10', name: '素焼きナッツ10g', kcal: 63, p: 2.0, f: 5.5, c: 1.9, fiber: 0.9 },

    // ドリンク用ミルク割り足し
    { key: 'milk_50', name: '牛乳50ml', kcal: 32, p: 1.7, f: 1.9, c: 2.4, fiber: 0.0 },
    { key: 'lowfat_milk_50', name: '低脂肪乳50ml', kcal: 22, p: 1.9, f: 0.5, c: 2.7, fiber: 0.0 },
    { key: 'soymilk_50', name: '無調整豆乳50ml', kcal: 23, p: 1.8, f: 1.0, c: 1.5, fiber: 0.2 },
    { key: 'almond_milk_50', name: 'アーモンド効果無糖50ml', kcal: 10, p: 0.3, f: 0.7, c: 0.9, fiber: 0.7 },

    // 薬味・海藻・野菜・こってり追い足し
    { key: 'negi', name: '刻みねぎ', kcal: 3, p: 0.2, f: 0.0, c: 0.7, fiber: 0.2 },
    { key: 'katsuobushi', name: 'かつお節', kcal: 8, p: 1.9, f: 0.1, c: 0.0, fiber: 0.0 },
    { key: 'nori', name: '焼き海苔3枚', kcal: 17, p: 3.7, f: 0.3, c: 4.0, fiber: 3.2 },
    { key: 'wakame', name: 'わかめ', kcal: 4, p: 0.4, f: 0.0, c: 1.0, fiber: 0.8 },
    { key: 'oroshi', name: '大根おろし', kcal: 8, p: 0.2, f: 0.0, c: 2.0, fiber: 0.7 },
    { key: 'kimchi', name: 'キムチ', kcal: 16, p: 0.9, f: 0.2, c: 3.0, fiber: 1.1 },
    { key: 'tororo', name: 'とろろ', kcal: 32, p: 1.1, f: 0.1, c: 6.9, fiber: 0.5 },
    { key: 'menma', name: 'メンマ', kcal: 18, p: 0.6, f: 0.1, c: 4.1, fiber: 1.5 },
    { key: 'corn', name: 'コーン', kcal: 27, p: 1.0, f: 0.5, c: 5.0, fiber: 0.8 },
    { key: 'takana', name: '辛子高菜', kcal: 28, p: 0.8, f: 1.5, c: 3.0, fiber: 1.0 },
    { key: 'beni_shoga', name: '紅生姜', kcal: 5, p: 0.1, f: 0.0, c: 1.1, fiber: 0.2 },
    { key: 'fukujinzuke', name: '福神漬け', kcal: 26, p: 0.2, f: 0.0, c: 6.4, fiber: 0.4 },
    { key: 'umeboshi', name: '梅干し', kcal: 5, p: 0.1, f: 0.0, c: 1.4, fiber: 0.5 },
    { key: 'tenkasu', name: '天かす', kcal: 55, p: 0.5, f: 4.5, c: 3.2, fiber: 0.1 },
    { key: 'sesame', name: 'ごま大さじ1', kcal: 54, p: 1.8, f: 4.9, c: 1.7, fiber: 1.1 },
    { key: 'rayu', name: 'ラー油小さじ1', kcal: 38, p: 0.2, f: 3.9, c: 0.5, fiber: 0.1 },
    { key: 'fried_onion', name: 'フライドオニオン', kcal: 55, p: 0.6, f: 4.2, c: 4.0, fiber: 0.6 },
    { key: 'ginger_garlic', name: 'おろし生姜/にんにく', kcal: 5, p: 0.2, f: 0.0, c: 1.1, fiber: 0.2 },

    // パウダー・食物繊維
    { key: 'dextrin_5', name: '難消化性デキストリン5g', kcal: 7, p: 0.0, f: 0.0, c: 4.8, fiber: 4.3 },
    { key: 'dextrin_10', name: '難消化性デキストリン10g', kcal: 14, p: 0.0, f: 0.0, c: 9.6, fiber: 8.5 },
    { key: 'inulin', name: 'イヌリン5g', kcal: 10, p: 0.0, f: 0.0, c: 4.8, fiber: 4.5 },
    { key: 'psyllium', name: 'サイリウム4g', kcal: 1, p: 0.0, f: 0.0, c: 3.6, fiber: 3.6 },
    { key: 'okara_pw', name: 'おからパウダー6g', kcal: 20, p: 1.4, f: 0.8, c: 2.9, fiber: 2.7 },
    { key: 'aojiru', name: '青汁粉末3g', kcal: 9, p: 0.5, f: 0.1, c: 2.1, fiber: 1.2 },
    { key: 'collagen', name: 'コラーゲン5g', kcal: 18, p: 4.5, f: 0.0, c: 0.0, fiber: 0.0 },
    { key: 'skim_milk', name: 'スキムミルク6g', kcal: 21, p: 2.1, f: 0.1, c: 3.1, fiber: 0.0 },
    { key: 'kinako', name: 'きな粉7g', kcal: 31, p: 2.6, f: 1.7, c: 2.0, fiber: 1.3 },
    { key: 'cocoa_pw', name: '純ココア6g', kcal: 19, p: 1.2, f: 1.3, c: 2.5, fiber: 1.4 },
    { key: 'matcha_pw', name: '抹茶パウダー2g', kcal: 6, p: 0.6, f: 0.1, c: 0.8, fiber: 0.8 },
    { key: 'chiaseed', name: 'チアシード10g', kcal: 49, p: 1.7, f: 3.1, c: 4.2, fiber: 3.4 },
    { key: 'mct_pw', name: 'MCTパウダー5g', kcal: 35, p: 0.0, f: 3.5, c: 1.2, fiber: 0.3 }
  ];

  const EXTRA_TOPPING_ITEM_MAP = EXTRA_TOPPING_ITEMS.reduce((acc, it) => {
    acc[it.key] = it;
    return acc;
  }, {});

  const TOPPING_TRAY_TABS = [
    {
      id: 'bread',
      label: '🍞 パン・塗る',
      title: '🍞 パン用トッピングトレー（ヌテラ・バター・ジャム等）',
      groups: [
        {
          label: '塗る・かける（甘い系・定番）',
          keys: ['nutella', 'choco_spread', 'butter', 'butter_10', 'margarine_5', 'strawberry_jam', 'blueberry_jam', 'jam_half', 'peanut_butter', 'honey', 'cream_cheese', 'tsubuan', 'maple_syrup', 'condensed_milk', 'cinnamon']
        },
        {
          label: 'のせる（食事系・フルーツ）',
          keys: ['cheese', 'mayo', 'ham', 'bacon', 'fried_egg', 'tuna_mayo', 'avocado', 'banana_half', 'whipped_cream', 'choco_sauce']
        }
      ]
    },
    {
      id: 'salad',
      label: '🥗 サラダ・ドレ',
      title: '🥗 サラダ用トッピングトレー（ドレッシング・卵・ツナ等）',
      groups: [
        {
          label: 'ドレッシング・オイル',
          keys: ['goma_dress', 'caesar_dress', 'french_dress', 'nonoil_dress', 'olive_oil', 'mayo']
        },
        {
          label: '具材・アクセント',
          keys: ['onsen_egg', 'raw_egg', 'tuna_mayo', 'avocado', 'cheese', 'parmesan', 'ham', 'bacon', 'corn', 'crouton', 'fried_onion', 'mixed_nuts_10', 'katsuobushi', 'wakame', 'nori', 'sesame']
        }
      ]
    },
    {
      id: 'yogurt',
      label: '🥣 朝食・ボウル',
      title: '🥣 ヨーグルト・朝食ボウル用トッピングトレー',
      groups: [
        {
          label: '甘味・フルーツ・ナッツ',
          keys: ['honey', 'maple_syrup', 'blueberry_jam', 'strawberry_jam', 'jam_half', 'banana_half', 'mixed_nuts_10', 'peanut_butter', 'nutella', 'tsubuan', 'condensed_milk', 'cinnamon', 'lakanto']
        },
        {
          label: '食物繊維・パウダー',
          keys: ['kinako', 'chiaseed', 'okara_pw', 'inulin', 'dextrin_5', 'psyllium', 'cocoa_pw', 'matcha_pw', 'aojiru', 'collagen', 'skim_milk']
        }
      ]
    },
    {
      id: 'dessert',
      label: '🥞 甘い・デザート',
      title: '🥞 スイーツ・パンケーキ用トッピングトレー',
      groups: [
        {
          label: 'クリーム・シロップ・ソース',
          keys: ['whipped_cream', 'maple_syrup', 'honey', 'choco_sauce', 'nutella', 'butter', 'condensed_milk', 'strawberry_jam', 'blueberry_jam', 'tsubuan', 'peanut_butter', 'banana_half', 'mixed_nuts_10', 'cinnamon', 'kinako', 'matcha_pw', 'cocoa_pw']
        }
      ]
    },
    {
      id: 'drink',
      label: '☕ ドリンク',
      title: '☕ ドリンク用トッピングトレー（ミルク・甘味・パウダー等）',
      groups: [
        {
          label: '割り足し・甘味',
          keys: ['milk_50', 'lowfat_milk_50', 'soymilk_50', 'almond_milk_50', 'sugar_tsp2', 'honey', 'lakanto', 'condensed_milk', 'whipped_cream', 'choco_sauce', 'cinnamon']
        },
        {
          label: '溶かすパウダー類',
          keys: ['dextrin_5', 'dextrin_10', 'inulin', 'collagen', 'skim_milk', 'mct_pw', 'cocoa_pw', 'matcha_pw', 'aojiru', 'kinako', 'chiaseed']
        }
      ]
    },
    {
      id: 'curry',
      label: '🍛 カレー・洋食',
      title: '🍛 カレー・洋食トッピングトレー（チーズ・卵・福神漬け等）',
      groups: [
        {
          label: '定番トッピング',
          keys: ['cheese', 'raw_egg', 'onsen_egg', 'fried_egg', 'fukujinzuke', 'bacon', 'ham', 'corn', 'butter', 'mayo', 'fried_onion', 'natto', 'avocado', 'parmesan']
        }
      ]
    },
    {
      id: 'pasta',
      label: '🍝 パスタ・ピザ',
      title: '🍝 パスタ・ピザ用トッピングトレー（粉チーズ・オイル等）',
      groups: [
        {
          label: '仕上げ・追加具材',
          keys: ['parmesan', 'cheese', 'olive_oil', 'onsen_egg', 'egg_yolk', 'bacon', 'ham', 'avocado', 'nori', 'corn', 'mayo', 'fried_onion', 'rayu', 'butter']
        }
      ]
    },
    {
      id: 'noodle',
      label: '🍜 麺・丼・薬味',
      title: '🍜 麺類・丼トッピングトレー（生卵・天かす・ねぎ等）',
      groups: [
        {
          label: '卵・たんぱく質',
          keys: ['raw_egg', 'egg_yolk', 'onsen_egg', 'ajitama', 'egg_white', 'chashu', 'natto', 'cheese', 'fried_egg']
        },
        {
          label: '薬味・海藻・こってり追い足し',
          keys: ['negi', 'tenkasu', 'wakame', 'nori', 'katsuobushi', 'oroshi', 'kimchi', 'tororo', 'menma', 'corn', 'takana', 'beni_shoga', 'umeboshi', 'sesame', 'rayu', 'butter', 'mayo', 'fried_onion', 'ginger_garlic']
        }
      ]
    },
    {
      id: 'powder',
      label: '🥄 パウダー',
      title: '🥄 パウダー・食物繊維トッピングトレー',
      groups: [
        {
          label: '食物繊維・健康・調理用パウダー',
          keys: ['dextrin_5', 'dextrin_10', 'inulin', 'psyllium', 'okara_pw', 'aojiru', 'collagen', 'skim_milk', 'kinako', 'cocoa_pw', 'matcha_pw', 'chiaseed', 'mct_pw', 'cinnamon', 'lakanto']
        }
      ]
    }
  ];

  function detectToppingTrayContext(name) {
    const nm = String(name || '');
    if (!nm) return 'all';
    if (/パンケーキ|ホットケーキ|フレンチトースト|ワッフル|クレープ|アイス|ソフトクリーム|プリン|ドーナツ|スポンジ|シフォン|カステラ|かき氷|スコーン|ケーキ/.test(nm)) {
      return 'dessert';
    }
    if (
      !/パン粉|フライパン|チャーハン|炒飯|パンナコッタ|カンパチ|アスパラ|パンプキン|パンダ/.test(nm) &&
      /食パン|トースト|ブレッド|超熟|ダブルソフト|ロイヤルブレッド|ブランパン|低糖質パン|ロールパン|バターロール|塩パン|バゲット|フランスパン|クロワッサン|ベーグル|イングリッシュマフィン|コッペパン|ナン|カンパーニュ|ライ麦|全粒粉|フォカッチャ|ぶどうパン|レーズンパン|レーズンロール|サンドイッチ|サンド|ハンバーガー|ホットドッグ|パン/.test(nm)
    ) {
      return 'bread';
    }
    if (/パスタ|スパゲティ|スパゲッティ|ペペロンチーノ|カルボナーラ|ボロネーゼ|ミートソース|ナポリタン|たらこ|明太子パスタ|ジェノベーゼ|アラビアータ|ペスカトーレ|ペンネ|マカロニ|グラタン|ドリア|ピザ|マルゲリータ|クアトロ/.test(nm)) {
      return 'pasta';
    }
    if (/カレー|ハヤシ|シチュー|ハッシュド|ビーフシチュー|オムライス|ハンバーグ|コロッケ|とんかつ|トンカツ|メンチ|唐揚げ|からあげ|エビフライ|チキン南蛮|ナゲット/.test(nm)) {
      return 'curry';
    }
    if (/サラダ|キャベツ|レタス|ブロッコリー|温野菜|コールスロー|生野菜|トマト|きゅうり|冷奴|豆腐|蒸し鶏|サラダチキン/.test(nm)) {
      return 'salad';
    }
    if (/ヨーグルト|グラノーラ|オートミール|ミューズリー|シリアル|コーンフレーク|フルグラ|アサイー/.test(nm)) {
      return 'yogurt';
    }
    if (/コーヒー|珈琲|カフェ|ラテ|エスプレッソ|紅茶|ティー|ミルクティー|ココア|抹茶|チャイ|青汁|プロテイン|アーモンド効果|アーモンドミルク|豆乳|牛乳|ミルク|オーツミルク|スムージー|炭酸水/.test(nm)) {
      return 'drink';
    }
    if (/ラーメン|らーめん|つけ麺|まぜそば|油そば|うどん|そば|蕎麦|そうめん|素麺|冷麦|焼そば|焼きそば|担々麺|タンメン|ちゃんぽん|フォー|春雨|丼|牛丼|豚丼|親子丼|カツ丼|天丼|海鮮丼|中華丼|麻婆丼|たまごかけ|卵かけ|TKG|納豆ごはん|納豆ご飯|お茶漬け|雑炊|おかゆ|お粥|お好み焼き|たこ焼き|もんじゃ|味噌汁|スープ|汁/.test(nm)) {
      return 'noodle';
    }
    return 'all';
  }

  function getTabKeys(tab) {
    const keys = [];
    (tab.groups || []).forEach((g) => {
      (g.keys || []).forEach((k) => {
        if (!keys.includes(k)) keys.push(k);
      });
    });
    return keys;
  }

  function resetExtraToppingUi(ctx, shouldOpen) {
    state.extraToppings = {};
    state.extraToppingContext = ctx || 'all';
    state.extraToppingTab = ctx && ctx !== 'all' ? ctx : 'bread';
    const box = $('extraToppingBox');
    if (box) box.open = Boolean(shouldOpen);
    renderExtraToppingUi();
  }

  function renderExtraToppingUi() {
    const wrap = $('extraToppingGroupsWrap');
    const tabsEl = $('extraToppingTabs');
    const trayEl = $('extraToppingTray');
    const titleEl = $('extraToppingTitle');
    const selectedEl = $('extraToppingSelected');
    const badgeEl = $('extraToppingBadge');
    const clearBtn = $('btnExtraToppingClear');
    if (!wrap) return;

    const counts = state.extraToppings || {};
    const activeTabObj = TOPPING_TRAY_TABS.find((t) => t.id === state.extraToppingTab) || TOPPING_TRAY_TABS[0];
    state.extraToppingTab = activeTabObj.id;

    if (titleEl) {
      const ctxTab = TOPPING_TRAY_TABS.find((t) => t.id === state.extraToppingContext);
      titleEl.textContent = ctxTab
        ? ctxTab.title
        : '🍞 トッピングトレー（ヌテラ・バター・ジャム・生卵等）';
    }

    if (tabsEl) {
      tabsEl.innerHTML = TOPPING_TRAY_TABS.map((t) => {
        const isActive = t.id === activeTabObj.id;
        const hasItems = getTabKeys(t).some((k) => (Number(counts[k]) || 0) > 0);
        return `<button type="button" role="tab" aria-selected="${isActive ? 'true' : 'false'}" class="topping-tab-btn${isActive ? ' active' : ''}${hasItems ? ' has-items' : ''}" data-extra-top-tab="${t.id}">${escapeHtml(t.label)}</button>`;
      }).join('');
    }

    wrap.innerHTML = activeTabObj.groups
      .map(
        (g) => `
      <div class="ramen-custom-group oden-group">
        <span class="extra-top-group-label">${escapeHtml(g.label)}</span>
        <div class="ramen-chip-row">
          ${g.keys
            .map((k) => EXTRA_TOPPING_ITEM_MAP[k])
            .filter(Boolean)
            .map((it) => {
              const cnt = Number(counts[it.key]) || 0;
              return `
                <div class="extra-top-chip-wrap ${cnt > 0 ? 'active' : ''}">
                  <button type="button" class="extra-top-chip-add" data-extra-top-add="${it.key}" title="タップで追加 (${it.kcal}kcal)">
                    <span>${escapeHtml(it.name)}</span>
                    <span class="oden-chip-kcal">+${it.kcal}</span>
                    ${cnt > 0 ? `<span class="oden-chip-count">×${cnt}</span>` : ''}
                  </button>
                  ${cnt > 0 ? `<button type="button" class="oden-chip-dec" data-extra-top-dec="${it.key}" aria-label="${escapeHtml(it.name)}を1つ減らす">－</button>` : ''}
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `
      )
      .join('');

    const pickedItems = [];
    let totalPieces = 0;
    let totalKcal = 0;
    let totalP = 0;
    let totalF = 0;
    let totalC = 0;
    let totalFiber = 0;
    Object.keys(counts).forEach((k) => {
      const it = EXTRA_TOPPING_ITEM_MAP[k];
      const cnt = Number(counts[k]) || 0;
      if (it && cnt > 0) {
        pickedItems.push({ it, cnt });
        totalPieces += cnt;
        totalKcal += Math.round(it.kcal * cnt);
        totalP += it.p * cnt;
        totalF += it.f * cnt;
        totalC += it.c * cnt;
        totalFiber += it.fiber * cnt;
      }
    });

    if (trayEl) {
      trayEl.classList.toggle('hidden', pickedItems.length === 0);
      if (pickedItems.length > 0) {
        const r1 = (n) => Math.round(n * 10) / 10;
        trayEl.innerHTML =
          pickedItems
            .map(
              ({ it, cnt }) => `
              <span class="topping-tray-pill">
                <span>${escapeHtml(it.name)}${cnt > 1 ? ` ×${cnt}` : ''}</span>
                <button type="button" class="topping-tray-pill-btn" data-extra-top-add="${it.key}" aria-label="${escapeHtml(it.name)}を1つ増やす">＋</button>
                <button type="button" class="topping-tray-pill-btn" data-extra-top-dec="${it.key}" aria-label="${escapeHtml(it.name)}を1つ減らす">－</button>
              </span>`
            )
            .join('') +
          `<div class="topping-tray-macros">トレー合計：+${totalKcal} kcal（P:${r1(totalP)}g / F:${r1(totalF)}g / C:${r1(totalC)}g / 食物繊維:${r1(totalFiber)}g）</div>`;
      } else {
        trayEl.innerHTML = '';
      }
    }

    if (badgeEl) {
      badgeEl.classList.toggle('hidden', totalPieces === 0);
      badgeEl.textContent = totalPieces > 0 ? `+${totalPieces}品 (+${totalKcal}kcal)` : '0品';
    }
    if (clearBtn) {
      clearBtn.classList.toggle('hidden', totalPieces === 0);
    }
    if (selectedEl) {
      selectedEl.textContent =
        pickedItems.length > 0
          ? `トレーに${totalPieces}品追加中（タブを切り替えて組み合わせ可能）`
          : 'タップでトレーに追加（同じものを複数回タップで個数＋1）';
    }
  }

  function renderDraftBreakdownList(breakdown) {
    state.draftItems = breakdown;
    const itemsBox = $('draftItemsBox');
    if (!itemsBox) return;
    if (breakdown.length > 0) {
      itemsBox.classList.remove('hidden');
      $('draftItemsList').innerHTML = breakdown
        .map(
          (it) => `
          <li>
            <span>${escapeHtml(it.name)}</span>
            <span><strong>${it.kcal} kcal</strong> (P:${it.p}g F:${it.f}g C:${it.c}g)</span>
          </li>`
        )
        .join('');
    } else {
      itemsBox.classList.add('hidden');
    }
  }

  function applyDraftCalculations() {
    if (!state.draftBase) return;
    const mult = state.draftMult || 1;
    let kcal = state.draftBase.kcal * mult;
    let p = state.draftBase.p * mult;
    let f = state.draftBase.f * mult;
    // おでん具材カスタムモード時は、選択された具材の合計をそのまま反映
    if (state.odenCustomActive) {
      let oKcal = 0;
      let oP = 0;
      let oF = 0;
      let oC = 0;
      let oFiber = 0;
      const pickedLabels = [];
      const breakdown = [];
      ODEN_GROUPS.forEach((g) => {
        g.items.forEach((it) => {
          const cnt = Number(state.odenCounts[it.key]) || 0;
          if (cnt > 0) {
            const subKcal = Math.round(it.kcal * cnt * mult);
            const subP = Math.round(it.p * cnt * mult * 10) / 10;
            const subF = Math.round(it.f * cnt * mult * 10) / 10;
            const subC = Math.round(it.c * cnt * mult * 10) / 10;
            const subFiber = Math.round(it.fiber * cnt * mult * 10) / 10;
            oKcal += subKcal;
            oP += subP;
            oF += subF;
            oC += subC;
            oFiber += subFiber;
            const lbl = cnt > 1 ? `${it.name}×${cnt}` : it.name;
            pickedLabels.push(lbl);
            breakdown.push({ name: `おでん ${lbl}`, kcal: subKcal, p: subP, f: subF, c: subC, fiber: subFiber });
          }
        });
      });

      $('draftKcal').value = Math.max(0, Math.round(oKcal));
      $('draftP').value = Math.max(0, Math.round(oP * 10) / 10);
      $('draftF').value = Math.max(0, Math.round(oF * 10) / 10);
      $('draftC').value = Math.max(0, Math.round(oC * 10) / 10);
      $('draftFiber').value = Math.max(0, Math.round(oFiber * 10) / 10);
      $('draftName').value =
        pickedLabels.length > 0
          ? `おでん（${pickedLabels.join('・')}）`
          : 'おでん（具材未選択）';
      renderDraftBreakdownList(breakdown);
      renderOdenCustomUi();
      return;
    }

    // 鍋料理カスタムモード
    if (state.nabeCustomActive) {
      const soupObj = NABE_SOUPS.find((s) => s.key === state.nabeSoup) || NABE_SOUPS[0];
      const shimeObj = NABE_SHIMES.find((s) => s.key === state.nabeShime) || NABE_SHIMES[0];
      let nKcal = Math.round(soupObj.kcal * mult);
      let nP = Math.round(soupObj.p * mult * 10) / 10;
      let nF = Math.round(soupObj.f * mult * 10) / 10;
      let nC = Math.round(soupObj.c * mult * 10) / 10;
      let nFiber = Math.round(soupObj.fiber * mult * 10) / 10;
      const pickedLabels = [];
      const breakdown = [{ name: `スープ: ${soupObj.name}`, kcal: nKcal, p: nP, f: nF, c: nC, fiber: nFiber }];

      NABE_GROUPS.forEach((g) => {
        g.items.forEach((it) => {
          const cnt = Number(state.nabeCounts[it.key]) || 0;
          if (cnt > 0) {
            const subKcal = Math.round(it.kcal * cnt * mult);
            const subP = Math.round(it.p * cnt * mult * 10) / 10;
            const subF = Math.round(it.f * cnt * mult * 10) / 10;
            const subC = Math.round(it.c * cnt * mult * 10) / 10;
            const subFiber = Math.round(it.fiber * cnt * mult * 10) / 10;
            nKcal += subKcal;
            nP += subP;
            nF += subF;
            nC += subC;
            nFiber += subFiber;
            const shortName = it.name.split('(')[0];
            const lbl = cnt > 1 ? `${shortName}×${cnt}` : shortName;
            pickedLabels.push(lbl);
            breakdown.push({ name: `鍋具材 ${lbl}`, kcal: subKcal, p: subP, f: subF, c: subC, fiber: subFiber });
          }
        });
      });

      if (shimeObj.key !== 'none') {
        const sKcal = Math.round(shimeObj.kcal * mult);
        const sP = Math.round(shimeObj.p * mult * 10) / 10;
        const sF = Math.round(shimeObj.f * mult * 10) / 10;
        const sC = Math.round(shimeObj.c * mult * 10) / 10;
        const sFiber = Math.round(shimeObj.fiber * mult * 10) / 10;
        nKcal += sKcal;
        nP += sP;
        nF += sF;
        nC += sC;
        nFiber += sFiber;
        breakdown.push({ name: `〆 ${shimeObj.name}`, kcal: sKcal, p: sP, f: sF, c: sC, fiber: sFiber });
      }

      $('draftKcal').value = Math.max(0, Math.round(nKcal));
      $('draftP').value = Math.max(0, Math.round(nP * 10) / 10);
      $('draftF').value = Math.max(0, Math.round(nF * 10) / 10);
      $('draftC').value = Math.max(0, Math.round(nC * 10) / 10);
      $('draftFiber').value = Math.max(0, Math.round(nFiber * 10) / 10);
      const shimeSuffix = shimeObj.key !== 'none' ? `＋${shimeObj.name}` : '';
      $('draftName').value =
        pickedLabels.length > 0
          ? `${soupObj.name}（${pickedLabels.slice(0, 5).join('・')}${pickedLabels.length > 5 ? '他' : ''}${shimeSuffix}）`
          : `${soupObj.name}（具材未選択）`;
      renderDraftBreakdownList(breakdown);
      renderNabeCustomUi();
      return;
    }

    // 焼肉カスタムモード
    if (state.yakinikuCustomActive) {
      let yKcal = 0;
      let yP = 0;
      let yF = 0;
      let yC = 0;
      let yFiber = 0;
      const pickedLabels = [];
      const breakdown = [];
      YAKINIKU_GROUPS.forEach((g) => {
        g.items.forEach((it) => {
          const cnt = Number(state.yakinikuCounts[it.key]) || 0;
          if (cnt > 0) {
            const subKcal = Math.round(it.kcal * cnt * mult);
            const subP = Math.round(it.p * cnt * mult * 10) / 10;
            const subF = Math.round(it.f * cnt * mult * 10) / 10;
            const subC = Math.round(it.c * cnt * mult * 10) / 10;
            const subFiber = Math.round(it.fiber * cnt * mult * 10) / 10;
            yKcal += subKcal;
            yP += subP;
            yF += subF;
            yC += subC;
            yFiber += subFiber;
            const lbl = cnt > 1 ? `${it.name}×${cnt}` : it.name;
            pickedLabels.push(lbl);
            breakdown.push({ name: `焼肉 ${lbl}`, kcal: subKcal, p: subP, f: subF, c: subC, fiber: subFiber });
          }
        });
      });

      $('draftKcal').value = Math.max(0, Math.round(yKcal));
      $('draftP').value = Math.max(0, Math.round(yP * 10) / 10);
      $('draftF').value = Math.max(0, Math.round(yF * 10) / 10);
      $('draftC').value = Math.max(0, Math.round(yC * 10) / 10);
      $('draftFiber').value = Math.max(0, Math.round(yFiber * 10) / 10);
      $('draftName').value =
        pickedLabels.length > 0
          ? `焼肉（${pickedLabels.slice(0, 5).join('・')}${pickedLabels.length > 5 ? '他' : ''}）`
          : '焼肉（部位未選択）';
      renderDraftBreakdownList(breakdown);
      renderYakinikuCustomUi();
      return;
    }

    // 回転寿司 皿数カウンターモード
    if (state.sushiCustomActive) {
      let sKcal = 0;
      let sP = 0;
      let sF = 0;
      let sC = 0;
      let sFiber = 0;
      let totalPlates = 0;
      let sideCount = 0;
      const pickedLabels = [];
      const breakdown = [];
      SUSHI_GROUPS.forEach((g) => {
        g.items.forEach((it) => {
          const cnt = Number(state.sushiCounts[it.key]) || 0;
          if (cnt > 0) {
            const adj = getSushiItemAdjusted(it);
            const subKcal = Math.round(adj.kcal * cnt * mult);
            const subP = Math.round(adj.p * cnt * mult * 10) / 10;
            const subF = Math.round(adj.f * cnt * mult * 10) / 10;
            const subC = Math.round(adj.c * cnt * mult * 10) / 10;
            const subFiber = Math.round(adj.fiber * cnt * mult * 10) / 10;
            sKcal += subKcal;
            sP += subP;
            sF += subF;
            sC += subC;
            sFiber += subFiber;
            if (it.isSushi) totalPlates += cnt;
            else sideCount += cnt;
            const lbl = cnt > 1 ? `${it.name}×${cnt}` : it.name;
            pickedLabels.push(lbl);
            breakdown.push({
              name: `${it.isSushi ? '寿司 ' : ''}${lbl}${it.isSushi && state.sushiShari === 'half' ? '(シャリ半)' : ''}`,
              kcal: subKcal,
              p: subP,
              f: subF,
              c: subC,
              fiber: subFiber
            });
          }
        });
      });

      $('draftKcal').value = Math.max(0, Math.round(sKcal));
      $('draftP').value = Math.max(0, Math.round(sP * 10) / 10);
      $('draftF').value = Math.max(0, Math.round(sF * 10) / 10);
      $('draftC').value = Math.max(0, Math.round(sC * 10) / 10);
      $('draftFiber').value = Math.max(0, Math.round(sFiber * 10) / 10);
      const shariTag = state.sushiShari === 'half' ? '・シャリハーフ' : '';
      const countLabel = sideCount > 0 ? `${totalPlates}皿＋サイド${sideCount}` : `${totalPlates}皿`;
      $('draftName').value =
        pickedLabels.length > 0
          ? `回転寿司 ${countLabel}${shariTag}（${pickedLabels.slice(0, 4).join('・')}${pickedLabels.length > 4 ? '他' : ''}）`
          : '回転寿司（未選択）';
      renderDraftBreakdownList(breakdown);
      renderSushiCustomUi();
      return;
    }

    let c = state.draftBase.c * mult;
    let fiber = state.draftBase.fiber * mult;

    const tags = [];
    const rc = state.ramenCustom;
    if (rc) {
      const nd = RAMEN_NOODLE_DELTAS[rc.noodle] || RAMEN_NOODLE_DELTAS.normal;
      kcal += nd.kcal;
      p += nd.p;
      f += nd.f;
      c += nd.c;
      fiber += nd.fiber;
      if (nd.label) tags.push(nd.label);

      const sp = RAMEN_SOUP_DELTAS[rc.soup] || RAMEN_SOUP_DELTAS.full;
      if (sp.kcal < 0) {
        // 元の数値に対して不自然にマイナスにならないよう安全上限を設定
        const maxKcalCut = Math.round(state.draftBase.kcal * 0.42);
        const maxFatCut = Math.round(state.draftBase.f * 0.65 * 10) / 10;
        const actualKcalCut = Math.min(Math.abs(sp.kcal), maxKcalCut);
        const actualFatCut = Math.min(Math.abs(sp.f), maxFatCut);
        kcal -= actualKcalCut;
        f -= actualFatCut;
        p -= Math.min(Math.abs(sp.p), p * 0.25);
        c -= Math.min(Math.abs(sp.c), c * 0.15);
        tags.push(sp.label);
      }

      // 二郎系麺量(150g〜500g) & コール反映
      if (rc.jiro) {
        const gDiffSteps = ((Number(rc.jiro.grams) || 300) - 300) / 50;
        if (gDiffSteps !== 0) {
          kcal += gDiffSteps * 165;
          p += gDiffSteps * 5.5;
          f += gDiffSteps * 0.8;
          c += gDiffSteps * 34.0;
          fiber += gDiffSteps * 1.2;
          tags.push(`麺${rc.jiro.grams}g`);
        }

        const jDeltas = [
          JIRO_YASAI_DELTAS[rc.jiro.yasai],
          JIRO_ABURA_DELTAS[rc.jiro.abura],
          JIRO_GARLIC_DELTAS[rc.jiro.garlic],
          JIRO_BUTA_DELTAS[rc.jiro.buta]
        ];
        jDeltas.forEach((d) => {
          if (!d) return;
          kcal += d.kcal;
          p += d.p;
          f += d.f;
          c += d.c;
          fiber += d.fiber;
          if (d.label) tags.push(d.label);
        });
      }

      (rc.toppings || []).forEach((key) => {
        const tp = RAMEN_TOPPING_DELTAS[key];
        if (!tp) return;
        kcal += tp.kcal;
        p += tp.p;
        f += tp.f;
        c += tp.c;
        fiber += tp.fiber;
        tags.push(tp.label);
      });
    }

    // ごはん・丼・定食カスタム反映
    const riceC = state.riceCustom;
    if (riceC) {
      const rs = RICE_SIZE_DELTAS[riceC.size] || RICE_SIZE_DELTAS.normal;
      kcal += rs.kcal;
      p += rs.p;
      f += rs.f;
      c += rs.c;
      fiber += rs.fiber;
      if (rs.label) tags.push(rs.label);

      (riceC.adds || []).forEach((key) => {
        const ad = RICE_ADD_DELTAS[key];
        if (!ad) return;
        kcal += ad.kcal;
        p += ad.p;
        f += ad.f;
        c += ad.c;
        fiber += ad.fiber;
        tags.push(ad.label);
      });
    }

    // 全食事共通: トッピング・ちょい足し反映（重複カウント防止のためユニークマップ参照）
    const extraCounts = state.extraToppings || {};
    const extraBreakdown = [];
    Object.keys(extraCounts).forEach((key) => {
      const it = EXTRA_TOPPING_ITEM_MAP[key];
      const cnt = Number(extraCounts[key]) || 0;
      if (it && cnt > 0) {
        const subKcal = Math.round(it.kcal * cnt);
        const subP = Math.round(it.p * cnt * 10) / 10;
        const subF = Math.round(it.f * cnt * 10) / 10;
        const subC = Math.round(it.c * cnt * 10) / 10;
        const subFiber = Math.round(it.fiber * cnt * 10) / 10;
        kcal += subKcal;
        p += subP;
        f += subF;
        c += subC;
        fiber += subFiber;
        const lbl = cnt > 1 ? `${it.name}×${cnt}` : it.name;
        tags.push(`＋${lbl}`);
        extraBreakdown.push({ name: `トッピング ${lbl}`, kcal: subKcal, p: subP, f: subF, c: subC, fiber: subFiber });
      }
    });

    $('draftKcal').value = Math.max(0, Math.round(kcal));
    $('draftP').value = Math.max(0, Math.round(p * 10) / 10);
    $('draftF').value = Math.max(0, Math.round(f * 10) / 10);
    $('draftC').value = Math.max(0, Math.round(c * 10) / 10);
    $('draftFiber').value = Math.max(0, Math.round(fiber * 10) / 10);

    if (state.draftBaseName) {
      if (tags.length > 0) {
        const cleanBase = state.draftBaseName
          .replace(/（[^）]*(?:基準|麺300g・豚2枚)[^）]*）/g, '')
          .trim();
        $('draftName').value = `${cleanBase} [${tags.join('・')}]`;
      } else {
        $('draftName').value = state.draftBaseName;
      }
    }

    const baseItems = Array.isArray(state.draftBaseItems) ? state.draftBaseItems : [];
    renderDraftBreakdownList([...baseItems, ...extraBreakdown]);
    renderExtraToppingUi();
  }

  // =========================================================
  // ドラフト（確認・微調整フォーム）制御
  // =========================================================
  function openDraft(data, opts) {
    const o = opts || {};
    state.editingMealId = o.editingMealId || null;
    state.draftFromTray = Boolean(o.fromTray);
    state.draftSource = data.mode || o.source || 'manual';
    state.draftBaseItems = Array.isArray(data.items) ? data.items.slice() : [];
    state.draftItems = state.draftBaseItems.slice();
    state.draftComment = data.comment || '';
    state.draftMult = 1;
    state.draftBaseName = data.name || '';
    state.draftBase = {
      kcal: Number(data.kcal) || 0,
      p: Number(data.p) || 0,
      f: Number(data.f) || 0,
      c: Number(data.c) || 0,
      fiber: Number(data.fiber) || 0
    };

    $('draftName').value = data.name || '';
    $('draftMealType').value = data.mealType || NS.Nutrition.guessMealType();
    $('draftTime').value = data.time || new Date().toTimeString().slice(0, 5);
    $('draftKcal').value = Math.round(state.draftBase.kcal);
    $('draftP').value = Math.round(state.draftBase.p * 10) / 10;
    $('draftF').value = Math.round(state.draftBase.f * 10) / 10;
    $('draftC').value = Math.round(state.draftBase.c * 10) / 10;
    $('draftFiber').value = Math.round(state.draftBase.fiber * 10) / 10;

    // 倍率ボタン & ラーメン/ごはんカスタムUIリセット
    document.querySelectorAll('.portion-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mult === '1');
    });
    resetRamenCustomUi();
    resetRiceCustomUi();
    const showRamenCustom = !state.editingMealId && isRamenMealName(data.name, o.brand || data.brand);
    const ramenBox = $('ramenCustomBox');
    if (ramenBox) ramenBox.classList.toggle('hidden', !showRamenCustom);

    const showJiroCall = showRamenCustom && isJiroMealName(data.name);
    const jiroBox = $('jiroCallBox');
    if (jiroBox) jiroBox.classList.toggle('hidden', !showJiroCall);
    const noodleGroup = $('ramenNoodleGroup');
    if (noodleGroup) noodleGroup.classList.toggle('hidden', showJiroCall);
    const seaburaBtn = $('btnTopSeabura');
    if (seaburaBtn) seaburaBtn.classList.toggle('hidden', showJiroCall);

    const showRiceCustom = !state.editingMealId && !showRamenCustom && isRiceBowlOrSetMeal(data.name);
    const riceBox = $('riceCustomBox');
    if (riceBox) riceBox.classList.toggle('hidden', !showRiceCustom);

    const showOdenCustom = !state.editingMealId && !showRamenCustom && !showRiceCustom && isOdenCustomMealName(data.name);
    state.odenCustomActive = showOdenCustom;
    const odenBox = $('odenCustomBox');
    if (odenBox) odenBox.classList.toggle('hidden', !showOdenCustom);
    if (showOdenCustom) {
      setOdenPreset('classic5');
      applyDraftCalculations();
    } else {
      state.odenCounts = {};
    }

    const showNabeCustom = !state.editingMealId && !showRamenCustom && !showRiceCustom && !showOdenCustom && isNabeCustomMealName(data.name);
    state.nabeCustomActive = showNabeCustom;
    const nabeBox = $('nabeCustomBox');
    if (nabeBox) nabeBox.classList.toggle('hidden', !showNabeCustom);
    if (showNabeCustom) {
      const nm = data.name || '';
      if (/もつ鍋/.test(nm)) setNabePreset('motsu');
      else if (/すき焼き/.test(nm)) setNabePreset('sukiyaki');
      else if (/しゃぶ/.test(nm)) setNabePreset('shabu');
      else if (/キムチ/.test(nm) && !/寄せ鍋/.test(nm)) setNabePreset('kimchi');
      else setNabePreset('yose');
      applyDraftCalculations();
    } else {
      state.nabeCounts = {};
      state.nabeShime = 'none';
    }

    const showYakinikuCustom =
      !state.editingMealId && !showRamenCustom && !showRiceCustom && !showOdenCustom && !showNabeCustom && isYakinikuCustomMealName(data.name);
    state.yakinikuCustomActive = showYakinikuCustom;
    const yakinikuBox = $('yakinikuCustomBox');
    if (yakinikuBox) yakinikuBox.classList.toggle('hidden', !showYakinikuCustom);
    if (showYakinikuCustom) {
      setYakinikuPreset('classic');
      applyDraftCalculations();
    } else {
      state.yakinikuCounts = {};
    }

    const showSushiCustom =
      !state.editingMealId &&
      !showRamenCustom &&
      !showRiceCustom &&
      !showOdenCustom &&
      !showNabeCustom &&
      !showYakinikuCustom &&
      isSushiCounterMealName(data.name);
    state.sushiCustomActive = showSushiCustom;
    const sushiBox = $('sushiCustomBox');
    if (sushiBox) sushiBox.classList.toggle('hidden', !showSushiCustom);
    if (showSushiCustom) {
      state.sushiShari = 'normal';
      setSushiPreset('classic6');
      applyDraftCalculations();
    } else {
      state.sushiCounts = {};
      state.sushiShari = 'normal';
    }

    const hideExtraToppingBox = showOdenCustom || showNabeCustom || showYakinikuCustom || showSushiCustom;
    const extraTopBox = $('extraToppingBox');
    if (extraTopBox) extraTopBox.classList.toggle('hidden', hideExtraToppingBox);
    const toppingCtx = detectToppingTrayContext(data.name);
    const autoOpenToppingTray =
      !state.editingMealId && !hideExtraToppingBox && !showRamenCustom && !showRiceCustom && toppingCtx !== 'all';
    resetExtraToppingUi(toppingCtx, autoOpenToppingTray);

    // バッジ & タイトル
    const badgeMap = {
      'gemini-vision': '✨ Gemini 写真解析',
      gemini: '✨ Gemini AI計算',
      'demo-photo': '📸 デモ写真解析',
      'local-db': '📚 食品DB自動計算',
      'local-estimate': '📝 標準目安計算',
      'openfoodfacts': '🌐 市販品オンラインDB',
      'barcode': '▌│ バーコード照会',
      edit: '✎ 記録を編集',
      manual: '📝 手動入力'
    };
    $('draftModeBadge').textContent = badgeMap[state.draftSource] || '計算結果';
    $('draftFormTitle').textContent = state.editingMealId ? '記録を修正して更新' : '内容を確認して記録';
    $('btnSaveMealLabel').textContent = state.editingMealId ? '変更を保存する' : 'この食事を記録する';
    const addToTrayBtn = $('btnAddDraftToTray');
    if (addToTrayBtn) {
      addToTrayBtn.classList.toggle('hidden', Boolean(state.editingMealId || state.draftFromTray));
    }

    // バーコード記憶チェックボックス表示制御
    state.pendingBarcode = o.barcode || data.barcode || null;
    const barcodeOpt = $('barcodeSaveOpt');
    if (barcodeOpt) {
      if (state.pendingBarcode) {
        $('barcodeSaveLabel').textContent = `JANコード（${state.pendingBarcode}）をマイバーコード辞書に記憶して次回から即入力する`;
        $('chkSaveBarcode').checked = true;
        barcodeOpt.classList.remove('hidden');
      } else {
        barcodeOpt.classList.add('hidden');
      }
    }

    // コメント表示
    const commentEl = $('draftComment');
    if (state.draftComment) {
      commentEl.textContent = state.draftComment;
      commentEl.classList.remove('hidden');
    } else {
      commentEl.classList.add('hidden');
    }

    // 品目内訳表示
    const itemsBox = $('draftItemsBox');
    if (state.draftItems.length > 0) {
      $('draftItemsList').innerHTML = state.draftItems
        .map(
          (it) => `
        <li>
          <span>${escapeHtml(it.name)}</span>
          <strong>${Number(it.kcal) || 0} kcal (P:${Number(it.p) || 0}g / F:${Number(it.f) || 0}g / C:${Number(it.c) || 0}g)</strong>
        </li>
      `
        )
        .join('');
      itemsBox.classList.remove('hidden');
    } else {
      itemsBox.classList.add('hidden');
    }

    $('mealDraftForm').classList.remove('hidden');
    $('mealDraftForm').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function closeDraft() {
    $('mealDraftForm').classList.add('hidden');
    state.editingMealId = null;
    state.pendingBarcode = null;
    state.draftBase = null;
    state.draftBaseItems = [];
    state.draftItems = [];
    state.extraToppings = {};
    state.extraToppingContext = 'all';
    state.draftFromTray = false;
    state.odenCustomActive = false;
    state.nabeCustomActive = false;
    state.yakinikuCustomActive = false;
    state.sushiCustomActive = false;
  }

  function setAnalyzing(isLoading, title) {
    $('analyzingBox').classList.toggle('hidden', !isLoading);
    if (title) $('analyzingTitle').textContent = title;
    $('btnAnalyzePhoto').disabled = isLoading;
    $('btnAnalyzeText').disabled = isLoading;
  }

  function clearPhotoSelection() {
    state.currentPhotoDataUrl = null;
    state.currentPhotoFileName = '';
    $('photoFileInput').value = '';
    if ($('photoCameraInput')) $('photoCameraInput').value = '';
    $('photoPreviewImg').src = '';
    $('dropzonePreview').classList.add('hidden');
    $('dropzoneEmpty').classList.remove('hidden');
  }

  function setPhotoPreview(dataUrl, fileName) {
    state.currentPhotoDataUrl = dataUrl;
    state.currentPhotoFileName = fileName || '';
    $('photoPreviewImg').src = dataUrl;
    $('dropzoneEmpty').classList.add('hidden');
    $('dropzonePreview').classList.remove('hidden');
  }

  // =========================================================
  // タブ & モーダル切替
  // =========================================================
  function stopBarcodeCameraUi() {
    if (NS.BarcodeScanner) NS.BarcodeScanner.stop();
    const live = $('barcodeLive');
    const idle = $('barcodeIdle');
    if (live) live.classList.add('hidden');
    if (idle) idle.classList.remove('hidden');
  }

  function switchLogMode(mode, subTab) {
    const nextMode = mode === 'exercise' ? 'exercise' : 'meal';
    if (state.logMode === 'meal' && nextMode === 'exercise') {
      stopBarcodeCameraUi();
      closeDraft();
    }
    state.logMode = nextMode;

    document.querySelectorAll('[data-log-mode]').forEach((btn) => {
      const active = btn.dataset.logMode === nextMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const isEx = nextMode === 'exercise';
    if ($('mealSubTabs')) $('mealSubTabs').classList.toggle('hidden', isEx);
    if ($('exerciseSubTabs')) $('exerciseSubTabs').classList.toggle('hidden', !isEx);
    if ($('loggerSubtitle')) {
      $('loggerSubtitle').textContent = isEx
        ? '種目・歩数・スクショ・ファイルから消費カロリーを記録'
        : '写真・検索・バーコードからカロリーと栄養素を自動計算';
    }

    if (isEx) {
      $('panelPhoto').classList.add('hidden');
      $('panelText').classList.add('hidden');
      $('panelBarcode').classList.add('hidden');
      $('panelManual').classList.add('hidden');
      if ($('panelExercise')) $('panelExercise').classList.remove('hidden');
      switchExerciseSubTab(subTab || state.exSubTab || 'preset');
    } else {
      if ($('panelExercise')) $('panelExercise').classList.add('hidden');
      switchInputTab(subTab || state.inputTab || 'photo');
    }
  }

  function switchExerciseSubTab(subName) {
    const tab = ['preset', 'steps', 'shot', 'file'].includes(subName) ? subName : 'preset';
    state.exSubTab = tab;
    document.querySelectorAll('[data-ex-subtab]').forEach((btn) => {
      const active = btn.dataset.exSubtab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if ($('exSubPanePreset')) $('exSubPanePreset').classList.toggle('hidden', tab !== 'preset');
    if ($('exSubPaneSteps')) $('exSubPaneSteps').classList.toggle('hidden', tab !== 'steps');
    if ($('exSubPaneShot')) $('exSubPaneShot').classList.toggle('hidden', tab !== 'shot');
    if ($('exSubPaneFile')) $('exSubPaneFile').classList.toggle('hidden', tab !== 'file');
    // 歩数・kcalタブは専用ボタンで1タップ反映できるため下の汎用フォームを隠して迷いをなくす
    if ($('exerciseForm')) $('exerciseForm').classList.toggle('hidden', tab === 'steps');

    if ($('exTime') && !$('exTime').value) {
      $('exTime').value = new Date().toTimeString().slice(0, 5);
    }
    if (tab === 'preset') {
      renderExerciseQuickList($('exerciseSearchInput') ? $('exerciseSearchInput').value : '');
    }
  }

  function switchInputTab(tabName) {
    if (tabName === 'exercise') {
      switchLogMode('exercise');
      return;
    }
    if (state.logMode !== 'meal') {
      state.logMode = 'meal';
      document.querySelectorAll('[data-log-mode]').forEach((btn) => {
        const active = btn.dataset.logMode === 'meal';
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      if ($('mealSubTabs')) $('mealSubTabs').classList.remove('hidden');
      if ($('exerciseSubTabs')) $('exerciseSubTabs').classList.add('hidden');
      if ($('panelExercise')) $('panelExercise').classList.add('hidden');
      if ($('loggerSubtitle')) {
        $('loggerSubtitle').textContent = '写真・検索・バーコードからカロリーと栄養素を自動計算';
      }
    }
    if (state.inputTab === 'barcode' && tabName !== 'barcode') {
      stopBarcodeCameraUi();
    }
    state.inputTab = tabName;
    document.querySelectorAll('[data-input-tab]').forEach((btn) => {
      const active = btn.dataset.inputTab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    $('panelPhoto').classList.toggle('hidden', tabName !== 'photo');
    $('panelText').classList.toggle('hidden', tabName !== 'text');
    $('panelBarcode').classList.toggle('hidden', tabName !== 'barcode');
    $('panelManual').classList.toggle('hidden', tabName !== 'manual');

    if (tabName === 'manual') {
      openDraft(
        { name: '', kcal: 0, p: 0, f: 0, c: 0, fiber: 0, mode: 'manual' },
        { source: 'manual' }
      );
    }
  }

  const MOBILE_TAB_ORDER = ['home', 'log', 'recommend', 'stats'];

  function updateMobileNavIndicator(progressIndex) {
    const indicator = $('mobileNavIndicator');
    if (!indicator) return;
    indicator.style.transform = `translateX(${progressIndex * 100}%)`;
  }

  function setMobileTab(tab, opts) {
    if (!MOBILE_TAB_ORDER.includes(tab)) return;
    const o = opts || {};
    const prevIdx = MOBILE_TAB_ORDER.indexOf(state.mobileTab);
    const nextIdx = MOBILE_TAB_ORDER.indexOf(tab);
    state.mobileTab = tab;

    document.body.classList.remove(
      'mobile-tab-home',
      'mobile-tab-log',
      'mobile-tab-recommend',
      'mobile-tab-stats'
    );
    document.body.classList.add(`mobile-tab-${tab}`);
    document.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
      const isActive = btn.dataset.tab === tab;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
    updateMobileNavIndicator(nextIdx);

    const mainEl = document.querySelector('.main-container');
    if (mainEl && !o.silent && prevIdx !== -1 && prevIdx !== nextIdx && window.innerWidth <= 640) {
      mainEl.classList.remove('is-swiping', 'swipe-settle', 'tab-enter-next', 'tab-enter-prev');
      mainEl.style.transform = '';
      // reflow して再トリガー
      void mainEl.offsetWidth;
      mainEl.classList.add(nextIdx > prevIdx ? 'tab-enter-next' : 'tab-enter-prev');
      mainEl.addEventListener(
        'animationend',
        () => mainEl.classList.remove('tab-enter-next', 'tab-enter-prev'),
        { once: true }
      );
    }

    if (!o.keepScroll && window.scrollY > 12) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function isInsideHorizontalScrollable(el, stopEl) {
    let cur = el;
    while (cur && cur !== stopEl && cur !== document.body) {
      const style = window.getComputedStyle(cur);
      const ovx = style.overflowX;
      if ((ovx === 'auto' || ovx === 'scroll') && cur.scrollWidth > cur.clientWidth + 2) {
        return true;
      }
      cur = cur.parentElement;
    }
    return false;
  }

  function bindMobileTabSwipe() {
    const mainEl = document.querySelector('.main-container');
    const navEl = $('mobileTopNav');
    if (!mainEl && !navEl) return;

    const isMobileViewport = () => window.innerWidth <= 640;
    const isAnyModalOpen = () => Boolean(document.querySelector('.modal-backdrop:not(.hidden)'));

    // 1) 上部タブバー自体の指スライド切替（タブ上を左右に滑らせて直接ページ移動）
    if (navEl) {
      let navStartX = 0;
      let navStartY = 0;
      let navDragging = false;
      let suppressNextNavClick = false;
      let navTargetIdx = 0;

      navEl.addEventListener(
        'touchstart',
        (e) => {
          if (!isMobileViewport() || e.touches.length !== 1) return;
          navStartX = e.touches[0].clientX;
          navStartY = e.touches[0].clientY;
          navDragging = false;
          navTargetIdx = MOBILE_TAB_ORDER.indexOf(state.mobileTab);
        },
        { passive: true }
      );

      navEl.addEventListener(
        'touchmove',
        (e) => {
          if (!isMobileViewport() || e.touches.length !== 1) return;
          const x = e.touches[0].clientX;
          const y = e.touches[0].clientY;
          const dx = x - navStartX;
          const dy = y - navStartY;
          if (!navDragging) {
            if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
            if (Math.abs(dx) <= Math.abs(dy) * 1.1) return;
            navDragging = true;
            navEl.classList.add('is-swiping');
          }
          e.preventDefault();
          const rect = navEl.getBoundingClientRect();
          const innerW = Math.max(rect.width - 8, 1);
          const tabW = innerW / MOBILE_TAB_ORDER.length;
          const relX = x - (rect.left + 4);
          const clampedProgress = Math.max(0, Math.min(MOBILE_TAB_ORDER.length - 1, relX / tabW - 0.5));
          updateMobileNavIndicator(clampedProgress);
          navTargetIdx = Math.max(0, Math.min(MOBILE_TAB_ORDER.length - 1, Math.floor(relX / tabW)));
        },
        { passive: false }
      );

      const finishNavDrag = () => {
        if (!navDragging) return;
        navDragging = false;
        navEl.classList.remove('is-swiping');
        suppressNextNavClick = true;
        setTimeout(() => {
          suppressNextNavClick = false;
        }, 250);
        const nextTab = MOBILE_TAB_ORDER[navTargetIdx];
        if (nextTab && nextTab !== state.mobileTab) {
          setMobileTab(nextTab);
        } else {
          updateMobileNavIndicator(MOBILE_TAB_ORDER.indexOf(state.mobileTab));
        }
      };

      navEl.addEventListener('touchend', finishNavDrag, { passive: true });
      navEl.addEventListener('touchcancel', finishNavDrag, { passive: true });
      navEl.addEventListener(
        'click',
        (e) => {
          if (suppressNextNavClick) {
            e.preventDefault();
            e.stopPropagation();
            suppressNextNavClick = false;
          }
        },
        true
      );
    }

    // 2) コンテンツ領域の左右スワイプでページ切替
    if (mainEl) {
      let startX = 0;
      let startY = 0;
      let startTime = 0;
      let locked = false;
      let ignored = false;
      let lastDx = 0;

      mainEl.addEventListener(
        'touchstart',
        (e) => {
          if (!isMobileViewport() || e.touches.length !== 1 || isAnyModalOpen()) {
            ignored = true;
            return;
          }
          const target = e.target;
          if (
            target &&
            (target.closest('input, textarea, select, [contenteditable="true"], .no-swipe') ||
              isInsideHorizontalScrollable(target, mainEl))
          ) {
            ignored = true;
            return;
          }
          ignored = false;
          locked = false;
          lastDx = 0;
          startX = e.touches[0].clientX;
          startY = e.touches[0].clientY;
          startTime = Date.now();
          mainEl.classList.remove('swipe-settle', 'tab-enter-next', 'tab-enter-prev');
        },
        { passive: true }
      );

      mainEl.addEventListener(
        'touchmove',
        (e) => {
          if (ignored || !isMobileViewport() || e.touches.length !== 1) return;
          const dx = e.touches[0].clientX - startX;
          const dy = e.touches[0].clientY - startY;

          if (!locked) {
            if (Math.abs(dx) < 14 && Math.abs(dy) < 14) return;
            if (Math.abs(dx) <= Math.abs(dy) * 1.3) {
              ignored = true;
              return;
            }
            locked = true;
            mainEl.classList.add('is-swiping');
            if (navEl) navEl.classList.add('is-swiping');
          }

          e.preventDefault();
          lastDx = dx;
          const curIdx = MOBILE_TAB_ORDER.indexOf(state.mobileTab);
          const atStart = curIdx === 0 && dx > 0;
          const atEnd = curIdx === MOBILE_TAB_ORDER.length - 1 && dx < 0;
          const factor = atStart || atEnd ? 0.1 : 0.28;
          mainEl.style.transform = `translateX(${Math.round(dx * factor)}px)`;

          const width = Math.max(mainEl.getBoundingClientRect().width, 240);
          const deltaProgress = atStart || atEnd ? (dx / width) * 0.25 : dx / width;
          const progress = Math.max(-0.18, Math.min(MOBILE_TAB_ORDER.length - 0.82, curIdx - deltaProgress));
          updateMobileNavIndicator(progress);
        },
        { passive: false }
      );

      const finishMainSwipe = () => {
        if (ignored || !locked) {
          ignored = false;
          locked = false;
          return;
        }
        const elapsed = Math.max(Date.now() - startTime, 1);
        const velocity = Math.abs(lastDx) / elapsed;
        const curIdx = MOBILE_TAB_ORDER.indexOf(state.mobileTab);
        const shouldSwitch = Math.abs(lastDx) >= 56 || (Math.abs(lastDx) >= 32 && velocity >= 0.35);

        mainEl.classList.remove('is-swiping');
        if (navEl) navEl.classList.remove('is-swiping');

        let nextIdx = curIdx;
        if (shouldSwitch) {
          if (lastDx < 0 && curIdx < MOBILE_TAB_ORDER.length - 1) nextIdx = curIdx + 1;
          else if (lastDx > 0 && curIdx > 0) nextIdx = curIdx - 1;
        }

        if (nextIdx !== curIdx) {
          mainEl.style.transform = '';
          setMobileTab(MOBILE_TAB_ORDER[nextIdx]);
        } else {
          mainEl.classList.add('swipe-settle');
          mainEl.style.transform = 'translateX(0px)';
          updateMobileNavIndicator(curIdx);
          setTimeout(() => {
            mainEl.classList.remove('swipe-settle');
            mainEl.style.transform = '';
          }, 220);
        }
        locked = false;
        lastDx = 0;
      };

      mainEl.addEventListener('touchend', finishMainSwipe, { passive: true });
      mainEl.addEventListener('touchcancel', finishMainSwipe, { passive: true });
    }
  }

  function openGoalModal() {
    const p = NS.Storage.getProfile();
    $('profGender').value = p.gender;
    $('profAge').value = p.age;
    $('profHeight').value = p.height;
    $('profWeight').value = p.weight;
    $('profActivity').value = p.activity;
    $('profGoal').value = p.goal;

    $('targetKcal').value = p.targets.kcal;
    $('targetP').value = p.targets.p;
    $('targetF').value = p.targets.f;
    $('targetC').value = p.targets.c;
    $('targetFiber').value = p.targets.fiber;
    $('calcMetaText').classList.add('hidden');

    $('goalModalBackdrop').classList.remove('hidden');
  }

  function updateApiKeyTypeBadge(rawKey) {
    const badge = $('apiKeyTypeBadge');
    if (!badge || !NS.AIService || !NS.AIService.detectApiKeyType) return;
    const info = NS.AIService.detectApiKeyType(rawKey);
    badge.className = `api-key-type-badge ${info.type}`;
    if (info.type === 'vertex-express') {
      badge.textContent = `⏳ ${info.label} — 期限切れ時は下の「切り替え手順」で AIza キーへ移行できます`;
    } else if (info.type === 'ai-studio') {
      badge.textContent = `✅ ${info.label}`;
    } else if (info.type === 'unknown') {
      badge.textContent = `⚠️ ${info.label}`;
    } else {
      badge.textContent = info.label;
    }
  }

  function openAiModal() {
    const s = NS.Storage.getSettings();
    $('geminiApiKeyInput').value = s.geminiApiKey || '';
    $('geminiModelSelect').value = s.geminiModel || 'gemini-3.5-flash-lite';
    updateApiKeyTypeBadge(s.geminiApiKey || '');
    $('apiTestStatus').classList.add('hidden');
    $('aiModalBackdrop').classList.remove('hidden');
  }

  function closeModal(backdropId) {
    $(backdropId).classList.add('hidden');
  }

  // =========================================================
  // イベントバインド
  // =========================================================
  function bindEvents() {
    // 日付ナビ
    $('btnPrevDate').addEventListener('click', () => {
      state.selectedDate = shiftDate(state.selectedDate, -1);
      state.customAiRec = null;
      renderAll();
    });
    $('btnNextDate').addEventListener('click', () => {
      state.selectedDate = shiftDate(state.selectedDate, 1);
      state.customAiRec = null;
      renderAll();
    });
    $('btnToday').addEventListener('click', () => {
      state.selectedDate = NS.Storage.getTodayStr();
      state.customAiRec = null;
      renderAll();
    });
    $('datePicker').addEventListener('change', (e) => {
      if (e.target.value) {
        state.selectedDate = e.target.value;
        state.customAiRec = null;
        renderAll();
      }
    });

    // 1段目: 食事 / 運動 大カテゴリ切替 & 2段目: 各サブタブ切替
    document.querySelectorAll('[data-log-mode]').forEach((btn) => {
      btn.addEventListener('click', () => switchLogMode(btn.dataset.logMode));
    });
    document.querySelectorAll('[data-input-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchInputTab(btn.dataset.inputTab));
    });
    document.querySelectorAll('[data-ex-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => switchExerciseSubTab(btn.dataset.exSubtab));
    });

    // 写真選択（カメラ撮影 & アルバム選択）& ドラッグ＆ドロップ
    async function handleSelectedPhotoFile(file) {
      if (!file) return;
      try {
        const dataUrl = await compressImageFile(file);
        setPhotoPreview(dataUrl, file.name);
      } catch (err) {
        showToast(err.message, 'error');
      }
    }

    $('btnTakePhoto').addEventListener('click', (e) => {
      e.stopPropagation();
      $('photoCameraInput').click();
    });
    $('btnPickPhoto').addEventListener('click', (e) => {
      e.stopPropagation();
      $('photoFileInput').click();
    });
    $('photoDropzone').addEventListener('click', () => {
      if (!state.currentPhotoDataUrl) $('photoFileInput').click();
    });
    $('btnClearPhoto').addEventListener('click', (e) => {
      e.stopPropagation();
      clearPhotoSelection();
    });

    $('photoCameraInput').addEventListener('change', (e) => {
      handleSelectedPhotoFile(e.target.files && e.target.files[0]);
    });
    $('photoFileInput').addEventListener('change', (e) => {
      handleSelectedPhotoFile(e.target.files && e.target.files[0]);
    });

    const dz = $('photoDropzone');
    ['dragenter', 'dragover'].forEach((ev) => {
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((ev) => {
      dz.addEventListener(ev, (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
      });
    });
    dz.addEventListener('drop', async (e) => {
      const file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file || !file.type.startsWith('image/')) return;
      try {
        const dataUrl = await compressImageFile(file);
        setPhotoPreview(dataUrl, file.name);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    // 写真解析ボタン
    $('btnAnalyzePhoto').addEventListener('click', async () => {
      if (!state.currentPhotoDataUrl) {
        showToast('先に食事の写真を選ぶか、下のサンプルをお試しください', 'error');
        return;
      }
      const settings = NS.Storage.getSettings();
      const hint = $('photoHintInput').value.trim();
      setAnalyzing(true, settings.geminiApiKey ? 'Gemini AIが写真を解析中...' : 'デモ解析エンジンで栄養素を計算中...');
      try {
        const result = await NS.AIService.analyzeMealImage(
          state.currentPhotoDataUrl,
          hint,
          state.currentPhotoFileName,
          settings
        );
        openDraft(result);
      } catch (err) {
        showToast(err.message || '写真解析に失敗しました', 'error');
      } finally {
        setAnalyzing(false);
      }
    });

    // デモ写真サンプルクリック
    $('demoSampleChips').addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-demo-sample]');
      if (!btn) return;
      const sample = NS.DEMO_PHOTO_SAMPLES[Number(btn.dataset.demoSample)];
      if (!sample) return;

      const cardImg = createSampleCardImage(sample);
      setPhotoPreview(cardImg, sample.label);
      setAnalyzing(true, `「${sample.label}」の栄養素を解析中...`);
      await new Promise((r) => setTimeout(r, 420));
      setAnalyzing(false);
      openDraft({
        ...JSON.parse(JSON.stringify(sample.result)),
        mode: 'demo-photo'
      });
    });

    // テキスト自然文解析 & まとめてトレイ合算
    async function triggerTextAnalyze() {
      const text = $('mealTextInput').value.trim();
      const hasTray = state.batchTray.length > 0;
      if (!text && !hasTray) {
        showToast('上のリストの「＋」で品目を選ぶか、食べたものを入力してください', 'error');
        return;
      }
      if (!text && hasTray) {
        calculateBatchTray();
        return;
      }
      const settings = NS.Storage.getSettings();
      setAnalyzing(true, settings.geminiApiKey ? 'Gemini AIが食事内容を計算中...' : '食品データベースから自動計算中...');
      try {
        const res = await NS.AIService.analyzeMealText(text, settings);
        if (hasTray) {
          calculateBatchTray(res);
        } else {
          openDraft(res);
        }
      } catch (err) {
        showToast(err.message || '解析に失敗しました', 'error');
      } finally {
        setAnalyzing(false);
      }
    }

    $('btnAnalyzeText').addEventListener('click', triggerTextAnalyze);
    $('btnCalcBatchTray').addEventListener('click', () => {
      const text = $('mealTextInput').value.trim();
      if (text) {
        triggerTextAnalyze();
      } else {
        calculateBatchTray();
      }
    });
    $('btnClearBatchTray').addEventListener('click', () => {
      clearBatchTray();
      showToast('まとめてトレイをクリアしました');
    });
    $('batchTrayList').addEventListener('click', (e) => {
      const inc = e.target.closest('[data-tray-inc]');
      if (inc) {
        updateBatchTrayQty(Number(inc.dataset.trayInc), 1);
        return;
      }
      const dec = e.target.closest('[data-tray-dec]');
      if (dec) {
        updateBatchTrayQty(Number(dec.dataset.trayDec), -1);
        return;
      }
      const del = e.target.closest('[data-tray-del]');
      if (del) {
        const idx = Number(del.dataset.trayDel);
        state.batchTray.splice(idx, 1);
        renderBatchTray();
        renderQuickFoodList($('foodSearchInput').value);
      }
    });
    $('btnAddDraftToTray').addEventListener('click', () => {
      const name = $('draftName').value.trim() || '食事';
      const kcal = Number($('draftKcal').value) || 0;
      const p = Number($('draftP').value) || 0;
      const f = Number($('draftF').value) || 0;
      const c = Number($('draftC').value) || 0;
      const fiber = Number($('draftFiber').value) || 0;
      if (state.pendingBarcode && $('chkSaveBarcode') && $('chkSaveBarcode').checked) {
        NS.Storage.saveCustomBarcode(state.pendingBarcode, { name, kcal, p, f, c, fiber });
      }
      addToBatchTray({
        trayKey: `draft:${name}:${Math.round(kcal)}`,
        name,
        kcal,
        p,
        f,
        c,
        fiber,
        qty: 1
      });
      closeDraft();
      switchInputTab('text');
      const trayBox = $('batchTrayBox');
      if (trayBox) trayBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    $('mealTextInput').addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        triggerTextAnalyze();
      }
    });

    // クイック食品検索 + コンビニ・ブランド絞り込み
    $('foodSearchInput').addEventListener('input', (e) => {
      renderQuickFoodList(e.target.value);
    });
    $('foodSearchInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        triggerOnlineProductSearch();
      }
    });

    $('brandFilterPills').addEventListener('click', (e) => {
      const pill = e.target.closest('.brand-pill');
      if (!pill) return;
      state.brandFilter = pill.dataset.brand;
      document.querySelectorAll('.brand-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      renderQuickFoodList($('foodSearchInput').value);
    });

    async function triggerOnlineProductSearch() {
      const rawQ = $('foodSearchInput').value.trim();
      const brandPrefix = state.brandFilter && state.brandFilter !== 'すべて' ? state.brandFilter : '';
      const query = rawQ || brandPrefix;
      if (!query) {
        showToast('検索したい商品名やコンビニ名を入力してください（例：ヤマザキ、ファミチキ）', 'error');
        return;
      }
      const settings = NS.Storage.getSettings();
      const hasAiKey = Boolean(settings.geminiApiKey && settings.geminiApiKey.trim());
      const btn = $('btnOnlineProductSearch');
      btn.disabled = true;
      btn.textContent = '検索中...';
      try {
        const tasks = [NS.ProductSearch.searchOnlineProducts(query).catch(() => [])];
        if (hasAiKey) {
          tasks.push(NS.AIService.searchCommercialProducts(query, settings).catch(() => []));
        }
        const results = await Promise.all(tasks);
        const offItems = results[0] || [];
        const aiItems = results[1] || [];
        // AI候補を先頭に、Open Food Facts候補を続けて表示
        const merged = [...aiItems, ...offItems];
        renderOnlineFoodResults(merged, query, hasAiKey);
      } catch (err) {
        showToast(err.message || 'オンライン検索に失敗しました', 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<span>🌐 ネット・AI検索</span>';
      }
    }

    $('btnOnlineProductSearch').addEventListener('click', triggerOnlineProductSearch);
    $('btnCloseOnlineResults').addEventListener('click', () => {
      $('onlineResultsBox').classList.add('hidden');
    });

    $('onlineFoodList').addEventListener('click', (e) => {
      const manualBtn = e.target.closest('[data-quick-manual]');
      if (manualBtn) {
        openDraft({ name: manualBtn.dataset.quickManual, kcal: 0, p: 0, f: 0, c: 0, fiber: 0, mode: 'manual' });
        return;
      }
      const trayBtn = e.target.closest('[data-online-tray-idx]');
      if (trayBtn) {
        const item = state.onlineResults[Number(trayBtn.dataset.onlineTrayIdx)];
        if (!item) return;
        addToBatchTray({
          trayKey: `online:${item.code || item.name}`,
          name: item.name,
          kcal: item.kcal,
          p: item.p,
          f: item.f,
          c: item.c,
          fiber: item.fiber || 0,
          unit: item.unit || '1食',
          qty: 1
        });
        return;
      }
      const btn = e.target.closest('[data-online-idx]');
      if (!btn) return;
      const item = state.onlineResults[Number(btn.dataset.onlineIdx)];
      if (!item) return;
      openDraft(
        {
          name: item.name,
          kcal: item.kcal,
          p: item.p,
          f: item.f,
          c: item.c,
          fiber: item.fiber || 0,
          comment: item.basisNote,
          mode: item.source === 'gemini-product' ? 'gemini' : 'openfoodfacts'
        },
        { barcode: item.code || null }
      );
    });

    // バーコード（JANコード）照会共通ハンドラ
    async function handleBarcodeLookup(code) {
      const clean = String(code || '').replace(/\D/g, '');
      if (!clean) {
        showToast('バーコード番号（JANコード）を入力してください', 'error');
        return;
      }
      $('barcodeManualInput').value = clean;
      setAnalyzing(true, `バーコード（${clean}）の栄養成分を照会中...`);
      try {
        const res = await NS.ProductSearch.lookupBarcode(clean);
        if (res.found) {
          openDraft(
            {
              name: res.name,
              kcal: res.kcal,
              p: res.p,
              f: res.f,
              c: res.c,
              fiber: res.fiber || 0,
              comment: `▌│ JAN: ${res.code} — ${res.basisNote}`,
              mode: 'barcode'
            },
            { barcode: res.code }
          );
          showToast(`商品が見つかりました：${res.name}`, 'success');
        } else {
          openDraft(
            {
              name: '',
              kcal: 0,
              p: 0,
              f: 0,
              c: 0,
              fiber: 0,
              comment: `JANコード（${clean}）はデータベースに未登録でした。商品名とパッケージ裏の栄養成分を入力して記録すると「マイバーコード辞書」に記憶され、次回からスキャン一発で呼び出せます！`,
              mode: 'barcode'
            },
            { barcode: clean }
          );
          showToast('未登録のバーコードです。一度入力すると次回から自動記憶されます', 'error');
        }
      } catch (err) {
        showToast(err.message || 'バーコード照会に失敗しました', 'error');
      } finally {
        setAnalyzing(false);
      }
    }

    $('btnStartBarcodeScan').addEventListener('click', async () => {
      $('barcodeIdle').classList.add('hidden');
      $('barcodeLive').classList.remove('hidden');
      const mode = await NS.BarcodeScanner.start(
        $('barcodeVideo'),
        'barcodeFallbackRegion',
        (detectedCode) => {
          stopBarcodeCameraUi();
          handleBarcodeLookup(detectedCode);
        },
        (err) => {
          stopBarcodeCameraUi();
          showToast(err.message, 'error');
        }
      );
      if (mode === 'fallback') {
        $('barcodeVideo').classList.add('hidden');
        $('barcodeOverlay').classList.add('hidden');
      } else {
        $('barcodeVideo').classList.remove('hidden');
        $('barcodeOverlay').classList.remove('hidden');
      }
    });

    $('btnStopBarcodeScan').addEventListener('click', stopBarcodeCameraUi);

    $('btnScanBarcodeImage').addEventListener('click', () => {
      $('barcodeImageInput').click();
    });
    $('barcodeImageInput').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      setAnalyzing(true, '写真からバーコードを読み取り中...');
      try {
        const code = await NS.BarcodeScanner.scanImageFile(file);
        setAnalyzing(false);
        await handleBarcodeLookup(code);
      } catch (err) {
        setAnalyzing(false);
        showToast(err.message, 'error');
      } finally {
        e.target.value = '';
      }
    });

    $('btnLookupBarcode').addEventListener('click', () => {
      handleBarcodeLookup($('barcodeManualInput').value);
    });
    $('barcodeManualInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleBarcodeLookup($('barcodeManualInput').value);
      }
    });
    $('barcodeSampleChips').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-sample-jan]');
      if (!chip) return;
      handleBarcodeLookup(chip.dataset.sampleJan);
    });

    $('quickFoodList').addEventListener('click', (e) => {
      if (e.target.closest('#btnInlineOnlineSearch')) {
        triggerOnlineProductSearch();
        return;
      }
      if (e.target.closest('#btnInlineManualEntry')) {
        openDraft({ name: $('foodSearchInput').value.trim(), kcal: 0, p: 0, f: 0, c: 0, fiber: 0, mode: 'manual' });
        return;
      }
      const trayAddBtn = e.target.closest('[data-tray-add-id]');
      if (trayAddBtn) {
        const food = NS.FOOD_DB.find((f) => f.id === trayAddBtn.dataset.trayAddId);
        if (!food) return;
        addToBatchTray({
          trayKey: food.id,
          name: food.name,
          kcal: food.kcal,
          p: food.p,
          f: food.f,
          c: food.c,
          fiber: food.fiber || 0,
          unit: food.unit,
          qty: 1
        });
        return;
      }
      const itemBtn = e.target.closest('[data-food-id]');
      if (!itemBtn) return;
      const food = NS.FOOD_DB.find((f) => f.id === itemBtn.dataset.foodId);
      if (!food) return;
      openDraft(
        {
          name: food.name,
          kcal: food.kcal,
          p: food.p,
          f: food.f,
          c: food.c,
          fiber: food.fiber || 0,
          items: [{ name: `${food.name} (${food.unit})`, kcal: food.kcal, p: food.p, f: food.f, c: food.c, fiber: food.fiber || 0 }],
          comment: `${food.category}の標準値（${food.unit}）をセットしました。食べた量に合わせて調整できます。`,
          mode: 'local-db'
        },
        { brand: food.brand }
      );
    });

    // お気に入りチップクリック
    $('favoriteChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-fav-idx]');
      if (!btn) return;
      const fav = NS.Storage.getFavorites()[Number(btn.dataset.favIdx)];
      if (!fav) return;
      openDraft({
        name: fav.name,
        kcal: fav.kcal,
        p: fav.p,
        f: fav.f,
        c: fav.c,
        fiber: fav.fiber || 0,
        comment: 'お気に入りから呼び出しました！',
        mode: 'local-db'
      });
    });

    // ドラフト倍率調整
    $('portionBtns').addEventListener('click', (e) => {
      const btn = e.target.closest('.portion-btn');
      if (!btn || !state.draftBase) return;
      state.draftMult = parseFloat(btn.dataset.mult) || 1;
      document.querySelectorAll('.portion-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      applyDraftCalculations();
    });

    // ラーメン専用カスタム調整（麺の量・スープ残し・トッピング）
    $('ramenCustomBox').addEventListener('click', (e) => {
      const noodleBtn = e.target.closest('[data-ramen-noodle]');
      if (noodleBtn) {
        state.ramenCustom.noodle = noodleBtn.dataset.ramenNoodle;
        document.querySelectorAll('[data-ramen-noodle]').forEach((b) => b.classList.remove('active'));
        noodleBtn.classList.add('active');
        applyDraftCalculations();
        return;
      }

      const soupBtn = e.target.closest('[data-ramen-soup]');
      if (soupBtn) {
        state.ramenCustom.soup = soupBtn.dataset.ramenSoup;
        document.querySelectorAll('[data-ramen-soup]').forEach((b) => b.classList.remove('active'));
        soupBtn.classList.add('active');
        applyDraftCalculations();
        return;
      }

      const topBtn = e.target.closest('[data-ramen-top]');
      if (topBtn) {
        const key = topBtn.dataset.ramenTop;
        const idx = state.ramenCustom.toppings.indexOf(key);
        if (idx >= 0) {
          state.ramenCustom.toppings.splice(idx, 1);
          topBtn.classList.remove('active');
        } else {
          state.ramenCustom.toppings.push(key);
          topBtn.classList.add('active');
        }
        applyDraftCalculations();
        return;
      }

      const jiroGramsBtn = e.target.closest('[data-jiro-grams]');
      if (jiroGramsBtn) {
        state.ramenCustom.jiro.grams = Number(jiroGramsBtn.dataset.jiroGrams) || 300;
        document.querySelectorAll('[data-jiro-grams]').forEach((b) => b.classList.remove('active'));
        jiroGramsBtn.classList.add('active');
        applyDraftCalculations();
        return;
      }

      // 二郎系コール選択
      const jiroMap = [
        { attr: 'jiroYasai', sel: '[data-jiro-yasai]', key: 'yasai' },
        { attr: 'jiroAbura', sel: '[data-jiro-abura]', key: 'abura' },
        { attr: 'jiroGarlic', sel: '[data-jiro-garlic]', key: 'garlic' },
        { attr: 'jiroButa', sel: '[data-jiro-buta]', key: 'buta' }
      ];
      for (const jm of jiroMap) {
        const jBtn = e.target.closest(jm.sel);
        if (jBtn) {
          state.ramenCustom.jiro[jm.key] = jBtn.dataset[jm.attr];
          document.querySelectorAll(jm.sel).forEach((b) => b.classList.remove('active'));
          jBtn.classList.add('active');
          applyDraftCalculations();
          return;
        }
      }
    });

    $('btnResetRamenCustom').addEventListener('click', () => {
      resetRamenCustomUi();
      applyDraftCalculations();
    });

    // ごはん・丼・定食カスタム調整
    $('riceCustomBox').addEventListener('click', (e) => {
      const sizeBtn = e.target.closest('[data-rice-size]');
      if (sizeBtn) {
        state.riceCustom.size = sizeBtn.dataset.riceSize;
        document.querySelectorAll('[data-rice-size]').forEach((b) => b.classList.remove('active'));
        sizeBtn.classList.add('active');
        applyDraftCalculations();
        return;
      }

      const addBtn = e.target.closest('[data-rice-add]');
      if (addBtn) {
        const key = addBtn.dataset.riceAdd;
        const idx = state.riceCustom.adds.indexOf(key);
        if (idx >= 0) {
          state.riceCustom.adds.splice(idx, 1);
          addBtn.classList.remove('active');
        } else {
          state.riceCustom.adds.push(key);
          addBtn.classList.add('active');
        }
        applyDraftCalculations();
      }
    });

    $('btnResetRiceCustom').addEventListener('click', () => {
      resetRiceCustomUi();
      applyDraftCalculations();
    });

    // おでん具材カスタム選択
    if ($('odenCustomBox')) {
      $('odenCustomBox').addEventListener('click', (e) => {
        const addBtn = e.target.closest('[data-oden-add]');
        if (addBtn) {
          const key = addBtn.dataset.odenAdd;
          state.odenCounts[key] = (Number(state.odenCounts[key]) || 0) + 1;
          applyDraftCalculations();
          return;
        }
        const decBtn = e.target.closest('[data-oden-dec]');
        if (decBtn) {
          const key = decBtn.dataset.odenDec;
          const next = (Number(state.odenCounts[key]) || 0) - 1;
          if (next <= 0) delete state.odenCounts[key];
          else state.odenCounts[key] = next;
          applyDraftCalculations();
        }
      });
    }
    if ($('btnOdenPreset5')) {
      $('btnOdenPreset5').addEventListener('click', () => {
        setOdenPreset('classic5');
        applyDraftCalculations();
      });
    }
    if ($('btnOdenClear')) {
      $('btnOdenClear').addEventListener('click', () => {
        setOdenPreset('clear');
        applyDraftCalculations();
      });
    }

    // 鍋料理カスタム選択
    if ($('nabeCustomBox')) {
      $('nabeCustomBox').addEventListener('click', (e) => {
        const soupBtn = e.target.closest('[data-nabe-soup]');
        if (soupBtn) {
          state.nabeSoup = soupBtn.dataset.nabeSoup;
          applyDraftCalculations();
          return;
        }
        const shimeBtn = e.target.closest('[data-nabe-shime]');
        if (shimeBtn) {
          state.nabeShime = shimeBtn.dataset.nabeShime;
          applyDraftCalculations();
          return;
        }
        const addBtn = e.target.closest('[data-nabe-add]');
        if (addBtn) {
          const key = addBtn.dataset.nabeAdd;
          state.nabeCounts[key] = (Number(state.nabeCounts[key]) || 0) + 1;
          applyDraftCalculations();
          return;
        }
        const decBtn = e.target.closest('[data-nabe-dec]');
        if (decBtn) {
          const key = decBtn.dataset.nabeDec;
          const next = (Number(state.nabeCounts[key]) || 0) - 1;
          if (next <= 0) delete state.nabeCounts[key];
          else state.nabeCounts[key] = next;
          applyDraftCalculations();
        }
      });
    }
    if ($('btnNabePresetYose')) {
      $('btnNabePresetYose').addEventListener('click', () => {
        setNabePreset('yose');
        applyDraftCalculations();
      });
    }
    if ($('btnNabePresetKimchi')) {
      $('btnNabePresetKimchi').addEventListener('click', () => {
        setNabePreset('kimchi');
        applyDraftCalculations();
      });
    }
    if ($('btnNabeClear')) {
      $('btnNabeClear').addEventListener('click', () => {
        setNabePreset('clear');
        applyDraftCalculations();
      });
    }

    // 焼肉カスタム選択
    if ($('yakinikuCustomBox')) {
      $('yakinikuCustomBox').addEventListener('click', (e) => {
        const addBtn = e.target.closest('[data-yakiniku-add]');
        if (addBtn) {
          const key = addBtn.dataset.yakinikuAdd;
          state.yakinikuCounts[key] = (Number(state.yakinikuCounts[key]) || 0) + 1;
          applyDraftCalculations();
          return;
        }
        const decBtn = e.target.closest('[data-yakiniku-dec]');
        if (decBtn) {
          const key = decBtn.dataset.yakinikuDec;
          const next = (Number(state.yakinikuCounts[key]) || 0) - 1;
          if (next <= 0) delete state.yakinikuCounts[key];
          else state.yakinikuCounts[key] = next;
          applyDraftCalculations();
        }
      });
    }
    if ($('btnYakinikuPresetClassic')) {
      $('btnYakinikuPresetClassic').addEventListener('click', () => {
        setYakinikuPreset('classic');
        applyDraftCalculations();
      });
    }
    if ($('btnYakinikuPresetLean')) {
      $('btnYakinikuPresetLean').addEventListener('click', () => {
        setYakinikuPreset('lean');
        applyDraftCalculations();
      });
    }
    if ($('btnYakinikuClear')) {
      $('btnYakinikuClear').addEventListener('click', () => {
        setYakinikuPreset('clear');
        applyDraftCalculations();
      });
    }

    // 回転寿司 皿数カウンター
    if ($('sushiCustomBox')) {
      $('sushiCustomBox').addEventListener('click', (e) => {
        const shariBtn = e.target.closest('[data-sushi-shari]');
        if (shariBtn) {
          state.sushiShari = shariBtn.dataset.sushiShari === 'half' ? 'half' : 'normal';
          applyDraftCalculations();
          return;
        }
        const addBtn = e.target.closest('[data-sushi-add]');
        if (addBtn) {
          const key = addBtn.dataset.sushiAdd;
          state.sushiCounts[key] = (Number(state.sushiCounts[key]) || 0) + 1;
          applyDraftCalculations();
          return;
        }
        const decBtn = e.target.closest('[data-sushi-dec]');
        if (decBtn) {
          const key = decBtn.dataset.sushiDec;
          const next = (Number(state.sushiCounts[key]) || 0) - 1;
          if (next <= 0) delete state.sushiCounts[key];
          else state.sushiCounts[key] = next;
          applyDraftCalculations();
        }
      });
    }
    if ($('btnSushiPreset6')) {
      $('btnSushiPreset6').addEventListener('click', () => {
        setSushiPreset('classic6');
        applyDraftCalculations();
      });
    }
    if ($('btnSushiPresetLean')) {
      $('btnSushiPresetLean').addEventListener('click', () => {
        setSushiPreset('lean5');
        applyDraftCalculations();
      });
    }
    if ($('btnSushiClear')) {
      $('btnSushiClear').addEventListener('click', () => {
        setSushiPreset('clear');
        applyDraftCalculations();
      });
    }

    // 全食事共通・自動切替: トッピングトレー操作
    if ($('extraToppingBox')) {
      $('extraToppingBox').addEventListener('click', (e) => {
        const tabBtn = e.target.closest('[data-extra-top-tab]');
        if (tabBtn) {
          state.extraToppingTab = tabBtn.dataset.extraTopTab;
          renderExtraToppingUi();
          return;
        }
        const clearBtn = e.target.closest('#btnExtraToppingClear');
        if (clearBtn) {
          state.extraToppings = {};
          applyDraftCalculations();
          return;
        }
        const addBtn = e.target.closest('[data-extra-top-add]');
        if (addBtn) {
          const key = addBtn.dataset.extraTopAdd;
          state.extraToppings[key] = (Number(state.extraToppings[key]) || 0) + 1;
          applyDraftCalculations();
          return;
        }
        const decBtn = e.target.closest('[data-extra-top-dec]');
        if (decBtn) {
          const key = decBtn.dataset.extraTopDec;
          const next = (Number(state.extraToppings[key]) || 0) - 1;
          if (next <= 0) delete state.extraToppings[key];
          else state.extraToppings[key] = next;
          applyDraftCalculations();
        }
      });
    }

    $('btnCancelDraft').addEventListener('click', closeDraft);

    // ドラフト保存（記録追加 or 編集更新）
    $('mealDraftForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const wasEvalUnlocked = isDailyEvalUnlockedForMeals(NS.Storage.getMealsByDate(state.selectedDate));
      const isEditing = Boolean(state.editingMealId);
      const payload = {
        date: state.selectedDate,
        name: $('draftName').value.trim() || '食事',
        mealType: $('draftMealType').value,
        time: $('draftTime').value || new Date().toTimeString().slice(0, 5),
        kcal: Number($('draftKcal').value) || 0,
        p: Number($('draftP').value) || 0,
        f: Number($('draftF').value) || 0,
        c: Number($('draftC').value) || 0,
        fiber: Number($('draftFiber').value) || 0,
        items: state.draftItems,
        comment: state.draftComment,
        source: state.draftSource
      };

      if (isEditing) {
        NS.Storage.updateMeal(state.editingMealId, payload);
        showToast('食事記録を更新しました', 'success');
      } else {
        if (state.inputTab === 'photo' && state.currentPhotoDataUrl) {
          payload.image = state.currentPhotoDataUrl;
        }
        NS.Storage.addMeal(payload);
        if (state.pendingBarcode && $('chkSaveBarcode') && $('chkSaveBarcode').checked) {
          NS.Storage.saveCustomBarcode(state.pendingBarcode, payload);
        }
        showToast(`「${payload.name}」(${payload.kcal}kcal) を記録しました！`, 'success');
        clearPhotoSelection();
        $('photoHintInput').value = '';
        $('mealTextInput').value = '';
        if (state.draftFromTray) {
          clearBatchTray();
        }
      }

      state.customAiRec = null;
      closeDraft();
      renderAll();
      if (window.innerWidth <= 640) setMobileTab('home');
      maybeNotifyDailyEvalUnlocked(wasEvalUnlocked);
    });

    // タイムラインのアクション（お気に入り・編集・削除）
    $('mealTimelineList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      const meal = NS.Storage.getMealsByDate(state.selectedDate).find((m) => m.id === id);
      if (!meal) return;

      if (action === 'fav') {
        const added = NS.Storage.toggleFavorite(meal);
        showToast(added ? 'お気に入りに登録しました' : 'お気に入りを解除しました');
        renderAll();
      } else if (action === 'edit') {
        if (window.innerWidth <= 640) setMobileTab('log');
        openDraft(
          { ...meal, mode: 'edit' },
          { editingMealId: meal.id, source: 'edit' }
        );
      } else if (action === 'delete') {
        if (confirm(`「${meal.name}」の記録を削除しますか？`)) {
          NS.Storage.deleteMeal(id);
          state.customAiRec = null;
          showToast('記録を削除しました');
          renderAll();
        }
      }
    });

    // 運動・ストレッチ関連イベント
    if ($('btnQuickLogMeal')) {
      $('btnQuickLogMeal').addEventListener('click', jumpToMealLogger);
    }
    if ($('btnQuickLogExercise')) {
      $('btnQuickLogExercise').addEventListener('click', () => jumpToExerciseLogger('preset'));
    }
    if ($('btnAddExerciseFromTimeline')) {
      $('btnAddExerciseFromTimeline').addEventListener('click', () => jumpToExerciseLogger('preset'));
    }

    function updateStepsEstimatePreview() {
      const steps = Math.max(0, Math.round(Number($('exSyncSteps').value) || 0));
      const directKcal = Math.max(0, Math.round(Number($('exSyncDirectKcal').value) || 0));
      const estEl = $('exSyncStepsEst');
      if (!estEl) return;
      if (steps <= 0 && directKcal <= 0) {
        estEl.textContent = '歩数を入れると距離・時間・消費kcalを自動計算します（同日再入力で上書き更新）';
        return;
      }
      const profile = NS.Storage.getProfile();
      const est = NS.Exercise.calculateStepsBurn(steps, profile.weight || 56, profile.height || 162);
      const useKcal = directKcal > 0 ? directKcal : est.kcal;
      if (steps > 0) {
        estEl.textContent = `目安：約 ${est.distanceKm}km / ${est.minutes}分・消費 ${useKcal} kcal${directKcal > 0 ? '（入力値を使用）' : `（体重 ${profile.weight || 56}kg で計算）`}`;
      } else {
        estEl.textContent = `入力した消費カロリー（${useKcal} kcal）をそのまま反映します`;
      }
    }

    if ($('exStepsQuickRow')) {
      $('exStepsQuickRow').addEventListener('click', (e) => {
        const chip = e.target.closest('[data-steps]');
        if (!chip) return;
        $('exSyncSteps').value = chip.dataset.steps;
        updateStepsEstimatePreview();
      });
    }
    if ($('exSyncSteps')) $('exSyncSteps').addEventListener('input', updateStepsEstimatePreview);
    if ($('exSyncDirectKcal')) $('exSyncDirectKcal').addEventListener('input', updateStepsEstimatePreview);

    if ($('btnSaveStepsSync')) {
      $('btnSaveStepsSync').addEventListener('click', () => {
        const steps = Math.max(0, Math.round(Number($('exSyncSteps').value) || 0));
        const directKcal = Math.max(0, Math.round(Number($('exSyncDirectKcal').value) || 0));
        if (steps <= 0 && directKcal <= 0) {
          showToast('歩数またはアプリ表示の消費kcalを入力してください', 'error');
          return;
        }
        const profile = NS.Storage.getProfile();
        const est = NS.Exercise.calculateStepsBurn(steps, profile.weight || 56, profile.height || 162);
        const kcal = directKcal > 0 ? directKcal : est.kcal;
        const minutes = steps > 0 ? est.minutes : Math.max(10, Math.round(kcal / 5));
        const title =
          steps > 0
            ? `歩数・活動記録（${steps.toLocaleString()}歩）`
            : 'ヘルスケア活動カロリー（Huawei / Google Fit）';
        const memoParts = ['Huawei / Google Fit取込'];
        if (steps > 0) memoParts.push(`約${est.distanceKm}km`);
        if (directKcal > 0) memoParts.push('アプリ表示kcal使用');

        const { updated } = NS.Storage.upsertDailyStepsExercise(state.selectedDate, {
          name: title,
          category: '有酸素・歩行',
          icon: '👟',
          minutes,
          mets: 3.0,
          kcal,
          memo: memoParts.join(' ・ ')
        });

        state.customAiRec = null;
        renderAll();
        showToast(
          updated
            ? `今日の歩数記録を -${kcal}kcal に上書き更新しました！`
            : `「${title}」(-${kcal}kcal) を反映しました！`,
          'success'
        );
      });
    }

    // 画面スクショ選択 & AI読取
    if ($('btnPickExScreenshot')) {
      $('btnPickExScreenshot').addEventListener('click', () => $('exScreenshotInput').click());
    }
    if ($('exScreenshotInput')) {
      $('exScreenshotInput').addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const dataUrl = await compressImageFile(file);
          state.exScreenshotDataUrl = dataUrl;
          $('exShotPreviewImg').src = dataUrl;
          $('exShotPreviewWrap').classList.remove('hidden');
          $('btnAnalyzeExScreenshot').classList.remove('hidden');
          $('btnClearExScreenshot').classList.remove('hidden');
        } catch (err) {
          showToast(err.message || '画像の読み込みに失敗しました', 'error');
        } finally {
          e.target.value = '';
        }
      });
    }
    if ($('btnClearExScreenshot')) {
      $('btnClearExScreenshot').addEventListener('click', () => {
        state.exScreenshotDataUrl = null;
        $('exShotPreviewImg').src = '';
        $('exShotPreviewWrap').classList.add('hidden');
        $('btnAnalyzeExScreenshot').classList.add('hidden');
        $('btnClearExScreenshot').classList.add('hidden');
      });
    }
    if ($('btnAnalyzeExScreenshot')) {
      $('btnAnalyzeExScreenshot').addEventListener('click', async () => {
        if (!state.exScreenshotDataUrl) {
          showToast('先にスクリーンショットを選択してください', 'error');
          return;
        }
        const btn = $('btnAnalyzeExScreenshot');
        btn.disabled = true;
        btn.textContent = '読取中...';
        try {
          const profile = NS.Storage.getProfile();
          const settings = NS.Storage.getSettings();
          const res = await NS.AIService.analyzeExerciseScreenshot(state.exScreenshotDataUrl, profile, settings);
          state.selectedExercise = null;
          state.editingExerciseId = null;
          $('exName').value = res.name;
          $('exMinutes').value = res.minutes || 30;
          $('exKcal').value = res.kcal || 0;
          $('exMemo').value = res.memo || '';
          if (!$('exTime').value) $('exTime').value = new Date().toTimeString().slice(0, 5);
          $('exCalcNote').textContent = res.needsManualInput
            ? '【デモモード】上のスクショを見ながら消費kcalと時間を入力して記録してください（AI設定でGemini APIキーを入れると自動読取になります）'
            : `✨ ${res.sourceApp || 'ヘルスケア'}のスクショから自動読取しました（歩数: ${res.steps ? res.steps.toLocaleString() + '歩' : '記載なし'}）。確認して記録できます！`;
          $('exerciseForm').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          showToast(
            res.needsManualInput
              ? 'スクショをセットしました。下の消費kcal欄に数字を入れて記録できます'
              : `スクショから「${res.name}」(-${res.kcal}kcal) を読み取りました！`,
            'success'
          );
        } catch (err) {
          showToast(err.message || 'スクショの読み取りに失敗しました', 'error');
        } finally {
          btn.disabled = false;
          btn.textContent = '✨ スクショから読取';
        }
      });
    }

    // GPX / TCX / CSV ワークアウトファイル取込
    if ($('btnPickExFile')) {
      $('btnPickExFile').addEventListener('click', () => $('exFileImportInput').click());
    }
    if ($('exFileImportInput')) {
      $('exFileImportInput').addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const profile = NS.Storage.getProfile();
            const parsed = NS.Exercise.parseWorkoutFile(file.name, reader.result, profile.weight || 56);
            state.selectedExercise = {
              id: null,
              name: parsed.name,
              category: parsed.category,
              icon: parsed.icon,
              mets: parsed.mets
            };
            state.editingExerciseId = null;
            $('exName').value = parsed.name;
            $('exMinutes').value = parsed.minutes;
            $('exKcal').value = parsed.kcal;
            $('exMemo').value = parsed.memo;
            if (parsed.time) $('exTime').value = parsed.time;
            $('exCalcNote').textContent = `📂 ファイル「${file.name}」から読み取りました（${parsed.minutes}分 / -${parsed.kcal}kcal）。内容を確認して記録できます。`;
            document.querySelectorAll('.ex-dur-chip').forEach((c) => {
              c.classList.toggle('active', c.dataset.exMin === String(parsed.minutes));
            });
            $('exerciseForm').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            showToast(`「${parsed.name}」(-${parsed.kcal}kcal) を読み込みました！`, 'success');
          } catch (err) {
            showToast(err.message || 'ファイルの解析に失敗しました', 'error');
          }
        };
        reader.readAsText(file);
        e.target.value = '';
      });
    }
    if ($('exerciseSearchInput')) {
      $('exerciseSearchInput').addEventListener('input', (e) => {
        renderExerciseQuickList(e.target.value);
      });
    }
    if ($('exerciseCategoryPills')) {
      $('exerciseCategoryPills').addEventListener('click', (e) => {
        const pill = e.target.closest('[data-ex-cat]');
        if (!pill) return;
        state.exerciseCategory = pill.dataset.exCat;
        document.querySelectorAll('.ex-cat-pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        renderExerciseQuickList($('exerciseSearchInput') ? $('exerciseSearchInput').value : '');
      });
    }
    if ($('exerciseQuickList')) {
      $('exerciseQuickList').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-exercise-id]');
        if (!btn) return;
        const ex = (NS.EXERCISE_DB || []).find((x) => x.id === btn.dataset.exerciseId);
        if (ex) selectExercisePreset(ex);
      });
    }
    if ($('exDurationChips')) {
      $('exDurationChips').addEventListener('click', (e) => {
        const chip = e.target.closest('[data-ex-min]');
        if (!chip) return;
        $('exMinutes').value = chip.dataset.exMin;
        document.querySelectorAll('.ex-dur-chip').forEach((c) => c.classList.remove('active'));
        chip.classList.add('active');
        recalcExerciseKcal();
      });
    }
    if ($('exMinutes')) {
      $('exMinutes').addEventListener('input', () => {
        const val = $('exMinutes').value;
        document.querySelectorAll('.ex-dur-chip').forEach((c) => {
          c.classList.toggle('active', c.dataset.exMin === String(val));
        });
        recalcExerciseKcal();
      });
    }
    if ($('btnResetExerciseForm')) {
      $('btnResetExerciseForm').addEventListener('click', resetExerciseForm);
    }
    if ($('exerciseForm')) {
      $('exerciseForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = $('exName').value.trim();
        const minutes = Math.max(1, Math.round(Number($('exMinutes').value) || 0));
        const kcal = Math.max(0, Math.round(Number($('exKcal').value) || 0));
        if (!name) {
          showToast('運動・ストレッチ名を入力してください', 'error');
          return;
        }
        const payload = {
          date: state.selectedDate,
          time: $('exTime').value || new Date().toTimeString().slice(0, 5),
          name,
          minutes,
          kcal,
          mets: state.selectedExercise ? state.selectedExercise.mets : 0,
          category: state.selectedExercise ? state.selectedExercise.category : 'カスタム運動',
          icon: state.selectedExercise ? state.selectedExercise.icon : '🏃',
          memo: $('exMemo').value.trim()
        };

        if (state.editingExerciseId) {
          NS.Storage.updateExercise(state.editingExerciseId, payload);
          showToast('運動記録を更新しました！', 'success');
        } else {
          NS.Storage.addExercise(payload);
          showToast(`「${payload.name}」(-${payload.kcal}kcal) を記録しました！`, 'success');
        }
        state.customAiRec = null;
        resetExerciseForm();
        renderAll();
        if (window.innerWidth <= 640) setMobileTab('home');
      });
    }
    if ($('exerciseTimelineList')) {
      $('exerciseTimelineList').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-ex-action]');
        if (!btn) return;
        const action = btn.dataset.exAction;
        const id = btn.dataset.exId;
        const ex = NS.Storage.getExercisesByDate(state.selectedDate).find((x) => x.id === id);
        if (!ex) return;

        if (action === 'edit') {
          state.editingExerciseId = ex.id;
          state.selectedExercise =
            (NS.EXERCISE_DB || []).find((d) => d.name === ex.name) ||
            (ex.mets ? { id: null, name: ex.name, category: ex.category, icon: ex.icon, mets: ex.mets } : null);
          if (window.innerWidth <= 640) setMobileTab('log');
          switchLogMode('exercise', 'preset');
          $('exName').value = ex.name;
          $('exMinutes').value = ex.minutes || 30;
          $('exTime').value = ex.time || '';
          $('exKcal').value = ex.kcal || 0;
          $('exMemo').value = ex.memo || '';
          $('exFormTitle').textContent = '運動記録を修正して更新';
          $('btnSaveExerciseLabel').textContent = '変更を保存する';
          document.querySelectorAll('.ex-dur-chip').forEach((c) => {
            c.classList.toggle('active', c.dataset.exMin === String(ex.minutes));
          });
          $('exerciseForm').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else if (action === 'delete') {
          if (confirm(`「${ex.name}」の運動記録を削除しますか？`)) {
            NS.Storage.deleteExercise(id);
            state.customAiRec = null;
            showToast('運動記録を削除しました');
            renderAll();
          }
        }
      });
    }

    // サンプルデータ読込
    $('btnLoadSample').addEventListener('click', () => {
      NS.Storage.seedSampleData(state.selectedDate);
      state.customAiRec = null;
      renderAll();
      showToast('今日のサンプル食事データと過去履歴を読み込みました！', 'success');
    });

    // おすすめ提案モード切替（次の1食 / 昼食＋夕食分割）
    if ($('recModeSwitch')) {
      $('recModeSwitch').addEventListener('click', (e) => {
        const btn = e.target.closest('.rec-mode-btn');
        if (!btn) return;
        state.recMode = btn.dataset.recMode === 'split' ? 'split' : 'single';
        state.customAiRec = null;
        renderAll();
      });
    }

    // 昼・夕配分比率の切替
    if ($('splitRatioPills')) {
      $('splitRatioPills').addEventListener('click', (e) => {
        const btn = e.target.closest('.split-ratio-pill');
        if (!btn) return;
        const ratio = Number(btn.dataset.lunchRatio);
        if (!ratio) return;
        state.recLunchRatio = ratio;
        state.customAiRec = null;
        renderAll();
      });
    }

    // おすすめフィルタ切替
    $('recFilterPills').addEventListener('click', (e) => {
      const pill = e.target.closest('.filter-pill');
      if (!pill) return;
      state.recFilter = pill.dataset.tag;
      state.customAiRec = null;
      document.querySelectorAll('.filter-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      renderAll();
    });

    // AIカスタムおすすめ提案 & 今日の詳細分析
    async function triggerCustomRec() {
      const pref = $('recPreferenceInput').value.trim();
      const btn = $('btnAskAiRec');
      const deepBtn = $('btnAiDeepAnalysis');
      const profile = NS.Storage.getProfile();
      const settings = NS.Storage.getSettings();
      const meals = NS.Storage.getMealsByDate(state.selectedDate);
      const exercises = NS.Storage.getExercisesByDate(state.selectedDate);
      const summary = NS.Nutrition.summarizeDay(meals, profile.targets, exercises);

      btn.disabled = true;
      btn.textContent = '分析中...';
      if (deepBtn) {
        deepBtn.disabled = true;
        deepBtn.textContent = '分析中...';
      }
      try {
        const result = await NS.AIService.generateAiRecommendations(summary, meals, pref, settings, exercises, {
          recMode: state.recMode,
          lunchRatio: state.recLunchRatio,
          tag: state.recFilter
        });
        state.customAiRec = result;
        renderRecommendations(summary, meals, exercises);
        showToast(result.mode === 'gemini' ? 'Gemini AIが今日の食事を分析してアドバイスを更新しました！' : '今日の食事分析とおすすめを更新しました！', 'success');
      } catch (err) {
        showToast(err.message || '分析・おすすめ生成に失敗しました', 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<span>✨ 提案</span>';
        if (deepBtn) {
          deepBtn.disabled = false;
          deepBtn.textContent = '✨ AI詳細分析';
        }
      }
    }

    $('btnAskAiRec').addEventListener('click', triggerCustomRec);
    if ($('btnAiDeepAnalysis')) {
      $('btnAiDeepAnalysis').addEventListener('click', triggerCustomRec);
    }
    $('recPreferenceInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        triggerCustomRec();
      }
    });

    // おすすめメニューのワンタップ記録
    $('recommendList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rec-idx]');
      if (!btn || !state.displayedRecs) return;
      const item = state.displayedRecs[Number(btn.dataset.recIdx)];
      if (!item) return;

      const meals = NS.Storage.getMealsByDate(state.selectedDate);
      const wasEvalUnlocked = isDailyEvalUnlockedForMeals(meals);
      const targetSlot = btn.dataset.recSlot || item.mealSlot || NS.Nutrition.getNextMealSlot(meals);
      const slotLabel = NS.Nutrition.MEAL_TYPE_LABELS[targetSlot] || '食事';
      NS.Storage.addMeal({
        date: state.selectedDate,
        mealType: targetSlot,
        name: item.name,
        kcal: item.kcal,
        p: item.p,
        f: item.f,
        c: item.c,
        fiber: item.fiber || 0,
        comment: `おすすめ提案から記録：${item.matchReason}`,
        source: 'recommend'
      });
      state.customAiRec = null;
      renderAll();
      showToast(`「${item.name}」を${slotLabel}に記録しました！`, 'success');
      if (!wasEvalUnlocked && window.innerWidth <= 640 && isDailyEvalUnlockedForMeals(NS.Storage.getMealsByDate(state.selectedDate))) {
        setMobileTab('home');
      }
      maybeNotifyDailyEvalUnlocked(wasEvalUnlocked);
    });

    // 本日の食事評価カード内の「AIで詳しく講評」ボタン
    if ($('dailyEvalCard')) {
      $('dailyEvalCard').addEventListener('click', async (e) => {
        const aiBtn = e.target.closest('#btnAiDailyEval');
        if (!aiBtn) return;
        const settings = NS.Storage.getSettings();
        const hasKey = Boolean(settings.geminiApiKey && settings.geminiApiKey.trim());
        if (!hasKey) {
          showToast('右上の「デモモード (AI設定)」にGemini APIキーを設定すると、食べたメニュー別のAI講評が使えます', '');
          return;
        }
        const profile = NS.Storage.getProfile();
        const meals = NS.Storage.getMealsByDate(state.selectedDate);
        const exercises = NS.Storage.getExercisesByDate(state.selectedDate);
        const summary = NS.Nutrition.summarizeDay(meals, profile.targets, exercises);
        const localEval = NS.Nutrition.evaluateDailyMeals(summary, meals, exercises);
        if (!localEval || !localEval.unlocked) return;

        aiBtn.disabled = true;
        aiBtn.textContent = '講評中...';
        try {
          const aiResult = await NS.AIService.generateDailyEvaluation(summary, meals, exercises, localEval, settings);
          state.customAiEval = { key: getDailyEvalKey(summary, meals), result: aiResult };
          renderDailyEvaluation(summary, meals, exercises, settings);
          showToast('✨ Gemini AI が本日の食事を詳しく講評しました！', 'success');
        } catch (err) {
          showToast(err.message || 'AI講評の取得に失敗しました', 'error');
          aiBtn.disabled = false;
          aiBtn.textContent = '✨ AIで詳しく講評';
        }
      });
    }

    // 週間グラフの日付クリック
    $('weeklyChart').addEventListener('click', (e) => {
      const col = e.target.closest('[data-chart-date]');
      if (!col) return;
      state.selectedDate = col.dataset.chartDate;
      state.customAiRec = null;
      renderAll();
    });

    // 体重記録・推移グラフ操作
    function adjustWeightInput(delta) {
      const input = $('weightInput');
      if (!input) return;
      const profile = NS.Storage.getProfile();
      const all = NS.Storage.getAllWeights();
      const latest = all.length > 0 ? all[all.length - 1].weight : profile.weight || 56;
      const cur = Number(input.value) || latest;
      const next = Math.min(300, Math.max(15, Math.round((cur + delta) * 10) / 10));
      input.value = next.toFixed(1);
    }

    if ($('btnWeightMinus')) {
      $('btnWeightMinus').addEventListener('click', () => adjustWeightInput(-0.1));
    }
    if ($('btnWeightPlus')) {
      $('btnWeightPlus').addEventListener('click', () => adjustWeightInput(0.1));
    }

    if ($('weightLogForm')) {
      $('weightLogForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const wVal = Number($('weightInput').value);
        const fatVal = $('bodyFatInput') ? $('bodyFatInput').value.trim() : '';
        try {
          const { record, updated } = NS.Storage.upsertWeight(state.selectedDate, {
            weight: wVal,
            bodyFat: fatVal === '' ? null : Number(fatVal)
          });
          if (document.activeElement) document.activeElement.blur();
          renderAll();
          showToast(
            updated
              ? `${record.date} の体重を ${record.weight.toFixed(1)}kg に更新しました！`
              : `${record.date} の体重（${record.weight.toFixed(1)}kg）を記録しました！`,
            'success'
          );
        } catch (err) {
          showToast(err.message || '体重の保存に失敗しました', 'error');
        }
      });
    }

    if ($('btnDeleteWeight')) {
      $('btnDeleteWeight').addEventListener('click', () => {
        if (confirm(`${state.selectedDate} の体重記録を削除しますか？`)) {
          NS.Storage.deleteWeight(state.selectedDate);
          renderAll();
          showToast('体重記録を削除しました');
        }
      });
    }

    if ($('weightRangePills')) {
      $('weightRangePills').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-weight-range]');
        if (!btn) return;
        state.weightRange = btn.dataset.weightRange;
        renderWeightSection(NS.Storage.getProfile());
      });
    }

    const handleWeightDateSelect = (e) => {
      const target = e.target.closest('[data-weight-date]');
      if (!target) return;
      state.selectedDate = target.dataset.weightDate;
      state.customAiRec = null;
      renderAll();
    };
    if ($('weightChart')) $('weightChart').addEventListener('click', handleWeightDateSelect);
    if ($('weightRecentList')) $('weightRecentList').addEventListener('click', handleWeightDateSelect);

    // モバイル上部ナビ（タップ＋左右スワイプ／スライド切替）
    document.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => setMobileTab(btn.dataset.tab));
    });
    bindMobileTabSwipe();

    // 目標設定モーダル
    $('btnGoalModal').addEventListener('click', openGoalModal);
    $('btnAutoCalcGoal').addEventListener('click', () => {
      const calc = NS.Nutrition.calculateRecommendedTargets({
        gender: $('profGender').value,
        age: Number($('profAge').value),
        height: Number($('profHeight').value),
        weight: Number($('profWeight').value),
        activity: $('profActivity').value,
        goal: $('profGoal').value
      });
      $('targetKcal').value = calc.kcal;
      $('targetP').value = calc.p;
      $('targetF').value = calc.f;
      $('targetC').value = calc.c;
      $('targetFiber').value = calc.fiber;

      const meta = $('calcMetaText');
      meta.textContent = `基礎代謝(BMR): 約${calc.bmr} kcal / 1日消費目安(TDEE): 約${calc.tdee} kcal → 推奨目標を反映しました！`;
      meta.classList.remove('hidden');
    });

    $('btnSaveGoals').addEventListener('click', () => {
      const profile = {
        gender: $('profGender').value,
        age: Number($('profAge').value) || 28,
        height: Number($('profHeight').value) || 162,
        weight: Number($('profWeight').value) || 56,
        activity: $('profActivity').value,
        goal: $('profGoal').value,
        targets: {
          kcal: Math.max(1000, Number($('targetKcal').value) || 1850),
          p: Math.max(20, Number($('targetP').value) || 95),
          f: Math.max(15, Number($('targetF').value) || 55),
          c: Math.max(50, Number($('targetC').value) || 240),
          fiber: Math.max(5, Number($('targetFiber').value) || 18)
        }
      };
      NS.Storage.saveProfile(profile);
      state.customAiRec = null;
      closeModal('goalModalBackdrop');
      renderAll();
      showToast('目標カロリー・PFCを保存しました！', 'success');
    });

    // AI連携 & データ管理モーダル
    $('btnAiSettings').addEventListener('click', openAiModal);
    if ($('geminiApiKeyInput')) {
      $('geminiApiKeyInput').addEventListener('input', (e) => {
        updateApiKeyTypeBadge(e.target.value);
      });
    }
    $('btnTestGemini').addEventListener('click', async () => {
      const key = $('geminiApiKeyInput').value.trim();
      const model = $('geminiModelSelect').value;
      const statusEl = $('apiTestStatus');
      if (!key) {
        statusEl.textContent = 'APIキーを入力してください';
        statusEl.className = 'api-status-msg err';
        return;
      }
      statusEl.textContent = '接続テスト中...';
      statusEl.className = 'api-status-msg';
      try {
        const ok = await NS.AIService.testConnection(key, model);
        statusEl.textContent = ok ? '✅ Gemini API への接続に成功しました！' : '応答を確認できませんでした';
        statusEl.className = `api-status-msg ${ok ? 'ok' : 'err'}`;
      } catch (err) {
        statusEl.textContent = `❌ ${err.message}`;
        statusEl.className = 'api-status-msg err';
      }
    });

    $('btnSaveAiSettings').addEventListener('click', () => {
      const key = $('geminiApiKeyInput').value.trim();
      const model = $('geminiModelSelect').value;
      NS.Storage.saveSettings({ geminiApiKey: key, geminiModel: model });
      closeModal('aiModalBackdrop');
      renderAll();
      showToast(key ? 'Gemini AI連携を有効にしました！' : 'デモモードに切り替えました', 'success');
    });

    $('btnExportData').addEventListener('click', () => {
      const blob = new Blob([NS.Storage.exportAllData()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nutrisnap-backup-${NS.Storage.getTodayStr()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('バックアップファイルを保存しました', 'success');
    });

    $('importDataInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          NS.Storage.importAllData(reader.result);
          state.customAiRec = null;
          renderAll();
          showToast('バックアップデータを復元しました！', 'success');
        } catch (err) {
          showToast('読み込みに失敗しました: ' + err.message, 'error');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    $('btnResetData').addEventListener('click', () => {
      if (confirm('すべての食事・運動・体重記録とお気に入りを削除しますか？（目標設定とAPIキーは残ります）')) {
        NS.Storage.clearAllData();
        state.customAiRec = null;
        renderAll();
        showToast('記録をリセットしました');
      }
    });

    // モーダル閉じる（ボタン・背景・ESC）
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) bg.classList.add('hidden');
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal('goalModalBackdrop');
        closeModal('aiModalBackdrop');
      }
    });
  }

  // =========================================================
  // PWA 登録 & インストールプロンプト制御
  // =========================================================
  let deferredInstallPrompt = null;

  function setupPwa() {
    // フッターに現在の収録食品数を表示（最新版反映の確認用）
    const countEl = $('appFoodCountInfo');
    if (countEl && NS.FOOD_DB) {
      countEl.textContent = `（収録食品: ${NS.FOOD_DB.length}品）`;
    }

    // Service Worker 登録（HTTP/HTTPS 環境のみ・更新チェック強化）
    if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let reloadedForUpdate = false;

      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              reg.update().catch(() => {});
            }
          });
        })
        .catch(() => {});

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || reloadedForUpdate) return;
        reloadedForUpdate = true;
        window.location.reload();
      });
    }

    // 「アプリを最新に更新」ボタン（食事記録・APIキーは保持したままキャッシュのみクリアして再読込）
    const forceUpdateBtn = $('btnForceUpdateApp');
    if (forceUpdateBtn) {
      forceUpdateBtn.addEventListener('click', async () => {
        forceUpdateBtn.disabled = true;
        forceUpdateBtn.textContent = '更新中...';
        try {
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          }
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister()));
          }
        } catch (_err) {
          // ignore
        }
        window.location.reload();
      });
    }

    // Android Chrome 等のインストールバナー捕捉
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      const btn = $('btnInstallPwa');
      if (btn) btn.classList.remove('hidden');
    });

    const installBtn = $('btnInstallPwa');
    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          showToast('NutriSnap をホーム画面にインストールしました！', 'success');
        }
        deferredInstallPrompt = null;
        installBtn.classList.add('hidden');
      });
    }

    window.addEventListener('appinstalled', () => {
      deferredInstallPrompt = null;
      if (installBtn) installBtn.classList.add('hidden');
      showToast('アプリがホーム画面に追加されました！', 'success');
    });

    // アプリアイコン長押しショートカット（?tab=...&mode=...）の処理
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    const mode = params.get('mode');
    if (tab && ['home', 'log', 'recommend', 'stats'].includes(tab)) {
      setMobileTab(tab);
    }
    if (mode && ['photo', 'text', 'barcode', 'manual', 'exercise'].includes(mode)) {
      switchInputTab(mode);
    }
  }

  // =========================================================
  // 初期化
  // =========================================================
  function init() {
    document.body.classList.add('mobile-tab-home');
    renderDemoSampleChips();
    renderQuickFoodList('');
    if ($('exTime')) $('exTime').value = new Date().toTimeString().slice(0, 5);
    renderExerciseQuickList('');
    bindEvents();
    setupPwa();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window.NutriSnap);
