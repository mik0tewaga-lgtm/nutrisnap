/**
 * NutriSnap 市販品オンライン検索 & バーコード(JAN)照会サービス
 * Open Food Facts API (無料・APIキー不要) + マイバーコード辞書 + 代表JAN内蔵キャッシュ
 */
window.NutriSnap = window.NutriSnap || {};

(function (NS) {
  // 日本の超定番商品サンプルJAN（オフラインやテスト用にも即応答）
  const KNOWN_JP_BARCODES = {
    '4902105003374': { name: '日清 カップヌードル（レギュラー）', brand: '日清食品', unit: '1食(78g)', kcal: 351, p: 10.5, f: 14.6, c: 44.5, fiber: 2.0 },
    '4902105003381': { name: '日清 カップヌードル シーフードヌードル', brand: '日清食品', unit: '1食(75g)', kcal: 340, p: 8.9, f: 13.6, c: 45.5, fiber: 1.8 },
    '4902105003398': { name: '日清 カップヌードル カレー', brand: '日清食品', unit: '1食(87g)', kcal: 422, p: 9.7, f: 20.4, c: 50.6, fiber: 2.4 },
    '4902705003996': { name: '明治 ザバス ミルクプロテイン 脂肪0 ココア風味（200ml）', brand: '明治', unit: '1本(200ml)', kcal: 102, p: 15.0, f: 0.0, c: 10.4, fiber: 0.0 },
    '4902705012875': { name: '明治 ザバス ミルクプロテイン 脂肪0 バニラ風味（200ml）', brand: '明治', unit: '1本(200ml)', kcal: 102, p: 15.0, f: 0.0, c: 10.4, fiber: 0.0 },
    '4901001139545': { name: 'ダノン オイコス プレーン砂糖不使用（113g）', brand: 'ダノン', unit: '1個(113g)', kcal: 71, p: 12.0, f: 0.0, c: 5.2, fiber: 0.0 },
    '4903110045014': { name: 'ヤマザキ ランチパック ピーナッツ（2枚入）', brand: '山崎製パン', unit: '1袋(2枚)', kcal: 332, p: 9.0, f: 16.0, c: 38.0, fiber: 1.8 },
    '4903110045007': { name: 'ヤマザキ ランチパック たまご（2枚入）', brand: '山崎製パン', unit: '1袋(2枚)', kcal: 304, p: 9.8, f: 13.4, c: 36.2, fiber: 1.4 },
    '4903110012016': { name: 'ヤマザキ ロイヤルブレッド（6枚切・1枚）', brand: '山崎製パン', unit: '1枚', kcal: 163, p: 5.5, f: 2.8, c: 28.9, fiber: 1.3 },
    '4901330573492': { name: 'カルビー じゃがりこ サラダ（57g）', brand: 'カルビー', unit: '1カップ', kcal: 284, p: 4.1, f: 13.7, c: 36.0, fiber: 2.5 },
    '4902102072618': { name: 'コカ・コーラ 綾鷹（525ml）', brand: 'コカ・コーラ', unit: '1本', kcal: 0, p: 0.0, f: 0.0, c: 0.0, fiber: 0.0 },
    '4901085614723': { name: '伊藤園 お〜いお茶 緑茶（600ml）', brand: '伊藤園', unit: '1本', kcal: 0, p: 0.0, f: 0.0, c: 0.0, fiber: 0.0 },
    '4901001000357': { name: '味の素 冷凍ギョーザ（12個・1袋）', brand: '味の素冷凍食品', unit: '12個(1袋)', kcal: 420, p: 18.0, f: 16.8, c: 48.0, fiber: 3.0 },
    '4902130347702': { name: 'ニチレイ 本格炒め炒飯（1/2袋 225g）', brand: 'ニチレイフーズ', unit: '1/2袋(225g)', kcal: 475, p: 11.7, f: 16.4, c: 69.8, fiber: 1.8 },
    '4901001269921': { name: '味の素 ザ★チャーハン（1/2袋 300g）', brand: '味の素冷凍食品', unit: '1/2袋(300g)', kcal: 536, p: 12.0, f: 16.0, c: 86.0, fiber: 2.1 },
    '4903032241566': { name: '有楽製菓 ブラックサンダー（1本 21g）', brand: '有楽製菓', unit: '1本', kcal: 111, p: 1.3, f: 6.0, c: 13.0, fiber: 0.4 },
    '4902777015521': { name: '明治 ミルクチョコレート（1枚 50g）', brand: '明治', unit: '1枚(50g)', kcal: 283, p: 3.9, f: 17.5, c: 27.6, fiber: 1.6 },
    '4901330502881': { name: 'カルビー ポテトチップス うすしお味（1袋 60g）', brand: 'カルビー', unit: '1袋(60g)', kcal: 336, p: 2.8, f: 21.6, c: 32.6, fiber: 2.4 },
    '4902888342417': { name: '森永製菓 チョコモナカジャンボ（1個）', brand: '森永製菓', unit: '1個(150ml)', kcal: 312, p: 3.4, f: 17.7, c: 34.7, fiber: 0.6 }
  };

  function parseQuantityGrams(str) {
    if (!str) return null;
    const m = String(str).match(/(\d+(?:\.\d+)?)\s*(g|ml|グラム)/i);
    if (!m) return null;
    const val = parseFloat(m[1]);
    return val > 0 && val <= 2000 ? val : null;
  }

  function extractKcal(n, suffix) {
    if (!n) return null;
    const kcalKey = `energy-kcal_${suffix}`;
    if (n[kcalKey] !== undefined && n[kcalKey] !== null && n[kcalKey] !== '') {
      const v = Number(n[kcalKey]);
      if (!Number.isNaN(v)) return v;
    }
    const kjKey = `energy-kj_${suffix}`;
    if (n[kjKey] !== undefined && n[kjKey] !== null && n[kjKey] !== '') {
      const v = Number(n[kjKey]);
      if (!Number.isNaN(v)) return v / 4.184;
    }
    const enKey = `energy_${suffix}`;
    if (n[enKey] !== undefined && n[enKey] !== null && n[enKey] !== '') {
      const v = Number(n[enKey]);
      if (!Number.isNaN(v)) return v > 1200 ? v / 4.184 : v;
    }
    return null;
  }

  /**
   * Open Food Facts の商品オブジェクトを NutriSnap 標準形式へ変換
   */
  function normalizeOffProduct(prod) {
    if (!prod) return null;
    const rawName = (prod.product_name_ja || prod.product_name || prod.generic_name_ja || '').trim();
    if (!rawName) return null;

    const brand = (prod.brands || '').split(',')[0].trim();
    const displayName = brand && !rawName.includes(brand) ? `${brand} ${rawName}` : rawName;
    const n = prod.nutriments || {};

    let kcal = null;
    let p = 0;
    let f = 0;
    let c = 0;
    let fiber = 0;
    let unit = '1食あたり';
    let basisNote = '';

    const servingKcal = extractKcal(n, 'serving');
    const per100Kcal = extractKcal(n, '100g');

    if (servingKcal !== null) {
      kcal = servingKcal;
      p = Number(n.proteins_serving) || 0;
      f = Number(n.fat_serving) || 0;
      c = Number(n.carbohydrates_serving) || 0;
      fiber = Number(n.fiber_serving) || 0;
      unit = prod.serving_size ? `1食(${prod.serving_size})` : '1食あたり';
      basisNote = `${unit}の栄養成分`;
    } else if (per100Kcal !== null) {
      const servingGrams = Number(prod.serving_quantity) || parseQuantityGrams(prod.serving_size) || parseQuantityGrams(prod.quantity);
      if (servingGrams && servingGrams >= 15 && servingGrams <= 800) {
        const ratio = servingGrams / 100;
        kcal = per100Kcal * ratio;
        p = (Number(n.proteins_100g) || 0) * ratio;
        f = (Number(n.fat_100g) || 0) * ratio;
        c = (Number(n.carbohydrates_100g) || 0) * ratio;
        fiber = (Number(n.fiber_100g) || 0) * ratio;
        unit = `約${Math.round(servingGrams)}g`;
        basisNote = `100g表記から内容量(${unit})に換算`;
      } else {
        kcal = per100Kcal;
        p = Number(n.proteins_100g) || 0;
        f = Number(n.fat_100g) || 0;
        c = Number(n.carbohydrates_100g) || 0;
        fiber = Number(n.fiber_100g) || 0;
        unit = '100gあたり';
        basisNote = '100gあたりの数値です（下の倍率ボタンで食べた量に調整できます）';
      }
    } else {
      // 栄養データがない商品はスキップ対象（バーコード直接照会時は名前だけ返す）
      return {
        code: prod.code || '',
        name: displayName,
        brand,
        image: prod.image_front_small_url || prod.image_url || null,
        hasNutrition: false,
        kcal: 0, p: 0, f: 0, c: 0, fiber: 0,
        unit: prod.quantity || '1個',
        basisNote: '商品名は見つかりましたが栄養成分が未登録でした。パッケージ裏面の数値を入力すると次回から自動記憶されます。',
        source: 'openfoodfacts'
      };
    }

    return {
      code: prod.code || '',
      name: displayName,
      brand,
      image: prod.image_front_small_url || prod.image_url || null,
      hasNutrition: true,
      kcal: Math.round(kcal),
      p: Math.round(p * 10) / 10,
      f: Math.round(f * 10) / 10,
      c: Math.round(c * 10) / 10,
      fiber: Math.round(fiber * 10) / 10,
      unit,
      basisNote,
      source: 'openfoodfacts'
    };
  }

  /**
   * 検索用の文字列正規化（ひらがな→カタカナ、全角英数→半角、小文字化、記号/空白除去）
   */
  function normalizeSearchText(str) {
    return String(str || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\u3041-\u3096]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0x60))
      .replace(/[・\-\s　（）()]/g, '');
  }

  /**
   * オンライン市販品検索（Open Food Facts 日本DB -> 世界DBフォールバック）
   */
  async function searchOnlineProducts(query) {
    const q = (query || '').trim();
    if (!q) return [];

    const fields = 'code,product_name,product_name_ja,generic_name_ja,brands,serving_size,serving_quantity,quantity,image_front_small_url,nutriments';
    const urls = [
      `https://jp.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=15&fields=${fields}`,
      `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=15&fields=${fields}`
    ];

    for (const url of urls) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) continue;
        const data = await res.json();
        const rawList = Array.isArray(data.products) ? data.products : [];
        const normalized = rawList
          .map(normalizeOffProduct)
          .filter((p) => p && p.hasNutrition)
          .slice(0, 10);
        if (normalized.length > 0) return normalized;
      } catch (_) {
        clearTimeout(timer);
      }
    }

    return [];
  }

  /**
   * バーコード（JANコード）照会
   * 1) マイバーコード辞書 -> 2) 内蔵定番JAN -> 3) Open Food Facts API
   */
  async function lookupBarcode(rawCode) {
    const code = String(rawCode || '').replace(/\D/g, '');
    if (code.length < 8 || code.length > 14) {
      throw new Error('有効なバーコード（8〜13桁のJANコード）ではありません');
    }

    // 1. ユーザーが過去に記憶させたマイバーコード辞書
    const custom = NS.Storage.getCustomBarcode(code);
    if (custom) {
      return {
        found: true,
        source: 'my-barcode',
        code,
        name: custom.name,
        brand: custom.brand || '',
        kcal: custom.kcal,
        p: custom.p,
        f: custom.f,
        c: custom.c,
        fiber: custom.fiber || 0,
        unit: custom.unit || '1食',
        hasNutrition: true,
        basisNote: 'マイバーコード辞書から読み込みました！'
      };
    }

    // 2. 内蔵の代表JANキャッシュ
    if (KNOWN_JP_BARCODES[code]) {
      const k = KNOWN_JP_BARCODES[code];
      return {
        found: true,
        source: 'known-jp',
        code,
        ...k,
        hasNutrition: true,
        basisNote: `定番商品データベース（${k.unit}）から取得しました`
      };
    }

    // 3. Open Food Facts API (v2)
    const fields = 'code,product_name,product_name_ja,generic_name_ja,brands,serving_size,serving_quantity,quantity,image_front_small_url,nutriments';
    const endpoints = [
      `https://jp.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`,
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`
    ];

    for (const url of endpoints) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) continue;
        const data = await res.json();
        if (data && data.status === 1 && data.product) {
          const item = normalizeOffProduct({ ...data.product, code });
          if (item) {
            return { found: true, ...item };
          }
        }
      } catch (_) {
        // 次のエンドポイントへ
      }
    }

    return {
      found: false,
      code
    };
  }

  NS.ProductSearch = {
    KNOWN_JP_BARCODES,
    normalizeSearchText,
    searchOnlineProducts,
    lookupBarcode
  };
})(window.NutriSnap);
