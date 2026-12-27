/**
 * NutriSnap AI解析サービス (Gemini API連携 + ローカルスマート解析・デモモード)
 */
window.NutriSnap = window.NutriSnap || {};

(function (NS) {
  function extractJson(text) {
    if (!text) throw new Error('AIからの応答が空でした');
    const cleaned = text.replace(/```json\s*/gi, '').replace(/```/g, '').trim();
    try {
      return JSON.parse(cleaned);
    } catch (e) {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start !== -1 && end > start) {
        return JSON.parse(cleaned.slice(start, end + 1));
      }
      throw new Error('AI応答のJSON解析に失敗しました');
    }
  }

  /**
   * Gemini API キーの種別を自動判別（AQ. Express Mode 90日無料枠 / AIza Google AI Studio 通常無料枠）
   */
  function detectApiKeyType(apiKey) {
    const clean = String(apiKey || '').trim();
    if (!clean) {
      return {
        type: 'empty',
        label: '未設定（デモ＆ローカルDBモード）',
        isTrial90Days: false
      };
    }
    if (clean.startsWith('AQ.')) {
      return {
        type: 'vertex-express',
        label: 'Vertex AI Express Mode（AQ. / 90日無料お試し枠）',
        isTrial90Days: true
      };
    }
    if (clean.startsWith('AIza')) {
      return {
        type: 'ai-studio',
        label: 'Google AI Studio（AIza / 通常無料枠）',
        isTrial90Days: false
      };
    }
    return {
      type: 'unknown',
      label: '形式未確認（通常は AQ. または AIza で始まります）',
      isTrial90Days: false
    };
  }

  async function callGemini(apiKey, model, parts) {
    const cleanKey = String(apiKey || '').trim();
    const targetModel = model || 'gemini-3.5-flash-lite';
    const bodyStr = JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json'
      }
    });

    // APIキーはURLクエリではなくヘッダーで送る（各種ログにURLが残るため）
    const devUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent`;
    const vertexUrl = `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(targetModel)}:generateContent`;

    // AQ. で始まる新形式キー（Vertex AI Express Mode）は aiplatform を優先、AIza キーは generativelanguage を優先し相互フォールバック
    const isAqKey = cleanKey.startsWith('AQ.');
    const endpoints = isAqKey ? [vertexUrl, devUrl] : [devUrl, vertexUrl];

    let lastErrMsg = '接続に失敗しました';
    let lastStatus = 0;
    for (let i = 0; i < endpoints.length; i++) {
      const response = await fetch(endpoints[i], {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cleanKey },
        body: bodyStr
      });

      if (response.ok) {
        const data = await response.json();
        const candidateText =
          data.candidates &&
          data.candidates[0] &&
          data.candidates[0].content &&
          data.candidates[0].content.parts &&
          data.candidates[0].content.parts[0] &&
          data.candidates[0].content.parts[0].text;
        return extractJson(candidateText);
      }

      lastStatus = response.status;
      let errMsg = `HTTP ${response.status}`;
      try {
        const errJson = await response.json();
        if (errJson.error && errJson.error.message) {
          errMsg = errJson.error.message;
        }
      } catch (_) {}
      lastErrMsg = errMsg;

      // 認証・キー形式不一致（400/401/403）の場合のみもう一方のエンドポイントへ自動フォールバック
      const isKeyMismatch = response.status === 400 || response.status === 401 || response.status === 403;
      if (!isKeyMismatch) {
        break;
      }
    }

    const migrationHint =
      isAqKey && (lastStatus === 401 || lastStatus === 403 || lastStatus === 429)
        ? '（※ AQ. の90日無料枠が終了している場合は、AI設定から Google AI Studio の通常無料枠キー「AIza...」へ切り替えてください）'
        : '';
    throw new Error(`Gemini API エラー: ${lastErrMsg}${migrationHint}`);
  }

  /**
   * 比較用の正規化（全角→半角、ひらがな→カタカナ、小文字化）
   */
  function normalizeForMatch(str) {
    if (NS.ProductSearch && NS.ProductSearch.normalizeSearchText) {
      return NS.ProductSearch.normalizeSearchText(str);
    }
    return String(str || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\u3041-\u3096]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60))
      .replace(/[\s・\-‐―ー()（）【】\[\]「」]/g, '');
  }

  /**
   * テキスト入力から数量倍率を解析（例: "2個", "２皿", "×3", "半分", "大盛", "少なめ"）
   */
  function parseMultiplier(segment) {
    const normalized = String(segment || '').normalize('NFKC');
    if (/半分|ハーフ|0\.5|1\/2/.test(normalized)) return 0.5;
    if (/少なめ|小さめ|小盛/.test(normalized)) return 0.75;
    if (/大盛|大きめ|たっぷり/.test(normalized)) return 1.35;

    const timesMatch = normalized.match(/[×xX*]\s*(\d+(?:\.\d+)?)/);
    if (timesMatch) {
      const val = parseFloat(timesMatch[1]);
      if (val > 0 && val <= 20) return val;
    }

    const numMatch = normalized.match(
      /(\d+(?:\.\d+)?)\s*(?:個|粒|本|杯|枚|切れ|パック|皿|貫|人前|丁|缶|つ|袋|玉|尾|カップ|膳|合)/
    );
    if (numMatch) {
      const val = parseFloat(numMatch[1]);
      if (val > 0 && val <= 20) return val;
    }
    return 1;
  }

  /**
   * 1セグメントから最も多く一致するDB食品を探す（重複しない複数キーワード一致を加点）
   */
  function findBestFoodMatch(segment, dbEntries) {
    const normSeg = normalizeForMatch(segment);
    if (!normSeg) return null;

    let bestMatch = null;
    let bestScore = 0;
    let bestCovered = 0;

    dbEntries.forEach(({ food, normKeywords }) => {
      const used = new Array(normSeg.length).fill(false);
      let covered = 0;
      let exact = false;

      for (let i = 0; i < normKeywords.length; i++) {
        const nkw = normKeywords[i];
        if (!nkw || nkw.length < 2) continue;
        if (normSeg === nkw) {
          covered = nkw.length;
          exact = true;
          break;
        }
        const idx = normSeg.indexOf(nkw);
        if (idx === -1) continue;
        let overlaps = false;
        for (let j = idx; j < idx + nkw.length; j++) {
          if (used[j]) {
            overlaps = true;
            break;
          }
        }
        if (!overlaps) {
          for (let j = idx; j < idx + nkw.length; j++) used[j] = true;
          covered += nkw.length;
        }
      }

      if (covered > 0) {
        const score = covered * 10 + (exact ? 5 : 0);
        if (score > bestScore) {
          bestMatch = food;
          bestScore = score;
          bestCovered = covered;
        }
      }
    });

    return bestMatch ? { food: bestMatch, score: bestScore, covered: bestCovered } : null;
  }

  /**
   * 「〜と〜」「〜に〜」を食品名が壊れない場合のみ安全に分割
   * （「とんこつ」「トマト」「ポテト」「とろサーモン」「おにぎり」「にんにく」「うに」等を保護）
   */
  function smartSplitTo(segment, dbEntries) {
    if (!segment.includes('と') && !segment.includes('に')) return [segment];

    // そのままの形で長い食品名に完全・強一致するなら分割しない
    const wholeHit = findBestFoodMatch(segment, dbEntries);
    const normWhole = normalizeForMatch(segment);
    if (wholeHit && wholeHit.score >= normWhole.length * 10) {
      return [segment];
    }

    // 助詞「と」「に」の位置で左右に分け、両方とも食品に強くマッチする場合のみ分割
    for (let idx = 1; idx < segment.length - 1; idx++) {
      const ch = segment[idx];
      if (ch !== 'と' && ch !== 'に') continue;
      const left = segment.slice(0, idx).trim();
      const right = segment.slice(idx + 1).trim();
      if (!left || !right) continue;
      const leftHit = findBestFoodMatch(left, dbEntries);
      const rightHit = findBestFoodMatch(right, dbEntries);
      if (!leftHit || !rightHit) continue;
      if (ch === 'に') {
        const normLeft = normalizeForMatch(left);
        const normRight = normalizeForMatch(right);
        // 「に」は単語内に多いため、左右とも最低2文字以上＆強一致（キーワードがセグメントの半分以上を覆う）に限定
        if (normLeft.length < 2 || normRight.length < 2) continue;
        if (leftHit.score < normLeft.length * 5 || rightHit.score < normRight.length * 5) continue;
      }
      return [...smartSplitTo(left, dbEntries), ...smartSplitTo(right, dbEntries)];
    }

    return [segment];
  }

  let cachedDbEntries = null;
  let cachedDbRef = null;
  let cachedDbLen = -1;

  function getCachedDbEntries() {
    if (cachedDbEntries && cachedDbRef === NS.FOOD_DB && cachedDbLen === NS.FOOD_DB.length) {
      return cachedDbEntries;
    }
    cachedDbRef = NS.FOOD_DB;
    cachedDbLen = NS.FOOD_DB.length;
    // 長いキーワードから優先マッチするように一度だけ正規化＆ソートしてキャッシュ
    cachedDbEntries = NS.FOOD_DB.map((food) => {
      const rawKeywords = [food.name.split('（')[0], food.name, ...(food.aliases || [])].filter(Boolean);
      const normKeywords = Array.from(new Set(rawKeywords.map((kw) => normalizeForMatch(kw)).filter(Boolean))).sort(
        (a, b) => b.length - a.length
      );
      return { food, normKeywords };
    });
    return cachedDbEntries;
  }

  /**
   * ローカル食品DBを使った自然文パーサー
   */
  function parseTextLocally(inputText) {
    const raw = (inputText || '').trim();
    if (!raw) return null;

    const dbEntries = getCachedDbEntries();

    // 句読点・改行・＋・／でまず分割し、スペース区切りは単一商品名として強一致するなら保持する
    const qtyOnlyRe = /^(?:(?:\d+(?:\.\d+)?)\s*(?:個|粒|本|杯|枚|切れ|パック|皿|貫|人前|丁|缶|つ|袋|玉|尾|カップ|膳|合)|[×xX*]\s*\d+(?:\.\d+)?|半分|ハーフ|少なめ|大盛)$/;
    const qtyStripRe = /(?:\d+(?:\.\d+)?)\s*(?:個|粒|本|杯|枚|切れ|パック|皿|貫|人前|丁|缶|つ|袋|玉|尾|カップ|膳|合|ml|g)|[×xX*]\s*\d+(?:\.\d+)?|半分|ハーフ|少なめ|大盛/gi;
    const clauses = raw
      .normalize('NFKC')
      .split(/[、,，。＋+\n／/]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const roughParts = [];
    clauses.forEach((clause) => {
      const wsParts = clause.split(/\s+/).filter(Boolean);
      if (wsParts.length >= 2) {
        const cleaned = normalizeForMatch(clause.replace(qtyStripRe, ''));
        const wholeHit = cleaned.length >= 4 ? findBestFoodMatch(cleaned, dbEntries) : null;
        if (wholeHit && wholeHit.covered >= Math.ceil(cleaned.length * 0.75)) {
          roughParts.push(clause);
          return;
        }
      }
      wsParts.forEach((p) => roughParts.push(p));
    });

    const mergedParts = [];
    roughParts.forEach((part) => {
      if (mergedParts.length > 0 && qtyOnlyRe.test(part)) {
        mergedParts[mergedParts.length - 1] += ' ' + part;
      } else {
        mergedParts.push(part);
      }
    });

    // 安全な「と」「に」分割を適用
    const segments = [];
    mergedParts.forEach((part) => {
      smartSplitTo(part, dbEntries).forEach((s) => segments.push(s));
    });

    const matchedItems = [];
    const unmatchedParts = [];

    segments.forEach((seg) => {
      const hit = findBestFoodMatch(seg, dbEntries);
      if (hit && hit.food) {
        const food = hit.food;
        const mult = parseMultiplier(seg);
        const label = mult !== 1 ? `${food.name} ×${mult}` : food.name;
        matchedItems.push({
          name: label,
          kcal: Math.round(food.kcal * mult),
          p: Math.round(food.p * mult * 10) / 10,
          f: Math.round(food.f * mult * 10) / 10,
          c: Math.round(food.c * mult * 10) / 10,
          fiber: Math.round((food.fiber || 0) * mult * 10) / 10
        });
      } else {
        unmatchedParts.push(seg);
      }
    });

    // 分割でヒットしなかった場合、全文に対して部分一致検索
    if (matchedItems.length === 0) {
      const usedIds = new Set();
      const normRaw = normalizeForMatch(raw);
      dbEntries.forEach(({ food, normKeywords }) => {
        if (usedIds.has(food.id)) return;
        const hit = normKeywords.find((nkw) => nkw.length >= 2 && normRaw.includes(nkw));
        if (hit) {
          matchedItems.push({
            name: food.name,
            kcal: food.kcal,
            p: food.p,
            f: food.f,
            c: food.c,
            fiber: food.fiber || 0
          });
          usedIds.add(food.id);
        }
      });
    }

    if (matchedItems.length === 0) {
      // 未登録の料理でも妥当な初期推定値を返し、ユーザーが微調整できるようにする
      return {
        name: raw,
        kcal: 380,
        p: 16.0,
        f: 12.0,
        c: 48.0,
        fiber: 3.0,
        items: [{ name: raw, kcal: 380, p: 16.0, f: 12.0, c: 48.0, fiber: 3.0 }],
        comment: 'データベースに完全一致する項目がなかったため標準的な1食目安を入力しました。下の数値は自由に修正できます。',
        mode: 'local-estimate'
      };
    }

    const totals = matchedItems.reduce(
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
      matchedItems.length === 1
        ? matchedItems[0].name
        : matchedItems.map((i) => i.name.split('（')[0]).join('＋');

    const unmatchedNote =
      unmatchedParts.length > 0 && matchedItems.length > 0
        ? `（※「${unmatchedParts.join('」「')}」は未一致のため除外）`
        : '';

    return {
      name: summaryName,
      kcal: Math.round(totals.kcal),
      p: Math.round(totals.p * 10) / 10,
      f: Math.round(totals.f * 10) / 10,
      c: Math.round(totals.c * 10) / 10,
      fiber: Math.round(totals.fiber * 10) / 10,
      items: matchedItems,
      comment: `${matchedItems.length}品目を食品データベースから合計計算しました。量の微調整もできます。${unmatchedNote}`,
      mode: 'local-db'
    };
  }

  /**
   * 食事テキスト解析（Gemini API or ローカルDB）
   */
  async function analyzeMealText(inputText, settings) {
    const apiKey = settings && settings.geminiApiKey && settings.geminiApiKey.trim();
    if (!apiKey) {
      // ローカル計算でも少しだけ解析感を出して自然に遷移
      await new Promise((r) => setTimeout(r, 260));
      return parseTextLocally(inputText);
    }

    const prompt = `あなたは日本の管理栄養士AIです。ユーザーが食べた食事の説明から、カロリーと栄養素を正確に推定してください。
入力: 「${inputText}」

以下のJSONスキーマのみを返してください（説明文やマークダウン不要）:
{
  "name": "わかりやすい食事タイトル（日本語）",
  "kcal": 合計カロリー(整数),
  "p": 合計たんぱく質g(小数1桁),
  "f": 合計脂質g(小数1桁),
  "c": 合計炭水化物g(小数1桁),
  "fiber": 合計食物繊維g(小数1桁),
  "items": [
    { "name": "品目名と推定量", "kcal": 整数, "p": 数値, "f": 数値, "c": 数値, "fiber": 数値 }
  ],
  "comment": "栄養バランスについての短いポジティブな一言コメント（50文字以内）"
}`;

    const result = await callGemini(apiKey, settings.geminiModel, [{ text: prompt }]);
    return normalizeMealResult(result, 'gemini');
  }

  /**
   * 食事写真解析（Gemini API or デモ解析）
   */
  async function analyzeMealImage(base64DataUrl, hintText, fileName, settings) {
    const apiKey = settings && settings.geminiApiKey && settings.geminiApiKey.trim();

    if (!apiKey) {
      // デモモード: リアルな解析待ち演出 + ヒント/ファイル名があればそれを優先推定
      await new Promise((r) => setTimeout(r, 950));
      const clue = `${hintText || ''} ${fileName || ''}`.trim();
      if (clue) {
        const localGuess = parseTextLocally(clue);
        if (localGuess && localGuess.mode === 'local-db') {
          return {
            ...localGuess,
            comment: '【デモ解析】メモ/ファイル名をもとに栄養素を推定しました。右上の設定からGemini APIキーを登録すると写真を直接AI解析できます。',
            mode: 'demo-photo'
          };
        }
      }
      // 時間帯に応じた自然なサンプルを返す
      const slot = NS.Nutrition.guessMealType();
      const matchedSample =
        NS.DEMO_PHOTO_SAMPLES.find((s) => s.result.mealType === slot) ||
        NS.DEMO_PHOTO_SAMPLES[0];
      return {
        ...JSON.parse(JSON.stringify(matchedSample.result)),
        comment: '【デモ解析モード】サンプル結果を表示しています。下の項目を修正できるほか、右上の「AI設定」でGemini APIキーを入れると実際の写真を高精度解析できます。',
        mode: 'demo-photo'
      };
    }

    const match = base64DataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) throw new Error('画像データの形式が正しくありません');
    const mimeType = match[1];
    const base64Data = match[2];

    const prompt = `あなたは日本の管理栄養士AIです。この食事の写真を詳しく観察し、写っている料理・食材・おおよその分量を推定してカロリーと栄養素を計算してください。
${hintText ? `ユーザーからの補足メモ: 「${hintText}」` : ''}

以下のJSONスキーマのみを返してください:
{
  "name": "料理のわかりやすい名前（日本語）",
  "kcal": 合計カロリー(整数),
  "p": 合計たんぱく質g(小数1桁),
  "f": 合計脂質g(小数1桁),
  "c": 合計炭水化物g(小数1桁),
  "fiber": 合計食物繊維g(小数1桁),
  "items": [
    { "name": "写っている品目と推定量", "kcal": 整数, "p": 数値, "f": 数値, "c": 数値, "fiber": 数値 }
  ],
  "comment": "この食事の栄養面の良い点やワンポイントアドバイス（60文字以内）"
}`;

    const result = await callGemini(apiKey, settings.geminiModel, [
      { text: prompt },
      { inlineData: { mimeType, data: base64Data } }
    ]);
    return normalizeMealResult(result, 'gemini-vision');
  }

  /**
   * 今日の食事・運動を分析して次のおすすめをAI提案（次の1食 / 昼＋夕分割対応）
   */
  async function generateAiRecommendations(summary, mealsToday, preferenceText, settings, exercisesToday, options) {
    const opts = options || {};
    const recMode = opts.recMode === 'split' ? 'split' : 'single';
    const lunchRatio = Math.min(0.7, Math.max(0.3, Number(opts.lunchRatio) || 0.45));
    const apiKey = settings && settings.geminiApiKey && settings.geminiApiKey.trim();
    const localAnalysis =
      NS.Nutrition && NS.Nutrition.analyzeDayAndAdvise
        ? NS.Nutrition.analyzeDayAndAdvise(summary, mealsToday, exercisesToday)
        : null;

    if (!apiKey) {
      await new Promise((r) => setTimeout(r, 380));
      const pref = (preferenceText || '').trim();
      let tag = opts.tag || 'すべて';
      if (/コンビニ|セブン|ローソン|ファミマ/.test(pref)) tag = 'コンビニ';
      else if (/自炊|家|作|簡単|レシピ/.test(pref)) tag = '自炊';
      else if (/外食|店|定食|ランチ/.test(pref)) tag = '外食';
      else if (/軽|おやつ|間食|夜食|少し/.test(pref)) tag = '軽食';

      if (recMode === 'split' && NS.Nutrition.getSplitMealRecommendations) {
        const splitRec = NS.Nutrition.getSplitMealRecommendations(summary, {
          tag,
          mealsToday,
          lunchRatio,
          limitPerSlot: 2
        });
        return {
          mode: 'local',
          split: true,
          lunchRatio: splitRec.lunchRatio,
          dinnerRatio: splitRec.dinnerRatio,
          lunchBudgetKcal: splitRec.lunchBudgetKcal,
          dinnerBudgetKcal: splitRec.dinnerBudgetKcal,
          lunchItems: splitRec.lunchItems,
          dinnerItems: splitRec.dinnerItems,
          combo: splitRec.combo,
          analysis: localAnalysis ? localAnalysis.diagnosis : '',
          nextEat: localAnalysis ? localAnalysis.nextEat : '',
          caution: localAnalysis ? localAnalysis.caution : '',
          advice: pref
            ? `「${pref}」のご希望と残り${Math.max(0, summary.remaining.kcal)}kcalを昼(約${splitRec.lunchBudgetKcal}kcal)・夕(約${splitRec.dinnerBudgetKcal}kcal)に配分しました。`
            : `残り${Math.max(0, summary.remaining.kcal)}kcalを昼(約${splitRec.lunchBudgetKcal}kcal)と夕(約${splitRec.dinnerBudgetKcal}kcal)に分けて厳選しました。`
        };
      }

      const rec = NS.Nutrition.getNextMealRecommendations(summary, {
        tag,
        mealsToday,
        preference: pref,
        limit: 3
      });

      return {
        mode: 'local',
        split: false,
        analysis: localAnalysis ? localAnalysis.diagnosis : '',
        nextEat: localAnalysis ? localAnalysis.nextEat : '',
        caution: localAnalysis ? localAnalysis.caution : '',
        advice: pref
          ? `「${pref}」のご希望と次の${rec.nextSlotLabel}目安(約${rec.idealKcal}kcal)・不足栄養素から厳選しました（AI設定にGemini APIキーを入れると、食べたメニューごとの詳細分析が使えます）。`
          : `次の${rec.nextSlotLabel}目安(約${rec.idealKcal}kcal)と不足している栄養素から最適な3品を選びました。`,
        items: rec.items
      };
    }

    const eatenSummary =
      mealsToday.length > 0
        ? mealsToday
            .map((m) => `・[${NS.Nutrition.MEAL_TYPE_LABELS[m.mealType] || '食事'} ${m.time || ''}] ${m.name} (${m.kcal}kcal / P:${m.p}g F:${m.f}g C:${m.c}g 繊維:${m.fiber || 0}g)`)
            .join('\n')
        : 'まだ本日の食事記録はありません';

    const exerciseSummary =
      exercisesToday && exercisesToday.length > 0
        ? exercisesToday.map((ex) => `・${ex.name} (${ex.minutes}分 / -${ex.kcal}kcal)`).join('\n')
        : '運動記録なし';

    if (recMode === 'split') {
      const remKcal = summary.remaining.kcal;
      const lunchBudgetKcal = remKcal > 0 ? Math.round(remKcal * lunchRatio) : 160;
      const dinnerBudgetKcal = remKcal > 0 ? Math.max(0, remKcal - lunchBudgetKcal) : 160;
      const splitPrompt = `あなたは親しみやすい日本の管理栄養士AIです。ユーザーが今日食べたメニューと運動記録を分析し、残りのカロリー枠を「昼食（目安 約${lunchBudgetKcal}kcal）」と「夕食（目安 約${dinnerBudgetKcal}kcal）」の2食に分割して、それぞれの最適メニューを2品ずつ（計4品）提案してください。

【今日の状況】
- 1日の目標: ${summary.targets.kcal}kcal (P:${summary.targets.p}g / F:${summary.targets.f}g / C:${summary.targets.c}g / 食物繊維:${summary.targets.fiber}g)
- 食事摂取計: ${summary.consumed.kcal}kcal (P:${summary.consumed.p}g / F:${summary.consumed.f}g / C:${summary.consumed.c}g / 食物繊維:${summary.consumed.fiber}g)
- 運動消費計: ${summary.burned ? summary.burned.kcal : 0}kcal
- 実質残り枠: ${remKcal}kcal (P残り:${summary.remaining.p}g / F残り:${summary.remaining.f}g / C残り:${summary.remaining.c}g / 繊維残り:${summary.remaining.fiber}g)
- 昼食の配分目安: 約${lunchBudgetKcal}kcal (${Math.round(lunchRatio * 100)}%)
- 夕食の配分目安: 約${dinnerBudgetKcal}kcal (${Math.round((1 - lunchRatio) * 100)}%)
- 今日食べたもの:
${eatenSummary}
- 今日の運動:
${exerciseSummary}
- ユーザーの気分・リクエスト: ${preferenceText || '特になし（昼と夕の合計で1日のバランスが綺麗に整う提案）'}

以下のJSONスキーマのみを返してください（マークダウンや余計な説明不要）:
{
  "analysis": "今日食べた内容や栄養傾向を踏まえた分析コメント（70〜110文字）",
  "nextEat": "昼食と夕食にどう振り分けて食べると良いかの具体的アドバイス（60〜100文字）",
  "caution": "控えめにすると良いもの・食べ方のコツ（50文字以内、不要なら空文字）",
  "advice": "昼＋夕プランのひと言まとめ（55文字以内）",
  "lunchItems": [
    {
      "name": "昼食向けメニュー名（日本語）",
      "tag": "コンビニ" または "自炊" または "外食" または "軽食",
      "icon": "料理に合う絵文字1文字",
      "kcal": 整数,
      "p": 小数1桁,
      "f": 小数1桁,
      "c": 小数1桁,
      "fiber": 小数1桁,
      "matchReason": "昼食枠に対しておすすめな理由（45文字以内）",
      "tip": "選び方のコツ（55文字以内）"
    }
  ],
  "dinnerItems": [
    {
      "name": "夕食向けメニュー名（日本語）",
      "tag": "コンビニ" または "自炊" または "外食" または "軽食",
      "icon": "料理に合う絵文字1文字",
      "kcal": 整数,
      "p": 小数1桁,
      "f": 小数1桁,
      "c": 小数1桁,
      "fiber": 小数1桁,
      "matchReason": "夕食枠に対しておすすめな理由（45文字以内）",
      "tip": "選び方のコツ（55文字以内）"
    }
  ]
}`;

      const res = await callGemini(apiKey, settings.geminiModel, [{ text: splitPrompt }]);
      const mapItems = (arr, slot, budget) =>
        Array.isArray(arr)
          ? arr.slice(0, 2).map((it, i) => ({
              id: 'ai_split_' + slot + '_' + Date.now() + '_' + i,
              mealSlot: slot,
              name: String(it.name || 'おすすめメニュー'),
              tag: String(it.tag || 'AI提案'),
              icon: String(it.icon || '✨'),
              kcal: Math.round(Number(it.kcal) || 0),
              p: Math.round((Number(it.p) || 0) * 10) / 10,
              f: Math.round((Number(it.f) || 0) * 10) / 10,
              c: Math.round((Number(it.c) || 0) * 10) / 10,
              fiber: Math.round((Number(it.fiber) || 0) * 10) / 10,
              matchReason: String(it.matchReason || `${slot === 'lunch' ? '昼食' : '夕食'}目安にぴったりです`),
              tip: String(it.tip || ''),
              fitsBudget: remKcal <= 0 ? (Number(it.kcal) || 0) <= 180 : (Number(it.kcal) || 0) <= Math.max(budget + 80, Math.round(budget * 1.15))
            }))
          : [];

      const lunchItems = mapItems(res.lunchItems, 'lunch', lunchBudgetKcal);
      const dinnerItems = mapItems(res.dinnerItems, 'dinner', dinnerBudgetKcal);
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
        mode: 'gemini',
        split: true,
        lunchRatio,
        dinnerRatio: Math.round((1 - lunchRatio) * 100) / 100,
        lunchBudgetKcal,
        dinnerBudgetKcal,
        lunchItems,
        dinnerItems,
        combo,
        analysis: String(res.analysis || (localAnalysis ? localAnalysis.diagnosis : '')),
        nextEat: String(res.nextEat || (localAnalysis ? localAnalysis.nextEat : '')),
        caution: String(res.caution || ''),
        advice: String(res.advice || `残り枠を昼(約${lunchBudgetKcal}kcal)＋夕(約${dinnerBudgetKcal}kcal)に配分しました！`)
      };
    }

    const singleGuide = NS.Nutrition.getNextMealRecommendations(summary, { mealsToday, limit: 1 });
    const prompt = `あなたは親しみやすい日本の管理栄養士AIです。ユーザーが今日食べたメニューと運動記録を具体的に分析し、次に食べるべき「${singleGuide.nextSlotLabel}」のアドバイスとおすすめメニュー3品を提案してください。

【今日の状況】
- 1日の目標: ${summary.targets.kcal}kcal (P:${summary.targets.p}g / F:${summary.targets.f}g / C:${summary.targets.c}g / 食物繊維:${summary.targets.fiber}g)
- 食事摂取計: ${summary.consumed.kcal}kcal (P:${summary.consumed.p}g / F:${summary.consumed.f}g / C:${summary.consumed.c}g / 食物繊維:${summary.consumed.fiber}g)
- 運動消費計: ${summary.burned ? summary.burned.kcal : 0}kcal
- 1日の実質残り枠: ${summary.remaining.kcal}kcal (P残り:${summary.remaining.p}g / F残り:${summary.remaining.f}g / C残り:${summary.remaining.c}g / 繊維残り:${summary.remaining.fiber}g)
- 次の食事区分と1食目安: ${singleGuide.nextSlotLabel}（目安 約${singleGuide.idealKcal}kcal・${singleGuide.budgetNote}）
- 今日食べたもの:
${eatenSummary}
- 今日の運動:
${exerciseSummary}
- ユーザーの気分・リクエスト: ${preferenceText || '特になし（今日食べた内容を踏まえて最適な提案）'}

※ 1日の残り枠が大きくても、次の「${singleGuide.nextSlotLabel}」1食で食べすぎず、目安（約${singleGuide.idealKcal}kcal前後）に収まる現実的なメニューを提案してください。

以下のJSONスキーマのみを返してください（マークダウンや余計な説明不要）:
{
  "analysis": "今日食べた具体的なメニュー名や栄養傾向（脂質・糖質・塩分・不足栄養素など）を踏まえた分析コメント（70〜110文字）",
  "nextEat": "次の${singleGuide.nextSlotLabel}で選ぶと良い食材・料理の方向性アドバイス（60〜100文字）",
  "caution": "次の食事で控えめにすると良いもの・食べ方のコツ（50文字以内、不要なら空文字）",
  "advice": "全体のひと言まとめ（50文字以内）",
  "items": [
    {
      "name": "具体的なメニュー名（日本語）",
      "tag": "コンビニ" または "自炊" または "外食" または "軽食",
      "icon": "料理に合う絵文字1文字",
      "kcal": 整数,
      "p": 小数1桁,
      "f": 小数1桁,
      "c": 小数1桁,
      "fiber": 小数1桁,
      "matchReason": "今日食べた内容と${singleGuide.nextSlotLabel}目安に対してなぜおすすめか（45文字以内）",
      "tip": "選び方のコツや簡単アレンジ（55文字以内）"
    }
  ]
}`;

    const res = await callGemini(apiKey, settings.geminiModel, [{ text: prompt }]);
    const fitTol = Math.max(120, Math.round(singleGuide.idealKcal * 0.32));
    const items = Array.isArray(res.items)
      ? res.items.slice(0, 4).map((it, i) => ({
          id: 'ai_rec_' + Date.now() + '_' + i,
          mealSlot: singleGuide.nextSlot,
          name: String(it.name || 'おすすめメニュー'),
          tag: String(it.tag || 'AI提案'),
          icon: String(it.icon || '✨'),
          kcal: Math.round(Number(it.kcal) || 0),
          p: Math.round((Number(it.p) || 0) * 10) / 10,
          f: Math.round((Number(it.f) || 0) * 10) / 10,
          c: Math.round((Number(it.c) || 0) * 10) / 10,
          fiber: Math.round((Number(it.fiber) || 0) * 10) / 10,
          matchReason: String(it.matchReason || `${singleGuide.nextSlotLabel}の目安とPFCバランスに最適です`),
          tip: String(it.tip || ''),
          fitsBudget:
            summary.remaining.kcal <= 0
              ? (Number(it.kcal) || 0) <= 180
              : (Number(it.kcal) || 0) <= summary.remaining.kcal && Math.abs((Number(it.kcal) || 0) - singleGuide.idealKcal) <= fitTol
        }))
      : [];

    return {
      mode: 'gemini',
      split: false,
      analysis: String(res.analysis || (localAnalysis ? localAnalysis.diagnosis : '')),
      nextEat: String(res.nextEat || (localAnalysis ? localAnalysis.nextEat : '')),
      caution: String(res.caution || ''),
      advice: String(res.advice || '今日の食事内容を分析してAIが次のおすすめを提案しました！'),
      items
    };
  }

  /**
   * Gemini AI で一般的な料理・基本食材・市販商品・外食メニューの栄養成分を検索
   */
  async function searchCommercialProducts(query, settings) {
    const apiKey = settings && settings.geminiApiKey && settings.geminiApiKey.trim();
    if (!apiKey) return [];

    const prompt = `あなたは日本の食材・家庭料理・外食・コンビニ・市販食品に詳しい管理栄養士AIです。
ユーザーが検索したキーワード: 「${query}」

このキーワードに該当する一般的な食材（100g/1個など）・料理（1人前）・市販商品・外食メニューの候補を最大4件挙げ、標準的な栄養成分を以下のJSONスキーマのみで返してください:
{
  "products": [
    {
      "name": "わかりやすい食品・料理・商品名（日本語）",
      "brand": "一般食材 / 家庭料理 / メーカー名 / 店名 など",
      "unit": "100g / 1本 / 1人前 / 1個 など",
      "kcal": 整数,
      "p": 小数1桁,
      "f": 小数1桁,
      "c": 小数1桁,
      "fiber": 小数1桁
    }
  ]
}`;

    const res = await callGemini(apiKey, settings.geminiModel, [{ text: prompt }]);
    if (!res || !Array.isArray(res.products)) return [];
    return res.products.slice(0, 5).map((it) => ({
      code: '',
      name: String(it.name || query),
      brand: String(it.brand || 'AI検索'),
      image: null,
      hasNutrition: true,
      kcal: Math.round(Number(it.kcal) || 0),
      p: Math.round((Number(it.p) || 0) * 10) / 10,
      f: Math.round((Number(it.f) || 0) * 10) / 10,
      c: Math.round((Number(it.c) || 0) * 10) / 10,
      fiber: Math.round((Number(it.fiber) || 0) * 10) / 10,
      unit: String(it.unit || '1食'),
      basisNote: `✨ Gemini AI 食品・食材検索（${it.unit || '1食'}あたり目安）`,
      source: 'gemini-product'
    }));
  }

  /**
   * Huaweiヘルスケア / Google Fit 等のスクリーンショットから運動・歩数・消費kcalを解析
   */
  async function analyzeExerciseScreenshot(base64DataUrl, profile, settings) {
    const apiKey = settings && settings.geminiApiKey && settings.geminiApiKey.trim();
    if (!apiKey) {
      return {
        mode: 'demo',
        needsManualInput: true,
        name: 'Huaweiヘルスケア / Google Fit 活動記録',
        steps: 0,
        kcal: 0,
        minutes: 30,
        memo: '画面スクショを見ながら下の消費カロリー・時間を入力できます（右上のAI設定に無料のGemini APIキーを入れると自動読み取りに対応します）'
      };
    }

    const match = base64DataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) throw new Error('画像データの形式が正しくありません');
    const mimeType = match[1];
    const base64Data = match[2];
    const weight = (profile && profile.weight) || 56;

    const prompt = `あなたはフィットネスデータ読み取りAIです。これは Huawei ヘルスケア、Google Fit、Apple ヘルスケア、またはスマートウォッチアプリのスクリーンショット画像です。
画像に表示されている「歩数」「消費カロリー（活動カロリー / ワークアウト消費kcal）」「運動時間（分）」「運動種目名」「距離」を正確に読み取ってください。
※消費カロリーが画面に表示されていない場合は、読み取った歩数や運動時間・体重(${weight}kg)から妥当な活動消費カロリーを推定してください。

以下のJSONスキーマのみを返してください（説明文不要）:
{
  "sourceApp": "Huaweiヘルスケア" または "Google Fit" または "フィットネスアプリ",
  "name": "わかりやすい記録名（例：Huaweiヘルスケア 歩数 8,450歩 / 屋外ランニング 5.2km）",
  "steps": 歩数(整数、記載なしなら0),
  "kcal": 消費カロリー(整数),
  "minutes": 運動時間・歩行目安(整数・分),
  "memo": "読み取った距離・心拍数・補足情報（40文字以内）"
}`;

    const res = await callGemini(apiKey, settings.geminiModel, [
      { text: prompt },
      { inlineData: { mimeType, data: base64Data } }
    ]);

    return {
      mode: 'gemini',
      needsManualInput: false,
      sourceApp: String(res.sourceApp || 'ヘルスケア'),
      name: String(res.name || 'ヘルスケア活動記録'),
      steps: Math.max(0, Math.round(Number(res.steps) || 0)),
      kcal: Math.max(0, Math.round(Number(res.kcal) || 0)),
      minutes: Math.max(1, Math.round(Number(res.minutes) || 30)),
      memo: String(res.memo || 'スクリーンショットからAI自動読取')
    };
  }

  /**
   * 3食以上記録した日の食事を Gemini AI で詳しく講評（未設定時はローカル評価を返却）
   */
  async function generateDailyEvaluation(summary, mealsToday, exercisesToday, localEval, settings) {
    const apiKey = settings && settings.geminiApiKey && settings.geminiApiKey.trim();
    if (!apiKey) {
      return {
        ...localEval,
        mode: 'local'
      };
    }

    const eatenLines = (mealsToday || [])
      .map(
        (m) =>
          `・[${NS.Nutrition.MEAL_TYPE_LABELS[m.mealType] || '食事'} ${m.time || ''}] ${m.name} (${m.kcal}kcal / P:${m.p}g F:${m.f}g C:${m.c}g 繊維:${m.fiber || 0}g)`
      )
      .join('\n');

    const exLines =
      exercisesToday && exercisesToday.length > 0
        ? exercisesToday.map((ex) => `・${ex.name} (${ex.minutes}分 / -${ex.kcal}kcal)`).join('\n')
        : '運動記録なし';

    const prompt = `あなたは親しみやすく前向きな日本の管理栄養士AIです。ユーザーが今日記録した食事と運動の全体を振り返り、1日の評価（総評）を返してください。

【今日の記録】
- 目標: ${summary.targets.kcal}kcal (P:${summary.targets.p}g / F:${summary.targets.f}g / C:${summary.targets.c}g / 繊維:${summary.targets.fiber}g)
- 摂取計: ${summary.consumed.kcal}kcal (P:${summary.consumed.p}g / F:${summary.consumed.f}g / C:${summary.consumed.c}g / 繊維:${summary.consumed.fiber}g)
- 運動消費計: ${summary.burned ? summary.burned.kcal : 0}kcal / 実質カロリー: ${summary.netKcal}kcal
- 参考スコア: ${localEval.score}点（${localEval.rank}ランク）
- 食べたメニュー:
${eatenLines}
- 運動:
${exLines}

以下のJSONスキーマのみを返してください（マークダウンや余計な説明不要）:
{
  "summaryText": "今日食べた具体的なメニュー名に触れながら、1日の全体を温かく振り返る総評（80〜120文字）",
  "goodPoints": ["良かった点1（45文字以内）", "良かった点2（45文字以内）"],
  "improvePoints": ["明日意識するとさらに良くなる点1（55文字以内）"],
  "tomorrowTip": "明日の食事選びの具体的なワンポイントアドバイス（60文字以内）"
}`;

    const res = await callGemini(apiKey, settings.geminiModel, [{ text: prompt }]);
    return {
      ...localEval,
      mode: 'gemini',
      summaryText: String(res.summaryText || localEval.summaryText),
      goodPoints:
        Array.isArray(res.goodPoints) && res.goodPoints.length > 0
          ? res.goodPoints.slice(0, 3).map((s) => String(s))
          : localEval.goodPoints,
      improvePoints:
        Array.isArray(res.improvePoints) && res.improvePoints.length > 0
          ? res.improvePoints.slice(0, 2).map((s) => String(s))
          : localEval.improvePoints,
      tomorrowTip: String(res.tomorrowTip || localEval.tomorrowTip)
    };
  }

  async function testConnection(apiKey, model) {
    const res = await callGemini(apiKey, model, [
      { text: 'Return JSON: {"ok": true, "message": "接続成功"}' }
    ]);
    return res && res.ok === true;
  }

  function normalizeMealResult(raw, mode) {
    return {
      name: String(raw.name || '食事'),
      kcal: Math.round(Number(raw.kcal) || 0),
      p: Math.round((Number(raw.p) || 0) * 10) / 10,
      f: Math.round((Number(raw.f) || 0) * 10) / 10,
      c: Math.round((Number(raw.c) || 0) * 10) / 10,
      fiber: Math.round((Number(raw.fiber) || 0) * 10) / 10,
      items: Array.isArray(raw.items)
        ? raw.items.map((it) => ({
            name: String(it.name || ''),
            kcal: Math.round(Number(it.kcal) || 0),
            p: Math.round((Number(it.p) || 0) * 10) / 10,
            f: Math.round((Number(it.f) || 0) * 10) / 10,
            c: Math.round((Number(it.c) || 0) * 10) / 10,
            fiber: Math.round((Number(it.fiber) || 0) * 10) / 10
          }))
        : [],
      comment: String(raw.comment || ''),
      mode
    };
  }

  NS.AIService = {
    detectApiKeyType,
    parseTextLocally,
    analyzeMealText,
    analyzeMealImage,
    analyzeExerciseScreenshot,
    generateAiRecommendations,
    generateDailyEvaluation,
    searchCommercialProducts,
    testConnection
  };
})(window.NutriSnap);
