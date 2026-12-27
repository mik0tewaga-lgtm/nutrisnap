/**
 * NutriSnap カスタム調整パネル・スマートトッピングトレー用マスターデータ＆判定モジュール
 * （ラーメン/二郎・ごはん・おでん・鍋・焼肉・回転寿司・料理別トッピングトレー）
 */
(function (NS) {
  'use strict';

  // =========================================================
  // ラーメン / 二郎系カスタム差分マスター
  // =========================================================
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

  function isJiroMealName(name) {
    return /二郎|インスパイア|小ラーメン|ミニ・麺半分/.test(name || '');
  }

  function isRamenMealName(name, brand) {
    if (brand === 'ラーメン') {
      return !/替玉|和え玉|トッピング|大盛り追加|チャーハン|チャーシュー丼/.test(name || '');
    }
    return (
      /ラーメン|らーめん|中華そば|つけ麺|つけめん|まぜそば|油そば|タンメン|担々麺|ちゃんぽん|肉そば|煮干しそば|広東麺|酸辣湯麺|サンマーメン|もやしそば|麻婆麺|二郎|家系|山岡家|一蘭|天下一品|一風堂|来来亭|魁力屋|蒙古タンメン|北極|神座|ずんどう屋|AFURI|花月嵐|町田商店|ラーメンショップ/.test(
        name || ''
      ) && !/替玉|和え玉|トッピング|大盛り追加|チャーハン|チャーシュー丼|カップ麺|袋麺|カップヌードル|ベビースター/.test(name || '')
    );
  }

  // =========================================================
  // ごはん・丼・カレー・定食カスタムマスター
  // =========================================================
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
    return /白ごはん|玄米ごはん|牛丼|豚丼|親子丼|かつ丼|海鮮丼|鉄火丼|天丼|中華丼|うな丼|うな重|チャーシュー丼|天津飯|ビビンバ|タコライス|ガパオライス|カレーライス|ポークカレー|カツカレー|ハヤシライス|オムライス|定食|のり弁当|幕の内弁当|卵かけごはん|納豆ごはん/.test(
      name
    );
  }

  // =========================================================
  // おでん具材カスタムマスター（22品）
  // =========================================================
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

  // =========================================================
  // 全食事共通・自動切替: スマートトッピングトレー（77品・9タブ）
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
    if (/スムージー|ジュース|野菜生活|野菜一日これ一本|1日分の野菜|理想のトマト|ココナッツウォーター|ネクター/.test(nm)) {
      return 'drink';
    }
    if (/パンケーキ|ホットケーキ|フレンチトースト|ワッフル|クレープ|アイス|ソフトクリーム|プリン|ドーナツ|スポンジ|シフォン|カステラ|かき氷|スコーン|ケーキ/.test(nm)) {
      return 'dessert';
    }
    if (
      !/パン粉|フライパン|チャーハン|炒飯|パンナコッタ|カンパチ|アスパラ|パンプキン|パンダ/.test(nm) &&
      /食パン|トースト|ブレッド|超熟|ダブルソフト|ロイヤルブレッド|ブランパン|低糖質パン|ロールパン|バターロール|塩パン|バゲット|フランスパン|クロワッサン|ベーグル|イングリッシュマフィン|コッペパン|ナン|カンパーニュ|ライ麦|全粒粉|フォカッチャ|ぶどうパン|レーズンパン|レーズンロール|サンドイッチ|サンド|ハンバーガー|ホットドッグ|パン/.test(
        nm
      )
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

  NS.CustomMenus = {
    RAMEN_NOODLE_DELTAS,
    RAMEN_SOUP_DELTAS,
    RAMEN_TOPPING_DELTAS,
    JIRO_YASAI_DELTAS,
    JIRO_ABURA_DELTAS,
    JIRO_GARLIC_DELTAS,
    JIRO_BUTA_DELTAS,
    isJiroMealName,
    isRamenMealName,
    RICE_SIZE_DELTAS,
    RICE_ADD_DELTAS,
    isRiceBowlOrSetMeal,
    ODEN_GROUPS,
    ODEN_ITEM_MAP,
    isOdenCustomMealName,
    NABE_SOUPS,
    NABE_GROUPS,
    NABE_SHIMES,
    isNabeCustomMealName,
    YAKINIKU_GROUPS,
    isYakinikuCustomMealName,
    SUSHI_GROUPS,
    isSushiCounterMealName,
    EXTRA_TOPPING_ITEMS,
    EXTRA_TOPPING_ITEM_MAP,
    TOPPING_TRAY_TABS,
    detectToppingTrayContext,
    getTabKeys
  };
})(window.NutriSnap = window.NutriSnap || {});
