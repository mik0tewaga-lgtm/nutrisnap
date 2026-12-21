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
    renderTimeline(meals);
    renderExerciseTimeline(exercises);
    renderRecommendations(summary, meals, exercises);
    renderWeeklyChart(profile.targets.kcal);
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

    const maxScale = Math.max(targetKcal * 1.2, ...daysData.map((d) => d.kcal), 1500);
    const targetBottomPct = Math.min(92, Math.round((targetKcal / maxScale) * 100));

    $('weeklyChart').innerHTML = `
      <div class="chart-target-line" style="bottom: calc(${targetBottomPct}% * 0.78 + 24px);">
        <span class="chart-target-label">目標 ${targetKcal}</span>
      </div>
      ${daysData
        .map((d) => {
          const hPct = d.kcal > 0 ? Math.max(6, Math.round((d.kcal / maxScale) * 100)) : 2;
          const isOver = d.kcal > targetKcal * 1.03;
          const isSelected = d.dateStr === state.selectedDate;
          const tip = d.burnedKcal > 0
            ? `${d.dateStr}: 食事 ${d.mealKcal} − 運動 ${d.burnedKcal} ＝ 実質 ${d.kcal} kcal`
            : `${d.dateStr}: ${d.kcal} kcal`;
          return `
            <div class="chart-col ${isSelected ? 'selected' : ''}" data-chart-date="${d.dateStr}" title="${tip}">
              <div class="chart-bar-wrap">
                <span class="chart-val">${d.kcal > 0 ? d.kcal : ''}</span>
                <div class="chart-bar ${d.kcal > 0 ? 'has-val' : ''} ${isOver ? 'over' : ''} ${isSelected ? 'selected' : ''}" style="height: ${hPct}%"></div>
              </div>
              <span class="chart-day">${d.label}</span>
            </div>
          `;
        })
        .join('')}
    `;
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
      state.draftItems = breakdown;
      const itemsBox = $('draftItemsBox');
      if (itemsBox) {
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
      renderOdenCustomUi();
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
  }

  // =========================================================
  // ドラフト（確認・微調整フォーム）制御
  // =========================================================
  function openDraft(data, opts) {
    const o = opts || {};
    state.editingMealId = o.editingMealId || null;
    state.draftFromTray = Boolean(o.fromTray);
    state.draftSource = data.mode || o.source || 'manual';
    state.draftItems = data.items || [];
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
    state.draftItems = [];
    state.draftFromTray = false;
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

  function setMobileTab(tab) {
    state.mobileTab = tab;
    document.body.classList.remove(
      'mobile-tab-home',
      'mobile-tab-log',
      'mobile-tab-recommend',
      'mobile-tab-stats'
    );
    document.body.classList.add(`mobile-tab-${tab}`);
    document.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  function openAiModal() {
    const s = NS.Storage.getSettings();
    $('geminiApiKeyInput').value = s.geminiApiKey || '';
    $('geminiModelSelect').value = s.geminiModel || 'gemini-2.5-flash';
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

    $('btnCancelDraft').addEventListener('click', closeDraft);

    // ドラフト保存（記録追加 or 編集更新）
    $('mealDraftForm').addEventListener('submit', (e) => {
      e.preventDefault();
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

      if (state.editingMealId) {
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
    });

    // 週間グラフの日付クリック
    $('weeklyChart').addEventListener('click', (e) => {
      const col = e.target.closest('[data-chart-date]');
      if (!col) return;
      state.selectedDate = col.dataset.chartDate;
      state.customAiRec = null;
      renderAll();
    });

    // モバイル下部ナビ
    document.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => setMobileTab(btn.dataset.tab));
    });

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
      if (confirm('すべての食事記録とお気に入りを削除しますか？（目標設定とAPIキーは残ります）')) {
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
