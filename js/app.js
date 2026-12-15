/**
 * NutriSnap メインアプリケーションコントローラ
 */
(function (NS) {
  const RING_CIRCUMFERENCE = 2 * Math.PI * 74; // r=74

  const state = {
    selectedDate: NS.Storage.getTodayStr(),
    inputTab: 'photo',
    recFilter: 'すべて',
    brandFilter: 'すべて',
    onlineResults: [],
    pendingBarcode: null,
    customAiRec: null,
    currentPhotoDataUrl: null,
    currentPhotoFileName: '',
    draftBase: null,
    draftItems: [],
    draftSource: 'manual',
    draftComment: '',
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
    const summary = NS.Nutrition.summarizeDay(meals, profile.targets);

    renderHeader(settings);
    renderDashboard(summary);
    renderTimeline(meals);
    renderRecommendations(summary, meals);
    renderWeeklyChart(profile.targets.kcal);
    renderFavorites();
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
    // 1. カロリーリング
    const circle = $('calorieRingCircle');
    circle.style.strokeDasharray = RING_CIRCUMFERENCE.toFixed(1);
    const clampedRatio = Math.min(1, Math.max(0, summary.consumed.kcal / Math.max(1, summary.targets.kcal)));
    const offset = RING_CIRCUMFERENCE * (1 - clampedRatio);
    circle.style.strokeDashoffset = offset.toFixed(1);

    circle.classList.remove('warn', 'over');
    if (summary.isOver) {
      circle.classList.add('over');
    } else if (summary.pct.kcal >= 88) {
      circle.classList.add('warn');
    }

    const valEl = $('ringRemainingValue');
    if (summary.isOver) {
      $('ringCaption').textContent = '目標よりオーバー';
      valEl.textContent = `+${Math.abs(summary.remaining.kcal).toLocaleString()}`;
      valEl.classList.add('over');
    } else {
      $('ringCaption').textContent = 'あと食べられます';
      valEl.textContent = summary.remaining.kcal.toLocaleString();
      valEl.classList.remove('over');
    }

    $('ringConsumedSub').textContent = `${summary.consumed.kcal.toLocaleString()} / ${summary.targets.kcal.toLocaleString()} kcal`;

    // 2. PFC 比率バッジ
    $('pfcRatioBadge').textContent = `PFC比 P:${summary.pfcRatio.p}% / F:${summary.pfcRatio.f}% / C:${summary.pfcRatio.c}%`;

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
          ? `${Math.abs(rem).toFixed(1)}g オーバー`
          : `あと ${rem.toFixed(1)}g 食べられます`;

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
    $('timelineSubtitle').textContent = `${meals.length}件の記録`;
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
          ? `<img class="meal-thumb" src="${meal.image}" alt="${escapeHtml(meal.name)}" />`
          : `<div class="meal-thumb-placeholder">${mealTypeIcons[meal.mealType] || '🍽️'}</div>`;

        return `
          <article class="meal-card" data-meal-id="${meal.id}">
            ${thumbHtml}
            <div class="meal-body">
              <div class="meal-meta-row">
                <span class="meal-type-tag ${meal.mealType}">${typeLabel}</span>
                <span class="meal-time">${escapeHtml(meal.time || '')}</span>
              </div>
              <h3 class="meal-title">${escapeHtml(meal.name)}</h3>
              <div class="meal-macros-row">
                <span class="meal-kcal-strong">${meal.kcal} kcal</span>
                <span>P: ${meal.p}g</span>
                <span>F: ${meal.f}g</span>
                <span>C: ${meal.c}g</span>
                <span>繊維: ${meal.fiber || 0}g</span>
              </div>
              ${meal.comment ? `<p class="meal-comment">${escapeHtml(meal.comment)}</p>` : ''}
            </div>
            <div class="meal-actions">
              <button type="button" class="meal-action-btn ${fav ? 'fav-active' : ''}" data-action="fav" data-id="${meal.id}" title="お気に入り登録">${fav ? '★' : '☆'}</button>
              <button type="button" class="meal-action-btn" data-action="edit" data-id="${meal.id}" title="編集">✎</button>
              <button type="button" class="meal-action-btn delete" data-action="delete" data-id="${meal.id}" title="削除">🗑</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderRecommendations(summary, meals) {
    const recResult = NS.Nutrition.getNextMealRecommendations(summary, {
      tag: state.recFilter,
      mealsToday: meals,
      limit: 4
    });

    $('nextSlotBadge').textContent = `次：${recResult.nextSlotLabel}向け`;
    $('recommendSubtitle').textContent =
      summary.remaining.kcal > 0
        ? `残り ${summary.remaining.kcal} kcal・不足栄養素から厳選`
        : 'カロリー調整向けのヘルシーメニューを厳選';

    const bannerEl = $('aiRecBanner');
    let itemsToDisplay = recResult.items;

    if (state.customAiRec && state.customAiRec.items && state.customAiRec.items.length > 0) {
      bannerEl.textContent = (state.customAiRec.mode === 'gemini' ? '✨ Gemini AI提案: ' : '💡 条件マッチ提案: ') + state.customAiRec.advice;
      bannerEl.classList.remove('hidden');
      itemsToDisplay = state.customAiRec.items;
    } else {
      bannerEl.classList.add('hidden');
    }

    const listEl = $('recommendList');
    if (itemsToDisplay.length === 0) {
      listEl.innerHTML = `<div class="empty-state"><p>該当するおすすめ候補がありません。別のカテゴリをお試しください。</p></div>`;
      return;
    }

    listEl.innerHTML = itemsToDisplay
      .map((item, idx) => {
        return `
          <div class="rec-item">
            <div class="rec-top">
              <div class="rec-icon">${item.icon || '🍽️'}</div>
              <div class="rec-info">
                <div class="rec-title-row">
                  <span class="rec-tag">${escapeHtml(item.tag)}</span>
                  ${item.fitsBudget ? '<span class="rec-fit-tag">残り枠にぴったり</span>' : ''}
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
              <button type="button" class="btn btn-ghost btn-sm" data-rec-idx="${idx}">＋ これを記録</button>
            </div>
          </div>
        `;
      })
      .join('');

    // 記録ボタンの参照用に現在表示中のリストを保持
    state.displayedRecs = itemsToDisplay;
  }

  function renderWeeklyChart(targetKcal) {
    const allMeals = NS.Storage.getAllMeals();
    const daysData = [];
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = NS.Storage.getTodayStr(d);
      const dayKcal = allMeals
        .filter((m) => m.date === dateStr)
        .reduce((sum, m) => sum + (Number(m.kcal) || 0), 0);
      daysData.push({
        dateStr,
        label: i === 0 ? '今日' : `${d.getDate()}(${weekdays[d.getDay()]})`,
        kcal: Math.round(dayKcal)
      });
    }

    const activeDays = daysData.filter((d) => d.kcal > 0);
    const avgKcal = activeDays.length
      ? Math.round(activeDays.reduce((s, d) => s + d.kcal, 0) / activeDays.length)
      : 0;
    $('weeklyAvgLabel').textContent = activeDays.length
      ? `記録日の平均 ${avgKcal.toLocaleString()} kcal / 日（目標 ${targetKcal.toLocaleString()}）`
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
          return `
            <div class="chart-col ${isSelected ? 'selected' : ''}" data-chart-date="${d.dateStr}" title="${d.dateStr}: ${d.kcal} kcal">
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
    const nq = norm(rawQ);
    const brand = state.brandFilter || 'すべて';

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

    const filtered = nq
      ? pool.filter(
          (f) =>
            norm(f.name).includes(nq) ||
            norm(f.brand || '').includes(nq) ||
            norm(f.category).includes(nq) ||
            (f.aliases || []).some((a) => norm(a).includes(nq))
        )
      : pool.slice(0, 18);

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

    listEl.innerHTML = filtered
      .slice(0, 24)
      .map(
        (f) => `
      <button type="button" class="quick-food-item" data-food-id="${f.id}">
        <span class="qf-name">${escapeHtml(f.name)}</span>
        <span class="qf-meta">${f.kcal} kcal ・ P:${f.p} F:${f.f} C:${f.c} (${escapeHtml(f.unit)})</span>
      </button>
    `
      )
      .join('');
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
          ? `<img class="online-food-thumb" src="${item.image}" alt="" loading="lazy" />`
          : `<div class="online-food-thumb-fallback">${isAi ? '✨' : '🛒'}</div>`;
        return `
          <button type="button" class="online-food-item" data-online-idx="${idx}">
            ${thumb}
            <div class="online-food-info">
              <span class="qf-name">${escapeHtml(item.name)}</span>
              <span class="qf-meta"><strong>${item.kcal} kcal</strong> (${escapeHtml(item.unit)}) ・ P:${item.p}g F:${item.f}g C:${item.c}g</span>
            </div>
          </button>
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
        <span>${escapeHtml(f.name)} (${f.kcal}kcal)</span>
      </button>
    `
      )
      .join('');
  }

  // =========================================================
  // ドラフト（確認・微調整フォーム）制御
  // =========================================================
  function openDraft(data, opts) {
    const o = opts || {};
    state.editingMealId = o.editingMealId || null;
    state.draftSource = data.mode || o.source || 'manual';
    state.draftItems = data.items || [];
    state.draftComment = data.comment || '';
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

    // 倍率ボタンリセット
    document.querySelectorAll('.portion-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mult === '1');
    });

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
          <strong>${it.kcal} kcal (P:${it.p} / F:${it.f} / C:${it.c})</strong>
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

  function switchInputTab(tabName) {
    if (state.inputTab === 'barcode' && tabName !== 'barcode') {
      stopBarcodeCameraUi();
    }
    state.inputTab = tabName;
    document.querySelectorAll('.seg-tab').forEach((btn) => {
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

    // 入力タブ切替
    document.querySelectorAll('.seg-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchInputTab(btn.dataset.inputTab));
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

    // テキスト自然文解析
    async function triggerTextAnalyze() {
      const text = $('mealTextInput').value.trim();
      if (!text) {
        showToast('食べたものを入力してください', 'error');
        return;
      }
      const settings = NS.Storage.getSettings();
      setAnalyzing(true, settings.geminiApiKey ? 'Gemini AIが食事内容を計算中...' : '食品データベースから自動計算中...');
      try {
        const res = await NS.AIService.analyzeMealText(text, settings);
        openDraft(res);
      } catch (err) {
        showToast(err.message || '解析に失敗しました', 'error');
      } finally {
        setAnalyzing(false);
      }
    }

    $('btnAnalyzeText').addEventListener('click', triggerTextAnalyze);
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
        btn.innerHTML = '<span>🌐 ネット検索</span>';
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
      const itemBtn = e.target.closest('[data-food-id]');
      if (!itemBtn) return;
      const food = NS.FOOD_DB.find((f) => f.id === itemBtn.dataset.foodId);
      if (!food) return;
      openDraft({
        name: food.name,
        kcal: food.kcal,
        p: food.p,
        f: food.f,
        c: food.c,
        fiber: food.fiber || 0,
        items: [{ name: `${food.name} (${food.unit})`, kcal: food.kcal, p: food.p, f: food.f, c: food.c, fiber: food.fiber || 0 }],
        comment: `${food.category}の標準値（${food.unit}）をセットしました。食べた量に合わせて調整できます。`,
        mode: 'local-db'
      });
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
      const mult = parseFloat(btn.dataset.mult) || 1;
      document.querySelectorAll('.portion-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');

      $('draftKcal').value = Math.round(state.draftBase.kcal * mult);
      $('draftP').value = Math.round(state.draftBase.p * mult * 10) / 10;
      $('draftF').value = Math.round(state.draftBase.f * mult * 10) / 10;
      $('draftC').value = Math.round(state.draftBase.c * mult * 10) / 10;
      $('draftFiber').value = Math.round(state.draftBase.fiber * mult * 10) / 10;
    });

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

    // サンプルデータ読込
    $('btnLoadSample').addEventListener('click', () => {
      NS.Storage.seedSampleData(state.selectedDate);
      state.customAiRec = null;
      renderAll();
      showToast('今日のサンプル食事データと過去履歴を読み込みました！', 'success');
    });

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

    // AIカスタムおすすめ提案
    async function triggerCustomRec() {
      const pref = $('recPreferenceInput').value.trim();
      const btn = $('btnAskAiRec');
      const profile = NS.Storage.getProfile();
      const settings = NS.Storage.getSettings();
      const meals = NS.Storage.getMealsByDate(state.selectedDate);
      const summary = NS.Nutrition.summarizeDay(meals, profile.targets);

      btn.disabled = true;
      btn.textContent = '提案中...';
      try {
        const result = await NS.AIService.generateAiRecommendations(summary, meals, pref, settings);
        state.customAiRec = result;
        renderRecommendations(summary, meals);
        showToast(result.mode === 'gemini' ? 'Gemini AIがおすすめを更新しました！' : '条件に合うおすすめを更新しました！', 'success');
      } catch (err) {
        showToast(err.message || 'おすすめ生成に失敗しました', 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<span>✨ 提案</span>';
      }
    }

    $('btnAskAiRec').addEventListener('click', triggerCustomRec);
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
      const nextSlot = NS.Nutrition.getNextMealSlot(meals);
      NS.Storage.addMeal({
        date: state.selectedDate,
        mealType: nextSlot,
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
      showToast(`「${item.name}」を記録しました！`, 'success');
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
    // Service Worker 登録（HTTP/HTTPS 環境のみ）
    if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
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
    if (mode && ['photo', 'text', 'barcode', 'manual'].includes(mode)) {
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
    bindEvents();
    setupPwa();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window.NutriSnap);
