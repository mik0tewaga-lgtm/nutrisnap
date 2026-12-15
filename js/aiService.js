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

  async function callGemini(apiKey, model, parts) {
    const targetModel = model || 'gemini-2.5-flash';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!response.ok) {
      let errMsg = `HTTP ${response.status}`;
      try {
        const errJson = await response.json();
        if (errJson.error && errJson.error.message) {
          errMsg = errJson.error.message;
        }
      } catch (_) {}
      throw new Error(`Gemini API エラー: ${errMsg}`);
    }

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

  /**
   * テキスト入力から数量倍率を解析（例: "2個", "半分", "大盛", "少なめ"）
   */
  function parseMultiplier(segment) {
    if (/半分|ハーフ|0\.5|1\/2/.test(segment)) return 0.5;
    if (/少なめ|小さめ|小盛/.test(segment)) return 0.75;
    if (/大盛|大きめ|たっぷり/.test(segment)) return 1.35;
    const numMatch = segment.match(/(\d+(?:\.\d+)?)\s*(?:個|本|杯|枚|切れ|パック|皿|人前|丁|缶|つ|袋)/);
    if (numMatch) {
      const val = parseFloat(numMatch[1]);
      if (val > 0 && val <= 10) return val;
    }
    return 1;
  }

  /**
   * ローカル食品DBを使った自然文パーサー
   */
  function parseTextLocally(inputText) {
    const raw = (inputText || '').trim();
    if (!raw) return null;

    // 読点・スペース・接続詞で分割
    const segments = raw
      .split(/[、,，。＋+\n\s]|と(?=\D)/)
      .map((s) => s.trim())
      .filter(Boolean);

    const matchedItems = [];
    const usedIds = new Set();

    // 長いキーワードから優先マッチするように準備
    const dbEntries = NS.FOOD_DB.map((food) => {
      const keywords = [food.name.split('（')[0], ...(food.aliases || [])]
        .filter(Boolean)
        .sort((a, b) => b.length - a.length);
      return { food, keywords };
    });

    segments.forEach((seg) => {
      const lowerSeg = seg.toLowerCase();
      let bestMatch = null;
      let bestLen = 0;

      dbEntries.forEach(({ food, keywords }) => {
        keywords.forEach((kw) => {
          const lowerKw = kw.toLowerCase();
          if (lowerSeg.includes(lowerKw) && lowerKw.length > bestLen) {
            bestMatch = food;
            bestLen = lowerKw.length;
          }
        });
      });

      if (bestMatch) {
        const mult = parseMultiplier(seg);
        const label = mult !== 1 ? `${bestMatch.name} ×${mult}` : bestMatch.name;
        matchedItems.push({
          name: label,
          kcal: Math.round(bestMatch.kcal * mult),
          p: Math.round(bestMatch.p * mult * 10) / 10,
          f: Math.round(bestMatch.f * mult * 10) / 10,
          c: Math.round(bestMatch.c * mult * 10) / 10,
          fiber: Math.round((bestMatch.fiber || 0) * mult * 10) / 10
        });
        usedIds.add(bestMatch.id);
      }
    });

    // 分割でヒットしなかった場合、全文に対して部分一致検索
    if (matchedItems.length === 0) {
      const lowerRaw = raw.toLowerCase();
      dbEntries.forEach(({ food, keywords }) => {
        if (usedIds.has(food.id)) return;
        const hit = keywords.find((kw) => lowerRaw.includes(kw.toLowerCase()));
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

    return {
      name: summaryName,
      kcal: Math.round(totals.kcal),
      p: Math.round(totals.p * 10) / 10,
      f: Math.round(totals.f * 10) / 10,
      c: Math.round(totals.c * 10) / 10,
      fiber: Math.round(totals.fiber * 10) / 10,
      items: matchedItems,
      comment: `${matchedItems.length}品目を食品データベースから自動計算しました。量の微調整もできます。`,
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
   * 次に食べるAIカスタム提案
   */
  async function generateAiRecommendations(summary, mealsToday, preferenceText, settings) {
    const apiKey = settings && settings.geminiApiKey && settings.geminiApiKey.trim();

    if (!apiKey) {
      await new Promise((r) => setTimeout(r, 450));
      const pref = (preferenceText || '').trim();
      let tag = 'すべて';
      if (/コンビニ|セブン|ローソン|ファミマ/.test(pref)) tag = 'コンビニ';
      else if (/自炊|家|作|簡単|レシピ/.test(pref)) tag = '自炊';
      else if (/外食|店|定食|ランチ/.test(pref)) tag = '外食';
      else if (/軽|おやつ|間食|夜食|少し/.test(pref)) tag = '軽食';

      const rec = NS.Nutrition.getNextMealRecommendations(summary, {
        tag,
        mealsToday,
        limit: 3
      });

      return {
        mode: 'local',
        advice: pref
          ? `「${pref}」のご希望と残り${Math.max(0, summary.remaining.kcal)}kcal・不足栄養素から厳選しました（Gemini APIキーを設定するとAIによる完全オーダーメイド提案が使えます）。`
          : `残り${Math.max(0, summary.remaining.kcal)}kcalと不足している栄養素から最適な3品を選びました。`,
        items: rec.items
      };
    }

    const eatenSummary =
      mealsToday.length > 0
        ? mealsToday.map((m) => `・${m.name} (${m.kcal}kcal)`).join('\n')
        : 'まだ本日の記録はありません';

    const prompt = `あなたは親しみやすい日本の管理栄養士AIです。ユーザーの今日の食事状況と残り栄養素に合わせて、次に食べるおすすめの食事を3つ提案してください。

【今日の状況】
- 目標: ${summary.targets.kcal}kcal (P:${summary.targets.p}g / F:${summary.targets.f}g / C:${summary.targets.c}g / 食物繊維:${summary.targets.fiber}g)
- 摂取済: ${summary.consumed.kcal}kcal (P:${summary.consumed.p}g / F:${summary.consumed.f}g / C:${summary.consumed.c}g / 食物繊維:${summary.consumed.fiber}g)
- 残り: ${summary.remaining.kcal}kcal (P:${summary.remaining.p}g / F:${summary.remaining.f}g / C:${summary.remaining.c}g / 食物繊維:${summary.remaining.fiber}g)
- 今日食べたもの:
${eatenSummary}
- ユーザーの気分・条件: ${preferenceText || '特になし（手軽で美味しいもの）'}

以下のJSONスキーマのみを返してください:
{
  "advice": "今の栄養状況を踏まえた全体アドバイス（60文字以内）",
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
      "matchReason": "なぜ今これがおすすめか（40文字以内）",
      "tip": "選び方のコツや簡単アレンジ（55文字以内）"
    }
  ]
}`;

    const res = await callGemini(apiKey, settings.geminiModel, [{ text: prompt }]);
    const items = Array.isArray(res.items)
      ? res.items.slice(0, 4).map((it, i) => ({
          id: 'ai_rec_' + Date.now() + '_' + i,
          name: String(it.name || 'おすすめメニュー'),
          tag: String(it.tag || 'AI提案'),
          icon: String(it.icon || '✨'),
          kcal: Math.round(Number(it.kcal) || 0),
          p: Math.round((Number(it.p) || 0) * 10) / 10,
          f: Math.round((Number(it.f) || 0) * 10) / 10,
          c: Math.round((Number(it.c) || 0) * 10) / 10,
          fiber: Math.round((Number(it.fiber) || 0) * 10) / 10,
          matchReason: String(it.matchReason || '残りカロリーとPFCバランスに最適です'),
          tip: String(it.tip || ''),
          fitsBudget: summary.remaining.kcal <= 0 ? (Number(it.kcal) || 0) <= 180 : (Number(it.kcal) || 0) <= summary.remaining.kcal
        }))
      : [];

    return {
      mode: 'gemini',
      advice: String(res.advice || '現在の栄養バランスに合わせてAIが提案しました！'),
      items
    };
  }

  /**
   * Gemini AI で市販商品・コンビニ商品・外食メニューの栄養成分を検索
   */
  async function searchCommercialProducts(query, settings) {
    const apiKey = settings && settings.geminiApiKey && settings.geminiApiKey.trim();
    if (!apiKey) return [];

    const prompt = `あなたは日本の食品・コンビニ・メーカー市販品（ヤマザキパン、セブン-イレブン、ファミリーマート、ローソン、食品メーカー、外食チェーン等）に詳しい管理栄養士AIです。
ユーザーが検索したキーワード: 「${query}」

このキーワードに該当する日本の市販商品・コンビニ商品・外食メニューの候補を最大4件挙げ、1個/1食あたりの標準的な栄養成分を以下のJSONスキーマのみで返してください:
{
  "products": [
    {
      "name": "メーカー/店名＋正確な商品名（日本語）",
      "brand": "メーカー名またはコンビニ名",
      "unit": "1個 / 1袋 / 1食 など",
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
      unit: String(it.unit || '1個'),
      basisNote: `✨ Gemini AI 市販品検索（${it.unit || '1個'}あたり目安）`,
      source: 'gemini-product'
    }));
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
    parseTextLocally,
    analyzeMealText,
    analyzeMealImage,
    generateAiRecommendations,
    searchCommercialProducts,
    testConnection
  };
})(window.NutriSnap);
